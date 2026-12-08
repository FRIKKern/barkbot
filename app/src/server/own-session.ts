// One answer to "is this conversation one of BarkBot's own?" for every door that takes a session id
// (task-26a1a137b955ef3b): the routes under /api/chat/<session>/ and the server functions that send,
// store or answer for a session. The owner's token can be a global admin, which opens ANY session
// id, so an id a page sends is a claim. It passes only when both hold:
//  (a) Barkpark shows it as a registered-host session on one of the caller's own enrolled,
//      unrevoked computers (ownHosts), and
//  (b) BarkBot itself knows it: a bot record names it, on that computer, or this server made it
//      (startChat calls madeHere; that covers a conversation whose record was not saved, kept:false,
//      and only when Barkpark's create answer names this server's token its maker: ourRef).
// (a) alone is not enough: Barkpark lists every computer of the workspace (chat_hosts/context.ex
// list_hosts), and any member with chat access can make and drive a session on one
// (chat_controller.ex create; host_execution_gate.ex authorize_turn passes every registered-host
// turn). Since #28693 Barkpark records who made a session (created_by) and lets only an owner or
// admin seat, or a token an owner holds, make or drive one on a registered computer.
// A read that fails or does not answer is never a yes: the door answers as for a stranger's.
// Known misses (accepted): after a restart, a kept:false conversation is not known until its record
// is saved; a conversation on a computer that was revoked does not open (the list leaves it out).
import {STATUS_CODES} from 'node:http'
import {bp, conf, gone} from './barkpark'
import {NOT_OWN} from '../chat/notOwn'
import {listIds, NO_MESSAGES, READ_CAP, readListed, trusted, type Listed} from './bots'

export type OwnComputer = {id: string; name: string; online: boolean; lastSeenAt: string | null}
type RawHost = {id: string; name: string; online: boolean; enrolled: boolean; revoked: boolean; last_seen_at?: string | null}

/** The caller's own computers: enrolled and not revoked, as Barkpark lists them to the caller. */
export async function ownHosts(): Promise<OwnComputer[]> {
  const answer = await bp<{hosts?: RawHost[]} | null>(`/w/${conf().workspace}/v1/chat-hosts`)
  if (!Array.isArray(answer?.hosts)) throw new Error(STATUS_CODES[502])
  return answer.hosts
    .filter((h) => h?.enrolled === true && h.revoked === false && typeof h.id === 'string' && typeof h.name === 'string')
    .map((h) => ({id: h.id, name: h.name, online: h.online === true, lastSeenAt: typeof h.last_seen_at === 'string' ? h.last_seen_at : null}))
}

