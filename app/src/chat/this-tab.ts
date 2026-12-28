// What this tab was before it was loaded again (sessionStorage barkbot.tab, which the browser keeps for one tab and gives a copy of to a tab made
// from it): the pages it has been, and the bots whose box was empty in it. So a draft that a page left (own-draft.ts) comes back into its own
// tab, and not into another one that is loaded again in the same moment. A tab with nothing here is a new one: what closed tabs left comes up there.
import {place} from './account'
import {putIn} from './sent-notes'
const KEY = `barkbot${place}.tab`
const BACK_MS = 30_000 // a tab loaded again is back within this, or it was closed
const MANY = 50
const ROOM = 10_000 // letters
/** `went`: that page said that it goes; without it a tab made from an open one would take its place. `away`: the pages of other tabs that were gone as this tab came back, and since when that is known. */
type Kept = {page: string; went?: true; pages?: string[]; empty?: string[]; away?: Record<string, number>}
type Page = {page: string; at: number}

let me: Kept | null = null // what is kept of this page: null till it is known what the tab was
let again: number | null = null // when this tab was loaded again, by the page's own clock, which nobody sets; null: it was not
let was = new Set<string>() // the bots whose box was empty before that, and has not been shown since
let shown = false // a box has been shown in this page
const empty = new Map<string, boolean>() // whether the box of a bot is empty, as far as this page has had it

const read = (): Kept | null => {
  try {
    const k = JSON.parse(window.sessionStorage.getItem(KEY) ?? 'null') as Kept | null
    return k && typeof k.page === 'string' && [k.pages ?? [], k.empty ?? []].every(Array.isArray) ? k : null
  } catch {
    return null
  }
}
const save = (k = me) => {
  if (k) try {
    window.sessionStorage.setItem(KEY, JSON.stringify(k))
  } catch {} // no such storage: every tab is a new one
}
/** Whether the storage all tabs share has room to spare. With none, what waits there for its own tab would take the place of what is written now, and words
 *  would be lost: then this is as a new tab, and what the others left comes into its box at once. */
function room(): boolean {
  try {
    putIn(KEY, ' '.repeat(ROOM))
    window.localStorage.removeItem(KEY)
    return true
  } catch {
    return false
  }
}
/** This page is there from now on. It goes without knowing what the tab was: then it was one more of the tab's pages. */
export function starts(page: string) {
  window.addEventListener?.('pagehide', () => {
    const old = me ? null : read()
    save(me ? {...me, went: true} : old ? {...old, pages: [...(old.pages ?? []), page].slice(-MANY)} : {page, went: true})
  })
  window.addEventListener?.('pageshow', (e) => e.persisted && save())
}
/** Told once which pages are open, and which that are not have left something. `sure`: it is by their locks. Answers the tab's earlier pages, the first time. */
export function knows(page: string, open: (o: Page) => boolean, sure: boolean, left: () => string[]): string[] {
  if (me) return []
  const k = read(), its = !!k && k.page !== page && (!!k.went || (sure && !open({page: k.page, at: 0}))) && room()
  again = its ? performance.now() : null
  was = new Set(its ? k.empty : [])
  const pages = its ? [...(k.pages ?? []), k.page].slice(-MANY) : []
  me = {page, pages, away: its ? Object.fromEntries(left().filter((p) => !pages.includes(p)).map((p) => [p, k.away?.[p] ?? Date.now()])) : {}}
  empties()
  return me.pages!
}
const empties = () => {
  if (me) me.empty = [...new Set([...was, ...empty.keys()])].filter((b) => empty.get(b) ?? true), save()
}
/** Whether that was a page of this tab. It is gone, also if its lock is there for a moment more. */
export const wasThis = (page: string) => !!me?.pages!.includes(page)
/** What a page by this name left is this tab's as well. */
export const thisToo = (page: string) => void (me && (me.pages = [...me.pages!, page].slice(-MANY), save()))
/** Whether that page, which is not open, may be another tab's that is being loaded again too: then what it left is not for this one. Only while this tab has
 *  just been loaded again itself, as every tab is when BarkBot is changed, and only one that was gone before the first box was shown here: one that goes later was
 *  closed, as far as is known. What is left after that comes up when its bot is opened here. Counted from when this tab first saw that the page was gone, as a
 *  killed one says nothing, and in any doubt about the time it is not waited for. */
export function comesBack(page: string): boolean {
  const now = Date.now()
  if (!me || again === null || performance.now() - again >= BACK_MS) return false
  const away = (me.away ??= {})
  if (away[page] === undefined) {
    if (shown) return false
    ;(away[page] = now), save()
  }
  const gone = now - away[page]
  return gone >= 0 && gone < BACK_MS
}
/** This bot's box was empty as the tab was loaded again, and has not been shown since: it stays so. */
export const wasEmpty = (botId: string) => was.has(botId)
/** The box of this bot is empty now, or not. `first`: as it is first shown here. */
export function boxIs(botId: string, none: boolean, first = false) {
  if (first) was.delete(botId), (shown = true)
  if (empty.get(botId) === none) return
  empty.set(botId, none), empties()
}
