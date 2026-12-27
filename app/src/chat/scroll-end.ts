// Whether the transcript follows its end, and where it then last stood: one value, so the two cannot come apart
// (Transcript.tsx; scripts/scroll-end.test.mjs runs it in Node through the courses a person and a page can take).
// The browser tells of a scroll a frame after it was made, and by then the conversation may have grown, or its room shrunk.
// The browser also moves the scroll by itself: down when something above grows, up when it shrinks. So where it stands says who
// moved it only while the end is where it was and the column as wide. Has either changed since, it takes a hand just before (`touched`) to be let go:
// without one the end is followed, whichever way the place has gone. For one who has let go, the browser itself keeps the
// message at the top in its place (scroll anchoring).
type Box = Pick<HTMLElement, 'scrollTop' | 'scrollHeight' | 'clientHeight' | 'clientWidth'>

/** How long a hand counts, in ms. The word of a scroll comes a frame after the hand that made it, and a frame may take 150 on a
 *  slow machine; from a wheel or a finger at rest to a press on something that moves the panel takes a person longer. A
 *  trackpad's momentum sends wheels of its own to its end, so each of them counts anew. */
export const HAND = 250

/** How long the word of a wheel's own scroll is waited for, in ms: a page that is busy as the panel moves can be this late. No
 *  longer, for a wheel may also scroll nothing, and then no word comes. */
export const WORD = 1000

/** How often a jump under way is looked at (`arrive`), in ms: longer than a slow machine takes to start a smooth scroll. */
export const LOOK = 400
/** How far a wheel, or the conversation itself, goes up before it stops a jump, in px: one slow notch of a mouse is 4. */
const TURN = 4
/** How far a finger moves before it stops a jump, in px: a tap drifts by a few. */
const MOVE = 8

const UP_KEYS = new Set(['ArrowUp', 'PageUp', 'Home'])
/** A key that scrolls the conversation up. Space goes down; with Shift it goes up. */
export const goesUp = (e: {key: string; shiftKey: boolean}) => UP_KEYS.has(e.key) || (e.key === ' ' && e.shiftKey)
const DOWN_KEYS = new Set(['ArrowDown', 'PageDown', 'End', ' '])
type Key = {key: string; shiftKey: boolean; altKey: boolean; ctrlKey: boolean; metaKey: boolean}