// The doors' read of our computers (ownSession): one read answers every door for up to 5 s, so a
// conversation showing 30 pictures reads the list once, not 30 times. A read in flight is shared; a
// failed one is not kept. A revoked computer still stops opening within 5 s; a computer the kept
// list lacks is asked again (since: a read begun from then on), so one just enrolled opens at once.
const FRESH = 5_000
let doorHosts: {at: number; hosts: Promise<OwnComputer[]>} | null = null
function recentHosts(since = -Infinity): Promise<OwnComputer[]> {
  if (doorHosts && doorHosts.at >= since && Date.now() - doorHosts.at < FRESH) return doorHosts.hosts
  const read = {at: Date.now(), hosts: ownHosts()}
  doorHosts = read
  read.hosts.catch(() => {
    if (doorHosts === read) doorHosts = null
  })
  return read.hosts
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isSessionId = (id: unknown): id is string => typeof id === 'string' && UUID.test(id)
const KEEP = 1000
// Session id → the computer it runs on. `runsOn`: what Barkpark showed (a session's target and host
// are set when it is made and never change: session.ex casts them in create_changeset only).
// `known`: (b) proven. Only yeses are kept; the oldest goes first past KEEP.
const runsOn = new Map<string, string>()
const known = new Map<string, string>()
const keep = (m: Map<string, string>, id: string, host: string) => {
  m.delete(id)
  m.set(id, host)
  if (m.size > KEEP) m.delete(m.keys().next().value as string)
}

// Who this server is to Barkpark: "api_token:" and its token's id, as Barkpark writes a session's
// created_by (sharing/preview_links.ex actor_ref; chat_controller.ex create, since #28693). Asked
// once per process (GET /v1/auth/token). A read that fails, or names no id, is not kept: until one
// works, ourRef is null and no conversation is taken as made by us.
let me: Promise<string> | null = null
export async function ourRef(): Promise<string | null> {
  me ??= bp<{id?: unknown}>('/v1/auth/token').then((t) => {
    if (typeof t?.id !== 'string' || t.id === '') throw new Error('Barkpark named no token id')
    return `api_token:${t.id}`
  })
  const asked = me
  try {
    return await asked
  } catch (e) {
    if (me === asked) me = null
    console.warn(`barkbot: could not read who this server is to Barkpark (${(e as Error).message})`)
    return null
  }
}

/** A conversation this server just made (startChat), saved to its bot or not, as Barkpark's own
 *  create answer shows it: its computer is known without another read. Only one whose created_by
 *  is this server's token (ourRef) is kept and returns true. */
export async function madeHere(s: {id: string; execution_target?: unknown; execution_host_id?: unknown; created_by?: unknown}): Promise<boolean> {
  if (!isSessionId(s?.id) || s.execution_target !== 'registered_host' || typeof s.execution_host_id !== 'string' || !s.execution_host_id) return false
  const ours = await ourRef()
  if (ours === null || s.created_by !== ours) return false
  keep(runsOn, s.id, s.execution_host_id)
  keep(known, s.id, s.execution_host_id)
  return true
}

/** The computer an active registered-host session runs on, or null when it cannot be matched. */
async function hostOf(id: string): Promise<string | null> {
  const had = runsOn.get(id)
  if (had) return had
  let s: {id?: unknown; execution_target?: unknown; execution_host_id?: unknown; archived_at?: unknown} | null
  try {
    s = await bp(`/v1/chat/sessions/${encodeURIComponent(id)}?since=${NO_MESSAGES}`)
  } catch (e) {
    if (gone(e)) return null
    throw e
  }
  if (s?.id !== id || s.execution_target !== 'registered_host' || typeof s.execution_host_id !== 'string' || !s.execution_host_id || s.archived_at != null) return null
  keep(runsOn, id, s.execution_host_id)
  return s.execution_host_id
}

async function listedRecords(): Promise<Listed[]> {
  const ids = (await listIds()) ?? []
  return readListed(ids.slice(0, READ_CAP))
}

/** [session id, computer] for every session a bot record (as a load reads them) names on one of
 *  our computers. A record that could not be read names nothing. */
function namedByRecords(records: Listed[], hosts: OwnComputer[]): [string, string][] {
  const named: [string, string][] = []
  for (const r of records) {
    if (r.is !== 'there') continue
    const bot = trusted(r.id, r.raw, hosts)
    if (bot?.session_id) named.push([bot.session_id, bot.host_id])
  }
  return named
}

/** Whether one of the bot records names this session on this computer. */
async function inRecord(id: string, host: string, hosts: OwnComputer[]): Promise<boolean> {
  return namedByRecords(await listedRecords(), hosts).some(([s, h]) => s === id && h === host)
}

/** For the fleet stream (server/fleet.ts), which takes no id but carries every session the token
 *  sees: whether a session is ours, asked per frame. It is when it runs on one of our computers now
 *  and this server made or proved it (madeHere, ownSession), or a bot record names it there. Our
 *  computers and the records are read when first asked and again on any frame once 10 s have gone
 *  by, so a conversation saved later is heard, and a revoked computer's stop going out on an open
 *  stream within 10 s (rev299 on #324). The host list and preferences refresh independently. Each
 *  keeps its last good read for up to 15 s and retries a failure on the next frame. Proven sessions
 *  need the host list alone. A record claim also needs a recent complete preference read. The
 *  stream can defer checks that would wait on preferences or session details. */
const REFRESH = 10_000
const STALE = 15_000
export type FleetCheck = () => Promise<boolean>
export function ourSessions(): (id: string, defer?: (check: FleetCheck) => void) => Promise<boolean> {
  let hosts: OwnComputer[] = []
  let records: Listed[] = []
  let named = new Map<string, string>()
  let hostsAt = -Infinity
  let recordsAt = -Infinity
  let readingHosts: Promise<void> | null = null
  let readingRecords: Promise<void> | null = null
  const readHosts = () => (readingHosts ??= ownHosts().then((own) => {
    hosts = own
    named = new Map(namedByRecords(records, hosts))
    hostsAt = Date.now()
  }).catch((e) => {
    console.warn(`barkbot: could not read your computers for the fleet stream (${(e as Error).message})`)
  }).finally(() => { readingHosts = null }))
  const readRecords = () => (readingRecords ??= listedRecords().then((listed) => {
    if (listed.some((r) => r.is === 'unread')) throw new Error('Barkpark did not return every bot preference')
    records = listed
    named = new Map(namedByRecords(records, hosts))
    recordsAt = Date.now()
  }).catch((e) => {
    console.warn(`barkbot: could not read your bots for the fleet stream (${(e as Error).message})`)
  }).finally(() => { readingRecords = null }))
  const currentHost = (id: string) => Date.now() - hostsAt < STALE && hosts.some((h) => h.id === id)
  const currentClaim = (id: string, host: string) => Date.now() - recordsAt < STALE && named.get(id) === host && currentHost(host)

  return async (id, defer) => {
    if (!isSessionId(id)) return false
    const refreshingRecords = Date.now() - recordsAt >= REFRESH ? readRecords() : null
    if (Date.now() - hostsAt >= REFRESH) await readHosts()
    const proven = known.get(id)
    if (proven !== undefined) return currentHost(proven)
    const fromRecord = async () => {
      if (refreshingRecords) await refreshingRecords
      const claimed = named.get(id)
      if (claimed === undefined || !currentClaim(id, claimed)) return false
      try {
        return (await hostOf(id)) === claimed && currentClaim(id, claimed)
      } catch (e) {
        console.warn(`barkbot: could not check a conversation for the fleet stream (${(e as Error).message})`)
        return false
      }
    }
    const claimed = named.get(id)
    if (defer && (refreshingRecords || (claimed !== undefined && currentClaim(id, claimed) && !runsOn.has(id)))) {
      defer(fromRecord)
      return false
    }
    return fromRecord()
  }
}

/** True only when the session is one of BarkBot's own, as above. Any failure: false. */
async function ownSession(id: unknown): Promise<boolean> {
  if (!isSessionId(id)) return false
  try {
    const asked = Date.now()
    const [kept, host] = await Promise.all([recentHosts(), hostOf(id)])
    if (host === null) return false
    const hosts = kept.some((h) => h.id === host) ? kept : await recentHosts(asked)
    if (!hosts.some((h) => h.id === host)) return false
    if (known.get(id) === host) return true
    if (!(await inRecord(id, host, hosts))) return false
    keep(known, id, host)
    return true
  } catch (e) {
    console.warn(`barkbot: could not check a conversation as one of your bots' (${(e as Error).message})`)
    return false
  }
}

// The two guards, one for each kind of door. Each is its door's first statement
// (scripts/lib/session-doors.mjs reds a door that does not open with its own kind's guard). Each
// returns nothing when the session is one of BarkBot's own and otherwise throws, so there is no
// answer to test and no `if` to get wrong.

/** A server route's guard: a 404 Response that says NOT_OWN, which Start sends as the route's answer. */
export async function requireOwnSessionRoute(id: unknown): Promise<void> {
  if (await ownSession(id)) return
  throw new Response(NOT_OWN, {status: 404, headers: {'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff'}})
}

/** A server function's guard: Error(NOT_OWN), which its caller gets as a throw. Never a Response:
 *  Start hands a thrown Response back to a server function's caller as its return value, so the
 *  page took a refused send as sent (rev299 on #320, c3f8ad6: all four resolved to {}). */
export async function requireOwnSessionFn(id: unknown): Promise<void> {
  if (await ownSession(id)) return
  throw new Error(NOT_OWN)
}
