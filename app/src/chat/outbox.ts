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
import {place} from './account'
import {beforeMark} from './drafts'
import {newId} from './new-id'
import {added, anyCame, baseOf, boxHere, cameHere, elsewhere as inOther, exactly, forget, justOf, lessIfFull, lessWent, letIn, letNote, older, partIn, partsHere, remove, rowOf, rows, saidAll, saidOf, sayIn, sayPart, sentIt, sentOf, settle, stillIn, tellSent, unlet, unsay, type Base, type Own} from './own-draft'
import {bodyOf, hashOf, lighten, noted, notedAt, others, putIn, taken, took, tookAll, unsettled, writtenFrom} from './sent-notes'
import {sentList} from './sent-history'
import {comesBack, knows, starts, wasThis} from './this-tab'
import {again, bare as plain, doubts, follow, forOld, fromOld, union, unsafe, went, type Try} from './tries'
import {forgetOut, keepOut, keepTry, letGoOf, moveOut, readOut, readTry, readWaiting} from './waiting-kept'

export type Held = {id: string; text: string; pictures: Picture[]; files: WaitingFile[]}
/** `at`: when a person last wrote in it. */
export type Draft = Held & {line?: string; pieces?: Piece[]; at?: number}
/** What one message or draft, sent or last written `at` (none: typed since), is of a draft made of several: its words, and its pictures and files by id.
 *  `after`: it was written later than what stands in the box it comes to. */
export type Piece = {at?: number; text: string; items: string[]; after?: true}
/** `state`: going (from Enter to its answer), in the box of `page`, or back: not sent, and waiting for its bot to be opened.
 *  `apart`: a separate box (viewer or opening bot). `since`: the newest stored row at Enter. `at`: when Enter was pressed or the draft last changed.
 *  `sends`: its tries, in every tab (tries.ts). With Message: what the try on its way goes with, and for a BarkBot from
 *  before that list (tries.ts forOld). `beat`: when its page last said that it is on its way. `doubt`: its words may have gone in
 *  a way its tries do not show (the line over the box it was sent from said so, or its key was used before): said till it is taken.
 *  `was`: its page, where that is said to be GONE. `bases`: what its draft began from. `draft`: a tab's own draft (own-draft.ts), read as one of these; never kept here. */
type Item = {id: string; name: string; ref?: string}
export type Out = Message & {botId: string; text: string; items: Item[]; since: number; at: number; page: string; state: 'going' | 'box' | 'back'; apart?: boolean; session?: string; line?: string; sends?: Try[]; beat?: number; by?: string; doubt?: true; draft?: true; bases?: Base[]; was?: string}
/** `whole`: it is still the same message, so the same id may stand for it. `from`: the page that had it. `parts`: what it was joined of.
 *  `gone`: its page is gone, and the store surely has not one of its files: with no words or files, its line is still to be said. Of a message that may have
 *  gone that is `UNSURE`: whether its file is lost or was sent cannot be told. */
export type Left = {out: Out; held: Held; line: string; whole: boolean; from: string; parts?: Piece[]; gone?: boolean}
export type Lines = {maybe: string; beside: (line: string) => string}

const PREFIX = `barkbot${place}.out.`
const keyOf = (o: Pick<Out, 'botId' | 'id'>) => `${PREFIX}${o.botId}.${o.id}`
/** `words`, `files`: whether this browser's storage has them, so the draft may let them go. `told`: which of its tries this
 *  page's person has read that they may have gone, and whether it said that again is safe. `blind`: they were told that this
 *  page cannot see other tabs'. `stood`: since when it stands in a box here. `now`: the try that is on its way from here. `sent`: it left a box of this page. */
type Mine = {sent?: true; out: Out; held: Held; words: boolean; files: boolean; told: Map<string, 'safe' | 'look'>; blind?: string; stood?: number; now?: Try; moving?: Promise<void>; stay?: Set<string>}
// Send again has no draft to restore or store. Keep just its bot/session pair and line (empty while going).
const entries = new Map<string, Mine | {id: string; line: string}>()
const here = {
  get(id: string) { const m = entries.get(id); return m && 'out' in m ? m : undefined },
  set: (id: string, m: Mine) => entries.set(id, m), delete: (id: string) => entries.delete(id),
  *values() { for (const m of entries.values()) if ('out' in m) yield m },
}
export const retryOf = (id: string) => { const r = entries.get(id); return r && 'line' in r ? r : undefined }
export const setRetry = (id: string, line?: string) => { line === undefined ? entries.delete(id) : entries.set(id, {id, line}); tell() }
const told = new Set<() => void>()
const tell = () => told.forEach((f) => f())
export const listen = (f: () => void) => (told.add(f), () => void told.delete(f))

export const EMPTY: Held = {id: '', text: '', pictures: [], files: []}
export {newId}
const itemsOf = (h: Pick<Held, 'pictures' | 'files'>) => [...h.pictures, ...h.files].map((x) => ({id: x.id ?? x.name, name: x.name, ...('ref' in x && x.ref ? {ref: x.ref} : {})}))
// One the conversation holds is the same by that, however often it is asked about.
const sameItems = (a: Item[], b: Item[]) => a.length === b.length && a.every((x, i) => (x.ref ?? x.id) === (b[i].ref ?? b[i].id))
/** The pictures that are only in another conversation than this one: they cannot go here. */
export const elsewhere = (pictures: Picture[], session: string | null) => pictures.filter((p) => p.ref && p.of && p.of !== session)
const bare = (t: string) => t.replace(/\s+/g, '') // as a box and what it was filled with are compared
export const mayHaveGone = (line?: string | null) => !!line?.includes('may have been sent')

/** What a message or a draft had: its words, and of each picture and file its id and a hash of its bytes: picked again it has another id. */
export type Had = {text: string; marks: string[]; bare?: string} // `bare`: its words stripped, once they were asked for
const marks = new WeakMap<object, string[]>()
const marksOf = (x: Picture | WaitingFile) => {
  const its = marks.get(x) ?? [('ref' in x && x.ref) || x.id, x.data && hashOf(x.data)].filter((m) => !!m) as string[]
  return marks.set(x, its), its
}
export const hadOf = (text: string, items: (Picture | WaitingFile)[]): Had => ({text, marks: items.flatMap(marksOf)})
const unsure = new Map<string, Map<string, Had>>() // by bot and message: those a box or a line of this page said may have gone
const mayBe = (o: Out, held: Held, line: string) => {
  if (mayHaveGone(line)) unsure.set(o.botId, (unsure.get(o.botId) ?? new Map<string, Had>()).set(o.id, hadOf(o.text, [...held.pictures, ...held.files])))
}
const SHORT = 8 // letters: words shorter than this stand by chance in much else, so there only just the same words count
export const holds = (now: Had, had: Had) => {
  const words = (now.bare ??= bare(now.text)), its = (had.bare ??= bare(had.text))
  return (!!its && (its.length < SHORT ? words === its : words.includes(its))) || had.marks.some((m) => now.marks.includes(m))
}
/** Whether `now` is, or holds the words, a picture or a file of, a message of this bot that may have gone to `session`, or one
 *  of `drafts`. Which may have gone the notes of what was sent say (sent-notes.ts); their words are in the list Up reads
 *  ('sent': the next page finds it too), or only this page's ('here'). */