export function followEnd(now: () => number = () => performance.now()) {
  // null: let go. Infinity: on the way to the end and not there yet, so any place short of it is not the end.
  let at: number | null = Infinity
  let wide = 0 // the column then: words above can shrink by just what pictures in sight grow, and the end stands still
  let jumping = false
  let hand = -Infinity // until when
  let up = false // a wheel has gone up at the end, and the browser has not told of its scroll yet
  let late = -Infinity // until when that is waited for
  let rise = 0 // how far the wheel has gone up since the jump, steps down taken off, never below 0
  let finger = 0 // where the finger came down
  let far = -Infinity // the furthest down a jump has been, since the end or the width last changed
  let last = {to: 0, wide: 0} // the end and the width then
  // `below` (gate scenes): how far over its end the transcript is drawn.
  const end = (el: Box, below: number) => el.scrollHeight - el.clientHeight - below
  // Here is the end, or it is not and we have let go. The end itself is kept, not the place: slow steps up add up.
  const settle = (el: Box, below: number) => {
    const here = Math.abs(end(el, below) - el.scrollTop) < 2
    at = here ? end(el, below) : null
    wide = el.clientWidth
    return here
  }
  const pin = (el: Box, below = 0) => {
    // The page may measure itself between a wheel up and the word of it: they have already gone up, and are not taken back.
    if (up && now() <= late && at !== null && at !== Infinity && el.scrollTop < at - 1 && end(el, below) - el.scrollTop >= 2) {
      up = false
      at = null
      return
    }
    el.scrollTop = end(el, below)
    at = el.scrollTop
    wide = el.clientWidth
  }
  return {
    get following() { return at !== null },
    /** On its way down by a smooth scroll: Jump to latest is not drawn, and the places passed are not a person's. */
    get jumping() { return jumping },
    pin,
    settle: (el: Box, below = 0) => ((jumping = up = false), settle(el, below)),
    /** To the end from wherever this is: the next `pin` takes it there, or with `jump` a smooth scroll. */
    follow(jump = false) {
      at = Infinity
      up = false
      jumping = jump
      rise = 0
      far = -Infinity
    },
    letGo() {
      at = null
      jumping = up = false
    },
    /** A wheel's step. True when it stops a jump under way: the wheel has gone up, whatever small steps down are mixed in. Steps
     *  down count only against the ones up before them, so a long spin down never has to be made up for. `scrolls` false: it may well
     *  not scroll the transcript (sideways, a pinch), so no word of it is waited for. */
    wheel(deltaY: number, scrolls = true) {
      if (!jumping) {
        if (deltaY && scrolls) {
          up = deltaY < 0 && at !== null && at > 0 && at !== Infinity // nothing to scroll: no word will come
          late = now() + WORD
        }
        return false
      }
      rise = Math.max(0, rise - deltaY)
      return rise >= TURN
    },
    /** A finger comes down on the transcript. That alone stops nothing: it may be the second tap on Jump to latest. */
    fingerDown(y: number) { finger = y },
    /** It moves. True when that stops a jump under way. */
    fingerMoved(y: number) { return jumping && Math.abs(y - finger) >= MOVE },
    /** A key that only goes the way a jump under way is going already: it is to be kept from the browser. The browser would drop the
     *  jump for a step of its own, reckoned from where the page last knew the conversation to be. On a busy machine the jump is
     *  further on by then: the step first goes back up, and that looks like somebody going up (`heard`). */
    goesOn: (e: Key) => jumping && DOWN_KEYS.has(e.key) && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey,
    /** Sees a jump all the way. The browser may drop its smooth scroll for a tap, a wheel or a key that did not stop the jump: once
     *  it comes no nearer from one look to the next, it goes the rest of the way here, and `landed` is told. */
    arrive(el: Box, below: number, landed: (atEnd: boolean) => void, later: (look: () => void, ms: number) => unknown = setTimeout) {
      let left = Infinity
      const look = () => {
        if (!jumping) return
        const was = left
        left = end(el, below) - el.scrollTop
        if (left <= was - 1) return void later(look, LOOK)
        pin(el, below)
        jumping = false
        landed(settle(el, below))
      }
      look()
    },
    /** A hand that can move the transcript up: a wheel, a finger, a key, a pressed button (`ms` Infinity while it is held). */
    touched(ms = HAND) { hand = now() + ms },
    /** The browser's word of a scroll, whoever made it. True at the end. */
    heard(el: Box, below = 0) {
      const to = end(el, below)
      // A jump only goes down. Up, with the end and the column as they were, somebody has moved it: the scroll bar, a screen reader,
      // a middle click. Has either changed, it may be the browser's own step, unless a button is held.
      if (jumping) {
        if (hand !== Infinity && (Math.abs(to - last.to) >= 1 || el.clientWidth !== last.wide)) far = -Infinity
        last = {to, wide: el.clientWidth}
        far = Math.max(far, el.scrollTop)
        if (el.scrollTop <= far - TURN) jumping = false
      }
      if (at !== null && at !== Infinity && !jumping && to - el.scrollTop >= 2) {
        const moved = Math.abs(to - at) >= 1 || el.clientWidth !== wide
        const theirs = (up && now() <= late) || now() <= hand
        if (el.scrollTop !== at) up = false // told of
        if (el.scrollTop > at - 1 || (moved && !theirs)) pin(el, below)
      } else if (el.scrollTop !== at) up = false
      if (jumping && Math.abs(end(el, below) - el.scrollTop) >= 2) return false
      jumping = false
      return settle(el, below)
    },
  }
}
