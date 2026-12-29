// The conversation's server functions. Their bodies run on the server only (TanStack Start
// strips them from the browser bundle), so they may use server/barkpark.
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {createServerFn} from '@tanstack/react-start'
import {BAD_GATEWAY, bp, barkparkRefused, BarkparkError, BarkparkNotSetUp, gone, READ_MS} from '../server/barkpark'
import {CREATE_UNSURE} from './create-unsure'
import {NAME_REFUSED, NOT_KEPT, NOT_SAME} from './rename-again'
import {account, askAccount} from '../server/account'
import {chooseModel, MODEL} from '../server/model'
import {isSessionId, madeHere, ourRef, ownHosts, requireOwnSessionFn} from '../server/own-session'
import {addId, botFolder, dropBot, freshId, keyTaken, legacyName, listIds, mainBotId, NO_MESSAGES, onceFor, oneAtATime, putBot, READ_CAP, readBot, readBots, readListed, removeId, savableName, sessionOf, setBotField, trusted, validColour, validShape, write, type Bot, type OwnSession, type SessionCheck} from '../server/bots'

/** A computer the bot runs on. `lastSeenAt`: when Barkpark last heard from it (its last_seen_at,
 *  ISO), null when never; Settings > Computer draws it as "Last opened ... ago". */
export type Host = {id: string; name: string; online: boolean; lastSeenAt?: string | null}
/** A bot as the page gets it: its id, its name, and `main` on the Main Bot (its id is made from its
 *  computer's, mainBotId), which the rail draws alone in the main slot with the Main Bot badge, as the
 *  gate scenes and Grok's rail do (task-b04631fa0d533e9a), and the shape and colour it was made with
 *  (`shape`, `colour`, as trusted() kept them), and the owner's one line about it (`description`). The record's pointers stay on the server. */
export type ChatBot = {id: string; name: string; main?: boolean; shape?: string; colour?: string; description?: string}
/** The bots in rail order, the open one (`botId`, `bot` its name), its computer and its conversation,
 *  a plain line when a preference could not be read or saved (`notice`), and each bot's conversation
 *  by bot id (`sessions`: only sessions checked as the caller's own, for Working and Unread per tile),
 *  and, with no computer, the name of the one it looks for (`wants`). */
export type Chat = {bots: ChatBot[]; botId: string; bot: string; host: Host | null; sessionId: string | null; sessionUnsure?: boolean; startedAt: string | null; notice: string | null; sessions: Record<string, string>; wants?: string; requestedUnread?: boolean}
export type ChatLoadFailure = 'not-set-up' | 'unavailable' | 'unauthorized' | 'forbidden' | 'not-found' | 'rejected'

function chatLoadFailure(error: unknown): ChatLoadFailure {
  if (error instanceof BarkparkNotSetUp) return 'not-set-up'
  if (!(error instanceof BarkparkError)) return 'unavailable'
  const {status} = error
  if (status === 401) return 'unauthorized'
  if (status === 403) return 'forbidden'
  if (status === 404) return 'not-found'
  if (status >= 400 && status < 500 && status !== 408 && status !== 429) return 'rejected'
  return 'unavailable'
}

export const loadChat = createServerFn({method: 'GET'})
  .validator((botId: string | null | undefined) => (typeof botId === 'string' ? botId : null))
  // The account's mark is asked for beside the page's own reads, which do not wait for it.
  .handler(({data}) => (askAccount(), readChat(data)).then(async (chat) => ({...chat, ...(await account())})).catch((error: unknown) => {
    const loadFailure = chatLoadFailure(error)
    console.warn(`barkbot: could not load the page (${loadFailure})`)
    return {loadFailure}
  }))

type RawSession = {id: string; execution_target: string; execution_host_id?: string | null; inserted_at: string; status: string; created_by?: string | null}
type SessionDetails = RawSession & {bot_folder: string | null; created_by: string | null; archived_at: string | null}

const ARCHIVE_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/
function validArchivedAt(value: unknown): boolean {
  if (value === null) return true
  if (typeof value !== 'string' || !ARCHIVE_TIMESTAMP.test(value) || !Number.isFinite(Date.parse(value))) return false
  // Date.parse normalizes impossible dates such as February 30.
  const day = value.slice(0, 10)
  return new Date(`${day}T00:00:00Z`).toISOString().startsWith(day)
}

// The computer new bots are made on and the page opens: the caller's own host enrolled under this
// name (npm run host:enroll). Many bots can live on it.
const HOST_NAME = () => process.env.BARKBOT_HOST_NAME || 'BarkBot Mac'
// BARKBOT_NAME, trimmed, when a bot record can hold it and it has something to see (savableName); else
// BarkBot, said once. A name trusted() refuses would be saved as the Main Bot and then dropped on every load.
let badNameSaid = false
const BOT_NAME = () => {
  const env = process.env.BARKBOT_NAME
  if (env === undefined || env === '') return 'BarkBot'
  if (savableName(env)) return env.trim()
  if (!badNameSaid) {
    badNameSaid = true
    console.warn('barkbot: BARKBOT_NAME is blank or over 200 characters, so the Main Bot is named BarkBot')
  }
  return 'BarkBot'
}

async function findHost(): Promise<Host | null> {
  return (await ownHosts()).find((h) => h.name === HOST_NAME()) ?? null
}

// What a read that worked showed of a conversation: whether it has a bot folder, and who made it
// (created_by). Barkpark sets both only when it makes the conversation, so the answer never changes:
// it is kept for the life of this server and not asked again (with no bot list and the saved name
// unreadable, every load picks the Main Bot's conversation anew). A read that failed is never kept.
// The oldest goes first past 500.
type Shown = {folder: boolean; by: string | null}
const shownOnce = new Map<string, Shown>()
const remember = (id: string, shown: Shown) => {
  shownOnce.delete(id)
  shownOnce.set(id, shown)
  if (shownOnce.size > 500) shownOnce.delete(shownOnce.keys().next().value as string)
}

