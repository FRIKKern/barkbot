// The lines over the message box have the page's own colour behind them (composer.css .composer-lines::before): what lies under it can
// not be seen, so a press there presses nothing by chance, no link, no Copy and no Allow. The colour itself lets everything through, as the
// wheel and a finger's scroll must reach the conversation from there: only the press is stopped, here. Nor does the pointer show a hand
// there, or a right click or a long press open the browser's menu for what is not seen. Keys, and a screen reader's press, which has no
// place in the window, work as before.

/** Is this point of the window under that colour? In the soft edge over it a message is still seen. */
export function underLines(lines: Element, x: number, y: number): boolean {
  const at = lines.getBoundingClientRect()
  if (y < at.top) return false // most of the conversation: asked for every move of the pointer, so the style is not
  const ground = getComputedStyle(lines, '::before')
  if (!ground.content || ground.content === 'none' || ground.content === 'normal') return false // no line there
  const out = (side: string) => parseFloat(side) || 0 // how far in from the lines' own edge: less than 0 is out
  return y < at.bottom - out(ground.bottom) && x >= at.left + out(ground.left) && x < at.right - out(ground.right)
}

/** Stops the presses in `convo` (main.convo) on what stands in the conversation under the lines over the message box (`wrap`, .composer-wrap),
 *  until the returned function is called. */
export function pressGuard(convo: HTMLElement, wrap: HTMLElement): () => void {
  let stopped = false
  let unseen = false // the press now going on began on something hidden: it opens no menu
  let marked: Element | null = null
  let last: [number, number] | null = null // where the pointer was last
  // Looked for from the message box, which has them near: from the conversation it is past every message in it, at each move.
  const over = () => wrap.querySelector(':scope > .composer-lines')
  const hides = (on: EventTarget | null, x: number, y: number) => {
    const box = on instanceof Element ? on.closest('.transcript') : null
    // On the conversation itself there is nothing to press but its scroll bar.
    if (!box || box === on) return false
    const lines = over()
    return !!lines && underLines(lines, x, y)
  }
  const hidden = (e: MouseEvent) => hides(e.target, e.clientX, e.clientY)
  const mark = (el: Element | null) => {
    if (el === marked) return
    marked?.removeAttribute('data-under')
    el?.setAttribute('data-under', '')
    marked = el
  }
  // What the pointer is on, while it is hidden, says so, and wears the plain arrow (composer.css). A scroll under a pointer that stands
  // still brings no move, but it does say what comes under it.
  const point = (e: MouseEvent) => {
    last = [e.clientX, e.clientY]
    mark(hidden(e) ? (e.target as Element) : null)
  }
  // Nor does a line that comes or goes there bring one: then the lines have another size, and what is at that place is asked for once.
  const again = () => {
    if (!last) return
    const on = document.elementFromPoint(...last)
    mark(hides(on, ...last) ? on : null)
  }
  // The box may be on its way to a new height with them (boxMoves.ts), and the lines on it: once more where they stop. A move that is
  // begun anew ends the first one early.
  const settle = () => {
    again()
    for (const move of wrap.querySelector(':scope > .composer')?.getAnimations?.() ?? []) move.finished.then(again, settle)
  }
  const lines = over(), size = lines && typeof ResizeObserver === 'function' ? new ResizeObserver(settle) : null
  if (lines) size?.observe(lines)
  // A finger's long press has no mousedown before its menu, only this.
  const begin = (e: MouseEvent) => {
    unseen = hidden(e)
    point(e)
  }
  const byKey = () => {
    unseen = false
  }
  const menu = (e: MouseEvent) => {
    if (unseen) e.preventDefault()
    unseen = false
  }
  // Asked as the press begins: the focus it gives can change what the colour covers.
  const down = (e: MouseEvent) => {
    stopped = hidden(e)
    if (stopped) e.preventDefault() // no focus on what is not seen, and no words picked out there
  }
  const press = (e: MouseEvent) => {
    if (e.type === 'click') unseen = false // a press that asked for no menu is over; a right one's auxclick may come before its menu
    if (!stopped || !e.detail) return // 0: a key's, or a screen reader's
    stopped = false
    e.preventDefault()
    e.stopPropagation()
    // To the rest of the page it is a press on the conversation all the same: an open menu closes.
    if (e.type === 'click') convo.dispatchEvent(new MouseEvent('click', {bubbles: true, detail: e.detail, clientX: e.clientX, clientY: e.clientY}))
  }
  convo.addEventListener('mousedown', down, true)
  convo.addEventListener('click', press, true)
  convo.addEventListener('auxclick', press, true)
  convo.addEventListener('pointerdown', begin, true)
  convo.addEventListener('keydown', byKey, true)
  convo.addEventListener('contextmenu', menu, true)
  convo.addEventListener('mousemove', point, true)
  convo.addEventListener('mouseover', point, true)
  return () => {
    size?.disconnect()
    last = null // a move still to end finds nothing to ask
    mark(null)
    convo.removeEventListener('mousedown', down, true)
    convo.removeEventListener('click', press, true)
    convo.removeEventListener('auxclick', press, true)
    convo.removeEventListener('pointerdown', begin, true)
    convo.removeEventListener('keydown', byKey, true)
    convo.removeEventListener('contextmenu', menu, true)
    convo.removeEventListener('mousemove', point, true)
    convo.removeEventListener('mouseover', point, true)
  }
}
