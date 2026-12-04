// Where each conversation was left scrolled, in page memory (not across reloads): a pick remounts
// the transcript, so Transcript.tsx reads its place back here. None kept means it was left at its end.
/** The top visible bubble's key and how far its top sits below the transcript's top (below 0: above it); `last`, the newest bubble seen then. */
export type Kept = {key: string; offset: number; last?: string}
const kept = new Map<string, Kept>()
export const keptAt = (place: string): Kept | null => kept.get(place) ?? null
export const keep = (place: string, at: Kept | null) => (at ? kept.set(place, at) : kept.delete(place))

// A bubble heard live keeps its local-N key when its stored row claims it, but the replay after a
// remount keys every row seq-N: a place is kept by the seq when it is known, so it is found again.
type Keyed = {key: string; seq?: number}
/** The key a replay gives this bubble. */
export const keyOf = (b: Keyed) => (b.seq !== undefined ? `seq-${b.seq}` : b.key)
/** A shown key as a replay names it (unchanged when no bubble has it). */
export const stableKey = (bubbles: Keyed[], key: string | undefined) => {
  const b = key === undefined ? undefined : bubbles.find((x) => x.key === key)
  return b ? keyOf(b) : key
}

/** The first bubble (its row's data-key) whose bottom is below the box's top, and its top's offset from the box's top. */
export function topOf(box: HTMLElement): Omit<Kept, 'last'> | null {
  const top = box.getBoundingClientRect().top
  for (const row of box.querySelectorAll<HTMLElement>('[data-key]')) {
    const r = row.getBoundingClientRect()
    if (r.bottom > top) return {key: row.dataset.key!, offset: r.top - top}
  }
  return null
}

/** The bubble's row a kept place names, in the box. */
export const rowOf = (box: HTMLElement, key: string) => [...box.querySelectorAll<HTMLElement>('[data-key]')].find((r) => r.dataset.key === key) ?? null
