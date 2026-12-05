// Where each conversation was left scrolled, in page memory (not across reloads): a pick remounts
// the transcript, so Transcript.tsx reads its place back here. None kept means it was left at its end.
/** The top visible bubble's name (idOf below) and how far its top sits below the transcript's top (below 0: above it); `last`, the newest bubble seen then, named so too. */
export type Kept = {key: string; offset: number; last?: string}
const kept = new Map<string, Kept>()
export const keptAt = (place: string): Kept | null => kept.get(place) ?? null
export const keep = (place: string, at: Kept | null) => (at ? kept.set(place, at) : kept.delete(place))

// A remount's replay keys every stored row seq-N, while a bubble heard live keeps its local-N key, even
// once its row claims it. So a place names a bubble as the replay will too: seq-N once known, else (a
// live bubble no row has claimed here) by its role, pictures and words, as a row claims it (useConversation's
// land); answered-… and decided-… keys are the same both ways.
type Named = {key: string; seq?: number; role: string; text: string; images?: string[]}
const said = (b: Named) => `said-${b.role}-${(b.images ?? []).join()}-${b.text.replace(/\s+/g, '')}`
export const idOf = (b: Named) => (b.seq !== undefined ? `seq-${b.seq}` : b.key.startsWith('local-') ? said(b) : b.key)
/** The newest bubble a kept name names. */
export const named = <B extends Named>(all: B[], id: string): B | undefined => [...all].reverse().find((b) => idOf(b) === id || said(b) === id)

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
