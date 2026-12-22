// Every message from Enter until Barkpark has said yes, by bot id, kept in this browser: its words in barkbot.out.<bot>.<id>,
// its pictures and files beside the waiting ones (waiting-kept.ts). The box is emptied by Enter, so until now a message
// whose bot's page went (another bot picked, a reload) while it was on its way was in no place at all if it then failed.
// Now it is always sent, or in its bot's box, or here. It is never sent from here: only a person's Enter sends.
//
// A record goes when its message is taken. Unsent, its words go back into its bot's box (or to that bot's kept draft, if
// another bot is open), and the record stays with the line that says why (`boxed`) for as long as the box holds just that,
// so a reload shows the words with their line. Blocked storage changes nothing for the page's own life: `here` has them.
import type {Picture, WaitingFile} from '../components/Attachments'
import {forgetOut, keepOut, readOut} from './waiting-kept'

export type Held = {text: string; pictures: Picture[]; files: WaitingFile[]}
/** `stage`: 0 waits for its conversation to open, 1 its pictures and files are being stored, 2 it is on its way itself (from
 *  here a lost answer may mean it went). `since`: the newest stored row then, so its own row is known when it comes.
 *  `unsure`: it may have gone. `over`: the box holds something else by now. `session`: the conversation it went to. */
export type Out = {id: string; botId: string; text: string; names: string[]; stage: 0 | 1 | 2; since: number; at: number; page: string; session?: string; boxed?: boolean; line?: string; unsure?: boolean; over?: boolean}
/** `theirs`: it stands in the box of another tab that is open, which keeps it. */
export type Left = {out: Out; held: Held; line: string; theirs?: boolean}

const PREFIX = 'barkbot.out.'
const keyOf = (o: Pick<Out, 'botId' | 'id'>) => `${PREFIX}${o.botId}.${o.id}`
let last = 0 // messages stand in the order they were sent, also two within one millisecond
const here = new Map<string, {out: Out; held: Held; answered?: boolean}>()

export const namesOf = (h: Pick<Held, 'pictures' | 'files'>) => [...h.pictures, ...h.files].map((x) => x.name)
const sameNames = (a: string[], b: string[]) => a.length === b.length && a.every((n, i) => n === b[i])
/** Whether a box holding `h` holds just this message. */
export const holdsOut = (o: Pick<Out, 'text' | 'names'>, h: Held) => o.text === h.text && sameNames(o.names, namesOf(h))
const mayHaveGone = (line: string) => line.includes('may have been sent')

// This page, for as long as it is open: another tab's messages are its own while its lock is held.
let page: string | null = null
const thisPage = (): string => {
  if (page) return page
  page = crypto.randomUUID()
  // Held until the page goes; a browser without locks (or a page not on a safe address) goes by age below.
  void navigator.locks?.request(`barkbot.page.${page}`, () => new Promise(() => {})).catch(() => {})
  return page
}
const OLD_MS = 60_000
// As long as useConversation.ts uses a message's key again: until then sending it again is safe.
const KEY_MS = 23 * 3600 * 1000
async function pagesOpen(): Promise<(o: Out) => boolean> {
  try {
    const held = (await navigator.locks.query()).held ?? []
    const names = new Set(held.map((l) => l.name))
    return (o) => names.has(`barkbot.page.${o.page}`)
  } catch {
    return (o) => Date.now() - o.at < OLD_MS
  }
}

function write(o: Out) {
  try {
    window.localStorage.setItem(keyOf(o), JSON.stringify(o))
  } catch {
    return // the page's own memory has it
  }
}
function erase(o: Out) {
  try {
    window.localStorage.removeItem(keyOf(o))
  } catch {}
  if (o.names.length) void forgetOut(o.id)
}
function stored(botId: string): Out[] {
  const all: Out[] = []
  try {
    for (const k of Object.keys(window.localStorage)) {
      if (!k.startsWith(`${PREFIX}${botId}.`)) continue
      const o = JSON.parse(window.localStorage.getItem(k) ?? 'null') as Partial<Out> | null
      if (o?.botId === botId && typeof o.id === 'string' && typeof o.text === 'string' && Array.isArray(o.names) && typeof o.at === 'number') all.push(o as Out)
    }
  } catch {}
  return all.sort((a, b) => a.at - b.at)
}

/** A message leaves the box: kept before anything is sent, in the same moment the box is emptied. */
export function enter(botId: string, held: Held, since: number): Out {
  last = Math.max(Date.now(), last + 1)
  const out: Out = {id: crypto.randomUUID(), botId, text: held.text, names: namesOf(held), stage: 0, since, at: last, page: thisPage()}
  here.set(out.id, {out, held})
  write(out)
  if (out.names.length) void keepOut(out.id, held.pictures, held.files)
  return out
}
/** How far it has come. */
export function reached(o: Out, stage: 1 | 2, session?: string) {
  o.stage = stage
  if (session) o.session = session
  if (here.has(o.id) && !o.over) write(o)
}
/** It is in its bot's box now, or that bot's draft, with this line. `answered`: nothing more will be heard of it. */
export function box(o: Out, line: string, answered = true) {
  Object.assign(o, {boxed: true, line, unsure: mayHaveGone(line), page: thisPage()})
  const h = here.get(o.id)
  if (o.over && answered) return void here.delete(o.id)
  if (!o.over) write(o)
  if (h) h.answered = answered
  else here.set(o.id, {out: o, held: {text: o.text, pictures: [], files: []}, answered})
}
/** It was taken, or it is nobody's any more. */
export function drop(o: Out) {
  here.delete(o.id)
  erase(o)
}
/** The box of `botId` changed: a message it held alone and holds no longer is only the box's draft from here. */
export function changed(botId: string, held: Held) {
  for (const {out: o, answered} of [...here.values()]) {
    if (o.botId !== botId || !o.boxed || o.over || holdsOut(o, held)) continue
    o.over = true
    erase(o)
    if (answered) here.delete(o.id)
  }
}
/** Messages of this bot sent on this page before its page went, with no answer yet and in no box. */
export const onTheWay = (botId: string): {out: Out; held: Held}[] => [...here.values()].filter(({out}) => out.botId === botId && !out.boxed)
/** Messages in this bot's box that may have gone: their own stored row says so when it comes. */
export const unsure = (botId: string): Out[] => [...here.values()].filter(({out}) => out.botId === botId && out.boxed && out.unsure && !out.over).map(({out}) => out)

