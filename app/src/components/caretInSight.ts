// Words put in the message box by the page itself (a paste: Composer.tsx onPaste) do not bring the caret into sight, as typed
// words do: thirty lines pasted stood with the last line and the caret out of sight below. Only the box scrolls, and no
// further than the caret needs, so a paste in the middle of a long draft stays in the middle.
const ROOM = 3 // a line is some points higher than its letters

/** Where the caret is drawn; null where the browser gives no place for it. */
function caret(at: Selection, box: HTMLElement): {top: number; bottom: number} | null {
  const node = at.focusNode!, range = document.createRange()
  range.setStart(node, at.focusOffset)
  range.collapse(true)
  const drawn = range.getBoundingClientRect()
  if (drawn.height) return drawn
  // On an empty line the caret has no letters round it: the line itself, or its break, has the place.
  let by: Node | null = node.childNodes[at.focusOffset] ?? node.childNodes[at.focusOffset - 1] ?? node
  for (; by && by !== box; by = by.parentElement) {
    const line = by.nodeType === 1 && (by as Element).getBoundingClientRect()
    if (line && line.height) return line
  }
  return null
}

/** Where the caret is drawn in `box`; null where it is not in it. */
export function caretIn(box: HTMLElement) {
  const at = globalThis.getSelection?.()
  return at?.focusNode && box.contains(at.focusNode) ? caret(at, box) : null
}

/** After a resize, follow only a caret in the strip just cut away. Someone may have scrolled up to read. */
export function caretInSight(box: HTMLElement, cut?: number) {
  const line = caretIn(box)
  if (!line) return
  const {top, bottom} = box.getBoundingClientRect()
  if (cut !== undefined && (line.bottom <= bottom || line.bottom > bottom + cut)) return
  if (line.bottom + ROOM > bottom) box.scrollTop += line.bottom + ROOM - bottom
  else if (line.top - ROOM < top) box.scrollTop -= top - (line.top - ROOM)
}
