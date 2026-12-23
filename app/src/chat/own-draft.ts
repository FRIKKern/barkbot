// What stands in this page's box of each bot, in a place of its own: barkbot.own.<bot>.<page>. No other tab writes there, and
// words, id and line are one write, so what a person has written in one tab stays whatever another writes. It is there for as long
// as the box holds something. A page that is gone leaves its rows: they come into the box the next time their bot is opened
// (draft-kept.ts load). The draft all tabs share (drafts.ts) is what a tab with nothing of its own begins with.
import {hashOf} from './sent-notes'

/** What a draft began from: a draft or message read from what the browser keeps, by its id, and its words as length and hash. */
export type Base = {id: string; n: number; h: string}
/** `over`: the messages that came back to that box and stand in this, by their ids. */
export type Own = {botId: string; page: string; id: string; text: string; items: {id: string; name: string}[]; line?: string; at: number; bases?: Base[]; over?: string[]}
const PREFIX = 'barkbot.own.'
const keyOf = (o: Pick<Own, 'botId' | 'page'>) => `${PREFIX}${o.botId}.${o.page}`

export function rows(botId?: string): Own[] {
  try {
    return Object.keys(window.localStorage).filter((k) => k.startsWith(PREFIX)).flatMap((k): Own[] => {
      try {
        const o = JSON.parse(window.localStorage.getItem(k) ?? 'null') as Own | null
        return o && typeof o.id === 'string' && typeof o.text === 'string' && Array.isArray(o.items) && typeof o.at === 'number' && keyOf(o) === k && (botId === undefined || o.botId === botId) ? [o] : []
      } catch {
        return []
      }
    }).sort((a, b) => a.at - b.at)
  } catch {
    return []
  }
}
/** The pictures and files that stand in other tabs' boxes of this bot: what one tab takes out or sends stays for them. */
export const elsewhere = (botId: string, page: string) => new Set(rows(botId).filter((o) => o.page !== page).flatMap((o) => o.items.map((i) => i.id)))
export function remove(o: Pick<Own, 'botId' | 'page'>) {
  try {
    window.localStorage.removeItem(keyOf(o))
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
export const forget = (botId: string, id: string) => rows(botId).filter((o) => o.id === id).forEach(remove)
export const baseOf = (id: string, text: string): Base => ({id, n: text.length, h: hashOf(text)})

/** What stands before and after the words it began from; null if those are not there whole. */
export function added(text: string, b: Base): string | null {
  for (let at = 0; b.n && at + b.n <= text.length; at++) {
    const starts = !at || /\s/.test(text[at - 1]), ends = at + b.n === text.length || /\s/.test(text[at + b.n])
    if (starts && ends && hashOf(text.slice(at, at + b.n)) === b.h) return [text.slice(0, at), text.slice(at + b.n)].map((x) => x.trim()).filter(Boolean).join('\n')
  }
  return null
}

/** What is to stand in one box, oldest first: words that several of them began from stand once, and so does a file. A draft that a later one began
 *  from, and that was not changed since, is that later one. Changed in the middle, each stands whole. */
export function once<T extends {id: string; text: string; items: string[]; bases?: Base[]; draft: boolean}>(all: T[]): (T & {cut?: true})[] {
  const out: (T & {cut?: true})[] = []
  const stand = all.filter((x) => !(x.draft && all.some((y) => y !== x && y.bases?.some((b) => b.id === x.id))))
  for (const x of stand) {
    const before = stand.slice(0, stand.indexOf(x))
    const shared = before.flatMap((y) => [...(x.bases ?? []), ...(y.bases ?? [])].filter((b) => added(y.text, b) !== null && added(x.text, b) !== null)).sort((a, b) => b.n - a.n)[0]
    const text = shared ? added(x.text, shared)! : x.text, items = x.items.filter((i) => !before.some((y) => y.items.includes(i)))
    if (text === x.text && items.length === x.items.length) out.push(x)
    else if (text || items.length || !x.draft) out.push({...x, text, items, cut: true})
  }
  return out
}
