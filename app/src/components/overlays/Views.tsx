// The avatar editor, a captured view over the main screen (oracle-edit-avatar.json): its shape and
// colour picks change the open bot's face and are saved; Generate and Upload each show their own
// panel with one line saying the source is not in BarkBot yet (0005).
// Connect apps and Settings have their own files (ConnectApps.tsx, Settings.tsx); Settings is
// re-exported here.
import {useBeside} from './beside'
import {useEffect, useId, useRef, useState} from 'react'
import {CharacterLooks} from './NewBotDialog'
import {colours, shapes} from './data'
import {NO_LOOK, type LookField} from '../../chat/looks'
import type {LookChange} from '../../chat/look-again'

// The avatar editor opens under the details panel's avatar, centred on it (avatar 848..912 ->
// editor 731.5..1028.5). It opens on the open bot's own looks; a bot with none opens on the
// oracle-edit-avatar capture's pick, square and Gray, which are only shown: they are not its look, so a press on
// either sets it. A look this page does not know (a newer build's, in a window left open) reads as none. A pick goes to `onPick` as one step (Shell:
// the face follows at once and the look is saved); one the bot already has writes nothing. Reset
// clears both looks (NO_LOOK), so the bot has its original picture again: the Main Bot the Labrador, any other the
// plain face (parts.tsx). `note`: why the last step was not
// kept, with its Try again (chat/look-again.ts), busy while its try runs.
// Undo (ours, beside Reset once a pick is made, or Command+Z inside the editor) puts back the looks
// one pick or Reset replaced, through the same `onPick`; its steps last as long as this opening.
// The editor's tabs are one Tab stop: Left and Right move round them, Home and End to the first and
// last, each showing its panel, as the details panel's and Settings' tabs do.
const TABS = ['Bot', 'Generate', 'Upload']
export type PickLook = (step: LookChange[]) => void
export type LookLine = {id: string; text: string; trying: boolean; again: () => void}
export function AvatarEditor({shape, colour, onPick, note}: {shape?: string; colour?: string; onPick?: PickLook; note?: LookLine | null}) {
  // 6 under the avatar, as captured; up as far as it needs in a low window, also when a failed save's line makes it taller.
  // It goes with the avatar as the panel scrolls, and stays under the head once the avatar is behind that: closed by a
  // wheel it would take Undo and that line with it. No recording shows what the oracle does then. A tab with less in it, or
  // the line gone, does not let it down again under the pointer: it keeps the room of the most it has held.
  const most = useRef(0)
  const root = useBeside<HTMLDivElement>('.who-face', (at, el) => {
    const body = el.querySelector('.avatar-body'), head = document.querySelector('.details-body')?.getBoundingClientRect().top ?? 0
    most.current = Math.max(most.current, body ? el.offsetHeight - body.clientHeight + body.scrollHeight : el.offsetHeight)
    el.style.setProperty('--at', `${Math.max(8, Math.min(Math.max(at.bottom, head) + 6, innerHeight - 8 - most.current))}px`)
  })
  // A failed save's line, in a window so low that the looks scroll, comes into view: also as its words change, and as the
  // editor opens with it, after the focus has gone to the look that is on.
  const line = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    const next = requestAnimationFrame(() => line.current?.scrollIntoView({block: 'nearest'}))
    return () => cancelAnimationFrame(next)
  }, [note?.text])
  const [tab, setTab] = useState('Bot')
  const ids = useId()
  const shown = {shape: shape || NO_LOOK, colour: colour || NO_LOOK}
  const [undo, setUndo] = useState<{field: LookField; value: string}[][]>([])
  const change = (looks: {field: LookField; value: string}[]) => looks.filter(({field, value}) => value !== shown[field])
  const set = (looks: {field: LookField; value: string}[]) => {
    const step = change(looks)
    if (!step.length || !onPick) return
    setUndo((u) => [...u, step.map(({field}) => ({field, value: shown[field]}))])
    onPick(step)
  }
  const pick = (field: LookField, value: string) => set([{field, value}])
  // The last Undo goes away under the focus: it goes to the picked shape, where opening the editor puts it.
  const last = useRef(false)
  useEffect(() => {
    if (last.current && document.activeElement === document.body) root.current?.querySelector<HTMLElement>('.shape-btn[aria-pressed=true]')?.focus()
    last.current = false
  }, [undo.length])
  const back = () => {
    const step = undo.at(-1)
    if (!step) return
    last.current = undo.length === 1
    setUndo((u) => u.slice(0, -1))
    const back = change(step)
    if (back.length) onPick?.(back)
  }
  return (
    <div ref={root} role="dialog" aria-label="Avatar editor" className="pop avatar-editor" onKeyDown={(e) => {
        if (e.metaKey && !e.shiftKey && e.key.toLowerCase() === 'z' && undo.length) {
          e.preventDefault()
          back()
        }
      }}>
      <div className="avatar-head">
        <div role="tablist" aria-label="Avatar source" className="avatar-tabs" onKeyDown={(e) => {
            if (e.altKey || e.ctrlKey || e.metaKey) return
            const at = TABS.indexOf(tab)
            const n = TABS.length
            const to = ({ArrowRight: (at + 1) % n, ArrowLeft: (at + n - 1) % n, Home: 0, End: n - 1} as Record<string, number>)[e.key]
            if (to === undefined) return
            e.preventDefault()
            setTab(TABS[to])
            document.getElementById(`${ids}-tab-${TABS[to]}`)?.focus()
          }}>
          {TABS.map((t) => (
            <button key={t} id={`${ids}-tab-${t}`} role="tab" aria-selected={t === tab} aria-controls={`${ids}-panel-${t}`} tabIndex={t === tab ? 0 : -1} className="avatar-tab" onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
        {tab === 'Bot' && (
          <div className="avatar-actions">
            {undo.length > 0 && (
              <button aria-label="Undo last avatar change" className="avatar-reset" onClick={back}>
                Undo
              </button>
            )}
            <button aria-label="Reset character to default" className="avatar-reset" onClick={() => set([{field: 'shape', value: NO_LOOK}, {field: 'colour', value: NO_LOOK}])}>
              Reset
            </button>
          </div>
        )}
      </div>
      <div className="avatar-body" role="tabpanel" id={`${ids}-panel-${tab}`} aria-labelledby={`${ids}-tab-${tab}`}>
        {tab === 'Bot' ? (
          <CharacterLooks shape={shape && shape in shapes ? shape : 'square'} colour={colours.some(([c]) => c === colour) ? colour! : 'Gray'} onShape={(s) => pick('shape', s)} onColour={(c) => pick('colour', c)} />
        ) : (
          <p className="avatar-none">{tab === 'Generate' ? 'Generating' : 'Uploading'} an avatar is not in BarkBot yet</p>
        )}
        {note && (
          <p ref={line} className="avatar-failed" role="alert">
            {note.text}
            <button type="button" className="chat-retry look-again" data-bot={note.id} aria-disabled={note.trying || undefined} onClick={note.again}>
              Try again
            </button>
          </p>
        )}
      </div>
    </div>
  )
}

export {Settings} from './Settings'
