// What stands in this page's box of each bot, in a place of its own: barkbot.own.<bot>.<page>. No other tab writes there, and
// words, id and line are one write, so what a person has written in one tab stays whatever another writes. It is there for as long
// as the box holds something. A page that is gone leaves its rows: they come into the box the next time their bot is opened
// (draft-kept.ts load). The draft all tabs share (drafts.ts) is what a tab with nothing of its own begins with.
import {place} from './account'
import {beforeMark} from './drafts'
import {hashOf, LET, lighten, PART, putIn, taken} from './sent-notes'

/** What a draft began from: a draft or message read from what the browser keeps, by its id, and its words as length and hash. */
export type Base = {id: string; n: number; h: string; to?: number}
// A box from its first letter till it is sent or emptied, by an id of its own (`thread`): a Base with no words (`h` is empty). It goes with the draft
// wherever its other bases go, so what is sent tells which box it was written in, and a tab that only showed a draft of that box knows
// that a later one went (outbox.ts sentToo). A box goes on in one page only, and `n` is that page's: copied as it is by a BarkBot from before,
// into a row of another page, it says nothing. `to`: written on from there in another tab: it holds that box's drafts up to that time, not what came later.
const ofPage = (page: string) => -parseInt(page.slice(0, 4), 16) // below 0: no words are so many
export const thread = (id: string, page: string): Base => ({id: id.slice(0, 8), n: ofPage(page), h: ''})
export const goesOn = (b: Base, page: string) => !b.h && b.to === undefined && b.n === ofPage(page)
/** Without its boxes: joined of several, or not known to be of one, it is a box of its own from there, so no tab that shows a draft of theirs is told of it. */
export const wordsOf = (all: Base[]) => all.filter((b) => b.h)
/** What this began from, for a box that is filled with it: its own box goes on in `next`, if its page is known to be gone. Else that may write on there, and this is of it only up to here. */
export const passed = (o: {at: number; page: string; bases?: Base[]}, next?: string) =>
  (o.bases ?? []).flatMap((b): Base[] => (b.h || b.to !== undefined ? [b] : !goesOn(b, o.page) ? [] : [next ? thread(b.id, next) : {id: b.id, n: 0, h: '', to: o.at}]))
/** With no room for all of it, its words come before what other tabs are told: it, and then the same without its boxes. */
export const lessIfFull = <T extends {bases?: Base[]}>(o: T): T[] => {
  const words = wordsOf(o.bases ?? [])
  return words.length === (o.bases?.length ?? 0) ? [o] : [o, {...o, bases: words.length ? words : undefined}]
}
export type By = [message: string, files: string[]]
/** `over`: the messages that came back to that box and stand in this, by their ids. `at`: when a person last wrote in it: opened, loaded again
 *  or joined with another it is as old as it was. `cuts`: of one joined of several and not changed since, when each was written and its length.
 *  `doubt`: `line` is of its page's messages on their way, whose files stand in it till the store has moved them (draft-kept.ts write), and what else stands in it may have gone too.
 *  `with`: which message each of those files is with, by its id (also in the row of a tab that shows them): once that is taken they went, and so did the doubt.
 *  `sent`: those of them that its own page sent: its person put none of those files beside what is written there since.
 *  `beat`: when its page kept it, and `left`: its page said that it goes, both only in a browser without locks (outbox.ts). `older`: a later version of it was sent, or emptied, in another tab. */
