// Whether the transcript follows its end, and where it then last stood: one value, so the two cannot come apart
// (Transcript.tsx; scripts/scroll-end.test.mjs runs it in Node through the courses a person and a page can take).
// The browser tells of a scroll a frame after it was made, and by then the conversation may have grown, or its room shrunk.
// Found where it last stood, or further down (the browser's own step when something above grows), nobody has scrolled up, and
// the end is kept. Found higher, it is taken for a person, and they are let go. Not always rightly: when the words above
// shrink while pictures in sight grow, as when the panel closes, the browser's own step is up. For one who has let go, the browser
// itself keeps the message at the top in its place (scroll anchoring).
type Box = Pick<HTMLElement, 'scrollTop' | 'scrollHeight' | 'clientHeight'>

export function followEnd() {
  // null: let go. Infinity: on the way to the end and not there yet, so any place short of it is not the end.
  let at: number | null = Infinity
  let jumping = false
  // `below` (gate scenes): how far over its end the transcript is drawn.
  const end = (el: Box, below: number) => el.scrollHeight - el.clientHeight - below
  // Here is the end, or it is not and we have let go. The end itself is kept, not the place: slow steps up add up.
  const settle = (el: Box, below: number) => {
    const here = Math.abs(end(el, below) - el.scrollTop) < 2
    at = here ? end(el, below) : null
    return here
  }
  const pin = (el: Box, below = 0) => {
    el.scrollTop = end(el, below)
    at = el.scrollTop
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
    hand() { jumping = false },
    /** The browser's word of a scroll, whoever made it. True at the end. */
    heard(el: Box, below = 0) {
      if (at !== null && !jumping && el.scrollTop > at - 1 && end(el, below) - el.scrollTop >= 2) pin(el, below)
      if (jumping && Math.abs(end(el, below) - el.scrollTop) >= 2) return false
      jumping = false
      return settle(el, below)
    },
  }
}
