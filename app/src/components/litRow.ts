// The mouse on a row of a menu that keeps the focus on its lit row (TileMenu.tsx Menu, ConnectApps.tsx Bot templates): the
// row under it takes the focus, but only when a person moves the mouse or turns the wheel. A menu opened with a key can come
// up under a mouse that lies still, and the browser tells that row "enter" all the same: before, it took the focus from the
// first row, so Enter picked, say, Turn off desktop alerts in place of Open. A key that scrolls the rows under a still mouse
// brings an "enter" too. A finger lights nothing: it picks the row it taps. As in Go to bot (Switcher.tsx).
import {useEffect, useRef, type MouseEvent, type PointerEvent} from 'react'
import {byHand} from './tips'

/** `open`: the menu shows. Spread the answer onto each of its rows. */
export function useLitRow(open = true) {
  const wheeled = useRef(false) // what moved the rows last was the wheel, not a key
  const turned = useRef(0) // when the wheel last turned: a key ends it until it has rested, as a trackpad rolls on by itself
  useEffect(() => {
    if (!open) return
    const wheel = (e: WheelEvent) => {
      if (e.timeStamp - turned.current > 200) wheeled.current = true
      turned.current = e.timeStamp
    }
    const key = () => void (wheeled.current = false)
    // The whole page's wheel: turned beside the menu it can bring the menu in under the mouse as well.
    document.addEventListener('wheel', wheel, {capture: true, passive: true})
    document.addEventListener('keydown', key, true)
    return () => {
      wheeled.current = false
      document.removeEventListener('wheel', wheel, true)
      document.removeEventListener('keydown', key, true)
    }
  }, [open])
  return {
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType !== 'touch' && byHand() && document.activeElement !== e.currentTarget) e.currentTarget.focus()
    },
    // Under the mouse, so in sight already: the focus does not scroll against the wheel.
    onMouseEnter: (e: MouseEvent<HTMLElement>) => {
      if (wheeled.current) e.currentTarget.focus({preventScroll: true})
    },
  }
}
