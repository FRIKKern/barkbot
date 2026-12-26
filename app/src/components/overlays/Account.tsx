// Settings > General > Account on the live page: the person writes their own name (chat/useMe.ts keeps it). A gate scene
// keeps the captured bars (Settings.tsx). No e-mail is shown and none can be copied: BarkBot has no source for one.
import {useContext, useRef, useState, type ReactNode, type RefObject} from 'react'
import {NAME_MAX, nameOf} from '../../chat/me-rules'
import {SETTINGS, fit} from './fit'
import {MeContext} from './meContext'

/** `figure`: the plain person at the photo's captured box. `dead`: a press with nothing behind it yet (useNotYet). */
export function Account({figure, dead}: {figure: ReactNode; dead: (name: string) => () => void}) {
  const me = useContext(MeContext)
  const name = useRef<HTMLInputElement>(null)
  return (
    <>
      <span role="status" className="sr-only">{me.said}</span>
      <div className="set-account">
        <div className="set-who">
          <button aria-label="Change profile photo" className="set-photo" onClick={dead('Change profile photo')}>
            <span className="set-avatar">{figure}</span>
          </button>
          <div className="set-id">
            <NameField field={name} />
          </div>
        </div>
        <div className="set-actions">
          <button className="pill" onClick={dead('Add account')}>
            <span style={fit(SETTINGS, 'Add account')}>Add account</span>
          </button>
          <button className="pill" onClick={dead('Sign out')}>
            <span>Sign out</span>
          </button>
        </div>
      </div>
      {me.lines.name && (
        <p role="alert" className="set-note set-me-line">
          {me.lines.name.text}{' '}
          <button className="set-me-again" aria-label="Save your name again" onClick={() => {
            name.current?.focus() // the line goes, button and all
            me.again('name')
          }}>
            Try again
          </button>
        </p>
      )}
      {me.unread !== undefined && (
        <p role="status" className="set-note set-me-line">
          {`What you have saved here could not be read: ${me.unread}`}{' '}
          <button className="set-me-again" aria-label="Read it again" onClick={() => {
            name.current?.focus()
            me.reread()
          }}>
            Try again
          </button>
        </p>
      )}
    </>
  )
}

// Enter saves and the field keeps the focus: Settings is a dialog, and there the page has nothing to give it to. Leaving
// the field saves too. Escape puts the kept name back and Settings stays open; with nothing changed it closes Settings, as
// before. Nothing to see is no name. While it is being written in, a name kept in another window waits outside.
function NameField({field}: {field: RefObject<HTMLInputElement | null>}) {
  const me = useContext(MeContext)
  const [draft, setDraft] = useState<string | null>(null)
  // What the field holds, not `draft`: a change in the same moment can be newer than this drawing (Details.tsx BotName).
  const keep = (typed: string) => {
    const next = nameOf(typed)
    setDraft(null)
    if (next !== me.name) me.save('name', next)
    return next !== me.name
  }
  return (
    <input
      ref={field}
      className="set-name"
      aria-label="Your name"
      placeholder="Your name"
      dir="auto"
      autoComplete="off"
      spellCheck={false}
      maxLength={NAME_MAX}
      value={draft ?? me.name}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return // it picks or drops an input method's word
        if (e.key === 'Enter' && !keep(e.currentTarget.value)) me.again('name') // a name whose save failed: once more
        if (e.key === 'Escape' && draft !== null && draft !== me.name) {
          e.preventDefault() // taken: Settings stays open
          setDraft(null)
        }
      }}
      onBlur={(e) => {
        // Another window in front: the field is still the one that has the focus here, and the name may be half written.
        if (document.activeElement !== e.currentTarget) keep(e.currentTarget.value)
      }}
    />
  )
}
