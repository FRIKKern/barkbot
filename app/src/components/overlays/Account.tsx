// Settings > General > Account on the live page: the person writes their own name and chooses their own picture (chat/useMe.ts
// keeps them). A gate scene keeps the captured row (Settings.tsx). No e-mail is shown and none can be copied: BarkBot has no
// source for one.
import {useContext, useEffect, useRef, useState, type ReactNode, type RefObject} from 'react'
import {NAME_MAX, nameOf} from '../../chat/me-rules'
import {AccountFace} from '../AccountFace'
import {inView} from './Menus'
import {SETTINGS, fit} from './fit'
import {MeContext} from './meContext'

/** `figure`: the plain person at the photo's captured box. `dead`: a press with nothing behind it yet (useNotYet). */
export function Account({figure, dead}: {figure: ReactNode; dead: (name: string) => () => void}) {
  const me = useContext(MeContext)
  const name = useRef<HTMLInputElement>(null)
  const photo = useRef<HTMLButtonElement>(null)
  const chooser = useRef<HTMLInputElement | null>(null)
  // Why a file was refused is there till Settings is left, not the next time. (Not in StrictMode's trial run: it comes back at once.)
  const here = useRef(true)
  const {forget} = me
  useEffect(() => {
    here.current = true
    return () => {
      here.current = false
      queueMicrotask(() => void (here.current || forget()))
    }
  }, [forget])
  return (
    <>
      <span role="status" className="sr-only">{me.said}</span>
      <div className="set-account">
        <div className="set-who">
          <button ref={photo} aria-label="Change profile photo" className="set-photo" onClick={() => chooser.current?.click()}>
            <span className="set-avatar"><AccountFace figure={figure} /></span>
          </button>
          <input
            ref={(at) => void (chooser.current = at)}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = '' // the same file may be chosen again
              if (file) me.choose(file)
            }}
          />
          <div className="set-id">
            <NameField field={name} />
            {me.picture && (
              <button className="set-me-remove" onClick={() => {
                photo.current?.focus() // the button goes with the picture
                me.remove()
              }}>
                Remove picture
              </button>
            )}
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
      {me.lines.picture && (
        <p ref={inView} role="alert" className="set-note set-me-line">
          {me.lines.picture.text}{' '}
          <button className="set-me-again" aria-label="Try again with your picture" onClick={() => {
            photo.current?.focus()
            me.again('picture')
          }}>
            Try again
          </button>
        </p>
      )}
      {me.refused !== undefined && <p ref={inView} role="alert" className="set-note set-me-line">{me.refused}</p>}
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