/** Today's conversation for the Main Bot: the newest of `onHost` that no listed bot names (`taken`),
 *  that Barkpark shows with no bot folder, and that Barkpark shows this server's token made
 *  (created_by is ourRef). A conversation with a folder is a made bot's, whose record may never have
 *  saved it, and the Main Bot works in the computer's shared root, never in a bot's folder. One made
 *  by anyone else, a workspace-mate's token or a person, or with no maker (made before Barkpark kept
 *  one, #28693), is passed over. Barkpark's list carries neither field, so each one is read on its
 *  own, newest first, unless an earlier read already showed it (shownOnce). Gone (404) and archived
 *  conversations are passed over. A failed, malformed or mismatched read ends the search, as does
 *  a failure to read who we are. */
async function folderless<S extends OwnSession>(onHost: S[], taken: Set<string | null>): Promise<S | undefined> {
  const candidates = onHost.filter((s) => !taken.has(s.id))
  if (candidates.length === 0) return undefined
  const ours = await ourRef()
  if (ours === null) return undefined
  for (const s of candidates) {
    let shown = shownOnce.get(s.id)
    if (!shown) {
      try {
        const read = await bp<SessionDetails | null>(`/v1/chat/sessions/${encodeURIComponent(s.id)}?since=${NO_MESSAGES}`)
        if (read?.id !== s.id || read.execution_target !== s.execution_target || read.execution_host_id !== s.execution_host_id ||
          !validArchivedAt(read.archived_at) ||
          [read.bot_folder, read.created_by].some((field) => field !== null && (typeof field !== 'string' || !field))) {
          throw new Error('Barkpark did not return matching conversation details')
        }
        if (read.archived_at !== null) continue
        shown = {folder: read.bot_folder !== null, by: read.created_by}
        remember(s.id, shown)
      } catch (e) {
        if (gone(e)) continue
        console.warn(`barkbot: could not read a conversation for the Main Bot (${(e as Error).message})`)
        return undefined
      }
    }
    if (!shown.folder && shown.by === ours) return s
  }
  return undefined
}

// The caller's own computers (server/own-session.ts ownHosts) and sessions, as Barkpark lists them
// to the caller: what a stored bot record is checked against (server/bots.ts trusted).
async function ownSessions(): Promise<OwnSession[]> {
  const answer = await bp<{sessions?: RawSession[]} | null>('/v1/chat/sessions')
  if (!Array.isArray(answer?.sessions) || answer.sessions.some((s) =>
    typeof s?.execution_target !== 'string' ||
    (s.execution_target === 'registered_host' && (!isSessionId(s.id) || typeof s.execution_host_id !== 'string' || typeof s.inserted_at !== 'string'))
  )) throw new Error('Barkpark did not return a valid session list')
  return answer.sessions.filter((s) => s.execution_target === 'registered_host')
}

// A preference that could not be read or saved is said in one plain line; the page goes on.
const NOT_READ = 'Some of your bots could not be read from Barkpark, so this may not be all of them. Reload to try again.'
const NOT_SAVED = 'Your bot could not be saved to Barkpark, so a new name or conversation may not be kept. Reload to try again.'
const MAIN_TAKEN = 'Your Main Bot was saved from another tab or device just now, so this page did not save over it. Reload to see it.'
const got = <T,>(p: Promise<T>, what: string): Promise<{ok: true; v: T} | {ok: false}> =>
  p.then(
    (v) => ({ok: true as const, v}),
    (e) => {
      console.warn(`barkbot: could not ${what} (${(e as Error).message})`)
      return {ok: false as const}
    },
  )

/** The bots, in rail order, and the open one's computer and conversation.
 *  The Main Bot is today's bot, made from today's state, additively, on the first load that finds
 *  its id missing from the list, whatever else the list holds: its id is a UUID v5 of the
 *  computer's id (two tabs write the same keys), its name the legacy pref (or BARKBOT_NAME when it
 *  is unset). Its conversation is the newest one on that computer that no listed bot names, that
 *  has no bot folder, and that Barkpark shows this server's token made (created_by is ourRef), so an
 *  older one made by anyone else, or with no maker, is never picked (folderless; today's rule, used
 *  this once); none when a record, or who we are, could not be read. Only the
 *  new keys are written; the legacy barkbot.bot is never written or deleted.
 *  A preference read or write that fails never fails the page: it shows what it could read, writes
 *  nothing more, and says so (`notice`). A Main Bot record already there is kept, never written
 *  over: a load whose list add failed is repaired by the next.
 *  ?bot=<id>: the open bot, else the first in the rail. */
