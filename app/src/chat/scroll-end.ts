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

export function followEnd(now: () => number = () => performance.now()) {
  // null: let go. Infinity: on the way to the end and not there yet, so any place short of it is not the end.
  let at: number | null = Infinity
  let wide = 0 // the column then: words above can shrink by just what pictures in sight grow, and the end stands still
  let jumping = false
  let hand = -Infinity // until when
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
    el.scrollTop = end(el, below)
    at = el.scrollTop
    wide = el.clientWidth
  }
  return {
    get following() { return at !== null },
    /** On its way down by a smooth scroll: Jump to latest is not drawn, and the places passed are not a person's. */
    get jumping() { return jumping },
    pin,
    settle: (el: Box, below = 0) => ((jumping = false), settle(el, below)),
    /** To the end from wherever this is: the next `pin` takes it there, or with `jump` a smooth scroll. */
    follow(jump = false) {
      at = Infinity
      jumping = jump
    },
    letGo() {
      at = null
      jumping = false
    },
    /** A hand on the transcript stops a jump under way; where it then stands, the next scroll says. */
    stop() { jumping = false },
    /** A hand that can move the transcript up: a wheel, a finger, a key, a pressed button (`ms` Infinity while it is held). */
    touched(ms = HAND) { hand = now() + ms },
    /** The browser's word of a scroll, whoever made it. True at the end. */
    heard(el: Box, below = 0) {
      const to = end(el, below)
      if (at !== null && at !== Infinity && !jumping && to - el.scrollTop >= 2) {
        const moved = Math.abs(to - at) >= 1 || el.clientWidth !== wide
        if (el.scrollTop > at - 1 || (moved && now() > hand)) pin(el, below)
      }
      if (jumping && Math.abs(end(el, below) - el.scrollTop) >= 2) return false
      jumping = false
      return settle(el, below)
    },
  }
}