export type Own = {botId: string; page: string; id: string; text: string; items: {id: string; name: string}[]; line?: string; doubt?: true; with?: By[]; sent?: string[]; at: number; cuts?: [at: number, n: number][]; beat?: number; left?: true; bases?: Base[]; over?: string[]; older?: How}
const PREFIX = `barkbot${place}.own.`
const keyOf = (o: Pick<Own, 'botId' | 'page'>) => `${PREFIX}${o.botId}.${o.page}`
// What another tab says of a row, beside it and never in it: a tab may write a letter more in the same moment, and that stays. It is of
// the draft with that id only, and any change gives a draft a new one. `gone`: it is just what was sent or emptied there.
type How = 'sent' | 'emptied'
const OLD = `barkbot${place}.old.`
const oldKey = (botId: string, of: string) => `${OLD}${botId}.${of}`
/** `sent`: just this was sent there, not emptied. */
type Said = {id?: string; how?: How | 'gone'; sent?: boolean}
function noteOf(botId: string, of: string, id: string): Said | undefined {
  try {
    const n = JSON.parse(window.localStorage.getItem(oldKey(botId, of)) ?? 'null') as Said | null
    return n?.id === id ? n : undefined
  } catch {
    return undefined
  }
}
/** `of`: the page whose row it is, or a message's id (outbox.ts). */
export const saidOf = (botId: string, of: string, id: string) => noteOf(botId, of, id)?.how
/** What was sent from another tab of the draft with this id: a later version of it, or just it. */
export function sentOf(botId: string, of: string, id: string): 'later' | 'it' | undefined {
  const n = noteOf(botId, of, id)
  return n?.how === 'sent' ? 'later' : n?.sent ? 'it' : undefined
}
function sayOf(botId: string, of: string, id: string, how: How | 'gone', sent = false) {
  const was = saidOf(botId, of, id)
  if (was === 'gone' || was === how || (was === 'sent' && how === 'emptied')) return true
  try {
    putIn(oldKey(botId, of), JSON.stringify({id, how, ...(sent && {sent})}))
    return true
  } catch {
    if (sent || how === 'sent') unsaid++
    return false // no room: it stays, in doubt
  }
}
// What there was no room to tell other tabs of a message that was taken (outbox.ts drop), by its id. A copy of its words may have had the last room while it was on its way, and goes
// only after: it is told once there is room, or those words stand in the other tab as unsent, to be sent twice.
const owed = new Map<string, () => boolean>()
let unsaid = 0
/** Whether there was room for all that this says of what was sent. */
export const saidAll = (f: () => void) => { const was = unsaid; f(); return unsaid === was }
/** `say` answers whether all of it is told. If not, it is asked again after each write of a box (draft-kept.ts), words first. */
export const tellSent = (id: string, say: () => boolean) => void (say() ? owed.delete(id) : owed.set(id, say))
export function tellOwed() {
  for (const [id, say] of owed) if (say()) owed.delete(id)
}
export function unsay(botId: string, of: string) {
  try {
    window.localStorage.removeItem(oldKey(botId, of))
  } catch {}
}
// A file that left a box or went with a message, till the store of files has let go of it too (waiting-kept.ts): that takes a while, and a tab closed
// before it leaves the file there. One note a file, so two tabs never write over each other's. A list that names the file always counts for more.
const unnoted = new Set<string>() // those there was no room to note: this page knows it for as long as it is open
export function letNote(botId: string, id: string) {
  try {
    putIn(`${LET}${botId}.${id}`, '1')
  } catch {
    unnoted.add(`${botId}.${id}`) // it may come back in the next page
  }
}
/** It stands in a box again, or the store has let go of it. */
export function unlet(botId: string, ids: Iterable<string>) {
  const all = [...ids]
  for (const id of all) unnoted.delete(`${botId}.${id}`)
  try {
    for (const id of all) if (window.localStorage.getItem(`${LET}${botId}.${id}`) !== null) window.localStorage.removeItem(`${LET}${botId}.${id}`)
  } catch {}
}
export function letIn(botId: string): string[] {
  const own = [...unnoted].filter((k) => k.startsWith(`${botId}.`)).map((k) => k.slice(botId.length + 1))
  try {
    return [...own, ...Object.keys(window.localStorage).filter((k) => k.startsWith(`${LET}${botId}.`)).map((k) => k.slice(LET.length + botId.length + 1))]
  } catch {
    return own
  }
}
// A file that was let go of somewhere and is found all the same, as its tab had no room to list it (draft-kept.ts `stored`): its line is said for as long as it stands in a box, so it
// is marked by itself and not in a draft's line. In the store as well, under the name of those notes: they give way to words together (sent-notes.ts lighten), and no list of a bot's notes has it.
const CAME = `${LET}*`, came = new Map<string, Set<string>>()
let inBox: (botId: string) => What | undefined = () => undefined
/** `f`: what stands in a bot's box here, kept or not. */
export const boxes = (f: typeof inBox) => void (inBox = f)
/** Whether any file of this bot is marked here. */
export const anyCame = (botId: string) => !!came.get(botId)?.size
/** Whether a file that came back so stands in this bot's box now. */
export const cameHere = (botId: string) => anyCame(botId) && !!inBox(botId)?.items.some((i) => came.get(botId)!.has(i.id))
/** These came back so. With no room for it this page knows it, and says it with a later write (`sayCame`). */
export function markCame(botId: string, ids: string[]) {
  if (ids.length) came.set(botId, new Set([...(came.get(botId) ?? []), ...ids])), sayCame(botId, ids)
}
/** Those of these that are marked, also one that was taken out and put back (Undo), are so in the store too. */
export function sayCame(botId: string, ids: string[]) {
  if (anyCame(botId)) try {
    for (const id of ids) if (came.get(botId)!.has(id) && window.localStorage.getItem(`${CAME}${botId}.${id}`) === null) putIn(`${CAME}${botId}.${id}`, '1')
  } catch {}
}
/** The store has let go of these: a next page is told nothing of them. This one may put one back. */
export function noCame(botId: string, ids: string[]) {
  if (anyCame(botId)) try {
    for (const id of ids) window.localStorage.removeItem(`${CAME}${botId}.${id}`)
  } catch {}
}
/** Those the store marks are known here from now. Answers which. */
export function readCame(botId: string): string[] {
  try {
    const its = Object.keys(window.localStorage).filter((k) => k.startsWith(`${CAME}${botId}.`)).map((k) => k.slice(CAME.length + botId.length + 1))
    if (its.length) came.set(botId, new Set([...(came.get(botId) ?? []), ...its]))
    return its
  } catch {
    return []
  }
}
const parse = (k: string): Own | null => {
  try {
    const o = JSON.parse(window.localStorage.getItem(k) ?? 'null') as Own | null
    return o && typeof o.id === 'string' && typeof o.text === 'string' && Array.isArray(o.items) && typeof o.at === 'number' && keyOf(o) === k ? o : null
  } catch {
    return null
  }
}
/** This page's own row. */
export const rowOf = (botId: string, page: string) => parse(keyOf({botId, page}))