async function readChat(want: string | null): Promise<Chat> {
  // The conversations are read beside the computers, not after them: one round trip, not two.
  // With no computer they are not used, so a failed read then fails nothing (the catch); with one it does, as before.
  const reading = ownSessions()
  reading.catch(() => {})
  const [hosts, ids, legacy] = await Promise.all([ownHosts(), got(listIds(), 'read the bots'), got(legacyName(), 'read the saved bot name')])
  const host = hosts.find((h) => h.name === HOST_NAME()) ?? null
  // Today's name: the legacy pref, else BARKBOT_NAME. If the read failed it is not known, so it is shown, never saved.
  const todays = legacy.ok ? (legacy.v ?? BOT_NAME()) : BOT_NAME()
  if (!host) {
    // No computer: no record can be made (a bot names its computer). Today's name, nothing written.
    return {bots: [{id: 'no-computer', name: todays, main: true}], botId: 'no-computer', bot: todays, host: null, sessionId: null, startedAt: null, notice: null, sessions: {}, wants: HOST_NAME()}
  }
  const sessions = await reading
  const onHost = sessions.filter((s) => s.execution_host_id === host.id).sort((a, b) => b.inserted_at.localeCompare(a.inserted_at))
  // The list as read, or null when the read failed. Empty: the store was never made (today's state).
  const listed = ids.ok ? (ids.v ?? []) : null
  const r = listed?.length ? await readBots(listed, hosts, sessions) : {bots: [], unread: 0, unreadIds: new Set<string>()}
  const requestedUnread = want !== null && (!ids.ok || r.unreadIds.has(want))
  let notice: string | null = !ids.ok || r.unread ? NOT_READ : null
  let rail: {bot: Bot; session: SessionCheck}[] = r.bots
  // Today's conversation: the newest on the computer, if it is surely no other bot's (task-b910d6ee3d466fd1).
  // Sure only when every listed bot was read and kept: a dropped record, one that could not be read,
  // or one beyond what a load reads may name it, and the pick is saved. Otherwise none.
  // A conversation with a bot folder is never today's: it is a made bot's (folderless). It is
  // picked only when it is used, once: a load whose Main Bot is listed reads no conversation.
  const whole = listed !== null && listed.length <= READ_CAP && !r.unread && r.bots.length === listed.length
  const taken = new Set(r.bots.map(({bot}) => bot.session_id))
  const main: Bot = {id: mainBotId(host.id), name: todays, host_id: host.id, session_id: null, created_at: new Date().toISOString()}
  let picked: Promise<{bot: Bot; session: SessionCheck}> | undefined
  const withToday = () =>
    (picked ??= (whole ? folderless(onHost, taken) : Promise.resolve(undefined)).then((today) => ({
      bot: {...main, session_id: today?.id ?? null, created_at: today?.inserted_at ?? main.created_at},
      session: today ? ({is: 'open', session: today} as const) : ({is: 'none'} as const),
    })))
  // The move-in never makes the list longer than a load reads: at READ_CAP it waits, nothing written.
  if (listed && !listed.includes(main.id) && listed.length < READ_CAP) {
    if (!legacy.ok) {
      // The move-in waits for a read of today's name that worked: a failed read is not "unset".
      notice = NOT_READ
    } else {
      const there = await got(readBot(main.id), 'read the Main Bot')
      const kept = there.ok && there.v ? trusted(main.id, there.v, hosts) : null
      // A whole Main Bot found in its key: kept as it is now (it may be renamed), its id added.
      const keep = async (bot: Bot) => {
        const session = await sessionOf(bot, sessions)
        if (session.is !== 'foreign') {
          rail = [...rail, {bot, session}]
          if (!(await got(write((signal) => addId(bot.id, signal)), 'add the Main Bot to the list')).ok) notice = NOT_SAVED
        }
      }
      if (!there.ok) notice = NOT_READ
      else if (kept) {
        // Made by a load whose list add failed.
        await keep(kept)
      } else if (there.v === null) {
        // Nothing half-made: the id joins the list only after its record is whole.
        // Another tab or device may make it after the read above: Barkpark then refuses the write
        // (putBot creates only an unset key), nothing is written over it, and the page says so.
        const moving = await withToday()
        const failed = await write((signal) => putBot(moving.bot, signal)).then(() => null, (e: unknown) => e)
        if (failed) {
          if (!keyTaken(failed)) console.warn(`barkbot: could not save the Main Bot (${(failed as Error).message})`)
          // Its key, derived from the computer, was made meanwhile: another load of this user doing
          // the same move-in (another tab, or a load the server kept running). A whole Main Bot
          // there now is this one: kept, with no line (task-cd587179698fa0d8). MAIN_TAKEN only
          // when it cannot be read again or is not a whole Main Bot.
          const now = keyTaken(failed) ? await got(readBot(main.id), 'read the Main Bot again') : null
          const made = now?.ok && now.v ? trusted(main.id, now.v, hosts) : null
          if (made) await keep(made)
          else notice = keyTaken(failed) ? MAIN_TAKEN : NOT_SAVED
        } else {
          rail = [...rail, moving]
          if (!(await got(write((signal) => addId(main.id, signal)), 'add the Main Bot to the list')).ok) notice = NOT_SAVED
        }
      }
      // A Main Bot key that is there but not well formed is never written over: in memory only.
    }
  }
  // Nothing saved: the Main Bot, written nowhere, with no conversation open. The newest one on the
  // computer may be another bot's (a message would go to the wrong bot), and one picked here, not
  // saved, is in no bot record and was not made by this server, so its doors would refuse it
  // (server/own-session.ts; task-26a1a137b955ef3b). The next message starts one (startChat), which
  // this server made, so it opens.
  if (!rail.length) rail = [{bot: main, session: {is: 'none'}}]
  const open = rail.find((x) => x.bot.id === want) ?? rail[0]
  const session = open.session.is === 'open' ? open.session.session : null
  const home = hosts.find((h) => h.id === open.bot.host_id) ?? host
  // Each bot's conversation, for the fleet stream's Working and Unread per tile: only a session sessionOf opened.
  const byBot = Object.fromEntries(rail.flatMap((x) => (x.session.is === 'open' ? [[x.bot.id, x.session.session.id]] : [])))
  return {bots: rail.map(({bot}) => ({id: bot.id, name: bot.name, ...(bot.id === main.id && {main: true}), ...(bot.shape && {shape: bot.shape}), ...(bot.colour && {colour: bot.colour}), ...(bot.description && {description: bot.description})})), botId: open.bot.id, bot: open.bot.name, host: home, sessionId: session?.id ?? null, ...(open.session.is === 'unsure' && {sessionUnsure: true}), startedAt: session?.inserted_at ?? null, notice, sessions: byBot, ...(requestedUnread && {requestedUnread})}
}

// Each Create try's id: random. In dev only (vite build leaves it out), BARKBOT_TEST_MINT_FILE, set
// by scripts/behaviour.mjs against its stand-in Barkpark, names a file whose lines are the ids the
// tries take first. A line whose record is there, or could not be read, is dropped: the test hook
// never writes over a record, listed or not.
async function minter(): Promise<(i: number) => string> {
  const file = import.meta.env?.DEV ? process.env.BARKBOT_TEST_MINT_FILE : undefined
  const given: string[] = []
  if (file) {
    let lines: string[] = []
    try {
      lines = readFileSync(file, 'utf8').split('\n').map((x) => x.trim()).filter(Boolean)
    } catch {}
    for (const id of lines) if ((await readBot(id).catch(() => 'unread')) === null) given.push(id)
  }
  return (i) => given[i] ?? randomUUID()
}