export function lost(botId: string, session: string | null, now: Had, drafts: Had[]): 'sent' | 'here' | null {
  const open = unsettled(session).filter(([id]) => here.get(id)?.out.state !== 'going'), said = new Set(open.map(([, h]) => h))
  if (said.size && sentList(botId).some((text) => said.has(bodyOf(text, [])) && holds(now, {text, marks: []}))) return 'sent'
  return [...drafts, ...open.flatMap(([id]) => unsure.get(botId)?.get(id) ?? [])].some((had) => holds(now, had)) ? 'here' : null
}

// This page, for as long as it is open: another tab's messages are its own while its lock is held.
const LOCK = 'barkbot.page.'
let page: string | null = null
let unlocked = false // this browser has no locks, or refuses them
export const thisPage = (): string => {
  if (page) return page
  page = newId()
  hold(page)
  starts(page)
  return page
}
/** The lock of a page. Held until this page goes; a browser without locks, or that refuses them, goes by age below. */
function hold(of: string) {
  const no = () => {
    if (!unlocked) window.addEventListener?.('pagehide', leaving), window.addEventListener?.('pageshow', (e) => e.persisted && ownLeft(undefined))
    unlocked = true
  }
  try {
    navigator.locks.request(LOCK + of, () => new Promise(() => {})).catch(no)
  } catch {
    no()
  }
}
export const noLocks = () => unlocked
const DAY_MS = 24 * 3600 * 1000
/** Of a page that is not open as far as is known (pagesOpen): whether it surely writes no more. */
export const surelyGone = (o: OfPage) => !unlocked || !!o.left || o.page === GONE || Date.now() - (o.beat ?? o.at) > DAY_MS
const OLD_MS = 60_000, BEAT_MS = 20_000
// Without locks: a page says so when it goes, and now and then while a message of it is on its way (an upload can take minutes).
type OfPage = Pick<Out, 'page' | 'at' | 'beat' | 'was'> & Pick<Own, 'left'>
const lately = (o: OfPage) => o.page !== GONE && !o.left && Math.abs(Date.now() - (o.beat ?? o.at)) < OLD_MS
const GONE = 'gone'
/** Whether another tab may have taken this row of this page by now, as it was quiet, also if this page has not heard of it: what is written then goes to a row of its own.
 *  Some seconds before another tab takes it (`lately`), as that may read it a moment late. */
export const mayBeTaken = (o: OfPage) => unlocked && Math.abs(Date.now() - (o.beat ?? o.at)) > OLD_MS - 10_000
// With no room for the closing mark, use the space of the heartbeat. Unlike keep, lessWent leaves the original row if both writes fail.
function ownLeft(left: true | undefined) {
  for (const o of rows()) if (o.page === page) {
    lessWent({...o, left})
    if (left && o.beat !== undefined && !rowOf(o.botId, o.page)?.left) lessWent({...o, left, beat: undefined})
  }
}
// Written on in the viewer's box, or emptied there: its row is gone for good, and is not written again as the page goes.
const over = new Set<string>()
export const wroteOn = (o: Out) => { over.add(o.id); erase(o) }
const leaving = () => { ownLeft(true); for (const {out} of here.values()) if (out.page === page && !(over.has(out.id) && !storedOne(out))) write({...out, page: GONE, was: page}) || write({...out, page: GONE}) }
export async function pagesOpen(): Promise<(o: OfPage) => boolean> {
  thisPage() // asked for first, so a refusal is known here
  try {
    const held = (await navigator.locks.query()).held ?? []
    const names = new Set(held.map((l) => l.name))
    return (o) => o.page === page || (!wasThis(o.page) && (names.has(LOCK + o.page) || (unlocked && lately(o))))
  } catch {
    return (o) => o.page === page || (!wasThis(o.page) && lately(o))
  }
}
// The drafts of other tabs that were emptied in this one: they come here no more till their tab is known to be gone. Not once one was sent from there and no answer is known: then
// it is a message that may have gone, and if its tab says nothing more of it, this one does.
const leftAlone = new Set<string>()
const onItsWay = (o: object) => 'state' in o && o.state === 'going'
/** The same, of what is to come into a box: another tab that is loaded again as this one is counts as open, till it is back or was closed (this-tab.ts). */
export async function pagesKept(): Promise<(o: OfPage) => boolean> {
  const open = await pagesOpen(), me = thisPage(), all = () => [...rows(), ...stored()]
  // What an earlier page of this tab left for a bot that is not opened yet is this tab's while it is open: no other takes it.
  for (const p of knows(me, open, !unlocked, () => [...new Set(all().filter((o) => !open(o)).map((o) => ('was' in o && o.was) || o.page))])) if (all().some((o) => o.page === p)) hold(p)
  return (o) => {
    const its = o.was ?? o.page
    return open(o) || ('id' in o && leftAlone.has(`${o.page}.${o.id}`) && !onItsWay(o) && !surelyGone(o)) || (!wasThis(its) && its !== GONE && comesBack(its))
  }
}
/** Whether the page that has this is known to be gone: by its lock, or its own word where there are none, never by age. */
export async function isGone(o: OfPage): Promise<boolean> {
  if (o.page !== thisPage() && (o.left || o.page === GONE || wasThis(o.page))) return true
  try {
    return o.page !== thisPage() && !((await navigator.locks.query()).held ?? []).some((l) => l.name === LOCK + o.page) && !unlocked
  } catch {
    return false
  }
}
/** The lock of a page of another tab. */
const ofOther = ({name}: {name?: string}) => { const of = name?.startsWith(LOCK) ? name.slice(LOCK.length) : page; return of !== page && !wasThis(of!) }
/** Whether this is known to be the only page open. */
export async function onlyPage(): Promise<boolean> {
  try {
    thisPage()
    return !((await navigator.locks.query()).held ?? []).some(ofOther) && !unlocked
  } catch {
    return false
  }
}
/** One at a time in all tabs of this browser (`locked`). A browser without locks, or that refuses them, runs it all the
 *  same; once in any case, and what came of it is answered also when the lock is lost on the way. */
export async function alone<T>(name: string, f: (locked: boolean) => Promise<T>): Promise<T> {
  let running: Promise<T> | undefined
  const run = (locked: boolean) => (running ??= f(locked))
  try {
    await navigator.locks.request(`barkbot.${name}`, () => run(true))
  } catch {} // f's own failure is in `running`
  return run(false)
}

