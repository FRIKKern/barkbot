// The message box puts its words beside its buttons or over them (boxWords.ts), and moves to its new height (boxMoves.ts): asked
// after every drawing, and as something is typed. A new line at the end changes no words (Composer.tsx read), so nothing is drawn
// anew for it, and the box would jump. `on`: it moves; the picture viewer's box is at its new height at once.
import {useLayoutEffect, useState, type RefObject} from 'react'
import {boxMoves} from './boxMoves'
import {placeWords} from './boxWords'

export function useBoxMoves(box: RefObject<HTMLElement | null>, words: RefObject<HTMLElement | null>, on: boolean) {
  const [moves] = useState(boxMoves)
  const drawn = () => {
    placeWords(box.current, words.current)
    if (on) moves(box.current, words.current)
  }
  useLayoutEffect(drawn)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    el.addEventListener('input', drawn)
    return () => el.removeEventListener('input', drawn)
  }, [on])
  // The room or the letters changed and nothing was drawn anew: a window or the panel beside it, the text size, the font come late.
  // Not the box itself is watched but what it stands in, whose size the box does not change.
  useLayoutEffect(() => {
    const room = typeof ResizeObserver === 'function' && box.current?.closest('.convo, .viewer')
    if (!room) return
    const size = new ResizeObserver(drawn), text = new MutationObserver(drawn)
    size.observe(room)
    text.observe(document.documentElement, {attributeFilter: ['data-text']})
    void document.fonts?.ready.then(drawn)
    return () => (size.disconnect(), text.disconnect())
  }, [on])
}
