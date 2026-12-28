// The conversation's scroll bar (transcript.css .convo-bar), drawn by us beside the scroll box and not by the browser: the real app's goes
// down to 5 above the window's foot, behind the message box, where ours has no scroll box. So it takes no room from the messages either,
// in any browser. An older Safari with touch keeps its own bar. We draw from the scroll itself, straight on the element: React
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
  // Only the part over the scroll box can be grabbed. Leave at least 24 there even with a tall draft.
  const way = Math.min(track - long, box.clientHeight - EDGE - LEAST)
  if (way <= 0) return null
  // Safari's scroll goes past both ends and springs back.
  const part = Math.min(1, Math.max(0, box.scrollTop / run))
  const origin = EDGE + way * part // round only for drawing and hit testing: half a pixel can move the text a page
  return {top: Math.round(origin), origin, long, run, way}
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
  let grip: {id: number; offset: number} | null = null
  const down = (e: PointerEvent) => {
    if (grip || e.target !== box || e.pointerType === 'touch' || e.button !== 0 || e.ctrlKey) return
    const at = barOf(box, convo.clientHeight), r = convo.getBoundingClientRect(), y = e.clientY - r.top
    if (!at || r.right - e.clientX > GRAB || y < at.top || y > at.top + at.long) return
    box.setPointerCapture(e.pointerId)
    grip = {id: e.pointerId, offset: y - at.origin}
    bar.toggleAttribute('data-held', true)
    box.scrollTo({top: box.scrollTop, behavior: 'instant'}) // a smooth scroll under way ends here
    taken()
  }
  // Reckoned anew at each move: a row first drawn on the way can make the conversation longer.
  const move = (e: PointerEvent) => {
    if (!grip || grip.id !== e.pointerId) return
    const at = barOf(box, convo.clientHeight)
    if (at) box.scrollTop = ((e.clientY - convo.getBoundingClientRect().top - grip.offset - EDGE) / at.way) * at.run
  }
  // No words are marked by the drag, and what has the focus keeps it.
  const press = (e: MouseEvent) => {
    if (grip && e.button === 0) e.preventDefault()
  }
  const letGo = (e?: PointerEvent) => {
    if (e && e.pointerId !== grip?.id) return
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
  box.addEventListener('pointercancel', letGo, on)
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
