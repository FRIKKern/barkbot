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
// Undo (ours, beside Reset once a pick is made, or Command+Z inside the editor) puts back the looks
// one pick or Reset replaced, through the same `onPick`; its steps last as long as this opening.
export const DEFAULT_LOOKS = {shape: 'hex', colour: 'Blue'}
// The editor's tabs are one Tab stop: Left and Right move round them, Home and End to the first and
// last, each showing its panel, as the details panel's and Settings' tabs do.
const TABS = ['Bot', 'Generate', 'Upload']
export type PickLook = (field: LookField, value: string) => void
export function AvatarEditor({shape = 'square', colour = 'Gray', onPick, note}: {shape?: string; colour?: string; onPick?: PickLook; note?: string | null}) {
  const [tab, setTab] = useState('Bot')
  const ids = useId()
  const shown = {shape, colour}
  const [undo, setUndo] = useState<{field: LookField; value: string}[][]>([])
  const change = (looks: {field: LookField; value: string}[]) => looks.filter(({field, value}) => value !== shown[field])
  const set = (looks: {field: LookField; value: string}[]) => {
    const step = change(looks)
    if (!step.length || !onPick) return
    setUndo((u) => [...u, step.map(({field}) => ({field, value: shown[field]}))])
    step.forEach(({field, value}) => onPick(field, value))
  }
  const pick = (field: LookField, value: string) => set([{field, value}])
  const back = () => {
    const step = undo.at(-1)
    if (!step) return
    setUndo((u) => u.slice(0, -1))
    change(step).forEach(({field, value}) => onPick?.(field, value))
  }
  return (
    <div role="dialog" aria-label="Avatar editor" className="pop avatar-editor" onKeyDown={(e) => {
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
            <button aria-label="Reset character to default" className="avatar-reset" onClick={() => set([{field: 'shape', value: DEFAULT_LOOKS.shape}, {field: 'colour', value: DEFAULT_LOOKS.colour}])}>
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