// A full list can hold ids that show no bot, and the cap counts the bots that show
// (task-c95974b430641fe6). An id whose record read answered "unset" is proven gone (a record is
// whole before its id is listed): it leaves the list, and if that makes room the bot is made. A
// read that failed or timed out proves nothing and removes nothing. A bot whose record is there
// but does not show (its computer no longer enrolled, a conversation that is not yours) is kept,
// and the refusal says how many show: a load reads only the first READ_CAP ids, so one more would
// not show either.
async function roomFor(ids: string[]): Promise<string[]> {
  let now = ids
  let recs = await readListed(now)
  const gone = recs.filter((r) => r.is === 'gone').map((r) => r.id)
  if (gone.length) {
    for (const id of gone) await write((signal) => removeId(id, signal)).catch(() => { throw new Error('your bot list could not be tidied in Barkpark. Try again.') })
    now = (await listIds().catch(() => { throw new Error('your bots could not be read from Barkpark. Try again.') })) ?? []
    if (now.length < READ_CAP) return now
    recs = await readListed(now) // the list changed meanwhile: what it holds now
  }
  // Why each of the ids a load reads shows or not, from the one read above.
  const [hosts, sessions] = await Promise.all([ownHosts(), ownSessions()])
  const why = await Promise.all(
    recs.slice(0, READ_CAP).map(async (r) => {
      if (r.is !== 'there') return r.is
      const bot = trusted(r.id, r.raw, hosts)
      if (!bot) {
        const h = (r.raw as {host_id?: unknown} | null)?.host_id
        return typeof h === 'string' && trusted(r.id, r.raw, [{id: h, name: '', online: false}]) ? 'computer' : 'malformed'
      }
      return (await sessionOf(bot, sessions)).is === 'foreign' ? 'foreign' : 'shown'
    }),
  )
  const n = (k: string) => why.filter((w) => w === k).length
  const shown = n('shown')
  if (n('unread')) throw new Error(`your list holds ${now.length} bots and ${shown} show; ${n('unread')} could not be read from Barkpark just now. Try again.`)
  if (shown >= why.length) throw new Error(`you have ${READ_CAP} bots, the most BarkBot shows.`)
  const parts = ([['computer', 'on a computer that is no longer enrolled'], ['foreign', 'in a conversation that is not yours'], ['malformed', 'not well formed'], ['gone', 'gone from Barkpark']] as const)
    .filter(([k]) => n(k))
    .map(([k, t]) => `${n(k)} ${t}`)
  throw new Error(`your list holds ${now.length} bots, the most BarkBot reads, and only ${shown} show: ${parts.join(', ')}. No bot was made.`)
}

// A record write with no answer: Barkpark may have saved it, or may yet. Like a lost list add it
// proves nothing, so Create answers `retry` with that bot's id, never "not made" (task-acd834992251353b).
const lost = (e: unknown) => !barkparkRefused(e) || [408, 502, 503, 504].includes(e.status)

/** Create in the New Bot dialog: a new bot on the enrolled computer, with an empty conversation
 *  that Barkpark makes on its first message (startChat saves it), so a failed Create leaves no
 *  session behind. Its record is written whole first, its id added to the list last, so a bot
 *  shows only once it is whole; if the add fails the record is removed again. It is refused, with
 *  nothing written, when no computer is enrolled (a bot works on a computer) or when the list
 *  holds as many ids as one load reads (READ_CAP) once the ids proven to have no record are gone
 *  (roomFor).
 *  Its first conversation asks for its own folder on the computer (botFolder), one no listed bot
 *  works in (freshId). */
export const createBot = createServerFn({method: 'POST'})
  .validator((d: {name: unknown; shape?: unknown; colour?: unknown; retry?: unknown}) => {
    // A null body read d.name and threw a TypeError, a bare 500; any non-object body is the shape line.
    if (typeof d !== 'object' || d === null || Array.isArray(d)) throw new Error(MALFORMED)
    if (!savableName(d.name)) throw new Error('a bot name is 1 to 200 characters')
    if (d.shape !== undefined && !validShape(d.shape)) throw new Error('that shape is not one of the shapes')
    if (d.colour !== undefined && !validColour(d.colour)) throw new Error('that colour is not one of the colours')
    return {name: d.name.trim(), shape: d.shape as string | undefined, colour: d.colour as string | undefined, retry: typeof d.retry === 'string' ? d.retry : undefined}
  })
  .handler(async ({data: {retry, ...looks}}): Promise<{id: string} | {retry: string}> => {
    const host = await findHost()
    if (!host) throw new Error(`a bot works on a computer, and no computer named ${HOST_NAME()} is enrolled. Enroll one: npm run host:enroll, then npm run host.`)
    let ids = await listIds().catch(() => {
      throw new Error('your bots could not be read from Barkpark. Try again.')
    })
    if (retry && ids?.includes(retry)) {
      const saved = await readBot(retry).catch(() => undefined)
      if (saved === undefined) return {retry}
      if (trusted(retry, saved, [host])) return {id: retry}
      throw new Error(CREATE_UNSURE)
    }
    if (ids && ids.length >= READ_CAP) ids = await roomFor(ids)
    // A retry finishes the bot whose record write got no answer, under that same id, if Create could
    // still take it (a v4 id whose folder no listed bot works in); only an id it cannot take is
    // replaced by a new one. (Its list add never ran: a write with no answer returns before it.)
    const again = retry !== undefined && freshId(ids ?? [], host.id, () => retry) === retry ? retry : null
    // A new id whose folder no listed bot works in; a few tries, then a plain refusal, nothing written.
    const id = again ?? freshId(ids ?? [], host.id, await minter())
    if (!id) throw new Error('every id tried gave a folder one of your bots already works in. Try again.')
    const bot: Bot = {id, ...looks, host_id: host.id, session_id: null, created_at: new Date().toISOString()}
    const failed = await write((signal) => putBot(bot, signal)).then(() => null, (e: unknown) => e)
    if (failed) {
      // On a retry, a 412 on its own id is the first write, landed: that record, a whole bot on this
      // computer, is the bot (as it was saved then), and its id is added below. Never written over.
      // A read of it that fails proves nothing either way: the dialog keeps the id (`retry`).
      const landed = again !== null && keyTaken(failed) ? await readBot(id).then((raw) => trusted(id, raw, [host]) !== null, () => undefined) : false
      if (landed === undefined || (!landed && lost(failed))) return {retry: id}
      if (!landed) throw failed
    }
    try {
      await write((signal) => addId(bot.id, signal))
    } catch (e) {
      // A failed add may still land. Read the list again: the id there means the bot is made. The
      // record is dropped only when Barkpark itself answered the add (its transaction is over) and
      // the list, read after, holds no id. A lost answer (no answer at all), or a gateway that gave
      // up (502, 503, 504) while Barkpark may still be applying it, proves nothing: the record is
      // kept and Create says so. A record dropped while its id may yet be listed would leave an id
      // with no record: never shown, never removed, a cap slot (task-4338079c878d4cc7).
      const answered = !lost(e)
      const now = await listIds().catch(() => undefined)
      if (now?.includes(bot.id)) return {id: bot.id}
      if (now === undefined || !answered) throw new Error(CREATE_UNSURE)
      await write((signal) => dropBot(bot.id, signal)).catch(() => console.warn('barkbot: a bot record whose list add failed could not be removed'))
      throw e
    }
    return {id: bot.id}
  })