const CLOSED = 'This message was not sent: the page was closed before it went. Send it again.'
/** What to say of pictures and files that did not come back with their words: the page went before they were kept. */
const missing = (names: string[]) => (names.length ? ` Not kept, so add again: ${names.join(', ')}.` : '')

/** What an earlier page of this browser left for this bot, oldest first: messages whose page is gone, and those that were in
 *  the box. `maybe`: the line for one that was on its way; `old` of a line, once the message's key is too old to use again. */
export async function left(botId: string, maybe: string, old: (line: string) => string): Promise<Left[]> {
  const all = stored(botId).filter((o) => !here.has(o.id))
  if (!all.length) return []
  const open = await pagesOpen()
  const mine = all.filter((o) => o.boxed || !open(o)) // on its way in another tab: that tab hears its answer
  return Promise.all(mine.map(async (out) => {
    const w = out.names.length ? await readOut(out.id) : null
    const held = {text: out.text, pictures: w?.pictures ?? [], files: w?.files ?? []}
    const line = out.line ?? (out.stage === 2 ? maybe : CLOSED)
    const lost = missing(out.names.filter((n) => !namesOf(held).includes(n)))
    // Without them it is no longer the same message, so its key does not hold for it.
    return {out, held, ...(open(out) && {theirs: true}), line: (lost || Date.now() - out.at >= KEY_MS ? old(line) : line) + lost}
  }))
}

/** What a box holds once messages come back to it beside what it holds: they stand first, in the order they were sent. One
 *  the box holds already is not put there twice. `line`: the message's own while the box is just that message; else, by
 *  `beside`, what still holds for a box with more in it. `only`: that one message. What stands in another tab's box is not
 *  put in this one, but its line holds for the same words here. */
export function rejoin(back: {out?: Out; held: Held; line: string; theirs?: boolean}[], box: Held & {line?: string}, beside: (line: string) => string): {held: Held; line?: string; only?: Out; joined: boolean} {
  const has = (h: Held) => !!(h.text || h.pictures.length || h.files.length)
  const inBox = (h: Held) => has(box) && (!h.text || `\n${box.text}\n`.includes(`\n${h.text}\n`)) && namesOf(h).every((n) => namesOf(box).includes(n))
  const just = back.find((b) => holdsOut({text: b.held.text, names: namesOf(b.held)}, box))
  const come = back.filter((b) => !b.theirs && has(b.held) && !inBox(b.held))
  if (!come.length) return {held: box, line: just?.line ?? box.line, only: just?.theirs ? undefined : just?.out, joined: false}
  const alone = come.length === 1 && !has(box)
  const held: Held = {
    text: [...come.map((b) => b.held.text), box.text].filter(Boolean).join('\n'),
    pictures: [...come.flatMap((b) => b.held.pictures), ...box.pictures],
    files: [...come.flatMap((b) => b.held.files), ...box.files],
  }
  const line = come.find((b) => mayHaveGone(b.line))?.line ?? come[0].line
  return {held, line: alone ? line : beside(line), only: alone ? come[0].out : undefined, joined: true}
}

/** A message that just left a box in another tab, from the browser's word of it (a storage event), or null. A draft is the
 *  same in every tab of a bot: once one tab sends it, it is that tab's until it is known, and stands unsent in no other. */
export function sentElsewhere(e: Pick<StorageEvent, 'key' | 'oldValue' | 'newValue'>): Out | null {
  if (!e.key?.startsWith(PREFIX) || e.oldValue !== null || !e.newValue) return null
  try {
    const o = JSON.parse(e.newValue) as Out
    return !o.boxed && typeof o.text === 'string' && Array.isArray(o.names) && !here.has(o.id) ? o : null
  } catch {
    return null
  }
}

const plain = (t: string) => t.replace(/\s+/g, ' ').trim()
/** Whether `row`, a stored row of the conversation, is this message: written after it left, the same words, as many
 *  pictures and files. The time is a second look, for a conversation whose older rows were not all drawn yet when it left. */
export const isRow = (o: Out, row: {role: string; text: string; seq?: number; at?: string; images?: unknown[]; files?: unknown[]}) =>
  row.role === 'user' && row.seq !== undefined && row.seq > o.since && plain(row.text) === plain(o.text) && (row.images?.length ?? 0) + (row.files?.length ?? 0) === o.names.length && !(Date.parse(row.at ?? '') < o.at - 120_000)
