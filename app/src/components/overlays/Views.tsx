// The avatar editor, a captured view over the main screen (oracle-edit-avatar.json): its shape and
// colour picks change the open bot's face and are saved; Generate and Upload each show their own
// panel with one line saying the source is not in BarkBot yet (0005).
// Connect apps and Settings have their own files (ConnectApps.tsx, Settings.tsx); Settings is
// re-exported here.
import {useId, useState} from 'react'
import {CharacterLooks} from './NewBotDialog'
import type {LookField} from '../../chat/looks'

// The avatar editor opens under the details panel's avatar, centred on it (avatar 848..912 ->
// editor 731.5..1028.5). It opens on the open bot's own looks; a bot with none opens on the
// oracle-edit-avatar capture's pick, square and Gray. A pick goes to `onPick` (Shell: the face
// follows at once and the look is saved); one the bot already has writes nothing. Reset puts
// Create new Bot's default back (NewBotDialog: hex and Blue). `note`: why the last pick was not kept.
// Undo (beside Reset once a pick is made, or Command+Z in the editor) gives `onPick` the looks the
// last pick or Reset replaced in this opening, one step per press.
export const DEFAULT_LOOKS = {shape: 'hex', colour: 'Blue'}
export type PickLook = (field: LookField, value: string) => void
export function AvatarEditor({shape = 'square', colour = 'Gray', onPick, note}: {shape?: string; colour?: string; onPick?: PickLook; note?: string | null}) {
  const [tab, setTab] = useState('Bot')
  const ids = useId()
  const shown = {shape, colour}
  const [undo, setUndo] = useState<{field: LookField; value: string}[][]>([])
  const pick = (...looks: [LookField, string][]) => {
    const was = looks.filter(([field, value]) => value !== shown[field] && onPick).map(([field]) => ({field, value: shown[field]}))
    for (const [field, value] of looks) if (value !== shown[field]) onPick?.(field, value)
    if (was.length) setUndo((u) => [...u, was])
  }
  const back = () => {
    const last = undo.at(-1)
    if (!last) return
    setUndo((u) => u.slice(0, -1))
    for (const {field, value} of last) onPick?.(field, value)
  }
  return (
    <div role="dialog" aria-label="Avatar editor" className="pop avatar-editor" onKeyDown={(e) => {
        if (e.metaKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z' && undo.length) {
          e.preventDefault()
          back()
        }
      }}>
      <div className="avatar-head">
        <div role="tablist" aria-label="Avatar source" className="avatar-tabs">
          {['Bot', 'Generate', 'Upload'].map((t) => (
            <button key={t} id={`${ids}-tab-${t}`} role="tab" aria-selected={t === tab} aria-controls={`${ids}-panel-${t}`} className="avatar-tab" onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
        {tab === 'Bot' && undo.length > 0 && (
          <button aria-label="Undo last look change" className="avatar-reset avatar-undo" onClick={back}>
            Undo
          </button>
        )}
        {tab === 'Bot' && (
          <button aria-label="Reset character to default" className="avatar-reset" onClick={() => pick(['shape', DEFAULT_LOOKS.shape], ['colour', DEFAULT_LOOKS.colour])}>
            Reset
          </button>
        )}
      </div>
      <div className="avatar-body" role="tabpanel" id={`${ids}-panel-${tab}`} aria-labelledby={`${ids}-tab-${tab}`}>
        {tab === 'Bot' ? (
          <CharacterLooks shape={shape} colour={colour} onShape={(s) => pick(['shape', s])} onColour={(c) => pick(['colour', c])} />
        ) : (
          <p className="avatar-none">{tab === 'Generate' ? 'Generating' : 'Uploading'} an avatar is not in BarkBot yet</p>
        )}
        {note && <p className="avatar-failed" role="alert">{note}</p>}
      </div>
    </div>
  )
}

export {Settings} from './Settings'
