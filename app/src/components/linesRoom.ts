// The lines over the message box (composer.css .composer-lines) lie over the conversation's foot. What they need past the 52 there is
// `--over`, room after the last words (transcript.css): one at the end stays there, the words now above the lines, and one who has
// scrolled up is not moved. It is drawn after the column, so neither box Transcript.tsx watches changes size with it.

/** Gives the conversation (`el`) that room for as long as the lines need it, until the returned function is called. `moved`: it changed.
 *  Counted again when the lines have another size, and when a line comes, goes or says something else: in a low window they are held to
 *  one height, so "Removed" could go with nothing changing size, and the last words stood a row too high. And when the conversation has
 *  another height: the room is never more than leaves 60 at its top, and a low window made a little higher or lower keeps the lines' size.
 *  `foot`: what stands in the foot itself, the working line (Transcript.tsx). Alone it fits there; with lines, both need their room. */
export function linesRoom(el: HTMLElement, lines: Element, moved: () => void, foot = 0): () => void {
  if (typeof ResizeObserver === 'undefined') return () => {}
  let over = 0
  const fit = () => {
    // Their whole words, and as high as they may stand at the end: 6 over the box, 60 from the top. Not the height they have now:
    // in a low window that is less while Jump to latest shows, and the end would move as one leaves it.
    const tall = [...lines.children].reduce((sum, line) => sum + line.scrollHeight, 0)
    const now = Math.max(0, Math.min(tall + (tall ? foot : 0) + 6, el.clientHeight - 60) - 52)
    if (now === over) return
    over = now
    el.style.setProperty('--over', `${over}px`)
    moved()
  }
  fit()
  const size = new ResizeObserver(fit), words = new MutationObserver(fit)
  size.observe(lines)
  size.observe(el)
  words.observe(lines, {childList: true, characterData: true, subtree: true})
  return () => {
    size.disconnect()
    words.disconnect()
    el.style.removeProperty('--over')
  }
}
