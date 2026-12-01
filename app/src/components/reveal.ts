// Show in conversation (Library, Details.tsx): a window event names a message by its bubble key, and
// the transcript scrolls that message to its middle, outlines it for 1.5 s (none with reduced motion)
// and moves the focus to it, so a screen reader reads it. The first article of the key is the one
// with its pictures and files (Transcript.tsx's data-key).
export const REVEAL = 'barkbot:reveal'
export const MARK_MS = 1500

export const showInConversation = (key: string) => window.dispatchEvent(new CustomEvent<string>(REVEAL, {detail: key}))

let marked: {el: HTMLElement; timer: ReturnType<typeof setTimeout>} | null = null

/** Scrolls `box` to the message `key` names and marks it; false when no article has that key. */
export function reveal(box: HTMLElement, key: string): boolean {
  const at = [...box.querySelectorAll<HTMLElement>('[data-key]')].find((a) => a.dataset.key === key)
  if (!at) return false
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const [b, r] = [box.getBoundingClientRect(), at.getBoundingClientRect()]
  box.scrollTo({top: box.scrollTop + r.top - b.top - (box.clientHeight - r.height) / 2, behavior: still ? 'auto' : 'smooth'})
  if (!at.hasAttribute('tabindex')) at.tabIndex = -1
  at.focus({preventScroll: true})
  if (marked) {
    clearTimeout(marked.timer)
    delete marked.el.dataset.revealed
    marked = null
  }
  if (!still) {
    at.dataset.revealed = ''
    marked = {el: at, timer: setTimeout(() => {
      delete at.dataset.revealed
      marked = null
    }, MARK_MS)}
  }
  return true
}