/** Is the open bot's computer reachable right now, and when did Barkpark last hear from it? The page
 *  asks every few seconds: Barkpark accepts a message for a computer that is off (202) and answers it
 *  only when the computer is back, so without this a send looked like it went nowhere (seen live
 *  2026-11-11); and Settings > Computer's "Last opened" would keep the time the page loaded with. It is
 *  asked about the open bot's own computer (its record's host, loadChat's `host`), and answers only for
 *  one of the caller's own enrolled, unrevoked computers: any other id is not reachable, never seen. */
export const computerOnline = createServerFn({method: 'GET'})
  .validator((d: {hostId: unknown}) => ({hostId: typeof d?.hostId === 'string' ? d.hostId : ''}))
  .handler(async ({data}): Promise<{online: boolean; lastSeenAt: string | null; account?: string}> => {
    askAccount(false) // so an open page follows the account this server is signed in as (chat/account.ts)
    const h = (await ownHosts()).find((x) => x.id === data.hostId)
    return {online: h?.online ?? false, lastSeenAt: h?.lastSeenAt ?? null, ...(await account())}
  })

/** A body a page did not send (an id that is not a string, content that is not words, an attachment
 *  or answer of another shape) is refused with this plain line before anything reaches Barkpark: a
 *  number for a bot id once reached botFolder's toLowerCase and answered a bare 500. */
const MALFORMED = 'This request was not in the shape BarkBot sends, so nothing was sent.'
const isStr = (v: unknown): v is string => typeof v === 'string'
const isRef = (v: unknown): v is AttachmentRef => isStr(v) || (typeof v === 'object' && v !== null && isStr((v as {id?: unknown}).id) && isStr((v as {name?: unknown}).name))
const isAnswers = (v: unknown): v is Record<string, string | string[]> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && Object.values(v).every((x) => isStr(x) || (Array.isArray(x) && x.every(isStr)))
/** Throws MALFORMED unless every listed field holds a string. */
function strings<T>(d: T, ...keys: (keyof T)[]): T {
  if (typeof d !== 'object' || d === null || !keys.every((k) => isStr(d[k]))) throw new Error(MALFORMED)
  return d
}

// A first message found another conversation. Leave onceFor without remembering it as this
// page's creation, even if the answer is lost and the page asks again by the same name.
class AlreadyOpen extends Error {
  session: OwnSession
  constructor(session: OwnSession) {
    super()
    this.session = session
  }
}

/** A new conversation on the bot's computer, kept in the bot's record so a reload opens it again.
 *  Claude starts in plan mode (the host's default). Only a record that is the caller's own, on that
 *  computer, whose session is none or gone, is written; a session Barkpark could not be asked about
 *  is kept. Once Barkpark confirms this server made the conversation, `kept` is true only when the record was
 *  written. It is false when there is no such record (none, not the caller's, another computer),
 *  or when the write failed. An explicit new chat (no key) still opens its own even then or when
 *  the record already names another. A first message instead gets that conversation for review.
 *  `key`: the page's own name for this first conversation. A page whose call was lost asks again with the same one and gets
 *  the conversation of the first call, not another beside it, which a reload would not open. If that one was not saved, the
 *  save is tried again. */
