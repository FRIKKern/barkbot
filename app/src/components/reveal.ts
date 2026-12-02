// Show in conversation: a Library item's second button sends its message's bubble key on the window
// (REVEAL_EVENT); the transcript scrolls that message's first row (data-key) to its middle, outlines
// it for about 1.5 s (none with reduced motion) and moves the focus to it so a screen reader reads it.

export const REVEAL_EVENT = 'barkbot:reveal'
const MARK_MS = 1500
const timers = new WeakMap<HTMLElement, number>()

/** Asks the transcript to show the message whose bubble key this is. */
export const revealMessage = (key: string) => window.dispatchEvent(new CustomEvent(REVEAL_EVENT, {detail: key}))

/** Scrolls `box` so the row of message `key` sits at its middle, marks it and focuses it. False when it is not drawn. */
export function reveal(box: HTMLElement, key: string): boolean {
  const row = [...box.querySelectorAll<HTMLElement>('[data-key]')].find((el) => el.dataset.key === key)
  if (!row) return false
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const r = row.getBoundingClientRect()
  const b = box.getBoundingClientRect()
  const top = box.scrollTop + (r.top - b.top) - Math.max(0, (box.clientHeight - r.height) / 2)
  box.scrollTo({top: Math.max(0, top), behavior: still ? 'auto' : 'smooth'})
  if (!row.hasAttribute('tabindex')) row.tabIndex = -1
  row.focus({preventScroll: true})
  if (!still) {
    row.classList.remove('revealed')
    void row.offsetWidth // a second press restarts the mark
    row.classList.add('revealed')
    clearTimeout(timers.get(row))
    timers.set(row, window.setTimeout(() => row.classList.remove('revealed'), MARK_MS))
  }
  return true
}
