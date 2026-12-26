// The lines over the message box have the page's own colour behind them (composer.css .composer-lines::before): what lies under it can
// not be seen, so a press there presses nothing by chance, no link, no Copy and no Allow. The colour itself lets everything through, as the
// wheel and a finger's scroll must reach the conversation from there: only the press is stopped, here. Keys, and a screen reader's
// press, which has no place in the window, work as before.

/** Is this point of the window under that colour? In the soft edge over it a message is still seen. */
export function underLines(lines: Element, x: number, y: number): boolean {
  const ground = getComputedStyle(lines, '::before')
  if (!ground.content || ground.content === 'none' || ground.content === 'normal') return false // no line there
  const at = lines.getBoundingClientRect(), out = (side: string) => parseFloat(side) || 0 // how far in from the lines' own edge: less than 0 is out
  return y >= at.top && y < at.bottom - out(ground.bottom) && x >= at.left + out(ground.left) && x < at.right - out(ground.right)
}

/** Stops the presses in `convo` (main.convo) on what stands in the conversation under the lines, until the returned function is called. */
export function pressGuard(convo: HTMLElement): () => void {
  let stopped = false
  const hidden = (e: MouseEvent) => {
    const box = e.target instanceof Element ? e.target.closest('.transcript') : null
    // On the conversation itself there is nothing to press but its scroll bar.
    if (!box || box === e.target) return false
    const lines = convo.querySelector(':scope > .composer-wrap > .composer-lines')
    return !!lines && underLines(lines, e.clientX, e.clientY)
  }
  // Asked as the press begins: the focus it gives can change what the colour covers.
  const down = (e: MouseEvent) => {
    stopped = hidden(e)
    if (stopped) e.preventDefault() // no focus on what is not seen, and no words picked out there
  }
  const press = (e: MouseEvent) => {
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
  return () => {
    convo.removeEventListener('mousedown', down, true)
    convo.removeEventListener('click', press, true)
    convo.removeEventListener('auxclick', press, true)
  }
}
