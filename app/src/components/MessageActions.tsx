// A message's actions, shown while the pointer is on its row or the focus is in it (styles/transcript.css
// .msg-actions; on a touch screen, a tap focuses the row). Copy puts the message on the clipboard as
// written, markdown kept, and reads Copied for 2 s. A reply also has Quote: the whole reply goes to
// Prompt as '> ' lines, through the QUOTE_EVENT a selection's Quote uses (QuoteSelection.tsx).
// The live page only: Transcript.tsx never draws them in a gate scene.
import {useEffect, useRef, useState} from 'react'
import {copyText} from '../chat/share'
import {QUOTE_EVENT} from './QuoteSelection'

export function MessageActions({text, reply}: {text: string; reply: boolean}) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const copy = async () => {
    if (!(await copyText(text))) return
    setCopied(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 2000)
  }
  return (
    <div className="msg-actions" role="group" aria-label={reply ? 'Reply actions' : 'Message actions'}>
      <button type="button" className="msg-action" aria-label={reply ? 'Copy reply' : 'Copy message'} onClick={copy}>
        {copied ? 'Copied' : 'Copy'}
      </button>
      {reply && (
        <button type="button" className="msg-action" aria-label="Quote reply" onClick={() => window.dispatchEvent(new CustomEvent(QUOTE_EVENT, {detail: text}))}>
          Quote
        </button>
      )}
    </div>
  )
}
