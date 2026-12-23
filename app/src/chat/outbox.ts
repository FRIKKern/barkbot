// Every message from Enter until Barkpark has said yes, by bot id, kept in this browser: its words in barkbot.out.<bot>.<id>,
// its pictures and files beside the waiting ones (waiting-kept.ts). A person's words are so always sent, in their bot's
// box, or here. Nothing is ever sent from here: only a person's Enter sends.
//
// One id. What a box holds has an id (Composer.tsx): any change gives it a new one, and a draft read back, in this tab or
// another, keeps it. At Enter it is the message's id, and the key it goes under, so the same message sent again, from the
// box it came back to or from another tab, runs once. Words, and names of files, are never compared to tell two messages
// apart: every pasted picture is called image.png.
//
// In doubt, keep. A stored row says nothing of our ids, so it clears a message only when it can be no other's (`sure`).
import type {Picture, WaitingFile} from '../components/Attachments'
import type {Message} from './useConversation'
import {bodyOf, hashOf, noted, notedAt, others, taken} from './sent-notes'
import {forgetOut, keepOut, keepTry, moveOut, readOut, readTry, readWaiting} from './waiting-kept'

export type Held = {id: string; text: string; pictures: Picture[]; files: WaitingFile[]}
export type Draft = Held & {line?: string; pieces?: Piece[]}
/** What one message, sent `at` (none: typed since), is of a draft made of several: its words, and its pictures and files by id. */
export type Piece = {at?: number; text: string; items: string[]}
/** `state`: going (from Enter to its answer), in the box of `page`, or back: not sent, and waiting for its bot to be opened.
 *  `apart`: that box is the picture viewer's. `since`: the newest stored row at Enter. `at`: when Enter was pressed.
 *  With Message: `key`, `parts` (what Barkpark called its files) and `went` (when it first may have gone).
 *  `tries`: how many it has had, in every tab; `trying`: the last of them is not known to be over. */
type Item = {id: string; name: string; ref?: string}
export type Out = Message & {botId: string; text: string; items: Item[]; since: number; at: number; page: string; state: 'going' | 'box' | 'back'; apart?: boolean; session?: string; line?: string; tries?: number; trying?: true}
/** `whole`: it is still the same message, so the same id may stand for it. */
export type Left = {out: Out; held: Held; line: string; whole: boolean}
export type Lines = {maybe: string; beside: (line: string) => string}

const PREFIX = 'barkbot.out.'
const keyOf = (o: Pick<Out, 'botId' | 'id'>) => `${PREFIX}${o.botId}.${o.id}`
/** `words`, `files`: whether this browser's storage has them, so the draft may let them go. `told`: how many of its tries
 *  this page's person has been shown the outcome of. `blind`: they were told that this page cannot see other tabs'. `stood`: since when it stands in a box here. */
type Mine = {out: Out; held: Held; words: boolean; files: boolean; told?: number; blind?: true; stood?: number; moving?: Promise<void>}
const here = new Map<string, Mine>()
const told = new Set<() => void>()
const tell = () => told.forEach((f) => f())
export const listen = (f: () => void) => (told.add(f), () => void told.delete(f))

export const EMPTY: Held = {id: '', text: '', pictures: [], files: []}
export const newId = () => crypto.randomUUID()
const itemsOf = (h: Pick<Held, 'pictures' | 'files'>) => [...h.pictures, ...h.files].map((x) => ({id: x.id ?? x.name, name: x.name, ...('ref' in x && x.ref ? {ref: x.ref} : {})}))
// One the conversation holds is the same by that, however often it is asked about.
const sameItems = (a: Item[], b: Item[]) => a.length === b.length && a.every((x, i) => (x.ref ?? x.id) === (b[i].ref ?? b[i].id))
/** The pictures that are only in another conversation than this one: they cannot go here. */
export const elsewhere = (pictures: Picture[], session: string | null) => pictures.filter((p) => p.ref && p.of && p.of !== session)
export const mayHaveGone = (line?: string | null) => !!line?.includes('may have been sent')

