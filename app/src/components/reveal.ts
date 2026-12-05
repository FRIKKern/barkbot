// Show in conversation (a Library item's second button, Details.tsx): the item's message, by its
// bubble key, goes to the transcript as a window event; Transcript.tsx finds the row of that key
// (data-key), lets go of the end, and hands it to showRow. The row is scrolled to the middle of the
// transcript, takes the focus (so a screen reader reads it) and is outlined for about 1.5 s
// (data-revealed, styles/details.css). With reduced motion: no smooth scroll and no outline.
const EVENT = 'barkbot:reveal'
const MARK_MS = 1500

/** Ask the open transcript to show the message whose bubble key this is. */
export const reveal = (key: string) => window.dispatchEvent(new CustomEvent<string>(EVENT, {detail: key}))

/** Hear reveal(); the returned function stops hearing it. */
export function onReveal(fn: (key: string) => void): () => void {
  const heard = (e: Event) => fn((e as CustomEvent<string>).detail)
  window.addEventListener(EVENT, heard)
  return () => window.removeEventListener(EVENT, heard)
}

const marks = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>()

/** Scroll `row` to the middle of `box`, focus it, and mark it briefly. */
export function showRow(box: HTMLElement, row: HTMLElement) {
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const r = row.getBoundingClientRect()
  const top = box.scrollTop + r.top - box.getBoundingClientRect().top - (box.clientHeight - r.height) / 2
  box.scrollTo({top: Math.max(0, top), behavior: still ? 'auto' : 'smooth'})
  if (!row.hasAttribute('tabindex')) row.tabIndex = -1
  row.focus({preventScroll: true})
  if (still) return
  clearTimeout(marks.get(row))
  row.dataset.revealed = ''
  marks.set(
    row,
    setTimeout(() => {
      delete row.dataset.revealed
      marks.delete(row)
    }, MARK_MS),
  )
}
