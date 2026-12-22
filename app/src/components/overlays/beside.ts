// A window that stands by a control in the panel (Voice by its row, the avatar editor by the avatar): placed as it opens,
// as the browser's window changes, and as the panel scrolls, so it goes with its control. Once that is out of sight,
// under the panel's head or its tabs or below the window, it is done (`gone`).
import {useLayoutEffect, useRef} from 'react'

export function useBeside<T extends HTMLElement>(control: string, set: (at: DOMRect, el: T) => void, gone?: () => void) {
  const ref = useRef<T>(null)
  const now = useRef({set, gone})
  now.current = {set, gone}
  useLayoutEffect(() => {
    const place = () => {
      const at = document.querySelector(control)?.getBoundingClientRect()
      if (ref.current && at?.height) now.current.set(at, ref.current)
    }
    place()
    // Only what holds the control: the voices scroll too.
    const scrolled = (e: Event) => {
      const el = document.querySelector(control)
      if (!el || !(e.target as Node).contains(el)) return
      const at = el.getBoundingClientRect(), panel = el.closest('.details-body')
      // The cards go in under the tabs; what stands over the tabs goes in under the head.
      const top = (el.closest('.tabpanel') ? panel?.querySelector('.tabs-row')?.getBoundingClientRect().bottom : panel?.getBoundingClientRect().top) ?? 0
      if (at.bottom <= top || at.top >= innerHeight) now.current.gone?.()
      else place()
    }
    addEventListener('resize', place)
    addEventListener('scroll', scrolled, true)
    return () => {
      removeEventListener('resize', place)
      removeEventListener('scroll', scrolled, true)
    }
  }, [control])
  return ref
}
