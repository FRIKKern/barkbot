// Show in conversation (a Library item's second button): the Library sends the key of the message
// an item came with; the transcript scrolls that message's article to its middle, outlines it for
// about 1.5 s (no outline with reduced motion) and moves the focus to it so a screen reader reads it.
export const REVEAL_EVENT = 'barkbot:reveal'

export function reveal(key: string) {
  window.dispatchEvent(new CustomEvent<string>(REVEAL_EVENT, {detail: key}))
}

// Listens for reveal on the transcript box; returns the cleanup.
export function onReveal(box: HTMLElement, scrolled: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let marked: HTMLElement | undefined
  const unmark = () => {
    clearTimeout(timer)
    marked?.classList.remove('revealed')
    marked = undefined
  }
  const take = (e: Event) => {
    const key = (e as CustomEvent<string>).detail
    const el = [...box.querySelectorAll<HTMLElement>('[data-key]')].find((x) => x.dataset.key === key)
    if (!el) return
    unmark()
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    scrolled()
    el.scrollIntoView({block: 'center', behavior: still ? 'auto' : 'smooth'})
    if (!el.hasAttribute('tabindex')) el.tabIndex = -1
    el.focus({preventScroll: true})
    if (still) return
    marked = el
    el.classList.add('revealed')
    timer = setTimeout(unmark, 1500)
  }
  window.addEventListener(REVEAL_EVENT, take)
  return () => {
    window.removeEventListener(REVEAL_EVENT, take)
    unmark()
  }
}