// This page, for as long as it is open: another tab's messages are its own while its lock is held.
let page: string | null = null
const thisPage = (): string => {
  if (page) return page
  page = newId()
  // Held until the page goes; a browser without locks (or a page not on a safe address) goes by age below.
  void navigator.locks?.request(`barkbot.page.${page}`, () => new Promise(() => {})).catch(() => {})
  return page
}
const OLD_MS = 60_000
// Barkpark remembers a key for 24 h: until an hour before that, sending the message again is safe.
const KEY_MS = 23 * 3600 * 1000
const tooOld = (o: Out) => o.went !== undefined && Date.now() - o.went >= KEY_MS
async function pagesOpen(): Promise<(o: Out) => boolean> {
  try {
    const held = (await navigator.locks.query()).held ?? []
    const names = new Set(held.map((l) => l.name))
    return (o) => o.page === page || names.has(`barkbot.page.${o.page}`)
  } catch {
    return (o) => o.page === page || Date.now() - o.at < OLD_MS
  }
}
/** One at a time in all tabs of this browser. */
export async function alone<T>(name: string, f: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks
  return locks ? ((await locks.request(`barkbot.${name}`, f)) as T) : f()
}

function write(o: Out): boolean {
  try {
    window.localStorage.setItem(keyOf(o), JSON.stringify(o))
    return true
  } catch {
    return false
  }
}
function erase(o: Out) {
  try {
    window.localStorage.removeItem(keyOf(o))
  } catch {}
  if (o.items.length) void forgetOut(o.id)
}
const parse = (json: string | null): Out | null => {
  try {
    const o = JSON.parse(json ?? 'null') as Partial<Out> | null
    return o && typeof o.id === 'string' && typeof o.key === 'string' && typeof o.botId === 'string' && typeof o.text === 'string' && Array.isArray(o.items) && typeof o.at === 'number' ? (o as Out) : null
  } catch {
    return null
  }
}
function stored(botId = ''): Out[] {
  try {
    return Object.keys(window.localStorage).filter((k) => k.startsWith(PREFIX + (botId && `${botId}.`))).flatMap((k) => parse(window.localStorage.getItem(k)) ?? []).sort((a, b) => a.at - b.at)
  } catch {
    return []
  }
}
const storedOne = (o: Pick<Out, 'botId' | 'id'>): Out | null => {
  try {
    return parse(window.localStorage.getItem(keyOf(o)))
  } catch {
    return null
  }
}

const aged = new Set<string>() // said to be too old to send again: sent after that, it is a new message
const known = new Set<string>() // the box said of these that they may have gone, with no more known
export const toldOf = (id: string) => void known.add(id)
const keptHere = new Set<string>() // read from what the browser keeps for all tabs, not written on this page
export const wasKept = (id: string) => void keptHere.add(id)
let last = 0 // messages stand in the order they were sent, also two within one millisecond
export const next = () => (last = Math.max(Date.now(), last + 1))
/** `apart`: from the picture viewer, so what it is about is taken from no box. */
function add(out: Out, held: Held, apart: boolean): Mine {
  const mine: Mine = {out, held, words: write(out), files: !out.items.length}
  here.set(out.id, mine)
  if (!mine.files) mine.moving = (apart ? keepOut(out.id, held.pictures, held.files) : moveOut(out.botId, out.id, held.pictures, held.files)).then((ok) => void ((mine.files = ok), (mine.moving = undefined)))
  return mine
}
/** A message leaves a box: kept before anything is sent, in the same moment the box is emptied. The one that came back
 *  to that box goes on as it was, under its key and with the files Barkpark has. 'taken': it went already, from another tab.
 *  'old': it may have gone so long ago that sending it again would no longer be safe: the person is to look first. */
