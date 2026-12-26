// The conversation's scroll bar (transcript.css .convo-bar), drawn by us beside the scroll box and not by the browser: the real app's goes
// down to 5 above the window's foot, behind the message box, where ours has no scroll box. So it takes no room from the messages either,
// in any browser, and the browser's own bar stays hidden as before. It is drawn from the scroll itself, straight on the element: React
// draws nothing for it.

/** Free above and under the bar in the conversation's column, in px (1.11.1: it ends at 755 of 760). */
const EDGE = 5
/** The shortest it gets, however long the conversation. Ours: the real one's is not recorded. */
const LEAST = 24
/** How far in from the column's right edge a press takes the bar: its 6 and the 1 on each side of it. */
const GRAB = 8

/** Where the bar stands in a column `whole` high, or null when all the messages fit. The scroll box ends above the message box; the bar
 *  is as long as if the box went on to the column's foot, as the real one does. */
export function barOf(box: Pick<HTMLElement, 'scrollTop' | 'scrollHeight' | 'clientHeight'>, whole: number) {
  const run = box.scrollHeight - box.clientHeight, track = whole - 2 * EDGE
  if (run <= 1 || track <= LEAST) return null
  const long = Math.max(LEAST, Math.round((track * whole) / (whole + run)))
  // Safari's scroll goes past both ends and springs back.
  const part = Math.min(1, Math.max(0, box.scrollTop / run))
  return {top: EDGE + Math.round((track - long) * part), long, run, way: track - long}
}

/** Draws `bar` for the conversation `box` in its column until the returned function is called. `taken`: somebody has taken hold of it. */
export function convoBar(box: HTMLElement, bar: HTMLElement, taken: () => void): () => void {
  const convo = box.closest<HTMLElement>('.convo')
  if (!convo || typeof ResizeObserver === 'undefined') return () => {}
  const draw = () => {
    const at = barOf(box, convo.clientHeight)
    bar.style.height = `${at?.long ?? 0}px`
    bar.style.transform = `translateY(${at?.top ?? 0}px)`
  }
  // There for a mouse only. Asked of each pointer and not of the screen: a laptop can have both, and after a tap the browser
  // says the finger's place is still pointed at.
  const seen = (e: PointerEvent) => {
    bar.toggleAttribute('data-mouse', e.pointerType !== 'touch')
  }
  // The bar itself takes no press: one on it lands in the conversation's empty edge, and is the bar's only there. One on the message box,
  // a message or a button is never looked at.
  let grip: number | null = null // how far down the bar it is held
  const down = (e: PointerEvent) => {
    grip = null
    if (e.target !== box || e.pointerType === 'touch' || e.button !== 0 || e.ctrlKey) return
    const at = barOf(box, convo.clientHeight), r = convo.getBoundingClientRect(), y = e.clientY - r.top
    if (!at || r.right - e.clientX > GRAB || y < at.top || y > at.top + at.long) return
    grip = y - at.top
    box.setPointerCapture(e.pointerId)
    bar.toggleAttribute('data-held', true)
    box.scrollTo({top: box.scrollTop, behavior: 'instant'}) // a smooth scroll under way ends here
    taken()
  }
  // Reckoned anew at each move: a row first drawn on the way can make the conversation longer.
  const move = (e: PointerEvent) => {
    if (grip === null) return
    const at = barOf(box, convo.clientHeight)
    if (at && at.way > 0) box.scrollTop = ((e.clientY - convo.getBoundingClientRect().top - grip - EDGE) / at.way) * at.run
  }
  // No words are marked by the drag, and what has the focus keeps it.
  const press = (e: MouseEvent) => {
    if (grip !== null) e.preventDefault()
  }
  const letGo = () => {
    grip = null
    bar.removeAttribute('data-held')
  }
  const stop = new AbortController(), on = {signal: stop.signal}, idle = {signal: stop.signal, passive: true}
  box.addEventListener('scroll', draw, idle)
  convo.addEventListener('pointerover', seen, idle)
  convo.addEventListener('pointermove', seen, idle)
  box.addEventListener('pointerdown', down, on)
  box.addEventListener('pointermove', move, idle)
  box.addEventListener('mousedown', press, on)
  box.addEventListener('lostpointercapture', letGo, on)
  // The window's size, the message box growing, a message that comes.
  const size = new ResizeObserver(draw)
  size.observe(box)
  if (box.firstElementChild) size.observe(box.firstElementChild)
  // The room after the last words (linesRoom.ts sets --over on the box): the conversation is longer or shorter, and neither of those two
  // has another size, nor need anything scroll.
  const room = new MutationObserver(draw)
  room.observe(box, {attributes: true, attributeFilter: ['style']})
  draw()
  return () => {
    stop.abort()
    size.disconnect()
    room.disconnect()
    letGo()
  }
}
