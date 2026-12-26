// A finger on an iPhone and an iPad, whose browser never sends `contextmenu`: held still it opens something, and moved after that it lifts what
// it is on and carries it. Everywhere else the browser does both by itself, and nothing here does anything.
import {appleTouch} from '../chat/apple-touch'

/** How long the finger rests, in ms, and how far it may drift, in px: more is a scroll before that, and a move after it. */
export const PRESS = 500
export const DRIFT = 10

type Finger = {touches: {length: number; [n: number]: {clientX: number; clientY: number}}}
type Touching = Finger & {currentTarget: Element; preventDefault: () => void}
type Moving = Finger & {cancelable: boolean; preventDefault: () => void}

/** What a finger carries, by how far down the window it is: taken, moved, and let go, to stay there or to go back. */
export type Lift = {take: (y: number) => void; to: (y: number) => void; drop: (stays: boolean) => void}

/** The handlers for one control, and `end` for when it goes away. `open` runs while the finger still rests; `lift` answers what a finger that
 *  then moves carries, if anything. `move` is for a listener of its own that is not passive, or the browser scrolls instead: React's are passive. */
export function longPress(open: () => void, lift?: () => Lift | undefined) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let from: {x: number; y: number} | null = null // where it was set down, and once it has opened something, where it rested then
  let at = {x: 0, y: 0} // where it is
  let opened = false
  let lifted: Lift | null = null
  let row: HTMLElement | null = null
  const letGo = (stays: boolean) => {
    const was = lifted
    lifted = null
    was?.drop(stays)
  }
  // The page is hidden (a call, another app) and the browser may tell nothing of the finger: as when it takes the finger.
  const hidden = () => {
    if (document.visibilityState === 'hidden') end()
  }
  const end = () => {
    document.removeEventListener('visibilitychange', hidden)
    clearTimeout(timer)
    letGo(false)
    from = null
    opened = false
    if (row) row.draggable = true
    row = null
  }
  return {
    end,
    move: (e: Moving) => {
      if (!from || !e.touches.length) return
      const {clientX: x, clientY: y} = e.touches[0]
      const far = Math.hypot(x - from.x, y - from.y) > DRIFT
      if (!opened) {
        at = {x, y}
        if (far) clearTimeout(timer)
        return
      }
      // A move that can no longer be stopped is a scroll the browser has begun: that one is left to it.
      if (!e.cancelable) return
      e.preventDefault()
      if (!lifted && far) {
        lifted = lift?.() ?? null
        lifted?.take(from.y)
      }
      lifted?.to(y)
    },
    on: {
      // A second finger on the control puts back what the first one carries.
      onTouchStart: (e: Touching) => {
        end()
        if (!appleTouch() || e.touches.length !== 1) return
        document.addEventListener('visibilitychange', hidden)
        from = at = {x: e.touches[0].clientX, y: e.touches[0].clientY}
        // A finger held on something that can be dragged lifts it there, at about the same time: not while this finger is down, or the browser
        // takes the finger and the menu stands there alone.
        row = e.currentTarget.closest<HTMLElement>('[draggable=true]')
        if (row) row.draggable = false
        const el = e.currentTarget, top = el.getBoundingClientRect().top
        timer = setTimeout(() => {
          if (Math.abs(el.getBoundingClientRect().top - top) > 1) return // the list moves under the finger
          opened = true
          from = at
          open()
        }, PRESS)
      },
      // The finger that opened something presses nothing as it leaves.
      onTouchEnd: (e: Touching) => {
        if (opened) e.preventDefault()
        letGo(true)
        end()
      },
      onTouchCancel: end,
    },
  }
}