export function enter(botId: string, held: Held, since: number, apart = false): Out | 'taken' | 'old' {
  if (taken(held.id)) return 'taken'
  const mine = here.get(held.id), stored = storedOne({botId, id: held.id})
  // What this page knows is newer than what it last had room to store; another tab's further tries are newer still.
  const was = mine && (!stored || stored.page === mine.out.page || (stored.tries ?? 0) < (mine.out.tries ?? 0)) ? mine.out : stored
  const items = itemsOf(held)
  const same = !!was && was.text === held.text && sameItems(was.items, items)
  if (was && same && tooOld(was)) {
    drop(was)
    aged.add(held.id)
    return 'old'
  }
  // It has been sent, and what came of it is not here: another tab's, or there was no room for it. The same message still,
  // its outcome unknown.
  const seen = !was && !aged.has(held.id) ? notedAt(held.id) : undefined
  const id = same || seen !== undefined || !(was || noted(held.id)) ? held.id : newId()
  const out: Out = {...(same ? was : {id, key: id, since, ...(seen !== undefined && {went: seen, look: true, tries: 1})}), botId, text: held.text, items, at: next(), page: thisPage(), state: 'going', line: undefined, apart: undefined}
  Object.assign(add(out, {...held, id}, apart), same ? {told: mine?.told, blind: mine?.blind} : seen !== undefined && known.has(id) ? {told: 1} : {})
  tell()
  return out
}
/** Keeps what the send has learned of it: its key, its files' ids, that it may have gone. */
export const save = (o: Out) => {
  const mine = here.get(o.id)
  if (mine) mine.words = write(o)
}
/** What another tab's tries of the same message have come to: those after this page's count, or also the last of that (`last`). */
function catchUp(o: Out, last = false) {
  const now = storedOne(o), more = (now?.tries ?? 0) - (o.tries ?? 0)
  if (now && now.page !== o.page && (last ? more >= 0 : more > 0)) Object.assign(o, {key: now.key, parts: now.parts, went: now.went, look: now.look, session: now.session, tries: now.tries, trying: now.trying})
}
/** What is noted of a message's tries for every tab: the send key and the outcome, no words and no names. `to`: a hash of the
 *  conversation. `files`: it went with some, whose stored ids are only in the tab that sent them. */
type Tries = Pick<Out, 'key' | 'went' | 'look' | 'tries' | 'trying'> & {to?: string; files?: true; ok?: true}
const triesOf = ({key, parts, went, look, session, tries, trying}: Out): Tries => ({key, went, look, tries, trying, to: session && hashOf(session), files: parts?.refs.length ? true : undefined})
const STUCK_MS = 2000 // a store that does not answer holds no message longer
const within = <T,>(p: Promise<T>, or: T): Promise<T> => Promise.race([p, new Promise<T>((r) => setTimeout(() => r(or), STUCK_MS))])
/** Whether there is a sign that another open tab has this message: it was read from what all tabs share, or another has
 *  written of it or was heard to press Enter for it; and another is open, by its lock, or, in a browser without locks, by the
 *  same word of it. A message written here just goes, and so does all where nothing can be known of other tabs. */
async function elsewhereToo(o: Out): Promise<boolean> {
  const now = storedOne(o), told = heard.has(o.id) || (!!now && now.page !== o.page)
  if (!told && !keptHere.has(o.id)) return false
  try {
    return ((await navigator.locks.query()).held ?? []).some((l) => l.name?.startsWith('barkbot.page.') && l.name !== `barkbot.page.${page}`)
  } catch {
    return told
  }
}
/** Its turn to go to `session`, after any other tab with the same message: null if that one went. All that is known of its
 *  tries is read and written in here, one tab at a time, in the store the tabs share (waiting-kept.ts readTry). A try this
 *  page's person has not been told of, whose outcome is unknown and whose send key may not apply here: this one does not go,
 *  and the words come back with `look`. The same, once, with `blind`: that store does not answer, and there is a sign that another tab has it. */
