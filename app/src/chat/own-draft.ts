// What stands in this page's box of each bot, in a place of its own: barkbot.own.<bot>.<page>. No other tab writes there, and
// words, id and line are one write, so what a person has written in one tab stays whatever another writes. It is there for as long
// as the box holds something. A page that is gone leaves its rows: they come into the box the next time their bot is opened
// (draft-kept.ts load). The draft all tabs share (drafts.ts) is what a tab with nothing of its own begins with.
import {hashOf} from './sent-notes'

/** What a draft began from: a draft or message read from what the browser keeps, by its id, and its words as length and hash. */
export type Base = {id: string; n: number; h: string}
/** `over`: the messages that came back to that box and stand in this, by their ids. `at`: when a person last wrote in it: opened, loaded again
 *  or joined with another it is as old as it was. `cuts`: of one joined of several and not changed since, when each was written and its length.
 *  `beat`: when its page kept it, and `left`: its page said that it goes, both only in a browser without locks (outbox.ts). `older`: a later version of it was sent, or emptied, in another tab. */
export type Own = {botId: string; page: string; id: string; text: string; items: {id: string; name: string}[]; line?: string; at: number; cuts?: [at: number, n: number][]; beat?: number; left?: true; bases?: Base[]; over?: string[]; older?: How}
const PREFIX = 'barkbot.own.'
const keyOf = (o: Pick<Own, 'botId' | 'page'>) => `${PREFIX}${o.botId}.${o.page}`
// What another tab says of a row, beside it and never in it: a tab may write a letter more in the same moment, and that stays. It is of
// the draft with that id only, and any change gives a draft a new one. `gone`: it is just what was sent or emptied there.
type How = 'sent' | 'emptied'
const OLD = 'barkbot.old.'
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
    window.localStorage.setItem(oldKey(botId, of), JSON.stringify({id, how, ...(sent && {sent})}))
    return true
  } catch {
    return false // no room: it stays, in doubt
  }
}
export function unsay(botId: string, of: string) {
  try {
    window.localStorage.removeItem(oldKey(botId, of))
  } catch {}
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
/** This row's words stand in another box now. `sure`: its page is known to be gone, and writes there no more. Else (a browser without locks) it may
 *  only be quiet: the row stays, unless it was an older version, which is said once. */
export const takenOver = (o: Own, sure: boolean) => (sure ? remove(o) : o.older && sayOf(o.botId, o.page, o.id, 'gone'))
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
type What = {id: string; text: string; items: {id: string}[]}
const sameIds = (a: {id: string}[], b: {id: string}[]) => a.length === b.length && a.every((x) => b.some((y) => y.id === x.id))
/** Whether this copy is just what that was, words and files. */
export const exactly = (o: What, was: What) => o.text === was.text && sameIds(o.items, was.items)
/** This draft was sent and taken, or its box was emptied, in `page`. Another tab's copy of it goes only if it is exactly that; one that it
 *  began from, and that is something else, stays as an older version. One that its person has changed since has another id: nothing is said
 *  of it. Nor of words that were written twice, not read from the other tab. Answers the files that so are in no tab's box, and what there was
 *  no room to say. */
export function settle(botId: string, page: string, was: What, bases: Base[], how: How): {files: string[]; not: Own[]} {
  const from = new Set([was.id, ...bases.map((b) => b.id)]), gone = new Set<string>(), not: Own[] = []
  for (const o of rows(botId)) {
    if (o.page === page || !(from.has(o.id) || o.bases?.some((b) => b.id === was.id))) continue
    const same = exactly(o, was)
    if (same) o.items.forEach((i) => gone.add(i.id))
    if ((same || from.has(o.id)) && !sayOf(botId, o.page, o.id, same ? 'gone' : how, same && how === 'sent')) not.push(o)
  }
  if (gone.size) for (const o of rows(botId)) o.items.forEach((i) => gone.delete(i.id))
  return {files: [...gone], not}
}
/** The same said in the row itself, of a page that writes there no more. */
export function sayIn(o: Own, was: What, how: How) {
  const now = parse(keyOf(o))
  if (now?.id !== o.id) return
  if (exactly(o, was)) return remove(o)
  try {
    window.localStorage.setItem(keyOf(o), JSON.stringify({...now, bases: undefined, cuts: undefined, older: how}))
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
  try {
    window.localStorage.setItem(keyOf(o), JSON.stringify(o))
    return true
  } catch {
    remove(o)
    return false
  }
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
/** Whether this later draft still holds all of the older one: its words whole, a mark after them or not, and every file. */
function holdsAll(y: Version, x: Version): boolean {
  if (!y.bases?.some((b) => b.id === x.id) || !x.items.every((i) => y.items.includes(i))) return false
  for (let at = y.text.indexOf(x.text); at >= 0; at = x.text ? y.text.indexOf(x.text, at + 1) : -1)
    if (!x.text || ((!at || /\s/.test(y.text[at - 1])) && /^[,.;:!?…)]*(\s|$)/.test(y.text.slice(at + x.text.length)))) return true
  return false
}

/** What is to stand in one box, oldest first: words that several of them began from stand once if they are long enough to be no accident, and so does a file. A draft that a later one began
 *  from goes if all of it is in the later one. Else it stays whole, as an older version. */
export function once<T extends {id: string; text: string; items: string[]; bases?: Base[]; draft: boolean}>(all: T[]): (T & {cut?: true})[] {
  const out: (T & {cut?: true})[] = []
  const stand = all.filter((x) => !(x.draft && all.some((y, i) => y !== x && holdsAll(y, x) && !(i < all.indexOf(x) && holdsAll(x, y)))))
  for (const x of stand) {
    const before = stand.slice(0, stand.indexOf(x))
    const shared = before.flatMap((y) => [...(x.bases ?? []), ...(y.bases ?? [])].filter((b) => b.n >= LONG && added(y.text, b) !== null && added(x.text, b) !== null)).sort((a, b) => b.n - a.n)[0]
    const text = shared ? added(x.text, shared)! : x.text, items = x.items.filter((i) => !before.some((y) => y.items.includes(i)))
    if (text === x.text && items.length === x.items.length) out.push(x)
    else if (text || items.length || !x.draft) out.push({...x, text, items, cut: true})
  }
  return out
}
