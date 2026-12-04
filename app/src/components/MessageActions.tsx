// A message's actions, shown while the pointer is on its row or the focus is in it (styles/transcript.css
// .msg-actions; on a touch screen, a tap focuses the row). Copy puts the message on the clipboard as
// written, markdown kept, and reads Copied for 2 s, or Could not copy when the clipboard and the copy
// command both refuse (overlays/copied.ts). The fallback's textarea takes the focus; it comes back to
// Copy, so the row keeps its actions. A hidden status says the word to a screen reader; the button's
// name stays Copy reply / Copy message. A reply also has Quote: the whole reply goes to Prompt as '> '
// lines, through the QUOTE_EVENT a selection's Quote uses (QuoteSelection.tsx).
// The live page only: Transcript.tsx never draws them in a gate scene.
import {useCopy} from './overlays/copied'
import {QUOTE_EVENT} from './QuoteSelection'

export function MessageActions({text, reply}: {text: string; reply: boolean}) {
  const [said, copy] = useCopy()
  return (
    <div className="msg-actions" role="group" aria-label={reply ? 'Reply actions' : 'Message actions'}>
      <button type="button" className="msg-action" aria-label={reply ? 'Copy reply' : 'Copy message'} onClick={() => copy(text)}>
        {said ?? 'Copy'}
      </button>
      <span className="sr-only msg-said" role="status" aria-live="polite">
        {said ?? ''}
      </span>
      {reply && (
        <button type="button" className="msg-action" aria-label="Quote reply" onClick={() => window.dispatchEvent(new CustomEvent(QUOTE_EVENT, {detail: text}))}>
          Quote
        </button>
      )}
    </div>
  )
}