export const turn = (o: Out, session: string, f: () => Promise<string | null>, look: string, blind: string): Promise<string | null> =>
  alone(`message.${o.id}`, async () => {
    if (taken(o.id)) return null
    const mine = here.get(o.id)
    const kept = await within(readTry<Tries>(o.id), undefined)
    if (kept?.ok) return null
    catchUp(o, true)
    let elsewhere = !!o.session && o.session !== session
    // What this page saw the end of it knows better than a note that was slow to be kept.
    const more = (kept?.tries ?? 0) - (o.tries ?? 0)
    if (kept && (more > 0 || (more === 0 && (mine?.told ?? 0) < (o.tries ?? 0)))) {
      if (kept.key !== o.key) o.parts = undefined
      elsewhere = !!kept.to && kept.to !== hashOf(session)
      if (kept.files && !o.parts) elsewhere = true // the same files under the same key: not known here
      Object.assign(o, {key: kept.key, went: kept.went ?? (more === 0 && kept.trying ? o.went : undefined), look: kept.look || (kept.tries === o.tries && o.look) || undefined, tries: kept.tries, trying: kept.trying})
    }
    if ((o.tries ?? 0) > (mine?.told ?? 0) && (o.trying || (o.went !== undefined && (o.look || elsewhere)))) {
      if (mine) mine.told = o.tries
      Object.assign(o, {look: true, trying: undefined})
      save(o)
      return look
    }
    // A key holds in one conversation only: in another it is as good as new.
    if (elsewhere) Object.assign(o, {key: newId(), parts: undefined, went: undefined, look: o.look || o.went !== undefined || undefined})
    const was = {session: o.session, tries: o.tries, trying: o.trying}
    Object.assign(o, {session, tries: (o.tries ?? 0) + 1, trying: true})
    const noted = kept !== undefined && (await within(keepTry(o.id, triesOf(o)), false))
    if (!noted && mine && !mine.blind && (await elsewhereToo(o))) {
      mine.blind = true
      mine.told = o.tries // the note may still be kept late: it is this one's own, and the person knows
      Object.assign(o, was)
      save(o)
      return blind
    }
    save(o)
    const why = await f()
    o.trying = undefined
    if (noted) await within(keepTry(o.id, {...triesOf(o), ...(why === null && {ok: true})}), false)
    if (mine) mine.told = o.tries
    if (why !== null) save(o)
    return why
  })

const put = (o: Out, state: 'box' | 'back', line: string, apart?: boolean) => {
  catchUp(o)
  Object.assign(o, {state, line, apart, page: thisPage()})
  const mine = here.get(o.id)
  if (mine) mine.words = write(o)
  if (mine && state === 'box') mine.stood = Date.now()
  tell()
}
/** Why a message did not go this time, and that an earlier try of it may have (`earlier`), if so. */
export const doubted = (o: Out, why: string | null, earlier: string) => (why && (o.went !== undefined || o.look) && !mayHaveGone(why) ? `${why} ${earlier}` : why)
/** Not sent: it is in a box of this page again (`apart`: the picture viewer's), with this line. */
export const box = (o: Out, line: string, apart = false) => put(o, 'box', line, apart || undefined)
/** Not sent, and its box is gone: it waits for its bot to be opened. */
export const back = (o: Out, line: string) => put(o, 'back', line)
/** It was taken, or it is nobody's any more. */
export function drop(o: Out) {
  here.delete(o.id)
  erase(o)
  tell()
}
/** The picture viewer closed with `left` in its box. Its messages that were not sent are one for the bot's own box: the one
 *  that stands there untouched, or all that stands there now, once, with each picture it was about; else there is none. Its line: what is told of any of them (a
 *  reason of Barkpark's own stands in the conversation's line, not in that box), doubt first. */
export function viewerLeft(botId: string, left: Draft | null, picture: Picture, beside: (line: string) => string): Mine | null {
  const all = [...here.values()].filter(({out}) => out.botId === botId && out.apart && out.state === 'box')
  if (!all.length) return null
  let now = all.find((m) => m.out.id === left?.id) ?? null
  if (!now && left?.text) {
    const before = all.length > 1 ? all.flatMap((m) => m.held.pictures) : []
    const held: Held = {id: left.id, text: left.text, pictures: [...before, picture].filter((p, i, ps) => ps.findIndex((x) => (x.ref ?? x.id) === (p.ref ?? p.id)) === i), files: []}
    const lines = [left.line, ...all.map((m) => m.out.line)].filter((l) => !!l) as string[]
    now = add({id: held.id, key: held.id, since: 0, botId, text: held.text, items: itemsOf(held), at: next(), page: thisPage(), state: 'box', apart: true, line: beside(lines.find(mayHaveGone) ?? lines[0] ?? '')}, held, true)
  }
  for (const m of all) if (m !== now) drop(m.out)
  return now
}
/** The bot's box holds `id` now. A message this page had in it and that is no longer it is only the draft's, once that is kept.
 *  `these`: the only ones `kept` can have. */
