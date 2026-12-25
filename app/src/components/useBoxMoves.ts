// The message box moves to its new height (boxMoves.ts): asked after every drawing, and as something is typed. A new line
// at the end changes no words (Composer.tsx read), so nothing is drawn anew for it, and the box would jump.
import {useLayoutEffect, useState, type RefObject} from 'react'
import {boxMoves} from './boxMoves'

export function useBoxMoves(box: RefObject<HTMLElement | null>, on: boolean) {
  const [moves] = useState(boxMoves)
  useLayoutEffect(() => { if (on) moves(box.current) })
  useLayoutEffect(() => {
    const el = box.current
    if (!on || !el) return
    const typed = () => moves(el)
    el.addEventListener('input', typed)
    return () => el.removeEventListener('input', typed)
  }, [on])
}