export const startChat = createServerFn({method: 'POST'})
  .validator((d: {hostId: string; botId: string; key?: string}) => {
    const {hostId, botId} = strings(d, 'hostId', 'botId')
    if (d.key !== undefined && (!isStr(d.key) || d.key.length > 100)) throw new Error(MALFORMED)
    return {hostId, botId, key: d.key}
  })
  .handler(async ({data}) => {
    // A bot made with Create works in its own folder on the computer; the Main Bot in the shared root.
    const hostId = isSessionId(data.hostId) ? data.hostId.toLowerCase() : data.hostId
    const unchecked = new Error('BarkBot could not check for a conversation, so nothing was sent. Send it again.')
    const record = () => readBot(data.botId).catch(() => { throw unchecked })
    const current = async (hosts: Host[], raw: unknown) => {
      const bot = trusted(data.botId, raw, hosts)
      const now = bot && bot.host_id === hostId ? await sessionOf(bot) : null
      if (now?.is === 'unsure') throw unchecked
      return now?.is === 'foreign' ? null : now // Leave that record alone and warn that the new chat is unsaved.
    }
    // Only the making is remembered by the page's name for it. The save below is tried again each time.
    const make = () => onceFor(data.key === undefined ? null : JSON.stringify([data.hostId, data.botId, data.key]), async (): Promise<RawSession> => {
      const folder = botFolder(data.botId, hostId)
      if (folder !== null && typeof folder === 'object') throw new Error(folder.refused)
      // Bounded as a read is: a conversation that does not open in time is said, not waited on forever.
      try {
        const [hosts, raw] = await Promise.all([
          ownHosts().catch(() => { throw new Error(BAD_GATEWAY) }),
          data.key === undefined ? null : record(),
        ])
        if (!hosts.some((host) => host.id === hostId)) throw new Error(BAD_GATEWAY)
        const before = await current(hosts, raw)
        if (before?.is === 'open') throw new AlreadyOpen(before.session)
        const opened = await bp<RawSession | null>('/v1/chat/sessions', {method: 'POST', json: {provider: 'claude', execution_target: 'registered_host', execution_host_id: hostId, model: MODEL, ...(folder ? {bot_folder: folder} : {})}, signal: AbortSignal.timeout(READ_MS)})
        // Prove and remember the maker before saving or returning the session, even if kept:false.
        if (!opened || opened.execution_host_id !== hostId || typeof opened.inserted_at !== 'string' || !opened.inserted_at || !(await madeHere(opened))) {
          throw new Error(BAD_GATEWAY)
        }
        return opened
      } catch (e) {
        if (e === unchecked || e instanceof AlreadyOpen) throw e
        if ((e as Error)?.name === 'TimeoutError') throw new Error(`This message was not sent: Barkpark did not open its conversation within ${READ_MS / 1000} s. Send it again.`)
        // Any other failure is said the same way, with Barkpark's own reason (a 502 alone read "Bad Gateway").
        throw new Error(`This message was not sent: Barkpark did not make its conversation (${(e as Error)?.message || String(e)}). Send it again.`)
      }
    })
    const answer = (s: OwnSession, kept: boolean) => ({sessionId: s.id, startedAt: s.inserted_at, kept})
    const explicit = data.key === undefined ? await make() : null
    try {
      // On one server the next first message checks only after the previous save. Read again
      // before writing in case another server saved one during creation. The PATCH is unconditional.
      return await oneAtATime(data.botId, async (write) => {
        const s = explicit ?? await make()
        const hosts = await ownHosts().catch(() => { throw unchecked })
        const now = await current(hosts, await record())
        if (now?.is === 'open') {
          if (!explicit && now.session.id !== s.id) throw new AlreadyOpen(now.session)
          return answer(s, now.session.id === s.id)
        }
        if (!now) return answer(s, false)
        try {
          return answer(s, (await write((signal) => setBotField(data.botId, 'session_id', s.id, signal))) !== null)
        } catch (e) {
          console.warn(`barkbot: could not save the new conversation in its bot (${(e as Error).message})`)
          return answer(s, false)
        }
      })
    } catch (e) {
      if (explicit) return answer(explicit, false)
      if (e instanceof AlreadyOpen) {
        // Only a listed bot, as on reload, can show the saved conversation.
        if (!(await listIds().catch(() => null))?.slice(0, READ_CAP).includes(data.botId)) throw unchecked
        return {...answer(e.session, true), existing: true}
      }
      throw e
    }
  })

/** What a message names: a picture by its id, a text file or PDF by its id and its name. */
export type AttachmentRef = string | {id: string; name: string}

/** A refusal Barkpark gives before the turn goes: the message was surely not sent. */
const refusedBeforeSending = (e: BarkparkError) =>
  barkparkRefused(e) && ((e.status >= 400 && e.status < 500 && e.status !== 408) || (e.status === 503 && (e.code === 'runtime_capacity' || e.code === 'runtime_unavailable')))

// Barkpark counts requests, and asks who sends, before it looks at a message's key (router.ex:45 and 2923, before
// chat_controller.ex:77, at 63c74711). So a refusal may say that this try did not go, and nothing of an earlier one under
// that key. These come from after the key was looked at: from create_message itself (chat_controller.ex:366), and from no check
// before it. A code that such a check gives too (not_found, forbidden, host_execution_not_permitted) is not among them. Nor are
// runtime_unavailable and host_cannot_receive_attachments (chat_send_failure.ex:69 and 77): sendMessage answers those by themselves.
const AFTER_THE_KEY = new Set([
  'invalid_request', // 400: chat_controller.ex:391, bad_request
  'host_admin_required', // 403: host_execution_gate.ex:97, by chat_controller.ex:390
  'chat_unsupported', // 422: chat_send_failure.ex:73
  'runtime_capacity', // 503: chat_send_failure.ex:67
  'idempotency_key_reused', // 422: plugs/idempotency.ex, refuse
])
/** Whether Barkpark surely looked at the message's key before this refusal: it says so itself (idempotency-replay: this is
 *  the first answer again; idempotency-checked is read too, if it comes), or gives a code of AFTER_THE_KEY. Anything else is not known, which is taken as no. */
const keyChecked = (e: BarkparkError, res: Response | undefined) =>
  res?.headers.get('idempotency-checked') === 'true' || res?.headers.get('idempotency-replay') === 'true' || AFTER_THE_KEY.has(e.code)

/** What the page says of any other sure refusal: that this message was not sent, why, and what to do where that is known.
 *  chat_unsupported has many causes and one message that is no words for a person (the folder's has a line of its own,
 *  CANNOT_RUN_HERE); any other refusal keeps Barkpark's reason. */
const notSent = (e: BarkparkError): string => {
  if (e.status === 422 && e.code === 'chat_unsupported') return "This message was not sent: the bot's computer cannot run this conversation. Check that its chat host is set up and up to date, then send it again."
  const said = `This message was not sent (${e.message.trim().replace(/\.$/, '')}).`
  return e.status === 429 ? `${said} Wait a minute, then send it again.` : said
}

/** Whether Barkpark shows this conversation as made with a bot folder. A failed read: no. */
async function askedForFolder(id: string): Promise<boolean> {
  try {
    const s = await bp<{bot_folder?: unknown}>(`/v1/chat/sessions/${encodeURIComponent(id)}?since=${NO_MESSAGES}`)
    return typeof s.bot_folder === 'string' && s.bot_folder !== ''
  } catch {
    return false
  }
}

/** Barkpark's own 5xx (its error envelope): its key is not remembered, so the same key runs again. */
const ownFiveHundred = (e: unknown) => barkparkRefused(e) && e.status >= 500
const IN_USE_MS = 1000
const IN_USE_TRIES = 8
const SEND_MS = 60_000