export function changed(botId: string, id: string, kept: Promise<boolean>, these?: Out[]) {
  const gone = [...here.values()].filter(({out: o}) => o.botId === botId && o.state === 'box' && !o.apart && o.id !== id && (!these || these.includes(o))).map(({out}) => out)
  if (gone.length) void kept.then(async (ok) => {
    if (!ok) return
    const open = await pagesOpen()
    for (const o of gone) {
      if (here.get(o.id)?.out === o && o.state === 'box') here.delete(o.id)
      const now = storedOne(o)
      // In the box of another open tab it is that tab's still.
      if (now?.state === 'box' && (now.page === thisPage() || !open(now))) erase(now)
    }
  })
}
/** Another tab has this one now: it is not this page's to show. */
export const letGo = (id: string) => { if (here.get(id) && here.get(id)!.out.state !== 'going') here.delete(id) }
export const isMine = (o: Out) => o.page === page
const heard = new Map<string, number>() // the last Enter of each message in another tab, by its time
/** The id of a message that just left a box in another tab, from the browser's word of it (a storage event), or null. Only
 *  an Enter after this page's own, and after the words stood here, and once: what a try is written with later, up to its end, takes nothing out of a box. */
export const goingIn = (e: Pick<StorageEvent, 'key' | 'newValue'>): string | null => {
  const o = e.key?.startsWith(PREFIX) ? parse(e.newValue) : null
  const mine = o && here.get(o.id)
  if (o?.state !== 'going' || o.page === page || o.at <= Math.max(mine?.out.at ?? 0, heard.get(o.id) ?? 0) || o.at < (mine?.stood ?? 0)) return null
  heard.set(o.id, o.at)
  return o.id
}

/** Messages of this bot this page is sending whose words or files the browser's storage does not have (it is full, or not
 *  done yet): the draft keeps them till it has. */
export const unkept = (botId: string) => [...here.values()].filter(({out, words, files}) => out.botId === botId && out.state !== 'box' && !(words && files))
export const moved = (botId: string): Promise<unknown> => Promise.all([...here.values()].filter(({out}) => out.botId === botId).map((m) => m.moving))
/** How many messages of this bot, sent before `mark`, have no answer yet. */
export const going = (botId: string, mark: number) => [...here.values()].filter(({out}) => out.botId === botId && out.state === 'going' && out.at <= mark).length
export const mark = () => last
/** How many messages of this bot wait for it to be opened. */
export const cameBack = (botId: string) => [...here.values()].filter(({out}) => out.botId === botId && out.state === 'back').length
export const find = (id: string): Mine | undefined => here.get(id)

const CLOSED = 'This message was not sent: the page was closed before it went. Send it again.'
/** What to say of pictures and files that did not come back with their words: the page went before they were kept. */
export const missing = (names: string[]) => (names.length ? ` Not kept, so add again: ${names.join(', ')}.` : '')

/** This bot's messages that are not sent and in no open box, oldest first. `inBox`: the message the box starts with. One on
 *  its way, or in the box of another open tab, is not among them, unless it is the draft the tabs share (`draft`). */
export async function left(botId: string, session: string | null, lines: Lines, draft: string, inBox = ''): Promise<Left[]> {
  thisPage() // other tabs know that this one is open
  const open = await pagesOpen()
  const kept = stored(botId)
  const only = [...here.values()].filter((m) => m.out.botId === botId && m.out.state === 'back' && !m.words).map((m) => m.out)
  const mine = [...kept, ...only].filter((o) => {
    if (o.id === inBox) return false
    if (taken(o.id)) return erase(o), false
    if (here.get(o.id)?.out.state === 'going') return false
    if (o.state === 'going' || (o.state === 'box' && o.id !== draft)) return !open(o)
    return true
  })
  const waiting = mine.some((o) => o.items.length) ? await readWaiting(botId) : null
  return Promise.all(mine.map(async (out) => {
    const w = here.get(out.id)?.held ?? (out.items.length ? await readOut(out.id) : null)
    // The page may have gone before they were moved from the box's own.
    const of = <T extends {id?: string}>(a: T[] = [], b: T[] = []) => out.items.flatMap(({id}) => [...a, ...b].find((x) => x.id === id) ?? [])
    const pictures = of(w?.pictures, waiting?.pictures), away = elsewhere(pictures, session)
    const held: Held = {id: out.id, text: out.text, pictures: pictures.filter((p) => !away.includes(p)), files: of(w?.files, waiting?.files)}
    const has = itemsOf(held)
    const lost = missing(out.items.filter((i) => !has.some((x) => x.id === i.id)).map((i) => i.name))
    // Without them, in another conversation (or none: the next one is new), or a day later, its key does not hold for it.
    const whole = !lost && !tooOld(out) && !(out.session && out.session !== session && out.went !== undefined)
    // Its page went before it heard: no later try of it is said to be safe either.
    if (out.state === 'going' && out.went !== undefined) out.look = true
    const line = out.line ?? (out.went === undefined ? CLOSED : lines.maybe)
    // A box in another open tab keeps what is its own.
    if (out.state !== 'box' || !open(out)) Object.assign(out, {page: thisPage()})
    const mine: Mine = here.get(out.id) ?? {out, held, words: true, files: true}
    here.set(out.id, mine)
    mine.told = out.tries // its line says what they came to
    return {out: mine.out, held, whole, line: (whole ? line : lines.beside(line)) + lost}
  }))
}

