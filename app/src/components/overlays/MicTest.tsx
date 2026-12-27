// Settings > General's Microphone row on the live page, with Test: it asks for the microphone,
// shows a level bar for ten seconds and ends on one line that says whether BarkBot heard anything,
// or why it could not listen, naming the input it got. The row reads System Default until Test is
// given the microphone, then System Default (<the input's name>); refused, it stays System Default.
// Stop ends it at once. Every track is stopped and the audio graph closed when it ends, on Stop and
// when Settings closes. A gate scene keeps the captured row. The run itself is micRun.ts.
// The list opens nothing yet: a press on it is General's (`onPick`), which says so in `note`, under the row.
import {useEffect, useRef, useState, type ReactNode} from 'react'
import {Select, SettingRow} from './SettingsParts'
import {hush, listens} from '../../chat/speak'
import {MIC_IDLE, LISTENING, heldKey, micRun, type MicRun, type MicSaid, type MicView} from './micRun'

export function MicTest({onPick, note}: {onPick: () => void; note: ReactNode}) {
  const [view, setView] = useState<MicView>(MIC_IDLE)
  const [said, setSaid] = useState<MicSaid>(null)
  const run = useRef<MicRun | null>(null)
  useEffect(() => {
    const r = micRun(setView, setSaid)
    run.current = r
    return () => {
      r.dispose()
      run.current = null
    }
  }, [])
  const {phase, level, line, name} = view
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
            onKeyDown={(e) => {
              if (heldKey(e)) e.preventDefault()
            }}
            onClick={(e) => run.current?.press(phase === 'idle' ? 'test' : 'stop', e.detail)}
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