/** Sends one message. A computer that cannot take what it names (Barkpark's 422
 *  host_cannot_receive_attachments), or cannot run the conversation as asked (422 chat_unsupported:
 *  for a bot's own folder, a chat host too old to run a bot in its folder), is answered as
 *  `refused`, not thrown: the page says so in a plain line and keeps the draft. It is never sent
 *  again without the folder: that would run the bot in the computer's shared root.
 *  Barkpark sends the turn on before it stores the user's message (chat_controller.ex
 *  create_message), so only an answer from before that is a sure no: a 4xx, or a 503 that the
 *  runtime could not take it (runtime_capacity, runtime_unavailable). That is `failed`, a line that
 *  says it was not sent, with Barkpark's reason (notSent). Anything else may come after the turn went: a 500 or another 503 (storing it
 *  failed), a gateway's 502 or 504, no answer at all. That is `unsure`. Neither is thrown, so the
 *  page can tell "Barkpark said no" from "it may have gone".
 *  `key` is the message's Idempotency-Key (Barkpark PR #26689, docs/api-v1.md): the same key with
 *  the same request (query and body) answers the first answer again and runs nothing; with another
 *  request, 422 idempotency_key_reused; while the first is still being answered, 409
 *  idempotency_key_in_use. A 5xx is not remembered. So `unsure` says whether sending the same
 *  message again is safe (`again: 'safe'`: no answer, or not Barkpark's own) or may run it twice
 *  (`again: 'look'`: Barkpark's own 5xx, released, or no key). A 409 is asked again, the same key,
 *  every IN_USE_MS up to IN_USE_TRIES; then it is `unsure`, safe. A 422 reused means this key was
 *  first used for other words and ran nothing for these: they go once more under a new key. The
 *  answer names the key it is under, a refusal's too when it is that new one, so the page keeps that one with the words.
 *  `kept`: this try sent nothing, and the refusal says nothing of an earlier try of the same message
 *  (keyChecked), so the message keeps its key: sent again, Barkpark can still say that it went. */
export const sendMessage = createServerFn({method: 'POST'})
  .validator((d: {id: string; content: string; attachments?: AttachmentRef[]; key?: string}) => {
    const {id, content, attachments, key} = strings(d, 'id', 'content')
    if (attachments != null && !(Array.isArray(attachments) && attachments.every(isRef))) throw new Error(MALFORMED)
    if (key != null && !isStr(key)) throw new Error(MALFORMED)
    return {id, content, attachments: attachments?.map((a) => (isStr(a) ? a : {id: a.id, name: a.name})), key: key ?? undefined}
  })
  .handler(async ({data}): Promise<{accepted: true; key?: string; replay?: boolean} | {refused: string; key?: string} | {failed: string; kept?: true; key?: string} | {unsure: string; again: 'safe' | 'look'; key?: string}> => {
    // A stranger's: nothing goes. The page reads its NOT_OWN as a sure no and keeps the words (useConversation barkpark.send).
    await requireOwnSessionFn(data.id)
    // Every message, not only the first: an older conversation may hold no choice, or another. Unconfirmed: nothing goes.
    // `kept`: that says nothing of an earlier try of this message, so its key stays with the words (useConversation send).
    try {
      await chooseModel(data.id)
    } catch (e) {
      return {failed: (e as Error).message, kept: true}
    }
    // What it names was stored for this conversation first (uploadAttachment below).
    const json = data.attachments?.length ? {content: data.content, attachments: data.attachments} : {content: data.content}
    let key = data.key
    let replay = false
    let answer: Response | undefined // the last one, also a refusal's
    const signal = AbortSignal.timeout(SEND_MS)
    try {
      for (let tries = 1; ; tries++) {
        try {
          const reply = await bp<{accepted?: unknown} | null>(`/v1/chat/sessions/${encodeURIComponent(data.id)}/messages`, {method: 'POST', json, signal, ...(key ? {headers: {'idempotency-key': key}} : {}), answered: (res) => void ((answer = res), (replay = res.headers.get('idempotency-replay') === 'true'))})
          if (reply?.accepted !== true) throw new Error(BAD_GATEWAY)
          break
        } catch (e) {
          if (!key || !(e instanceof BarkparkError)) throw e
          if (e.status === 409 && e.code === 'idempotency_key_in_use') {
            if (tries >= IN_USE_TRIES) return {unsure: e.message, again: 'safe', key}
            await new Promise((r) => setTimeout(r, IN_USE_MS))
            continue
          }
          if (e.status === 422 && e.code === 'idempotency_key_reused' && key === data.key) {
            key = randomUUID()
            continue
          }
          throw e
        }
      }
    } catch (e) {
      if (!(e instanceof BarkparkError) || !refusedBeforeSending(e)) return {unsure: e instanceof Error ? e.message : String(e), again: key && !signal.aborted && !ownFiveHundred(e) ? 'safe' : 'look', key}
      const under = key !== data.key && {key} // else the next try meets the used one again
      if (e.status === 503 && e.code === 'runtime_unavailable') return {failed: `This message was not sent (${e.message}). Send it again when the computer is reachable.`, ...under}
      if (e.status === 422 && e.code === 'host_cannot_receive_attachments') return {refused: 'host_cannot_receive_attachments', ...under}
      // chat_unsupported is Barkpark's shared code (a revoked host, a provider not ready, …): it is
      // the folder only when this conversation asked for one; otherwise it goes on as any failure.
      if (e.status === 422 && e.code === 'chat_unsupported' && (await askedForFolder(data.id))) return {refused: 'chat_unsupported', ...under}
      return {failed: notSent(e), ...(keyChecked(e, answer) ? {} : {kept: true}), ...under}
    }
    // A replay: it went before, once; this is that first answer again.
    return {accepted: true, key, ...(replay ? {replay} : {})}
  })

/** Barkpark takes 3 MB a file (the Composer's MAX_BYTES). */
const UPLOAD_MAX = 3_000_000
/** The bytes a base64 string holds, read from its length alone. */
const base64Bytes = (s: string) => (s.length / 4) * 3 - (s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0)

/** Stores one picture, text file or PDF for a conversation and answers its id and type. Barkpark
 *  reads the type from the bytes themselves, never from the file's name: png, jpeg, gif, webp,
 *  PDF or UTF-8 text, up to 3 MB. Anything else is answered as `refused` (its 400), not thrown.
 *  An id or data that is not a string, or data that is not base64, is refused as MALFORMED; more
 *  than 3 MB is answered as `refused` here, so a big paste is never shipped to Barkpark whole. */