export function rows(botId?: string): Own[] {
  try {
    return Object.keys(window.localStorage).filter((k) => k.startsWith(PREFIX + (botId === undefined ? '' : `${botId}.`))).flatMap((k): Own[] => {
      const o = parse(k), older = o ? (saidOf(o.botId, o.page, o.id) ?? o.older) : undefined
      return !o || older === 'gone' || (botId !== undefined && o.botId !== botId) ? [] : [older ? {...o, older} : o]
    }).sort((a, b) => a.at - b.at)
  } catch {
    return []
  }
}
/** Its files, but those that were with a message that was taken: they went, and it lets go of them as its tab hears of that. */
export const stillIn = (o: Own) => ({items: o.items.filter((i) => !o.with?.some(([m, files]) => files.includes(i.id) && taken(m)))})
/** This row's words stand in another box now. `sure`: its page is known to be gone, and writes there no more. Else (a browser without locks) it may
 *  only be quiet: the row stays, unless it was an older version, which is said once. */
export const takenOver = (o: Own, sure: boolean) => (sure ? remove(o) : o.older && sayOf(o.botId, o.page, o.id, 'gone'))
/** The row of a page that is gone, without what went from it. */
export function lessWent(o: Own) {
  try {
    if (parse(keyOf(o))?.id === o.id) putIn(keyOf(o), JSON.stringify(o))
  } catch {} // it stays as it was
}
/** What is let go of, of pages that are gone, leaves the storage. */
export function tidy(botId: string, gone: (o: Own) => boolean) {
  try {
    for (const k of Object.keys(window.localStorage)) {
      if (!k.startsWith(`${PREFIX}${botId}.`)) continue
      const o = parse(k)
      if (o?.botId === botId && gone(o) && saidOf(botId, o.page, o.id) === 'gone') remove(o)
    }
  } catch {}
}
const loose = new Set<string>() // the bots whose box holds words that are in no place of the storage (draft-kept.ts says so)
const heeds = new Set<() => void>()
export const notKept = (botId: string) => loose.has(botId)
export const heed = (f: () => void) => (heeds.add(f), () => void heeds.delete(f))
export function sayKept(botId: string, kept: boolean) {
  if (kept !== loose.has(botId)) return
  if (kept) loose.delete(botId)
  else loose.add(botId)
  heeds.forEach((f) => f())
}
type What = {id: string; text: string; items: {id: string}[]}
const sameIds = (a: {id: string}[], b: {id: string}[]) => a.length === b.length && a.every((x) => b.some((y) => y.id === x.id))
/** Whether this copy is just what that was, words and files. */
export const exactly = (o: What, was: What) => o.text === was.text && sameIds(o.items, was.items)
/** The same as one hash, for what is kept with no words. */
export const justOf = (o: Omit<What, 'id'>) => hashOf(o.text + JSON.stringify(o.items.map((i) => i.id).sort()))
/** This draft was sent and taken, or its box was emptied, in `page`. Another tab's copy of it goes only if it is exactly that, and was sent: emptied, it stands in that
 *  tab still, and is answered with nothing said of it (`not`), to go if its page is gone. One that it
 *  began from, and that is something else, stays as an older version. One that its person has changed since has another id: nothing is said
 *  of it. Nor of words that were written twice, not read from the other tab. Answers the files that so are in no tab's box, and what there was
 *  no room to say, or is not known yet. */
