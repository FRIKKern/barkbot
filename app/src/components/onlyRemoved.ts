// In a very low window, with Find open and files waiting, the red line over the message box and "Removed <name>" had no room for both and
// went up over Find's bar. "Removed" with its Undo is there for 5 seconds only, so it is seen alone then, and the red line after it. The
// red line is still in the page meanwhile, so a screen reader has it (composer.css .composer-lines[data-one]).

/** Keeps the red line out of sight while the line with Undo (`row`) has no room over it, in the message box's place (`wrap`), until the
 *  returned function is called. Asked again when that room changes: the window, the box's own height, or Find's bar or Jump to latest, which
 *  come and go beside the box in the conversation and move the lines (composer.css --under and --up). */
export function onlyRemoved(row: HTMLElement, wrap: HTMLElement): () => void {
  const lines = row.parentElement, convo = wrap.parentElement
  if (!lines || !convo) return () => {}
  const look = () => {
    lines.removeAttribute('data-one')
    // The lines stand on one another from the box up, "Removed" at the top: what they have no room for goes out over their own edge.
    if (row.getBoundingClientRect().top < lines.getBoundingClientRect().top - 0.5) lines.setAttribute('data-one', '')
  }
  look()
  // Not the lines themselves are watched: their size changes with the answer.
  const size = new ResizeObserver(look), beside = new MutationObserver(look)
  size.observe(wrap)
  beside.observe(convo, {childList: true})
  window.addEventListener('resize', look)
  return () => {
    size.disconnect()
    beside.disconnect()
    window.removeEventListener('resize', look)
    lines.removeAttribute('data-one')
  }
}
