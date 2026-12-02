// The avatar editor, a captured view over the main screen (oracle-edit-avatar.json): its shape and
// colour picks change the open bot's face and are saved; Generate and Upload each show their own
// panel with one line saying the source is not in BarkBot yet (0005).
// Connect apps and Settings have their own files (ConnectApps.tsx, Settings.tsx); Settings is
// re-exported here.
import {useId, useRef, useState, type KeyboardEvent} from 'react'
import {CharacterLooks} from './NewBotDialog'
import type {LookField} from '../../chat/looks'

// The avatar editor opens under the details panel's avatar, centred on it (avatar 848..912 ->
// editor 731.5..1028.5). It opens on the open bot's own looks; a bot with none opens on the
// oracle-edit-avatar capture's pick, square and Gray. A pick goes to `onPick` (Shell: the face
// follows at once and the look is saved); one the bot already has writes nothing. Reset puts
// Create new Bot's default back (NewBotDialog: hex and Blue). `note`: why the last pick was not kept.
// Every pick or Reset of this opening keeps the looks it replaced: Undo (or Command+Z in the editor)
// picks them back through `onPick`, one step each, the newest first; nothing is kept past a close.
export const DEFAULT_LOOKS = {shape: 'hex', colour: 'Blue'}
export type PickLook = (field: LookField, value: string) => void
type Step = {field: LookField; value: string}[]
export function AvatarEditor({shape = 'square', colour = 'Gray', onPick, note}: {shape?: string; colour?: string; onPick?: PickLook; note?: string | null}) {
  const [tab, setTab] = useState('Bot')
  const [steps, setSteps] = useState<Step[]>([])
  const reset = useRef<HTMLButtonElement>(null)
  const ids = useId()
  const shown = {shape, colour}
  // Picks the looks of `want` the bot does not already have; gives back the looks they replaced.
  const put = (want: Step): Step => {
    const moved = want.filter((w) => w.value !== shown[w.field])
    moved.forEach((w) => onPick?.(w.field, w.value))
    return moved.map((w) => ({field: w.field, value: shown[w.field]}))
  }
  const pick = (...want: Step) => {
    if (!onPick) return
    const was = put(want)
    if (was.length) setSteps((s) => [...s, was])
  }
  const undo = () => {
    const last = steps.at(-1)
    if (!last) return false
    setSteps(steps.slice(0, -1))
    put(last)
    return true
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key.toLowerCase() !== 'z' || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.defaultPrevented || e.nativeEvent.isComposing) return
    if (undo()) e.preventDefault()
  }
  return (
    <div role="dialog" aria-label="Avatar editor" className="pop avatar-editor" onKeyDown={onKey}>
      <div className="avatar-head">
        <div role="tablist" aria-label="Avatar source" className="avatar-tabs">
          {['Bot', 'Generate', 'Upload'].map((t) => (
            <button key={t} id={`${ids}-tab-${t}`} role="tab" aria-selected={t === tab} aria-controls={`${ids}-panel-${t}`} className="avatar-tab" onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
        {tab === 'Bot' && (
          <div className="avatar-actions">
            {steps.length > 0 && (
              // The last Undo takes its own button away: the focus goes on to Reset beside it.
              <button aria-label="Undo last look change" className="avatar-reset" onClick={() => {
                  undo()
                  if (steps.length === 1) reset.current?.focus()
                }}>
                Undo
              </button>
            )}
            <button ref={reset} aria-label="Reset character to default" className="avatar-reset" onClick={() => pick({field: 'shape', value: DEFAULT_LOOKS.shape}, {field: 'colour', value: DEFAULT_LOOKS.colour})}>
              Reset
            </button>
          </div>
        )}
      </div>
      <div className="avatar-body" role="tabpanel" id={`${ids}-panel-${tab}`} aria-labelledby={`${ids}-tab-${tab}`}>
        {tab === 'Bot' ? (
          <CharacterLooks shape={shape} colour={colour} onShape={(s) => pick({field: 'shape', value: s})} onColour={(c) => pick({field: 'colour', value: c})} />
        ) : (
          <p className="avatar-none">{tab === 'Generate' ? 'Generating' : 'Uploading'} an avatar is not in BarkBot yet</p>
        )}
        {note && <p className="avatar-failed" role="alert">{note}</p>}
      </div>
    </div>
  )
}

export {Settings} from './Settings'
