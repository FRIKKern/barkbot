// Where each conversation was left scrolled, in page memory (not across reloads): a pick remounts
// the transcript, so Transcript.tsx reads its place back here. None kept means it was left at its end.
/** The top visible bubble's name (namesOf) and how far its top sits below the transcript's top (below 0: above it); `last`, the newest bubble seen then. */
export type Kept = {key: string; offset: number; last?: string}
const kept = new Map<string, Kept>()
export const keptAt = (place: string): Kept | null => kept.get(place) ?? null
export const keep = (place: string, at: Kept | null) => (at ? kept.set(place, at) : kept.delete(place))
/** A bubble's row, as a message's id is copied (MessageActions.tsx). An answer heard in several parts is one row: to tell them apart, namesOf. */
export const keyOf = (b: {key: string; seq?: number}) => (b.seq !== undefined ? `seq-${b.seq}` : b.key)

/** What a kept place calls each bubble, by its key here: the number of its stored row and which part of that it is, `seq-5` and then
 *  `seq-5-2`, as its key is when its bot has been left (components/shownBefore.ts). A bubble heard live keeps its local key once its row
 *  claims it, and a remount has another. One with no row yet goes by its key, and an answered card always: that stays the same. */
export function namesOf(bubbles: {key: string; seq?: number; answered?: unknown}[]): Map<string, string> {
  const used = new Set<string>()
  return new Map(bubbles.map((b) => {
    const row = b.answered ? b.key : keyOf(b)
    let name = row
    for (let n = 2; used.has(name); n++) name = `${row}-${n}`
    used.add(name)
    return [b.key, name] as const
  }))
}
type Named = {key: string; heardAs?: string}
/** The very bubble `name` was given to: called so now, or before its row was read (here, or on the page its bot was left on). */
const exactly = <B extends Named>(bubbles: B[], names: ReadonlyMap<string, string>, name?: string): B | undefined =>
  name === undefined ? undefined : (bubbles.find((b) => names.get(b.key) === name) ?? bubbles.find((b) => b.key === name || b.heardAs === name))
/** The bubble a kept name means. A part that is not there any more: the row it was of, which has become one bubble. */
export function bubbleAt<B extends Named>(bubbles: B[], names: ReadonlyMap<string, string>, name?: string): B | undefined {
  const row = name && /^(seq-[\d.]+)-\d+$/.exec(name)?.[1]
  return exactly(bubbles, names, name) ?? (row ? bubbles.find((b) => names.get(b.key) === row) : undefined)
}
/** A row that is read gives its bubbles other names, and a kept place goes along: nobody need scroll before the bot is left. */
export function renamed(at: Kept, bubbles: Named[], names: ReadonlyMap<string, string>) {
  const now = (name: string) => names.get(exactly(bubbles, names, name)?.key ?? '') ?? name
  at.key = now(at.key)
  if (at.last !== undefined) at.last = now(at.last)
}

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
  if (lo === rows.length) return null
  const row = rows[lo]
  return {key: row.dataset.key!, offset: row.getBoundingClientRect().top - top}
}

/** The bubble's row a kept place names, in the box. */
export const rowOf = (box: HTMLElement, key: string) => [...box.querySelectorAll<HTMLElement>('[data-key]')].find((r) => r.dataset.key === key) ?? null
