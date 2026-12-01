// The avatar editor, a captured view over the main screen (oracle-edit-avatar.json): its shape and
// colour picks change the open bot's face and are saved; Upload takes a picture that becomes its face
// (AvatarUpload.tsx), and Remove picture on Bot puts the shape back; Generate says it is not in BarkBot yet (0005).
// Connect apps and Settings have their own files (ConnectApps.tsx, Settings.tsx); Settings is
// re-exported here.
import {useId, useState} from 'react'
import {CharacterLooks} from './NewBotDialog'
import {AvatarUpload} from './AvatarUpload'
import type {LookField} from '../../chat/looks'

// The avatar editor opens under the details panel's avatar, centred on it (avatar 848..912 ->
// editor 731.5..1028.5). It opens on the open bot's own looks; a bot with none opens on the
// oracle-edit-avatar capture's pick, square and Gray. A pick goes to `onPick` (Shell: the face
// follows at once and the look is saved); one the bot already has writes nothing. Reset puts
// Create new Bot's default back (NewBotDialog: hex and Blue). `note`: why the last pick was not kept.
export const DEFAULT_LOOKS = {shape: 'hex', colour: 'Blue'}
export type PickLook = (field: LookField, value: string) => void
// `picture`: the bot's uploaded one; `onPicture` hears a new one, or '' for Remove picture.
export function AvatarEditor({shape = 'square', colour = 'Gray', picture, onPick, onPicture, note}: {shape?: string; colour?: string; picture?: string; onPick?: PickLook; onPicture?: (picture: string) => void; note?: string | null}) {
  const [tab, setTab] = useState('Bot')
  const ids = useId()
  const shown = {shape, colour}
  const pick = (field: LookField, value: string) => value !== shown[field] && onPick?.(field, value)
  return (
    <div role="dialog" aria-label="Avatar editor" className="pop avatar-editor">
      <div className="avatar-head">
        <div role="tablist" aria-label="Avatar source" className="avatar-tabs">
          {['Bot', 'Generate', 'Upload'].map((t) => (
            <button key={t} id={`${ids}-tab-${t}`} role="tab" aria-selected={t === tab} aria-controls={`${ids}-panel-${t}`} className="avatar-tab" onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
        {tab === 'Bot' && (
          <button aria-label="Reset character to default" className="avatar-reset" onClick={() => {
              pick('shape', DEFAULT_LOOKS.shape)
              pick('colour', DEFAULT_LOOKS.colour)
            }}>
            Reset
          </button>
        )}
      </div>
      <div className="avatar-body" role="tabpanel" id={`${ids}-panel-${tab}`} aria-labelledby={`${ids}-tab-${tab}`}>
        {tab === 'Bot' ? (
          <>
            {picture && (
              <button className="upload-btn avatar-remove" onClick={() => onPicture?.('')}>
                Remove picture
              </button>
            )}
            <CharacterLooks shape={shape} colour={colour} onShape={(s) => pick('shape', s)} onColour={(c) => pick('colour', c)} />
          </>
        ) : tab === 'Upload' ? (
          <AvatarUpload onUse={(p) => (onPicture?.(p), setTab('Bot'))} />
        ) : (
          <p className="avatar-none">Generating an avatar is not in BarkBot yet</p>
        )}
        {note && <p className="avatar-failed" role="alert">{note}</p>}
      </div>
    </div>
  )
}

export {Settings} from './Settings'