/** What a bot's box holds once its messages come back to it beside its draft: they stand first, in the order they were
 *  sent. One message alone is still itself; more in one box is something new, and its line says what still holds. */
export function join(left: Left[], draft: Draft, beside: (line: string) => string): Draft & {merged: Out[]} {
  const itself = left.find((l) => l.out.id === draft.id)
  const piece = (h: Held, at?: number): Piece => ({at, text: h.text, items: itemsOf(h).map((i) => i.id)})
  const own: Draft = itself ? {...(itself.whole ? draft : {...itself.held, id: newId()}), line: itself.line, pieces: [piece(itself.held, itself.out.at)]} : draft
  const come = left.filter((l) => l !== itself && (l.held.text || l.held.pictures.length || l.held.files.length))
  if (!come.length) return {...own, merged: itself && !itself.whole ? [itself.out] : []}
  const theirs = new Set(come.flatMap((l) => l.out.items.map((i) => i.id)))
  const not = <T extends {id?: string}>(all: T[]) => all.filter((x) => !theirs.has(x.id ?? ''))
  const pictures = not(own.pictures), files = not(own.files)
  const empty = !own.text && !pictures.length && !files.length
  const single = come.length === 1 && empty
  const lines = [...come.map((l) => l.line), ...(own.line ? [own.line] : [])]
  const line = lines.find(mayHaveGone) ?? lines[0]
  const same = single && come[0].whole
  return {
    id: same ? come[0].out.id : newId(),
    text: [...come.map((l) => l.held.text), own.text].filter(Boolean).join('\n'),
    pictures: [...come.flatMap((l) => l.held.pictures), ...pictures],
    files: [...come.flatMap((l) => l.held.files), ...files],
    line: single ? come[0].line : beside(line),
    pieces: [...come.map((l) => piece(l.held, l.out.at)), ...(empty ? [] : [piece({...own, pictures, files}, itself?.out.at)])],
    merged: [...(same ? [] : come.map((l) => l.out)), ...(itself ? [itself.out] : [])],
  }
}

type Row = {role: string; text: string; seq?: number; at?: string; images?: string[]; files?: {id?: string}[]}
const SLACK_MS = 120_000 // the two clocks
const HOUR_MS = 3600 * 1000 // and wide the other way: one other message too many only keeps the words
/** Whether the stored rows of its own conversation (`session`: the one the rows are from) show that this message went: there are more of them that say just what it says,
 *  pictures and files by Barkpark's own ids, than there are other messages of this browser that could have written them. */
export function sure(o: Out, rows: Row[], session: string | null): boolean {
  const went = o.went
  if (went === undefined || !o.session || o.session !== session || !o.parts) return false
  const body = bodyOf(o.text, o.parts.refs.map((r) => (typeof r === 'string' ? r : r.id)))
  const like = rows.filter((r) => r.role === 'user' && r.seq !== undefined && r.seq > o.since && Date.parse(r.at ?? '') >= went - SLACK_MS && bodyOf(r.text, [...(r.images ?? []), ...(r.files ?? []).map((f) => f.id ?? '')]) === body)
  return like.length > others(o.id, o.session, body, went - HOUR_MS)
}

/** The bots, not open, that an earlier page of this browser left an unsent message for. */
export async function waitingFor(): Promise<string[]> {
  const all = stored()
  if (!all.length) return []
  const open = await pagesOpen()
  return [...new Set(all.filter((o) => (o.state === 'back' || !open(o)) && !taken(o.id)).map((o) => o.botId))]
}