function write(o: Out): boolean {
  o.sends = known(o)
  const all = lessIfFull(o), set = (x: Out) => {
    try {
      putIn(keyOf(o), JSON.stringify(forOld(x)))
      return true
    } catch {
      return false
    }
  }
  const last = () => set(all.at(-1)!)
  return all.some(set) || (lighten() && last()) || beforeMark(last)
}
/** Its row goes from the storage; this page has the message still, if it had it. */
function erase(o: Out) {
  try {
    window.localStorage.removeItem(keyOf(o))
  } catch {}
  if (saidOf(o.botId, o.id, o.id)) unsay(o.botId, o.id)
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
export const storedOne = (o: Pick<Out, 'botId' | 'id'>): Out | null => {
  try {
    return parse(window.localStorage.getItem(keyOf(o)))
  } catch {
    return null
  }
}

const toldAll = new Map<string, number>() // the box said of these, and when, that they may have gone, with no more known
export const toldOf = (id: string, till = Date.now()) => void toldAll.set(id, till)
const sendsOf = (o: Out | null) => (o ? fromOld(o, hashOf) : [])
/** All that is known here of a message's tries (tries.ts union), with what the store the tabs share has of them (`note`). One
 *  that was sent, and of which nothing more is known (a full store, another tab), has a try that may have gone. */
function known(o: Pick<Out, 'botId' | 'id' | 'sends'>, note?: Try[]): Try[] {
  const all = union(here.get(o.id)?.out.sends, o.sends, sendsOf(storedOne(o)), note)
  const at = notedAt(o.id)
  // The note of a try known here, which was noted as it went.
  const its = (t: Try) => t.at <= at! && at! <= t.at + STUCK_MS
  return at === undefined || doubts(all).length || went(all) || all.some(its) ? all : union(all, [{id: SENT, key: o.id, to: '', at, how: 'look', files: true}])
}
const SENT = 'sent'
/** Whether a message of this bot with just these words may have gone, as far as the browser's storage says. */
export const inDoubt = (botId: string, text: string) => !!bare(text) && stored(botId).some((o) => bare(o.text) === bare(text) && doubts(known(o)).length > 0)
/** What this page's person has read of a try: that it may have gone, or also that again is safe. */
const toldTo = (o: Out, t: Try) => here.get(o.id)?.told.get(t.id) ?? (t.at <= (toldAll.get(o.id) ?? 0) ? 'look' : undefined)
/** The box says `line` of it, so its person has read that of the tries known here. */
function says({out, told}: Mine, line: string) {
  if (mayHaveGone(line)) for (const t of doubts(out.sends ?? [])) told.set(t.id, saysSafe(line) ? 'safe' : 'look')
}
const saysSafe = (line: string) => line.includes('again is safe')
const keptHere = new Set<string>() // read from what the browser keeps for all tabs, not written on this page
export const wasKept = (id: string) => void keptHere.add(id)
let last = 0 // messages stand in the order they were sent, also two within one millisecond
export const next = () => (last = Math.max(Date.now(), last + 1))
/** `apart`: nothing is taken from the bot's main box. */
function add(out: Out, held: Held, apart: boolean): Mine {
  const mine: Mine = {sent: true, out, held, words: false, files: !out.items.length, told: here.get(out.id)?.told ?? new Map(), blind: here.get(out.id)?.blind}
  here.set(out.id, mine)
  // Its own tab's draft of it says the same, and may have the last room there is.
  mine.words = write(out) || (rowOf(out.botId, out.page)?.id === out.id && (remove(out), write(out)))
  if (mine.words) forget(out.botId, out.id, out.page)
  if (!mine.files) mine.moving = (apart ? keepOut(out.id, held.pictures, held.files) : move(mine)).then((ok) => void ((mine.files = ok), (mine.moving = undefined)))
  return mine
}
async function move(mine: Mine) {
  const {out, held} = mine, stay = (mine.stay = inOther(out.botId, out.page)), ok = await moveOut(out.botId, out.id, held.pictures, held.files, stay)
  if (ok) unlet(out.botId, out.items.map((i) => i.id).filter((id) => !stay.has(id)))
  return ok
}
/** These files left this page's box, or went: noted before the store has let go of them. Not one that stands in another tab's box or in a message that did not go:
 *  one that a row has only with a message that was taken (own-draft.ts `with`) went, also while its tab has not heard of it yet. `told`: these pages let go of theirs as they hear that it went. */
export function letGoing(botId: string, ids: string[], page = thisPage(), told: string[] = []) {
  if (!ids.length) return
  const stay = new Set([...rows(botId).filter((o) => o.page !== page && !told.includes(o.page)).map(stillIn), ...stored(botId).filter((o) => !(o.state === 'box' && isMine(o) && !o.apart)), ...unkept(botId).map((m) => m.out)].flatMap((o) => o.items.map((i) => i.id)))
  for (const id of ids) if (!stay.has(id)) letNote(botId, id)
}
/** A message leaves a box: kept before anything is sent, in the same moment the box is emptied. The one that came back
 *  to that box goes on as it was, with all that is known of its tries. 'taken': it went already, from another tab.
 *  `line`: what the box said of these words: one emptied and written anew says nothing of those before (Composer.tsx). */
export function enter(botId: string, held: Held, since: number, apart = false, line?: string): Out | 'taken' {
  if (taken(held.id)) return 'taken'
  const mine = here.get(held.id), was = mine?.out ?? storedOne({botId, id: held.id})
  if (mine?.blind && was?.line === mine.blind) toldOf(held.id) // that line was of all another tab has done, till its person looked
  const items = itemsOf(held)
  const same = !!was && was.text === held.text && sameItems(was.items, items)
  // Another message under its id: no trace of that one is this one's.
  const id = same || !was ? held.id : newId()
  const sends = same || !was ? known({botId, id, sends: was?.sends}) : []
  const out: Out = {...(same ? was : {id, key: id, since}), sends, botId, text: held.text, items, at: next(), page: thisPage(), state: 'going', line: undefined, apart: undefined, beat: undefined}
  // A try known here says it better, and may be found out by its key. One that another tab has settled since the line was
  // written is said once too often: in doubt, it is said.
  if (mayHaveGone(line) && !doubts(sends).length) out.doubt = true
  if (!apart) out.bases = [...(bases.get(botId) ?? []), ...(out.bases ?? [])].filter((b, i, all) => b.id !== id && all.findIndex((x) => x.id === b.id) === i)
  if (!out.bases?.length) delete out.bases
  add(out, {...held, id}, apart)
  tell()
  return out
}
/** Keeps what the send has learned of the try on its way: its key, its files' ids, how it went. */
export const save = (o: Out) => {
  const mine = here.get(o.id)
  if (mine?.now) learn(o, mine.now)
  if (mine) mine.words = write(o)
}
function learn(o: Out, t: Try) {
  if (o.parts) Object.assign(t, {parts: o.parts, files: o.parts.refs.length ? true : undefined})
  if (o.how) t.how = o.how
  // Its key was used for another request, and it went on under this one: sent again under the old one, no earlier try is found out.
  const old = o.how !== 'no' && t.key !== o.key && t.key
  if (old) (o.doubt = true), (o.sends = (o.sends ?? []).map((x) => (x.how === 'safe' && x.key === old && x.to === t.to ? {...x, how: 'look'} : x)))
  if (o.how === 'no') t.next = o.key
  else t.key = o.key
  o.sends = union([t], o.sends)
  // Refused under its key: Barkpark would have said that it went, had an earlier try under that key.
  if (t.next && t.next !== t.key) o.sends = o.sends.map((x) => (x.how === 'safe' && x.key === t.key && x.to === t.to ? {...x, how: 'no', next: t.next} : x))
}
const STUCK_MS = 2000 // a store that does not answer holds no message longer
const within = <T,>(p: Promise<T>, or: T, ms = STUCK_MS): Promise<T> => Promise.race([p, new Promise<T>((r) => setTimeout(() => r(or), ms))])
/** Whether there is a sign that another open tab has this message: it was read from what all tabs share, or another has
 *  written of it or was heard to press Enter for it; and another is open, by its lock, or, in a browser without locks, by the
 *  same word of it. A message written here just goes, and so does all where nothing can be known of other tabs. */
async function elsewhereToo(o: Out, wrote: boolean): Promise<boolean> {
  const told = wrote || heard.has(o.id)
  if (!told && !keptHere.has(o.id)) return false
  try {
    return ((await navigator.locks.query()).held ?? []).some(ofOther)
  } catch {
    return told
  }
}
const theirs = (o: Out) => (storedOne(o)?.page ?? o.page) !== o.page // another tab wrote of it last
export type Doubt = {other: string; earlier: string; blind: string}
/** Its turn to go to `session`, after any other tab with the same message: null if that one went. It goes when each try that
 *  may have gone is one its person has read that of (`says`), or one that sent again runs once (tries.ts again). Else the
 *  words come back with a line: `other` for another tab's try, `earlier` for one from here. `f` sends, and asks the function it
 *  is given in the moment before: the try is then noted for all tabs, in the store they share (waiting-kept.ts). Where that
 *  cannot be done and there is a sign that another tab has it, it does not go this once (`blind`). */
export const turn = (o: Out, session: string, f: (go: () => Promise<string | null>) => Promise<string | null>, line: Doubt): Promise<string | null> =>
  alone(`message.${o.id}`, async () => {
    const [note, only] = await Promise.all([within(readTry(o.id), undefined), within(onlyPage(), false, 100)])
    // For a tab that only shows an older version of it. With no other tab open there is none.
    if (!only) writtenFrom(o.id, (o.bases ?? []).filter((b) => !b.h), justOf(o))
    const mine = here.get(o.id), to = hashOf(session), wrote = theirs(o)
    o.sends = known(o, note?.sends)
    if (went(o.sends) || taken(o.id)) return null
    const holds = () => {
      const untold = unsafe(o.sends!, to).filter((t) => toldTo(o, t) !== 'look')
      return !untold.length ? null : untold.some((t) => !mine?.told.has(t.id)) ? line.other : line.earlier
    }
    const not = holds()
    if (not) return not
    const {key, parts} = follow(o.sends, to, o.key, newId), open = doubts(o.sends)
    Object.assign(o, {session, key, parts, how: undefined, went: open[0]?.at, look: unsafe(o.sends, to).length ? true : undefined})
    save(o)
    const beat = unlocked ? setInterval(() => (o.beat = Date.now(), save(o)), BEAT_MS) : undefined
    let noted = false
    const keep = () => within(keepTry(o.id, {sends: plain(o.sends ?? [])}), false)
    try {
      const why = await f(async () => {
        // What has been heard since, while files were stored: an earlier BarkBot in another tab notes nothing where it is read above.
        o.sends = known(o)
        const now = holds(), same = again(o.sends, to)
        if (now || (same && same.key !== o.key)) return now ?? line.other
        const t: Try = {id: newId(), key: o.key, to, at: Date.now(), how: 'out'}
        const all = union(o.sends, [t])
        learn(o, t)
        noted = note !== undefined && (await keep())
        if (!noted && mine && !mine.blind && ![...mine.told.values()].includes('look') && (await elsewhereToo(o, wrote))) {
          mine.blind = line.blind
          o.sends = union(all.filter((x) => x.id !== t.id), [{...t, how: 'no'}]) // the note may still be kept late
          return line.blind
        }
        if (mine) mine.now = t
        save(o)
        return null
      })
      if (mine?.now && why === null) o.how = 'ok'
      save(o)
      if (noted) await keep()
      return why
    } finally {
      clearInterval(beat)
    }
  })

const put = (o: Out, state: 'box' | 'back', line: string, apart?: boolean) => {
  const mine = here.get(o.id)
  if (mine) mayBe(o, mine.held, line), says(mine, line) // before what other tabs have done since is known here too
  Object.assign(o, {state, line, apart, page: thisPage(), was: undefined, beat: undefined})
  if (mine) mine.words = write(o)
  if (mine && state === 'box') mine.stood = Date.now()
  tell()
}
/** Whether a try of it may have gone. */
export const doubtful = (o: Out) => !!o.doubt || doubts(o.sends ?? []).length > 0
/** Why a message did not go this time, and that an earlier try of it may have (`earlier`), if so; also when why is said elsewhere ('').
 *  Its own key finds out nothing of a `doubt`, so beside one no line says that again is safe. */
export const doubted = (o: Out, why: string | null, earlier: string, beside: Lines['beside']) => (why === null || !doubtful(o) ? why : mayHaveGone(why) ? (o.doubt ? beside(why) : why) : asOne([why, earlier])!)
/** Not sent: it is in a box of this page again (`apart`: the picture viewer's), with this line. */
export const box = (o: Out, line: string, apart = false) => put(o, 'box', line, apart || undefined)
/** Not sent, and its box is gone: it waits for its bot to be opened. */
export const back = (o: Out, line: string) => put(o, 'back', line)
/** Whether the browser has the word that this was taken, by which other tabs let go of it. If not, it is written once more. */
function tookSaid(id: string): boolean {
  const said = () => !!window.localStorage.getItem(`barkbot${place}.went.${id}`)?.includes('"ok":1')
  try {
    return said() || (took(id), said())
  } catch {
    return true // a blocked storage: no other tab reads it either
  }
}
/** It was taken, or it is nobody's any more. */
export function drop(o: Out) {
  const from = o.page, its = here.get(o.id), moved = its?.files && ((id: string) => !its.stay?.has(id)) // what stood in another tab's box then was left there
  here.delete(o.id)
  erase(o)
  forget(o.botId, o.id, thisPage())
  const files = o.items.map((i) => i.id).filter((id) => !moved || !moved(id))
  let late = false
  if (taken(o.id) || went(o.sends ?? [])) tellSent(o.id, () => {
    const just = rows(o.botId).filter((x) => x.page !== page && exactly(x, o)), known = tookSaid(o.id)
    const all = saidAll(() => copies(o.botId, o, o.bases ?? [], 'sent')) && known
    // Late, a tab with no row may have written on beside a file of it, with no room to say so: only one that stands there still just as it was sent is let go of.
    letGoing(o.botId, late ? files.filter((id) => just.some((x) => x.items.some((i) => i.id === id))) : files, from, known ? just.filter((x) => x.id === o.id).map((x) => x.page) : [])
    late = true
    return all
  })
  // A last save can fit after all. Then the sender no longer sees this message in unkept and won't call again.
  if (its?.out === o && o.state === 'going' && its.words && its.files) displaced.get(o.botId)?.()
  tell()
}
/** What a draft in this page's box began from. */
export const bases = new Map<string, Base[]>()
/** Another open tab's draft, shown in this page's box too, by bot: its own once it is changed (draft-kept.ts). `at`: when it was written, `in`: the
 *  boxes it was written in, `from`: the drafts it began from, `just`: its words and files. `how`: what of it was sent since; the notes that say so go after a day. */
export const seen = new Map<string, {id: string; at: number; in: string[]; from: string[]; just: string; how?: 'later' | 'it'}>()
/** What was sent from another tab of the draft that is only shown here: just it, or a later version, written on in the box it stood in or from it (own-draft.ts thread). */
function sentSeen(botId: string, id: string) {
  const s = seen.get(botId)
  if (s?.id !== id) return
  for (const y of s.how === 'it' ? [] : tookAll()) {
    if (y.at < s.at) continue // it was sent before this was written
    const later = y.of.some(([box, to = Infinity]) => s.in.includes(box) && to >= s.at)
    if (y.just === s.just && (later || s.from.includes(y.id))) s.how = 'it'
    else if (later) s.how ??= 'later'
  }
  return s.how
}
/** Whether this left a box of this page as a message, and did not come back to one. */
export const sentHere = (id: string) => (!!here.get(id)?.sent && here.get(id)!.out.state === 'going') || taken(id)
/** This was sent and taken, or its box was emptied: what other tabs have of it (own-draft.ts settle), in a box or as a message that came back to one.
 *  Answers the drafts that are just what was emptied: each is its tab's still, unless that is gone. */
export function copies(botId: string, was: Pick<Out, 'id' | 'text' | 'items'>, from: Base[], how: 'sent' | 'emptied'): Own[] {
  const {files, not} = settle(botId, thisPage(), was, from, how), same = how === 'emptied' ? not.filter((o) => exactly(o, was)) : []
  for (const o of not) void isGone(o).then((gone) => {
    if (!gone) return void (same.includes(o) && leftAlone.add(`${o.page}.${o.id}`))
    sayIn(o, was, how)
    // Its files stayed for it as this box let go of them. Not one that stands anywhere again, also here.
    const ids = same.includes(o) ? o.items.map((i) => i.id) : []
    letGoing(botId, ids, '')
    const its = ids.length ? letIn(botId).filter((id) => ids.includes(id)) : []
    if (its.length) void letGoOf(botId, its).then((ok) => ok && unlet(botId, its))
  })
  if (files.length && how === 'sent') void letGoOf(botId, files).then((ok) => ok && unlet(botId, files)) // of what is emptied the box itself lets go
  const its = (o: Out) => (exactly(o, was) ? erase(o) : older(botId, o.id, how))
  for (const o of from.length ? stored(botId) : []) if (o.state === 'box' && o.page !== page && !o.apart && from.some((b) => b.id === o.id)) {
    // One that was not sent stays in the box of an open tab, though it is taken out of this one.
    if (how === 'sent') its(o), exactly(o, was) && sentIt(botId, o.id)
    else void isGone(o).then((gone) => gone && storedOne(o)?.page === o.page && its(o))
  }
  // One that waits for its bot to be opened stays, whatever was sent, and is told.
  if (how === 'sent') for (const o of from.length ? stored(botId) : []) if (o.state === 'back' && o.page !== page && from.some((b) => b.id === o.id)) exactly(o, was) ? sentIt(botId, o.id) : older(botId, o.id, how)
  // Or it began from what was sent, and is just that again (settle asks the same): it stays, and is told.
  if (how === 'sent') for (const o of stored(botId)) if (o.state !== 'going' && o.page !== page && !o.apart && o.bases?.some((b) => b.id === was.id) && exactly(o, was)) sentIt(botId, o.id)
  // Or it was written on from the same, and has some of it.
  if (how === 'sent') sayPart(botId, was, from, [...rows(botId), ...stored(botId).filter((o) => !o.apart && !taken(o.id))].filter((o) => o.page !== page))
  return same
}

/** A picked bot can already have a draft, even on this page. Keep the waiting words apart until the box
 *  hands them on. If the page goes first, `left` and `join` read them beside that draft, in writing order.
 *  Start in 'box': no Enter, no 'going' notice to other tabs, and no reason to say a send failed. */
export function openingDraft(botId: string) {
  let mine: Mine | undefined
  return (text: string) => {
    if (mine) {
      const {out} = mine, row = storedOne(out)
      // Another tab can have taken it while this page was quiet without locks, or in the back/forward cache.
      const live = here.get(out.id) === mine
      const ours = live && (row ? (row.was ?? row.page) === out.page : !mine.words)
      if (ours && text && (text === out.text || !mayBeTaken(out))) {
        if (text !== out.text) out.at = next()
        mine.held.text = out.text = text
        if (!row || row.text !== text || row.page !== out.page) save(out)
        return
      }
      if (live) letGo(out.id)
      if (ours) erase(out)
      if (text === out.text) return // already taken elsewhere: only a new edit starts another draft
      mine = undefined
    }
    if (!text) return
    const id = newId()
    mine = add({id, key: id, botId, text, items: [], since: 0, at: next(), page: thisPage(), state: 'box', apart: true, line: ''}, {...EMPTY, id, text}, true)
  }
}

/** The picture viewer closed with `left` in its box: words that stand there go to the bot's own box, sent or not. Its messages that were not sent are one for that box: the one
 *  that stands there untouched, or all that stands there now, once, with each picture it was about; else there is none. Its line: what is told of any whose words stand there (a
 *  reason of Barkpark's own stands in the conversation's line, not in that box), doubt first. What stands in
 *  that box is what goes on, never one that was corrected or taken out there; with the id of one and other words it is a new one. */
export function viewerLeft(botId: string, left: Draft | null, picture: Picture, beside: (line: string) => string): Mine | null {
  const all = [...here.values()].filter(({out}) => out.botId === botId && out.apart && out.state === 'box')
  let now = all.find((m) => m.out.id === left?.id) ?? null
  if (now && left && bare(left.text) !== bare(now.out.text)) (left = {...left, id: newId()}), (now = null)
  if (!now && left?.text) {
    const before = all.length > 1 ? all.flatMap((m) => m.held.pictures) : []
    const held: Held = {id: left.id, text: left.text, pictures: [...before, picture].filter((p, i, ps) => ps.findIndex((x) => (x.ref ?? x.id) === (p.ref ?? p.id)) === i), files: []}
    const stands = bare(left.text), lines = [left.line, ...all.filter((m) => stands.includes(bare(m.out.text))).map((m) => m.out.line)].filter((l) => !!l) as string[]
    now = add({id: held.id, key: held.id, since: 0, botId, text: held.text, items: itemsOf(held), at: next(), page: thisPage(), state: 'box', apart: true, line: beside(lines.find(mayHaveGone) ?? lines[0] ?? '')}, held, true)
  }
  for (const m of all) if (m !== now) drop(m.out)
  return now
}
/** Whether all words and files of this message stand in what the browser keeps of this page's box. */
const standsHere = (o: Out) => {
  const own = rowOf(o.botId, thisPage())
  return !!own && (!o.text || added(own.text, baseOf(o.id, o.text)) !== null) && o.items.every(({id}) => own.items.some((i) => i.id === id))
}
/** The bot's box holds `id` now. A message this page had in it and that is no longer it is only the draft's, once that is kept.
 *  `these`: the only ones `kept` can have. */
export function changed(botId: string, id: string, kept: Promise<boolean>, these?: Out[]) {
  const gone = [...here.values()].filter(({out: o}) => o.botId === botId && o.state === 'box' && !o.apart && o.id !== id && (!these || these.includes(o))).map(({out}) => out)
  // Taken out of the box, or in its draft, words alone wait for nothing: closed now, they do not come back.
  const own = !gone.length || !id || rowOf(botId, thisPage())?.id === id
  const words = gone.filter((o) => own && (!id || !o.items.length) && storedOne(o)?.page === page)
  for (const o of words) here.delete(o.id), erase(o)
  if (gone.length > words.length) void kept.then(async (ok) => {
    if (!ok) return
    const open = await pagesOpen()
    for (const o of gone.filter((x) => !words.includes(x))) {
      if (here.get(o.id)?.out === o && o.state === 'box') here.delete(o.id)
      const now = storedOne(o)
      if (!now) unsay(o.botId, o.id)
      // In another tab's box it is that tab's still. It goes only if that writes no more, and all of it stands in this one.
      // Its row may still say that it is on its way: a full store did not take the later word.
      if (now && ((now.was ?? now.page) === thisPage() || (now.state === 'box' && !open(now) && surelyGone(now) && standsHere(now)))) erase(now)
    }
  })
  if (partsHere(botId).length || anyCame(botId)) tell() // the line of the open box is drawn by what it holds now (partHere)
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
  // Kept from here on: what this page writes of the message may take that word's place in the storage.
  if (o && mine) mine.out.sends = union(mine.out.sends, sendsOf(o))
  if (o?.state !== 'going' || o.page === page || o.at <= Math.max(mine?.out.at ?? 0, heard.get(o.id) ?? 0) || o.at < (mine?.stood ?? 0)) return null
  heard.set(o.id, o.at)
  return o.id
}

/** Messages of this bot this page is sending whose words or files the browser's storage does not have (it is full, or not
 *  done yet): the draft keeps them till it has. */
export const unkept = (botId: string) => [...here.values()].filter(({out, words, files}) => out.botId === botId && out.state !== 'box' && !(words && files))
export const moved = (botId: string): Promise<unknown> => Promise.all([...here.values()].filter(({out}) => out.botId === botId).map((m) => m.moving))
/** How many messages of this bot, sent before `mark`, have no answer yet. */
export const going = (botId: string, mark: number) => [...here.values()].filter(({out, sent}) => sent && out.botId === botId && out.state === 'going' && out.at <= mark).length
export const mark = () => last
/** How many messages of this bot wait for it to be opened. */
export const cameBack = (botId: string) => [...here.values()].filter(({out}) => out.botId === botId && out.state === 'back').length
export const find = (id: string): Mine | undefined => here.get(id)
/** Whether what stands in the box is just this message, and the browser has it as that. */
export const isKept = (d: Draft) => { const m = here.get(d.id); return !!m && m.out.state === 'box' && isMine(m.out) && !m.out.apart && m.words && m.out.text === d.text && m.out.line === d.line && sameItems(m.out.items, itemsOf(d)) }
/** The messages that came back to this bot's box here. */
export const inBox = (botId: string) => [...here.values()].filter(({out}) => out.botId === botId && out.state === 'box' && !out.apart).map(({out}) => out)

/** The messages of this bot as the browser keeps them. */
export const messages = (botId: string) => stored(botId)
export const OTHER_TABS = 'Some of this was written in another tab.'
export const LATER = 'A later version of this was sent. Look in the conversation before sending it.'
const SENT_TOO = 'This was sent from another tab. Look in the conversation before sending it again.'
/** Said of a file that is in the store with no list that names it, and was let go of in some box, or went from it: which tab it stood in last is not known, so it stays. It is
 *  never kept with a draft, but said as the box is drawn, while such a file stands there (own-draft.ts `cameHere`). */
export const TOOK_OUT = 'A file you took out or sent may have come back.'
const PART_SENT = 'Some of this was sent already. Look in the conversation before sending it.'
const NOT_KEPT = 'Not kept, so add again: ', THERE = 'Left in its own conversation: '
// A file sent with no words, that may have gone and is not here. It is said of the file, by name, and not with `MAY`: it stands over what is written next, and that is no message that may have gone.
const UNSURE = 'May have been sent, so look in the conversation before you add again: '
const LISTS = [THERE, UNSURE, NOT_KEPT] // each with names after it, in the order they stand in a line
const MAY = 'may have been sent.', LOOK = 'ook in the conversation before sending it again.', SAFE = /may have been sent, but [^.]*again is safe[^.]*\./
// One order for all that a line says: what became of these words, and why; what was not kept; what other tabs did; and last, once, to look in the
// conversation. `its`: the line with only the first two, and no word of looking. That it is to be sent again is not said beside that it is to be looked for.
const its = (line: string) => [LATER, SENT_TOO, OTHER_TABS].reduce((l, x) => l.replaceAll(x, ''), line).replaceAll(`: l${LOOK}`, '.').replaceAll(`L${LOOK}`, '').replace(/ {2,}/g, ' ').trim()
/** All that a line of the app may ask its person to do with words that did not go, and what is left of that beside «look in the conversation», where they may go
 *  twice. A line with an advice that is not here is found by its test (line-order.test.mjs). */
export const ADVICE: [advice: string, left: string][] = [
  ['Send it again.', ''],
  ['Send it again when you are back.', ''],
  ['Send it again when the computer is reachable.', ''],
  ['Wait a minute, then send it again.', ''],
  ['Check that its chat host is set up and up to date, then send it again.', 'Check that its chat host is set up and up to date.'],
  ['Press Enter again when it has.', ''],
  ['Enroll one, then send it again.', 'Enroll one.'],
  ['Listen again or reload the page, then send it again.', 'Listen again or reload the page.'],
  ['A bot in its own folder needs a newer chat host: update barkpark-chat-host, then send again.', 'A bot in its own folder needs a newer chat host: update barkpark-chat-host.'],
  ['Update its chat host, or send the words alone.', 'Update its chat host.'],
  ['Reload to try again.', 'Reload the page.'],
  // The quiet line's, while something holds a message and after (routes/index.tsx `held`, Composer.tsx).
  ['Send this after.', ''],
  ['You can send this now.', ''],
]
const noAgain = (line: string) => ADVICE.reduce((l, [advice, left]) => l.replaceAll(` ${advice}`, left && ` ${left}`), line)
/** Whether a line says to look in the conversation before the words are sent. */
export const looks = (line?: string | null) => !!line?.includes('ook in the conversation before sending it')
/** What any other line on the page says while the one over the box does (`looks`): its reason, and nothing that asks for them to be sent.
 *  An earlier try of them may have gone, so it says of this one only that it was not sent, never of the message. */
export const unasked = (line: string) => noAgain(` ${line}`).trim().replace(/^This message was not sent(?=:| \()/, 'This time it was not sent')
/** One after the other, also a reason of Barkpark's that has no full stop. */
const run = (all: (string | false | undefined)[]) => all.filter((x) => !!x).map((x, i, {length}) => (i < length - 1 && !/[.!?…]$/.test(x as string) ? `${x}.` : x)).join(' ')
function inOrder(line: string, others: boolean, last?: string): string {
  const all = last ? line.replace(SAFE, MAY) : line, look = last ?? (all.includes(MAY) ? `L${LOOK}` : ''), own = look ? noAgain(all) : all
  if (!last && !others && own.endsWith(MAY)) return `${own.slice(0, -1)}: l${LOOK}`
  return run([own, others && OTHER_TABS, look])
}
/** A line without what is said of other tabs' words: that is so till its person writes. */
export const asWritten = (line: string) => inOrder(its(line), false)
/** That is said after it, and once: of `lines` it is taken, the rest is `line`. */
export const withTabs = (line: string | undefined, lines: (string | undefined)[], others = false) => inOrder(its(line ?? ''), others || lines.some((l) => l?.includes(OTHER_TABS)), lines.some((l) => l?.includes(LATER)) ? LATER : undefined) || undefined
/** The lines of all that stands in one box, as one: each reason why something did not go, one that something may have gone, and all that was not kept. */
export function asOne(lines: (string | false | null | undefined)[]): string | undefined {
  const all = lines.filter((l) => !!l) as string[], parts = all.map((l) => {
    // At the first of each only: a file may be called so too.
    return LISTS.reduceRight(([why, ...names], what) => { const at = why.indexOf(what); return at < 0 ? [why, '', ...names] : [why.slice(0, at), why.slice(at + what.length), ...names] }, [its(l)]).map((x) => x.trim())
  })
  const once = (some: (string | undefined)[]) => [...new Set(some)].filter((x) => !!x) as string[]
  const doubt = parts.map(([why]) => why).filter(mayHaveGone), may = doubt.find((x) => x.includes(MAY)) ?? doubt[0], whys = once(parts.map(([why]) => (may ? noAgain(why) : why))).filter((x) => !mayHaveGone(x) && !may?.includes(x))
  return withTabs(run([...whys, may, ...LISTS.map((what, i) => listed(what, once(parts.map((p) => p[i + 1].replace(/\.$/, '')))).trim())]), all)
}
/** The line once what may have gone is known to have been taken, and has left the box. */
export const noDoubt = (line?: string) => line && withTabs(its(line).replace(/(^|[.!?…] )[^.!?…]*may have been sent\./, '$1'), [line])
/** The line of a draft or message of which another tab had a later version. */
export const olderLine = (line: string | undefined, how?: 'sent' | 'emptied' | 'gone') => withTabs(line, [line, how === 'sent' ? LATER : how === 'emptied' ? OTHER_TABS : ''])
// A message or a file needed the only place for another tab's words. This warning belongs to the page, never to the message.
const displaced = new Map<string, () => void>()
export function draftAtRisk(botId: string, restore?: () => void) {
  if (!!restore === displaced.has(botId)) return
  if (restore) displaced.set(botId, restore)
  else displaced.delete(botId)
  tell()
}
/** The line over a box as it is drawn, with what other tabs have sent of just this draft since. It is not kept with the draft: what they said of it is
 *  (own-draft.ts), and that is of its id, so it goes as its person writes. */
export function sentToo(botId: string, id: string, line: string | null): string | null {
  if (displaced.has(botId)) line = asOne([line, 'A draft from another tab may be lost if you close this tab.'])!
  if (id && cameHere(botId)) line = asOne([line, TOOK_OUT])!
  const how = id ? (sentOf(botId, thisPage(), id) ?? sentOf(botId, id, id) ?? sentSeen(botId, id)) : undefined
  return how ? inOrder(its(line ?? ''), !!line?.includes(OTHER_TABS), how === 'it' ? SENT_TOO : LATER) : id && !line?.includes(LATER) && partHere(botId, id) ? inOrder(its(line ?? ''), !!line?.includes(OTHER_TABS), PART_SENT) : line
}
/** Whether some of what this page's box holds was sent from another tab since it was written on from there: of what is kept with this id, or else of this page's own as it was kept last.
 *  With no id, as the page asks it to draw the line over the box again: or has a file that came back (`TOOK_OUT`). */
export function partHere(botId: string, id?: string): boolean {
  if (!id && (cameHere(botId) || displaced.has(botId))) return true
  if (!partsHere(botId).length) return false
  const o = (id && (rows(botId).find((x) => x.id === id) ?? storedOne({botId, id}))) || rowOf(botId, thisPage()), its = o ? undefined : boxHere(botId) // no room for a row: as it stands in the box
  return o ? partIn(botId, o) : !!its && partIn(botId, {...its, bases: bases.get(botId)})
}
/** A line in three: what stands before the names of what was not kept (or of another of `LISTS`), those names, and what is said after them (`inOrder`). */
function inThree(line: string, what = NOT_KEPT): [before: string, names: string, after: string] | null {
  const at = line.indexOf(what), then = LISTS.slice(LISTS.indexOf(what) + 1).map((x) => line.indexOf(x)).find((x) => x >= 0) ?? -1
  if (at < 0 || (then >= 0 && then < at)) return null
  if (then >= 0) return [line.slice(0, at).trim(), line.slice(at + what.length, then).trim().replace(/\.$/, ''), line.slice(then)]
  const end = [LATER, SENT_TOO, `L${LOOK}`, OTHER_TABS].reduce((l, x) => (l.endsWith(x) ? l.slice(0, -x.length).trimEnd() : l), line.trimEnd())
  return [line.slice(0, at).trim(), end.slice(at + what.length).replace(/\.$/, ''), line.slice(end.length).trim()]
}
/** The line, and these were not kept either. Two of one name are two: each is to be added again. `there`: pictures of another conversation. */
export function notKept(line: string, names: string[], there: string[] = []): string {
  if (there.length) line = asOne([line, leftThere(there.map(called))])!
  if (!names.length) return line
  const its = inThree(line)
  return asOne([its ? run([its[0], its[2]]) : line, missing([...(its?.[1] ? [its[1]] : []), ...names.map(called)])]) ?? ''
}
/** A name as it stands in a line, where ', ' is between two of them: one with that in it has a space that does not break there, and looks the same. */
const called = (name: string) => name.replaceAll(', ', ',\u00a0')
/** Drafts of several tabs that each lost a file of one name: a line says the same words once (`asOne`), so the last of them asks for all of those. Not of two that come from one draft
 *  (`of`: what each is, has and began from), as that may be one file; nor by one that another began from, as that may go with its line. */
export function eachNamed(all: {l: Left; of: string[]}[]) {
  for (const [i, x] of all.entries()) {
    const its = inThree(x.l.line)?.[1].split(', ') ?? []
    const to = all.slice(i + 1).find((y) => !y.of.some((id) => x.of.includes(id)) && !all.some((z) => z !== y && z.of.includes(y.l.out.id)) && inThree(y.l.line)?.[1].split(', ').some((n) => its.includes(n)))
    if (!to) continue
    const [before, , after] = inThree(x.l.line)!
    x.l.line = run([before, after])
    to.l.line = notKept(to.l.line, its)
  }
}
/** Only for display. An older picture still goes by id alone. */
export const shownName = (name: string) => name || 'image'
/** The line once its person has added a file with this name: it asks for that no more, or, of two with that name, for one. */
export function addedAgain(line: string | null | undefined, name: string): string | undefined {
  // As it is written now, and as an earlier BarkBot wrote it.
  const one = (what: string) => without(line!, called(shownName(name)), what) ?? without(line!, name, what)
  return (line && (one(NOT_KEPT) ?? one(UNSURE) ?? one(THERE) ?? line)) || undefined
}
/** Null: that name does not stand there. */
function without(line: string, name: string, what: string): string | null {
  const its = inThree(line, what)
  if (!its) return null
  const names = `, ${its[1]}, `, one = `, ${name.replace(/ {2,}/g, ' ').trim()}, `, at = names.indexOf(one)
  if (at < 0) return null
  const left = (names.slice(0, at) + names.slice(at + one.length - 2)).replace(/^, |, $/g, '')
  return run([its[0], left && `${what}${left}.`, its[2]])
}
const CLOSED = 'This message was not sent: the page was closed before it went. Send it again.'
const listed = (what: string, names: string[]) => (names.length ? ` ${what}${names.map(shownName).join(', ')}.` : '')
/** What to say of pictures and files that did not come back with their words: the page went before they were kept. */
export const missing = (names: string[]) => listed(NOT_KEPT, names)
/** The same of pictures that are there, but in another conversation of the bot: they can't go from here, and are not lost. */
export const leftThere = (names: string[]) => listed(THERE, names)

/** This bot's messages that are not sent and in no open box, oldest first. `inBox`: the message the box starts with. One on
 *  its way, or in the box of another open tab, is not among them, unless it is the draft the tabs share (`draft`). `over`: its
 *  words are in what its page wrote later. */
export async function left(botId: string, session: string | null, lines: Lines, draft: string, inBox = '', over: (o: Out) => boolean = () => false): Promise<Left[]> {
  thisPage() // other tabs know that this one is open
  const open = await pagesKept()
  const kept = stored(botId)
  // The browser refused this page's last word of these, so what it has of one is older, unless another tab has written of it since.
  const own = [...here.values()].filter(({out: m, words}) => m.botId === botId && !words && !kept.some((o) => o.id === m.id && o.page !== page && o.at >= m.at)).map((m) => m.out)
  const all = [...kept.filter((o) => !own.some((m) => m.id === o.id)), ...own.filter((m) => m.state === 'back')].filter((o) => {
    if (o.id === inBox || over(o)) return false
    // It went. Another tab that is open, or on its way back, lets go of it itself: what it left beside it is read by this row (draft-kept.ts `rest`, `stored`).
    if (taken(o.id)) return (isMine(o) || !open(o)) && drop(o), false
    if (here.get(o.id)?.out.state === 'going') return false
    if (o.state === 'going' || (o.state === 'box' && o.id !== draft)) return !open(o)
    return true
  })
  // What the tabs have noted of their tries may not have come to this one's storage yet.
  const notes = await Promise.all(all.map((o) => within(readTry(o.id), undefined, 100)))
  const mine = all.filter((o, i) => {
    o.sends = known(o, notes[i]?.sends)
    return !went(o.sends) || (erase(o), false)
  })
  const waiting = mine.some((o) => o.items.length) ? await readWaiting(botId) : null
  return (await Promise.all(mine.map(async (out): Promise<Left[]> => {
    const w = here.get(out.id)?.held ?? (out.items.length ? await readOut(out.id) : null)
    // The page may have gone before they were moved from the box's own.
    const of = <T extends {id?: string}>(a: T[] = [], b: T[] = []) => out.items.flatMap(({id}) => [...a, ...b].find((x) => x.id === id) ?? [])
    const pictures = of(w?.pictures, waiting?.pictures), away = elsewhere(pictures, session)
    const held: Held = {id: out.id, text: out.text, pictures: pictures.filter((p) => !away.includes(p)), files: of(w?.files, waiting?.files)}
    const has = itemsOf(held)
    const not = out.items.filter((i) => !has.some((x) => x.id === i.id) && !away.some((p) => p.id === i.id)).map((i) => called(i.name)), lost = missing(not), there = leftThere(away.map((p) => called(p.name)))
    // Without them it is another message. In another conversation, or a day later, no key makes it safe to send again.
    const whole = !lost && !there, sends = out.sends ?? [], risk = session ? unsafe(sends, hashOf(session)) : doubts(sends)
    const may = out.doubt || doubts(sends).length, said = out.line ?? (may ? lines.maybe : CLOSED)
    const besides = (l: string) => withTabs(lines.beside(l), [l]) ?? ''
    const line = may && !mayHaveGone(said) ? asOne([said, lines.maybe])! : out.doubt || risk.length ? besides(said) : said
    const from = out.was ?? out.page // a page that said it goes is still the one its draft's row names
    const shut = isMine(out) || (!open(out) && surelyGone(out)) // asked before it is taken over: an open tab, also one that is only quiet, still has its files
    if (!shut && !out.text && !has.length) return [] // nothing of it is here: it stays that tab's, with its line
    // A box in another open tab keeps what is its own.
    if (out.state !== 'box' || !open(out)) Object.assign(out, {page: thisPage(), was: undefined})
    const mine: Mine = here.get(out.id) ?? {out, held, words: true, files: true, told: new Map()}
    here.set(out.id, mine)
    mine.out.sends = sends
    mayBe(mine.out, held, line)
    says(mine, line)
    const gone = shut && !out.text && !!lost && !has.length && !away.length && w !== undefined && waiting !== undefined
    const its = gone && (mayHaveGone(line) || said.includes(UNSURE)) ? [listed(UNSURE, not)] : [whole ? line : besides(line), there, lost]
    return [{out: mine.out, held, whole, line: olderLine(asOne(its), saidOf(botId, out.id, out.id)) ?? '', from, gone}]
  }))).flat()
}

/** What a bot's box holds once its messages come back to it beside its draft: they stand in the order they were
 *  sent. One message alone is still itself; more in one box is something new, and its line says what still holds. A draft
 *  with the id of one of them, and other words or more files than it, is something new too. All stand in the order they were written. */
export function join(left: Left[], draft: Draft, beside: (line: string) => string): Draft & {merged: Out[]} {
  const itself = left.find((l) => l.out.id === draft.id)
  const piece = (h: Held, at?: number): Piece => ({at, text: h.text, items: itemsOf(h).map((i) => i.id)})
  const just = !!itself && bare(itself.out.text) === bare(draft.text) && itemsOf(draft).every((x) => itself.out.items.some((i) => i.id === x.id))
  const whole = just && itself.whole
  const own: Draft = itself ? {...(whole ? draft : {...(just ? itself.held : draft), id: newId()}), line: just ? itself.line : beside(itself.line), pieces: [piece(just ? itself.held : draft, itself.out.at)], at: itself.out.at} : draft
  const come = left.filter((l) => l !== itself && (l.held.text || l.held.pictures.length || l.held.files.length))
  if (!come.length) return {...own, merged: itself && !whole ? [itself.out] : []}
  const theirs = new Set(come.flatMap((l) => itemsOf(l.held).map((i) => i.id)))
  const not = <T extends {id?: string}>(all: T[]) => all.filter((x) => !theirs.has(x.id ?? ''))
  const pictures = not(own.pictures), files = not(own.files)
  const empty = !own.text && !pictures.length && !files.length
  const single = come.length === 1 && empty
  const lines = [...come.map((l) => l.line), own.line].filter((l) => !!l) as string[]
  const line = asOne(lines)
  const same = single && come[0].whole
  const pieces = [...come.flatMap((l) => l.parts ?? [piece(l.held, l.out.at)]), ...(empty ? [] : own.pieces?.length && !itself ? own.pieces : [piece({...own, pictures, files}, own.at)])].sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity) || 0)
  return {
    id: same ? come[0].out.id : newId(),
    text: pieces.map((p) => p.text).filter(Boolean).join('\n'),
    pictures: [...come.flatMap((l) => l.held.pictures), ...pictures],
    files: [...come.flatMap((l) => l.held.files), ...files],
    line: (single ? come[0].line : line && beside(line)) || undefined,
    pieces,
    merged: [...(same ? [] : come.map((l) => l.out)), ...(itself ? [itself.out] : [])],
  }
}

