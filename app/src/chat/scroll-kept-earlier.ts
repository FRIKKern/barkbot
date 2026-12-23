// Where each conversation was left scrolled, in page memory (not across reloads): a pick remounts
// the transcript, so Transcript.tsx reads its place back here. None kept means it was left at its end.
/** The top visible bubble's key and how far its top sits below the transcript's top (below 0: above it); `last`, the newest bubble seen then. */
export type Kept = {key: string; offset: number; last?: string}
const kept = new Map<string, Kept>()
export const keptAt = (place: string): Kept | null => kept.get(place) ?? null
export const keep = (place: string, at: Kept | null) => (at ? kept.set(place, at) : kept.delete(place))
/** A bubble's key as a replay names it: a bubble heard live keeps its local key once its stored row
 *  claims it, but a remount replays that row as `seq-N`, so a kept place names it by its seq when known. */
export const keyOf = (b: {key: string; seq?: number}) => (b.seq !== undefined ? `seq-${b.seq}` : b.key)

/** The first bubble (its row's data-key) whose bottom is below the box's top, and its top's offset from the box's top, and how high it is.
 *  The rows stack in document order, so their bottoms only grow: a binary search reads about log2(n)
 *  rects per scroll event, not one per row above (scripts/lib/scroll-top-reads.mjs holds it). */
export function topOf(box: HTMLElement): (Omit<Kept, 'last'> & {high: number}) | null {
  const top = box.getBoundingClientRect().top
  const rows = box.querySelectorAll<HTMLElement>('[data-key]')
  let lo = 0
  let hi = rows.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (rows[mid].getBoundingClientRect().bottom > top) hi = mid
    else lo = mid + 1
  }
  if (lo === rows.length) return null
  const row = rows[lo]
  const at = row.getBoundingClientRect()
  return {key: row.dataset.key!, offset: at.top - top, high: at.height}
}

/** The bubble's row a kept place names, in the box. */
export const rowOf = (box: HTMLElement, key: string) => [...box.querySelectorAll<HTMLElement>('[data-key]')].find((r) => r.dataset.key === key) ?? null
