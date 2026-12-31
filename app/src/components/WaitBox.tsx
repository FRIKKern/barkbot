import {useLayoutEffect, useRef, useState} from 'react'
import {openingDraft} from '../chat/outbox'
import {caretOf} from '../chat/typing-on'
import {filesOnly, placeholderFor, takeBox, useTypeToBox, type OnPaste, type Prompt} from './Composer'
import {caretInSight} from './caretInSight'

type Props = {
  target: string
  name: string
  focus: {current: boolean}
  sendWithCmd: boolean
  spellCheck: boolean
  onLeft: (text: string) => void
}

/** The picked bot's first Prompt. Only its own page may take it (typing-on.ts).
 *  No send, even if that page comes while Enter is held. */
export function WaitBox({target, name, focus, sendWithCmd, spellCheck, onLeft}: Props) {
  const box = useRef<HTMLDivElement>(null)
  // Losing focus need not mean the browser sent compositionend.
  const unfinished = useRef(false)
  const down = useRef(false), enter = useRef(false)
  const [note, setNote] = useState('')
  const [announce, setAnnounce] = useState(false)
  const file = () => setNote(`${name} is still opening. Add the file again then.`)
  const onPaste = useRef<OnPaste['current']>(null)
  useTypeToBox(box, true, onPaste)
  useLayoutEffect(() => {
    const el: Prompt = box.current!
    const keep = openingDraft(target)
    const changed = () => keep(el.innerText.trim())
    changed() // layout can start again with the same nodes
    el.addEventListener('input', changed)
    // Take the last edit before a browser without locks marks this page's boxes as left.
    window.addEventListener('pagehide', changed, true)
    window.addEventListener('pageshow', changed)
    if (focus.current) el.focus()
    // Give the empty live region one paint before it has something to say.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setAnnounce(true))
    })
    const stay = (e: BeforeUnloadEvent) => {
      if (!el.innerText.trim()) return
      e.preventDefault()
      e.returnValue = ''
    }
    // Also a drop over the conversation, before the old box's window listener.
    const drop = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files') || !(e.target instanceof Node) || !el.closest('.convo')?.contains(e.target)) return
      e.preventDefault()
      file()
    }
    window.addEventListener('beforeunload', stay)
    window.addEventListener('drop', drop, true)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('beforeunload', stay)
      window.removeEventListener('drop', drop, true)
      window.removeEventListener('pagehide', changed, true)
      window.removeEventListener('pageshow', changed)
      el.removeEventListener('input', changed)
      keep('') // the live box takes the nodes, or onLeft keeps the words with its own line
      // innerText loses its line breaks detached. The next box can still take the nodes
      // in layout. After that only an abandoned pick owes its bot these words.
      const text = el.innerText.trim()
      focus.current = document.activeElement === el
      el.barkbotWait = {focused: focus.current, caret: caretOf(el), enter: enter.current, composing: unfinished.current}
      queueMicrotask(() => {
        if (!el.isConnected && text && takeBox(el)) onLeft(text)
      })
    }
  }, [])
  return (
    <div className="composer-wrap composer-opening">
      <div className="composer-lines">
        <div className="composer-quiet" role="status">{note || (announce && `Opening ${name} · Keep typing`)}</div>
      </div>
      <div className="composer">
        <div
          ref={box}
          className="prompt"
          role="textbox"
          aria-label="Prompt"
          aria-placeholder={placeholderFor(name)}
          aria-multiline="true"
          dir="auto" contentEditable spellCheck={spellCheck} data-bot={target} data-placeholder={placeholderFor(name)}
          onDrop={(e) => {
            // Never let the browser put a dragged image or rich HTML in the waiting draft.
            e.preventDefault()
            if (!e.dataTransfer.files.length && document.activeElement === e.currentTarget) {
              const text = e.dataTransfer.getData('text/plain').replace(/\r\n?/g, '\n') // as a paste in Composer.tsx
              if (text) document.execCommand('insertText', false, text)
            }
          }}
          onPaste={onPaste.current = (e) => {
            e.preventDefault()
            const text = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n')
            if (filesOnly([...e.clipboardData.files], text)) return file()
            if (text) document.execCommand('insertText', false, text)
            caretInSight(e.currentTarget)
          }}
          onCompositionStart={() => { unfinished.current = true }}
          onCompositionEnd={() => { unfinished.current = false }}
          onBlur={() => { down.current = false }}
          onKeyUp={(e) => { if (e.key === 'Enter') down.current = false }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
            if (!e.repeat) down.current = true
            else if (!down.current) return e.preventDefault()
            if (e.shiftKey || (sendWithCmd && !e.metaKey)) return
            e.preventDefault()
            enter.current = true
            setNote(sendWithCmd
              ? `${name} is still opening. Press Command+Enter again when the conversation is here.`
              : `${name} is still opening. Press Enter again when the conversation is here.`)
          }}
        />
      </div>
    </div>
  )
}