type Row = {role: string; text: string; seq?: number; at?: string; images?: string[]; files?: {id?: string}[]}
const SLACK_MS = 120_000 // the two clocks
const HOUR_MS = 3600 * 1000 // and wide the other way: one other message too many only keeps the words
/** Whether the stored rows of its own conversation (`session`: the one the rows are from) show that this message went: there are more of them that say just what it says,
 *  pictures and files by Barkpark's own ids, than there are other messages of this browser that could have written them. */
export function sure(o: Out, rows: Row[], session: string | null): boolean {
  if (!session) return false
  const to = hashOf(session), tries = doubts(o.sends ?? []).filter((t) => t.to === to && (t.parts || !t.files))
  return tries.some((t) => {
    const body = bodyOf(o.text, (t.parts?.refs ?? []).map((r) => (typeof r === 'string' ? r : r.id)))
    const like = rows.filter((r) => r.role === 'user' && r.seq !== undefined && r.seq > o.since && Date.parse(r.at ?? '') >= tries[0].at - SLACK_MS && bodyOf(r.text, [...(r.images ?? []), ...(r.files ?? []).map((f) => f.id ?? '')]) === body)
    return like.length > others(o.id, session, body, tries[0].at - HOUR_MS)
  })
}

/** The bots, not open, that an earlier page of this browser left an unsent message for. */
export async function waitingFor(): Promise<string[]> {
  const all = stored(), own = rows()
  if (!all.length && !own.length) return []
  const open = await pagesOpen()
  return [...new Set([...all.filter((o) => o.state === 'back' || !open(o)), ...own.filter((o) => !open(o))].filter((o) => !taken(o.id)).map((o) => o.botId))]
}