export function settle(botId: string, page: string, was: What, bases: Base[], how: How): {files: string[]; not: Own[]} {
  const from = new Set([was.id, ...bases.map((b) => b.id)]), gone = new Set<string>(), not: Own[] = []
  for (const o of rows(botId)) {
    if (o.page === page || !(from.has(o.id) || o.bases?.some((b) => b.id === was.id))) continue
    const same = exactly(o, was)
    if (same && how === 'emptied') {
      not.push(o)
      continue
    }
    if (same) o.items.forEach((i) => gone.add(i.id))
    if ((same || from.has(o.id)) && !sayOf(botId, o.page, o.id, same ? 'gone' : how, same)) not.push(o)
  }
  if (gone.size) for (const o of rows(botId)) o.items.forEach((i) => gone.delete(i.id))
  return {files: [...gone], not}
}
type Part = {id: string; at: number; of: string[]; w: [n: number, h: string, first: string][]; f: string[]}
const FIRST = 12, DAY_MS = 24 * 3600 * 1000
/** The words of this length and hash as they stand whole in a text, a mark after them or not. `first`: the hash of their first letters, so a long text is not hashed at each word. */
function wordsIn(text: string, n: number, h: string, first?: string): string | null {
  for (let at = 0; n && at + n <= text.length; at++) {
    if ((at && !/\s/.test(text[at - 1])) || !/^[,.;:!?…)]*(\s|$)/.test(text.slice(at + n))) continue
    const its = text.slice(at, at + n)
    if ((!first || hashOf(its.slice(0, FIRST)) === first) && hashOf(its) === h) return its
  }
  return null
}
export function partsOf(botId: string): Part[] {
  try {
    const all: unknown = JSON.parse(window.localStorage.getItem(PART + botId) ?? '[]')
    return Array.isArray(all) ? (all as Part[]).filter((p) => Date.now() - p.at < DAY_MS) : []
  } catch {
    return []
  }
}
/** This was sent and taken, and some of it stands in what was written on in other tabs (`others`): all its words, a file of it, or the words both began from, if those are
 *  long enough to be no accident. Noted beside them, by what they are of: no draft is changed or let go of by it. One that has just what was sent, or that it began from, is told by `settle`. */
