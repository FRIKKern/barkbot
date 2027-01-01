// The one-line description on the bot's page (BotPage.tsx). Empty, it says "Add a one-line description" as Grok 1.11.1
// does; its field open was never seen there, so the rest is ours and goes as the Bot name does (Details.tsx BotName):
// Enter and a press elsewhere save, Tab too, Escape puts back what stood there. Unlike the name's, Enter and Escape keep the
// focus in the field, so the next Tab goes on down the page; Escape with nothing to put back closes the page. Nothing is cut: words that are too long
// stay, and the note under the field says so.
import {useId, useLayoutEffect, useRef, useState, type ReactNode} from 'react'
import {blankName} from './blankName'
import {lineOf} from './oneLine'
import {lineRefused, lineWords} from '../chat/describe-again'

// A pasted tab or control character is a space here, both when counting and when saving.
function cleaned(value: string) {
  const next = value.replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').trim()
  return blankName(next) ? '' : next
}

// `line`: as it is shown now, saved or not. `onLine` is given what it became. `note`: why it is not saved.
export function BotLine({line, onLine, note}: {line: string; onLine?: (line: string) => void; note?: ReactNode}) {
  const [draft, setDraft] = useState(line)
  const field = useRef<HTMLInputElement>(null)
  const id = useId()
  // What was given last, so the same words are not given twice (a press on a bot leaves the field and then the page).
  const given = useRef(line)
  const told = useRef(onLine)
  told.current = onLine
  const put = (text: string) => {
    // In the field itself first, as BotName does; left alone when it says so already, so the caret stays where it is.
    if (field.current && field.current.value !== text) field.current.value = text
    setDraft(text)
  }
  const keep = (el: HTMLInputElement) => {
    const text = cleaned(el.value)
    if (text === given.current) return text
    given.current = text
    told.current?.(text)
    return text
  }
  // A line that changed elsewhere (read again from Barkpark) shows here too, unless other words are being typed: an
  // untouched field never saves what it showed before over it.
  useLayoutEffect(() => {
    const untouched = field.current?.value === given.current
    given.current = line
    if (untouched) put(line)
  }, [line])
  // The page can go with the field still in use (a bot picked by key): React says no blur then, so it is kept here.
  useLayoutEffect(() => {
    const el = field.current
    return () => void (el && keep(el))
  }, [])
  // Only a local refusal describes the text itself. Keep a failed save and its Try again button intact.
  const correcting = !!note && draft !== line && lineOf(line) === null
  let warning = note
  if (correcting) {
    const name = cleaned(draft)
    const why = lineRefused(name)
    warning = why && lineWords({name, why, tries: 0, trying: false})
  }
  return (
    <>
      <input
        ref={field}
        className="bot-page-line"
        aria-label="Description"
        aria-describedby={warning ? id : undefined}
        aria-invalid={warning ? true : undefined}
        placeholder="Add a one-line description"
        title={draft || undefined}
        autoComplete="off"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return // an input method's Enter or Escape is its own
          if (e.key === 'Enter') put(keep(e.currentTarget))
          if (e.key === 'Escape' && e.currentTarget.value !== given.current) {
            e.preventDefault() // taken: the page stays open
            put(given.current)
          }
        }}
        onBlur={(e) => put(keep(e.currentTarget))}
      />
      {warning && (
        <p id={id} role={correcting ? 'status' : 'alert'} className="chat-error bot-page-line-note">
          {warning}
        </p>
      )}
    </>
  )
}
