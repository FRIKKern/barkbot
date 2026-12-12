// Puts text on the clipboard and answers whether it got there. Given an HTML form too, and where the
// browser has ClipboardItem, both go as one item (a rich editor pastes the HTML, a plain field the text). Where the page has no clipboard API
// (BarkBot over plain http from another computer) or it refuses, a hidden textarea and the old copy
// command, as a code block's Copy does (components/CodeBlock.tsx).
// The textarea takes the focus to be copied from; the focus goes back to what held it just before, in
// the same task, before anything else can run. So no caller moves the focus after the await: a person
// who Tabbed to Prompt or clicked into another field while the clipboard was answering keeps that focus
// («WCAG 2.4.3»: no oracle capture holds a slow copy, so this is ours, not a parity change).
// No imports, so scripts/copy-focus.test.mjs runs it in Node.
export async function copyText(text: string, html?: string): Promise<boolean> {
  try {
    if (html && typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard?.write === 'function')
      await navigator.clipboard.write([new ClipboardItem({'text/plain': new Blob([text], {type: 'text/plain'}), 'text/html': new Blob([html], {type: 'text/html'})})])
    else await navigator.clipboard.writeText(text)
    return true
  } catch {
    return copyByCommand(text)
  }
}

// The old copy command, through a hidden textarea. Read where the focus is now, after the clipboard's
// await, never before it: that is where the person is.
function copyByCommand(text: string): boolean {
  const had = document.activeElement
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none'
  document.body.append(area)
  area.select()
  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    area.remove()
    // A blur handler may have removed what had the focus (a menu that closes on focusout): then it stays where it fell.
    if (had instanceof HTMLElement && had !== document.body && had.isConnected && document.activeElement !== had) had.focus()
  }
}
