// Where each conversation was left scrolled, in page memory (not across reloads): a pick remounts
// the transcript, so Transcript.tsx reads its place back here. None kept means it was left at its end.
import {foundAgain} from './stored-row'
import type {Bubble} from './useConversation'

/** The top visible bubble's key and how far its top sits below the transcript's top (below 0: above it); `last`, the newest bubble seen then.
 *  `left`: only where one of the two was heard or sent here. Their keys are the page's own, and gone once it is made anew: so the
 *  bubbles as they stood go with the place, and the two are found by their words (`backIn`). */
export type Kept = {
  key: string
  offset: number
  height?: number
  textSize?: string
  words?: {blocks: number; length: number}
  last?: string
  left?: {bubbles: Bubble[]; key: string; last?: string}
}
const kept = new Map<string, Kept>()
export const keptAt = (place: string): Kept | null => kept.get(place) ?? null
export const keep = (place: string, at: Kept | null) => (at ? kept.set(place, at) : kept.delete(place))
/** A bubble's key as a replay names it: a bubble heard live keeps its local key once its stored row
 *  claims it, but a remount replays that row as `seq-N`, so a kept place names it by its seq when known. */
export const keyOf = (b: {key: string; seq?: number}) => (b.seq !== undefined ? `seq-${b.seq}` : b.key)
/** Where the bubble at the kept top, or the newest one seen then, stands among the rows read so far; null while it is not there.
 *  `over`: the words that stand above it in its row (stored-row.ts). */
export function backIn(at: Kept, which: 'key' | 'last', now: Bubble[]): ReturnType<typeof foundAgain> {
  if (at.left) return foundAgain(at.left.bubbles, at.left[which], now)
  const b = now.find((b) => keyOf(b) === at[which])
  return b ? {at: b, over: [], more: false} : null
}

// The size actually on the page, even when the browser could not store the pick.
const textSize = () => document.documentElement.dataset.text ?? 'default'

/** The first bubble (its row's data-key) whose bottom is below the box's top, and its top's offset from the box's top.
 *  The rows stack in document order, so their bottoms only grow: a binary search reads about log2(n)
 *  rects per scroll event, not one per row above (scripts/lib/scroll-top-reads.mjs holds it). */
export function topOf(box: HTMLElement): Omit<Kept, 'last'> | null {
  const top = box.getBoundingClientRect().top
  const rows = box.querySelectorAll<HTMLElement>('[data-key]')
  let lo = 0
  let hi = rows.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (rows[mid].getBoundingClientRect().bottom > top) hi = mid
    else lo = mid + 1
  }
  if (lo === rows.length) {
    // Only without a later key: the last message's words can still be in view below its files or pictures.
    const last = rows[lo - 1]
    const words = last?.matches('.turn-attached') ? last.nextElementSibling : null
    if (!words?.matches('.turn:not([data-key], .turn-ask)') || words.getBoundingClientRect().bottom <= top) return null
    lo--
  }
  const row = rows[lo]
  const rect = row.getBoundingClientRect()
  const place = {key: row.dataset.key!, offset: rect.top - top}
  // Only inside this row. The words below a last attachment have no key of their own.
  if (place.offset >= 0 || rect.bottom <= top) return place
  const words = row.querySelector('.bubble-text')
  // A skipped row has only an estimate. Keep pixels until a scroll sees the drawn message.
  if (row.classList.contains('far') && words?.checkVisibility?.({contentVisibilityAuto: true}) === false) return place
  return {
    ...place,
    height: rect.height,
    textSize: textSize(),
    ...(words && {words: {blocks: words.childElementCount, length: words.textContent?.length ?? 0}}),
  }
}

/** A live bubble can come back between other messages in one row. Scale only its part of the row. */
export function offsetIn(at: Kept, row: HTMLElement, top: number, over: number): number {
  if (!at.height || !at.textSize || at.textSize === textSize()) return at.offset
  let height = row.getBoundingClientRect().bottom - top // topIn already excluded earlier messages
  if (at.words) {
    const blocks = row.querySelector('.bubble-text')?.children
    const end = over + at.words.blocks
    if (!blocks || !at.words.blocks || end > blocks.length) return at.offset
    let length = 0
    for (let i = over; i < end; i++) length += blocks[i].textContent?.length ?? 0
    // A paragraph grew or lists ran together. There is no reliable end to measure.
    if (length !== at.words.length) return at.offset
    // Subtract the tail inside the same animated bubble, keeping the row's padding.
    if (end < blocks.length) height -= blocks[blocks.length - 1].getBoundingClientRect().bottom - blocks[end - 1].getBoundingClientRect().bottom
  }
  if (height <= 0 || height === at.height) return at.offset
  // Leave a pixel in view even if the browser rounds the scroll to the row's end.
  return Math.max(1 - height, at.offset * height / at.height)
}

/** The bubble's row a kept place names, in the box. */
export const rowOf = (box: HTMLElement, key: string) => [...box.querySelectorAll<HTMLElement>('[data-key]')].find((r) => r.dataset.key === key) ?? null

/** Where the row's top is, or would be if its words began after the first `over` blocks of them: these were a bubble of their own when the
 *  place was kept, and the one after it, of the same speaker, had no more room over it than under it. */
export function topIn(row: HTMLElement, over: number): number {
  const top = row.getBoundingClientRect().top
  const words = over ? row.querySelector('.bubble-text')?.children : null
  if (!words?.length) return top
  const room = getComputedStyle(row)
  return top + words[Math.min(over, words.length - 1)].getBoundingClientRect().top - words[0].getBoundingClientRect().top + parseFloat(room.paddingTop) - parseFloat(room.paddingBottom)
}
