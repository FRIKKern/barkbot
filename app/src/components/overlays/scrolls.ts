// What scrolls in a dialog and holds no control (Shortcuts' list, Get mobile's middle) is a Tab stop, so that its last words are
// reached without a mouse, but only while there is something to scroll: else it is a stop with nothing in it. The window can change
// size while the dialog is open. scripts/lib/overlay-hold.mjs holds it.
import {useLayoutEffect, useRef, useState} from 'react'

/** `box`: the ref of what scrolls. `scrolls`: its content is higher than it is now. */
export function useScrolls() {
  const box = useRef<HTMLDivElement>(null)
  const [scrolls, setScrolls] = useState(false)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => {
      const now = el.scrollHeight > el.clientHeight + 1 // one may be rounding
      // The stop goes with the focus on it: the dialog takes it, or the next key would be the page's.
      if (!now && document.activeElement === el) el.closest<HTMLElement>('[role=dialog]')?.focus()
      setScrolls(now)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    for (const part of el.children) watch.observe(part)
    return () => watch.disconnect()
  }, [])
  return {box, scrolls}
}
