// Settings > General's Microphone row on the live page, with Test: it asks for the microphone,
// shows a level bar for ten seconds and ends on one line that says whether BarkBot heard anything,
// or why it could not listen, naming the input it got. The row reads System Default until Test is
// given the microphone, then System Default (<the input's name>); refused, it stays System Default.
// Stop ends it at once. Every track is stopped and the audio graph closed when it ends, on Stop and
// when Settings closes. A gate scene keeps the captured row. The run itself is micRun.ts.
// The list opens nothing yet: a press on it is General's (`onPick`), which says so in `note`, under the row.
import {useCallback, useEffect, useRef, useState, type ReactNode} from 'react'
import {Select, SettingRow} from './SettingsParts'
import {hush, listens} from '../../chat/speak'
import {MIC_IDLE, LISTENING, heldKey, micRun, type MicRun, type MicSaid, type MicView} from './micRun'

type Press = {action: 'test' | 'stop'; released: boolean}

export function MicTest({onPick, note}: {onPick: () => void; note: ReactNode}) {
  const [view, setView] = useState<MicView>(MIC_IDLE)
  const [said, setSaid] = useState<MicSaid>(null)
  const run = useRef<MicRun | null>(null)
  const pointer = useRef<(Press & {id: number; button: HTMLButtonElement}) | null>(null)
  const space = useRef<Press | null>(null)
  const tap = useRef<(Press & {id: number}) | null>(null)
  const timers = useRef(new Map<Press, number>())
  // Space up and mouse up can both give no click. Allow their default action to run
  // before retiring this release, even if React draws again in the meantime.
  const release = useCallback((press: {current: Press | null}, touchId?: number) => {
    const down = press.current
    if (!down || down.released) return
    down.released = true
    timers.current.set(down, window.setTimeout(() => {
      timers.current.delete(down)
      if (press.current !== down) return
      press.current = null
      // A delayed tap can still identify its own contact.
      if (touchId !== undefined) tap.current = {action: down.action, released: true, id: touchId}
    }))
  }, [])
  useEffect(() => {
    const r = micRun(setView, setSaid)
    run.current = r
    // A drag can end outside the button. Only a release back on it can lead to its click.
    const lift = (e: PointerEvent) => {
      const down = pointer.current
      if (!down || down.id !== e.pointerId) return
      if (e.type === 'pointerup' && e.composedPath().includes(down.button)) release(pointer, e.pointerType === 'touch' || e.pointerType === 'pen' ? down.id : undefined)
      else pointer.current = null
    }
    window.addEventListener('pointerup', lift, true)
    window.addEventListener('pointercancel', lift, true)
    return () => {
      window.removeEventListener('pointerup', lift, true)
      window.removeEventListener('pointercancel', lift, true)
      timers.current.forEach((id) => window.clearTimeout(id))
      timers.current.clear()
      r.dispose()
      run.current = null
    }
  }, [release])
  const {phase, level, line, name} = view
  const action = phase === 'idle' ? 'test' : 'stop'
  // As voice input (Composer.tsx): a reply being read aloud stops, and one that comes is read after, or the test would hear the bot
  // and say it hears you. From the press on, so nothing is left of it in the room as the listening begins.
  const testing = phase !== 'idle'
  useEffect(() => {
    if (!testing) return
    hush()
    return listens()
  }, [testing])

  return (
    <>
      <SettingRow label="Microphone" stack>
        <span className="set-mic-controls">
          <Select label="Microphone" value={name ? `System Default (${name})` : 'System Default'} onPress={onPick} />
          <button
            className="pill set-pill"
            onPointerDown={(e) => {
              if (e.button === 0 && e.isPrimary) {
                tap.current = null
                pointer.current = {action, released: false, id: e.pointerId, button: e.currentTarget}
              }
            }}
            onKeyDown={(e) => {
              if (heldKey(e)) e.preventDefault()
              else if (e.key === ' ') space.current = {action, released: false}
              else if (e.key === 'Enter' && space.current?.released) space.current = null
            }}
            onKeyUp={(e) => {
              if (e.key === ' ') release(space)
            }}
            onBlur={() => { space.current = null }}
            onClick={(e) => {
              // The timer can change Stop to Test under a press. An independent click
              // (including Enter while Space is down) still acts on the current label.
              const native = e.nativeEvent as PointerEvent
              const delayedTap = !!tap.current && (native?.pointerId === undefined || native.pointerId === tap.current.id)
              const press = e.detail === 0 ? space : delayedTap ? tap : pointer
              const as = press.current?.released ? press.current.action : action
              if (press.current?.released) {
                window.clearTimeout(timers.current.get(press.current))
                timers.current.delete(press.current)
                press.current = null
              }
              run.current?.press(as, e.detail)
            }}
          >
            <span>{phase === 'idle' ? 'Test' : 'Stop'}</span>
          </button>
        </span>
      </SettingRow>
      {note}
      {/* The status region is on the page before its words, so a screen reader hears the first one
          too (a region that mounts with its words is often not read). Each message is its own keyed
          span, so the same answer twice is said twice. WCAG 4.1.3: an addition the oracle has no
          Test to compare with. */}
      <span className="sr-only set-mic-said" role="status" aria-live="polite" aria-atomic="true">
        {said && <span key={said.n}>{said.text}</span>}
      </span>
      {(phase === 'listening' || line) && (
        <div className="set-mic">
          {phase === 'listening' && (
            <div role="meter" aria-label="Microphone level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level * 100)} className="set-mic-meter">
              <span style={{width: `${level * 100}%`}} />
            </div>
          )}
          {/* The words for the eye; the status region above says them, so they are heard once. */}
          <p className="set-mic-line" aria-hidden="true">
            {phase === 'listening' ? LISTENING : line}
          </p>
        </div>
      )}
    </>
  )
}
