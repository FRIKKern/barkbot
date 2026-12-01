// What's new: the notes mark beside Version on Settings > Updates. Pressed, it lists this build's
// newest changes (__BARKBOT_CHANGES__, vite.config.ts) under the mark, one line each, newest first.
// Escape or a second press closes it; Escape is taken here, so Settings stays open, and the focus
// goes back to the mark. With no changes known the mark is the plain icon it always was.
import {useEffect, useId, useRef, useState} from 'react'
import {Icon} from '../Composer'

const notes = <Icon d="M4 2.5h6l2.5 2.5v8.5H4zM6 8h4.5M6 10.5h4.5" />

export function WhatsNew({changes}: {changes: string[] | null}) {
  const [open, setOpen] = useState(false)
  const mark = useRef<HTMLButtonElement>(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing) return
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
      mark.current?.focus()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open])
  if (!changes?.length) return <span className="set-info set-notes">{notes}</span>
  return (
    <>
      <button ref={mark} type="button" className="set-info set-notes" aria-label="What's new" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen((o) => !o)}>
        {notes}
      </button>
      {open && (
        <ul id={id} className="whats-new" aria-label="What's new">
          {changes.map((c, i) => (
            <li key={i}>{c}</li>
          ))}
        </ul>
      )}
    </>
  )
}