export function sayPart(botId: string, was: What, bases: Base[], others: (What & {bases?: Base[]})[]) {
  const from = new Set([was.id, ...bases.map((b) => b.id)]), f = was.items.map((i) => i.id), of = new Set(from), w = new Map<string, Part['w'][number]>()
  for (const o of others) {
    if (!o.bases?.some((b) => from.has(b.id))) continue
    const all = [baseOf(was.id, was.text), ...wordsOf([...bases, ...o.bases]).filter((b) => b.n >= LONG).sort((a, b) => b.n - a.n)]
    const b = all.find((b) => wordsIn(o.text, b.n, b.h) !== null && wordsIn(was.text, b.n, b.h) !== null)
    if (b) w.set(b.h, [b.n, b.h, hashOf(wordsIn(was.text, b.n, b.h)!.slice(0, FIRST))])
    if (b || o.items.some((i) => f.includes(i.id))) of.add(o.id)
  }
  if (of.size > from.size) try { // not of those it began from alone
    window.localStorage.setItem(PART + botId, JSON.stringify([...partsOf(botId).filter((p) => p.id !== was.id).slice(-7), {id: was.id, at: Date.now(), of: [...of], w: [...w.values()], f}]))
  } catch {} // no room: nothing is said
}
// Those this page has said so of. Their note is the first to go from a full browser (sent-notes.ts `putIn`), and what was sent is sent all the same.
const told = new Map<string, Part[]>()
/** The notes of this bot, and those this page knows with no note any more. */
export function partsHere(botId: string): Part[] {
  const all = partsOf(botId), its = told.get(botId)
  return its ? [...its.filter((p) => Date.now() - p.at < DAY_MS && !all.some((x) => x.id === p.id)), ...all] : all
}
/** Whether something that was sent from another tab stands in this, that was written on from there. It is asked of what stands there now: taken out, nothing is said of it. */
export function partIn(botId: string, o: What & {bases?: Base[]}) {
  const all = partsHere(botId), its = all.filter((p) => [o.id, ...(o.bases ?? []).map((b) => b.id)].some((id) => p.of.includes(id)) && (o.items.some((i) => p.f.includes(i.id)) || p.w.some(([n, h, first]) => wordsIn(o.text, n, h, first) !== null)))
  if (its.length) told.set(botId, all.filter((p) => its.includes(p) || told.get(botId)?.some((x) => x.id === p.id)).slice(-8))
  return its.length > 0
}
/** What stands in this page's box, for when the browser has no row of it. */
export const boxHere = (botId: string) => inBox(botId)
/** The same said in the row itself, of a page that writes there no more. */
export function sayIn(o: Own, was: What, how: How) {
  const now = parse(keyOf(o))
  if (now?.id !== o.id) return
  if (exactly(o, was)) return remove(o)
  try {
    putIn(keyOf(o), JSON.stringify({...now, bases: undefined, cuts: undefined, older: how}))
  } catch {}
}
/** The same of a message that came back to another tab's box (outbox.ts). */
export const older = (botId: string, id: string, how: How) => sayOf(botId, id, id, how)
/** Just this message was sent from another tab: its row is gone, and the tab that has it in its box is told. */
export const sentIt = (botId: string, id: string) => sayOf(botId, id, id, 'gone', true)
/** The pictures and files that stand in other tabs' boxes of this bot: what one tab takes out or sends stays for them. */
export const elsewhere = (botId: string, page: string) => new Set(rows(botId).filter((o) => o.page !== page).flatMap((o) => o.items.map((i) => i.id)))
export function remove(o: Pick<Own, 'botId' | 'page'>) {
  try {
    window.localStorage.removeItem(keyOf(o))
    if (window.localStorage.getItem(oldKey(o.botId, o.page)) !== null) unsay(o.botId, o.page)
  } catch {}
}
/** Answers whether the browser has it. If not, it has no older one either: the shared draft may have what this one says. */
export function keep(o: Own): boolean {
  const set = (x: Own) => {
    try {
      putIn(keyOf(x), JSON.stringify(x))
      return true
    } catch {
      return false
    }
  }
  if (lessIfFull(o).some(set)) return true
  // This page's rows of other bots give theirs up as well, and the notes.
  lighten()
  for (const x of rows()) if (x.page === o.page && x.botId !== o.botId && lessIfFull(x)[1]) set(lessIfFull(x)[1])
  const last = () => set(lessIfFull(o).at(-1)!)
  if (last() || beforeMark(last)) return true
  remove(o)
  return false
}
/** Its row, moved to stand as `to`: written there first, and where there is no room for both, taken away first if the browser still takes a write. Else it stays where it is. */
export function move(o: Own, to: Own) {
  if (keep(to)) return remove(o)
  try {
    const k = keyOf(o)
    putIn(k, window.localStorage.getItem(k)!)
  } catch {
    return
  }
  remove(o), keep(to) || keep(o)
}
/** This message is kept as one that was sent, or it went: no tab's draft is it any more. */
export function forget(botId: string, id: string, page: string) {
  for (const o of rows(botId)) if (o.id === id) o.page === page ? remove(o) : sayOf(botId, o.page, id, 'gone')
}
const LONG = 30 // letters, about half a line: shorter words that two drafts both have, as "ok" or "the meeting", may stand there by chance
export const baseOf = (id: string, text: string): Base => ({id, n: text.length, h: hashOf(text)})