export const uploadAttachment = createServerFn({method: 'POST'})
  .validator((d: {id: string; data: string}) => {
    const {id, data} = strings(d, 'id', 'data')
    if (data.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(data)) throw new Error(MALFORMED)
    return {id, data}
  })
  .handler(async ({data}): Promise<{id: string; media_type: string; byte_size: number} | {refused: string}> => {
    await requireOwnSessionFn(data.id)
    if (base64Bytes(data.data) > UPLOAD_MAX) return {refused: 'it is over 3 MB'}
    const signal = AbortSignal.timeout(SEND_MS)
    try {
      const r = await bp<{attachment?: {id: string; media_type: string; byte_size: number}} | null>(`/v1/chat/sessions/${encodeURIComponent(data.id)}/attachments`, {method: 'POST', json: {data: data.data}, signal})
      const attachment = r?.attachment
      if (!attachment || typeof attachment.id !== 'string' || !attachment.id || typeof attachment.media_type !== 'string' || !attachment.media_type || attachment.byte_size !== base64Bytes(data.data)) {
        throw new Error(BAD_GATEWAY)
      }
      return {id: attachment.id, media_type: attachment.media_type, byte_size: attachment.byte_size}
    } catch (e) {
      if (signal.aborted && e === signal.reason) throw new Error(BAD_GATEWAY)
      if (barkparkRefused(e) && e.status === 400) return {refused: e.message}
      throw e
    }
  })

/** How long an answer waits for Barkpark: 15 s. An answer is passed on at once, never a turn. */
const ANSWER_MS = 15_000
const ANSWER_UNSURE = `Barkpark did not answer within ${ANSWER_MS / 1000} s`

/** Posts an answer to the bot. Only Barkpark's 4xx is a sure no, and it is thrown; anything else (a
 *  gateway's 502 or 504, a 5xx, no answer) may come after Barkpark passed the answer on, so it is
 *  answered as `unsure`, the same rule as a send (refusedBeforeSending). No reply within ANSWER_MS
 *  is ended and `unsure` too: the page says it may have reached the bot and the card opens again,
 *  where before it stayed locked with no line for as long as the link stayed up. */
async function answerOnce(path: string, json: unknown): Promise<{answered: true} | {unsure: string}> {
  try {
    await bp(path, {method: 'POST', json, signal: AbortSignal.timeout(ANSWER_MS), answered: (res) => {
      if (res.ok && res.status !== 204) throw new Error(ANSWER_UNSURE)
    }})
    return {answered: true}
  } catch (e) {
    if (barkparkRefused(e) && e.status >= 400 && e.status < 500 && e.status !== 408) throw e
    if ((e as Error)?.name === 'TimeoutError') return {unsure: ANSWER_UNSURE}
    return {unsure: e instanceof Error ? e.message : String(e)}
  }
}

/** The person's answer to what the bot asked leave for. Barkpark passes it to the bot's computer;
 *  an allow lets exactly the asked step go on, a deny tells the bot no. */
export const answerApproval = createServerFn({method: 'POST'})
  .validator((d: {id: string; requestId: string; decision: 'allow' | 'deny'}) => {
    strings(d, 'id', 'requestId')
    if (d.decision !== 'allow' && d.decision !== 'deny') throw new Error('An answer is allow or deny')
    return d
  })
  .handler(async ({data}) => {
    await requireOwnSessionFn(data.id)
    return answerOnce(`/v1/chat/sessions/${encodeURIComponent(data.id)}/approval`, {request_id: data.requestId, decision: data.decision})
  })

/** The person's choice for a question the bot asked. Barkpark checks every choice against what
 *  the bot offered and rebuilds the answer itself, so only an offered choice can get through. */
export const answerQuestion = createServerFn({method: 'POST'})
  .validator((d: {id: string; requestId: string; answers: Record<string, string | string[]>}) => {
    const {id, requestId, answers} = strings(d, 'id', 'requestId')
    if (!isAnswers(answers)) throw new Error(MALFORMED)
    return {id, requestId, answers}
  })
  .handler(async ({data}) => {
    await requireOwnSessionFn(data.id)
    return answerOnce(`/v1/chat/sessions/${encodeURIComponent(data.id)}/answer`, {request_id: data.requestId, answers: data.answers})
  })

/** Saves the bot's new name, trimmed as Create trims it. Details never sends an empty one (it puts
 *  the old name back); this refuses one anyway, so no path can save a blank bot. `account`: the mark
 *  (server/account.ts) of the page the name was typed on, '' if that page did not know it. With one the name is written only while this server has the same. */
export const renameBot = createServerFn({method: 'POST'})
  .validator((d: {id: string; name: unknown; account?: string}) => {
    strings(d, 'id')
    if (!savableName(d.name)) throw new Error(NAME_REFUSED)
    return {id: d.id, name: d.name.trim(), account: d.account}
  })
  .handler(async ({data}) => {
    if (data.account !== undefined) askAccount(false) // a server just started learns it beside the reads below
    // The bot's own key, and only a record that is the caller's own: nothing else is written. The
    // name is set on its own (setBotField, row-locked), so a conversation saved at the same moment
    // stays, and a rename never waits on another change. The check reads first: in the gap before
    // the set, the record can change (only the set's field is written, so nothing else is lost) or
    // be removed (the set then makes a record of the name alone, which setBotField removes again;
    // nothing in BarkBot removes a record a page has open: dropBot is Create's clean-up of its own
    // new id). The write is bounded as a queued one is (WRITE_MS).
    const raw = await readBot(data.id)
    const bot = raw && trusted(data.id, raw, await ownHosts())
    if (!bot || (await sessionOf(bot)).is === 'foreign') throw new Error(NOT_KEPT)
    // The mark stays the same while this server runs (server/account.ts), so this holds for the write after it.
    if (data.account !== undefined && (await account()).account !== data.account) throw new Error(NOT_SAME)
    if (!(await write((signal) => setBotField(data.id, 'name', data.name, signal)))) throw new Error(NOT_KEPT)
    return {name: data.name}
  })
