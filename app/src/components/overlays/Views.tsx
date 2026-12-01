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
// Undo (or Command+Z with the focus in the editor) puts back the looks the last pick or Reset
// replaced, saved through `onPick` as a pick is; each further Undo steps back one more, as far as
// the look the bot had when this editor opened.
export const DEFAULT_LOOKS = {shape: 'hex', colour: 'Blue'}
export type PickLook = (field: LookField, value: string) => void
type Change = {field: LookField; value: string}
export function AvatarEditor({shape = 'square', colour = 'Gray', onPick, note}: {shape?: string; colour?: string; onPick?: PickLook; note?: string | null}) {
  const [tab, setTab] = useState('Bot')
  const [undos, setUndos] = useState<Change[][]>([])
  const ids = useId()
  const shown = {shape, colour}
  const choose = (changes: Change[]) => {
    const made = changes.filter((c) => c.value !== shown[c.field])
    if (!made.length) return
    setUndos((u) => [...u, made.map((c) => ({field: c.field, value: shown[c.field]}))])
    made.forEach((c) => onPick?.(c.field, c.value))
  }
  const pick = (field: LookField, value: string) => choose([{field, value}])
  const undo = () => {
    const last = undos.at(-1)
    if (!last) return
    setUndos(undos.slice(0, -1))
    last.forEach((c) => c.value !== shown[c.field] && onPick?.(c.field, c.value))
  }
  return (
    <div
      role="dialog"
      aria-label="Avatar editor"
      className="pop avatar-editor"
      onKeyDown={(e) => {
        if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z' || !undos.length) return
        e.preventDefault()
        undo()
      }}
    >
      <div className="avatar-head">
        <div role="tablist" aria-label="Avatar source" className="avatar-tabs">
          {['Bot', 'Generate', 'Upload'].map((t) => (
            <button key={t} id={`${ids}-tab-${t}`} role="tab" aria-selected={t === tab} aria-controls={`${ids}-panel-${t}`} className="avatar-tab" onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
        {tab === 'Bot' && (
          <div className="avatar-acts">
            {undos.length > 0 && (
              <button aria-label="Undo the last avatar change" aria-keyshortcuts="Meta+Z" className="avatar-reset" onClick={undo}>
                Undo
              </button>
            )}
            <button aria-label="Reset character to default" className="avatar-reset" onClick={() => choose([{field: 'shape', value: DEFAULT_LOOKS.shape}, {field: 'colour', value: DEFAULT_LOOKS.colour}])}>
              Reset
            </button>
          </div>
        )}
      </div>
      <div className="avatar-body" role="tabpanel" id={`${ids}-panel-${tab}`} aria-labelledby={`${ids}-tab-${tab}`}>
        {tab === 'Bot' ? (
          <CharacterLooks shape={shape} colour={colour} onShape={(s) => pick('shape', s)} onColour={(c) => pick('colour', c)} />
        ) : (
          <p className="avatar-none">{tab === 'Generate' ? 'Generating' : 'Uploading'} an avatar is not in BarkBot yet</p>
        )}
        {note && <p className="avatar-failed" role="alert">{note}</p>}
      </div>
    </div>
  )
}

export {Settings} from './Settings'
