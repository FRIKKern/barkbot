// A window that stands by a control in the panel (Voice by its row, the avatar editor by the avatar): placed as it opens,
// as the browser's window changes, as what is in it changes (each render), and as the panel scrolls, so it goes with its
// control. Once that is out of sight, under the panel's head or its tabs or below the window, it is done (`gone`), if it
// has a `gone`.
import {useLayoutEffect, useRef} from 'react'
import {outOfPanel} from '../inPanel'

export function useBeside<T extends HTMLElement>(control: string, set: (at: DOMRect, el: T) => void, gone?: () => void) {
  const ref = useRef<T>(null)
  const now = useRef({set, gone})
  now.current = {set, gone}
  const place = () => {
    const at = document.querySelector(control)?.getBoundingClientRect()
    if (ref.current && at?.height) now.current.set(at, ref.current)
  }
  useLayoutEffect(place)
  useLayoutEffect(() => {
    // Only what holds the control: the voices scroll too.
    const scrolled = (e: Event) => {
      const el = document.querySelector(control)
      if (!el || !(e.target as Node).contains(el)) return
      if (now.current.gone && outOfPanel(el)) now.current.gone()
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