/** What stands before and after the words it began from; null if those are not there whole. */
export function added(text: string, b: Base): string | null {
  for (let at = 0; b.n && at + b.n <= text.length; at++) {
    const starts = !at || /\s/.test(text[at - 1]), ends = at + b.n === text.length || /\s/.test(text[at + b.n])
    if (starts && ends && hashOf(text.slice(at, at + b.n)) === b.h) return [text.slice(0, at), text.slice(at + b.n)].map((x) => x.trim()).filter(Boolean).join('\n')
  }
  return null
}

type Version = {id: string; text: string; items: string[]; bases?: Base[]}
/** Whether some words stand in both of these: all that one of them says, or what one of them began from. */
export const inBoth = (x: Omit<Version, 'items'>, y: Omit<Version, 'items'>) =>
  [baseOf(x.id, x.text), baseOf(y.id, y.text), ...(x.bases ?? []), ...(y.bases ?? [])].some((b) => [x, y].every((o) => wordsIn(o.text, b.n, b.h) !== null))
/** Whether this later draft still holds all of the older one: its words whole, a mark after them or not, and every file. It is known to be of it by its id. With no id that says so
 *  (a tab that had no room to say what its box has was read by another) it is only the same words beside the same files: what one of two has more than the other may have been taken out there. */
export function holdsAll(y: Version, x: Version): boolean {
  if (!x.items.every((i) => y.items.includes(i))) return false
  if (!y.bases?.some((b) => b.id === x.id)) return !!x.text && x.items.length > 0 && y.text === x.text && y.items.length === x.items.length
  for (let at = y.text.indexOf(x.text); at >= 0; at = x.text ? y.text.indexOf(x.text, at + 1) : -1)
    if (!x.text || ((!at || /\s/.test(y.text[at - 1])) && /^[,.;:!?…)]*(\s|$)/.test(y.text.slice(at + x.text.length)))) return true
  return false
}
/** The messages of `all` whose words and files (`has`: those that were found) all stand in a draft that was written on from them, or in what the box has, if that is a draft of its own (`takes`).
 *  In doubt, as with a file that one of the two has not got, it is none of these. */
export function inLater<T extends Version & {l: {whole: boolean} | null; takes?: boolean; has: string[]; draft: boolean}>(all: T[]): T[] {
  const stand = new Set(once(all).map((b) => b.id))
  return all.filter((x) => !x.draft && x.l?.whole && all.some((y) => (y.draft || y.takes) && stand.has(y.id) && holdsAll(y, x) && x.items.every((i) => y.has.includes(i))))
}

/** What is to stand in one box, oldest first: words that several of them began from stand once if they are long enough to be no accident, or stand in the box as they were (its `l` is null) and this one goes on from there, by its id, and has all of it, and so does a file. A draft that a later one began
 *  from goes if all of it is in the later one. Else it stays whole, as an older version. */
export function once<T extends {id: string; text: string; items: string[]; bases?: Base[]; draft: boolean; l?: unknown}>(all: T[]): (T & {cut?: true})[] {
  const out: (T & {cut?: true})[] = []
  const stand = all.filter((x) => !(x.draft && all.some((y, i) => y !== x && holdsAll(y, x) && !(i < all.indexOf(x) && holdsAll(x, y)))))
  for (const x of stand) {
    const before = stand.slice(0, stand.indexOf(x))
    const shared = before.flatMap((y) => [...(x.bases ?? []), ...(y.bases ?? [])].filter((b) => (b.n >= LONG || (y.l === null && b.id === y.id && holdsAll(x, y) && x.text.startsWith(y.text) && /^(\s|$)/.test(x.text.slice(y.text.length)))) && added(y.text, b) !== null && added(x.text, b) !== null)).sort((a, b) => b.n - a.n)[0]
    const text = shared ? added(x.text, shared)! : x.text, items = x.items.filter((i) => !before.some((y) => y.items.includes(i)))
    if (text === x.text && items.length === x.items.length) out.push(x)
    else if (text || items.length || !x.draft) out.push({...x, text, items, cut: true})
  }
  return out
}
