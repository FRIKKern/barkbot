// Show in conversation (a Library item's second button): the Library asks, by a window event that
// carries the message's key, and the transcript answers: it scrolls the message to its middle,
// outlines it for about 1.5 s (styles/details.css; none with reduced motion) and puts the focus on
// its article, so a screen reader reads it. The article carrying the picture or file is preferred.
const EVENT = 'barkbot:reveal'
const MARK_MS = 1500

export function reveal(key: string) {
  window.dispatchEvent(new CustomEvent<string>(EVENT, {detail: key}))
}

/** Listens for reveal() on the transcript `box`; returns the unsubscribe. */
export function onReveal(box: HTMLElement): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let marked: HTMLElement | null = null
  const unmark = () => {
    clearTimeout(timer)
    marked?.classList.remove('revealed')
    marked = null
  }
  const listen = (e: Event) => {
    const key = (e as CustomEvent<string>).detail
    if (typeof key !== 'string') return
    const found = [...box.querySelectorAll<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)]
    const el = found.find((x) => x.classList.contains('turn-attached')) ?? found[0]
    if (!el) return
    unmark()
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    const r = el.getBoundingClientRect()
    const b = box.getBoundingClientRect()
    box.scrollTo({top: box.scrollTop + r.top - b.top - (box.clientHeight - r.height) / 2, behavior: still ? 'auto' : 'smooth'})
    if (!el.hasAttribute('tabindex')) el.tabIndex = -1
    el.focus({preventScroll: true})
    el.classList.add('revealed')
    marked = el
    timer = setTimeout(unmark, MARK_MS)
  }
  window.addEventListener(EVENT, listen)
  return () => {
    window.removeEventListener(EVENT, listen)
    unmark()
  }
}
