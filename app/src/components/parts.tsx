// Small pieces shared by the panes. The bot's face is a plain stand-in (O2), never the oracle's art.
import {useId, type ReactNode} from 'react'
import {Icon} from './Composer'
import {colourFill, shapes, speedText} from './overlays/data'

// Words where the stand-in face (SF Pro, item F6) runs more than Gate A's 1 pt off the oracle's
// face carry their own tracking, so the box matches. Width gap measured in
// fixtures/states/oracle-turn-1040.json, divided over the word's characters.
const FIT: Record<string, string> = {
  "Bot's computer": '0.081px', // 1.6 pt too wide at 0.195px
  Speed: '0.435px', // 1.2 pt too narrow at 0.195px (the Voice dialog's slider label)
  'Helix 1.0x': '-0.27px', // 1.9 pt too wide at -0.08px (the Voice row, oracle-turn-1040)
  // Overlays (fixtures/states/oracle-account-menu.json, oracle-new-bot-dialog.json), 14/20.
  Cancel: '0.257px', // 0.7 pt too narrow at 0.14px
  Create: '0.207px', // 0.4 pt too narrow at 0.14px; with Cancel it moved Cancel 1.1 pt
}
export const fit = (word: string) => (FIT[word] ? {letterSpacing: FIT[word]} : undefined)
// A bot name with nothing to see: only whitespace, control or invisible format characters (U+200B
// and the like, which trim() keeps). Create and the Bot name field take it as empty.
export const blankName = (name: string) => !name.replace(/[\s\p{Cc}\p{Cf}]/gu, '')

export function Section({title, action, children}: {title: string; action?: ReactNode; children: ReactNode}) {
  return (
    <section className="section">
      <div className="section-title">
        <span>{title}</span>
        {action}
      </div>
      <ul className="card">{children}</ul>
    </section>
  )
}

export function Row({icon, label, onClick}: {icon: ReactNode; label: string; onClick?: () => void}) {
  return (
    <li>
      <button className="row" onClick={onClick}>
        <span className="row-icon">{icon}</span>
        <span className="row-label">
          <span>{label}</span>
        </span>
        <span className="row-chevron">
          <Icon d="M6 4l4 4-4 4" />
        </span>
      </button>
    </li>
  )
}

// A voice-chat picker row. `open` while its list is up (Scene.overlay names it); the value is the
// scene's voice setting.
export function Pick({label, value, open = false}: {label: string; value: string; open?: boolean}) {
  return (
    <li className="pick">
      <span className="pick-label">
        <span style={fit(label)}>{label}</span>
      </span>
      <button role="combobox" aria-expanded={open} aria-label={label} className="pick-value">
        <span className="pick-text">
          <span style={fit(value)}>{value}</span>
        </span>
        <Icon d="M4.5 6.5L8 10l3.5-3.5" />
      </button>
    </li>
  )
}

// The Voice row on 1.2.3: a plain button (no aria-label of its own) reading the voice and its
// speed, "Helix 1.0x", that opens the Voice dialog (overlays/VoiceDialog.tsx). aria-labelledby
// names it by its row and its value, "Voice Helix 1.0x", as the Language row is named by its label.
export function VoicePick({voice, speed, open = false}: {voice: string; speed: number; open?: boolean}) {
  const value = `${voice} ${speedText(speed)}`
  const ids = useId()
  return (
    <li className="pick">
      <span className="pick-label" id={`${ids}-label`}>
        <span>Voice</span>
      </span>
      <button aria-haspopup="dialog" aria-expanded={open} aria-labelledby={`${ids}-label ${ids}-value`} data-picker="voice-picker" className="pick-value">
        <span className="pick-line" id={`${ids}-value`} style={fit(value)}>
          {value}
        </span>
        <Icon d="M4.5 6.5L8 10l3.5-3.5" />
      </button>
    </li>
  )
}

/** The shape and colour a bot was made with in Create new Bot (server/bots.ts trusted), and the
 *  picture uploaded for it in the avatar editor (chat/avatars.ts), which wins over both. */
export type Looks = {shape?: string; colour?: string; picture?: string}

// A bot with an uploaded picture: that picture, square, in place of its shape.
const Picture = ({size, picture, className}: {size: number; picture: string; className: string}) => <img className={className} src={picture} width={size} height={size} alt="" style={{display: 'block', borderRadius: size * 0.22, objectFit: 'cover'}} />

// A bot made with a shape: that shape, in its colour (grey with none), as the New Bot dialog draws
// it (O2 stand-in glyphs, never the oracle's art). Null with no shape, so today's face stays.
function LooksFace({size, shape, colour, className}: Looks & {size: number; className: string}) {
  const d = shape ? shapes[shape] : undefined
  if (!d) return null
  return (
    <svg className={className} data-shape={shape} viewBox="0 0 36 36" width={size} height={size} style={{display: 'block'}} aria-hidden="true">
      <path d={d} style={{fill: colourFill(colour) ?? 'var(--face)'}} />
    </svg>
  )
}

// The bot's face: a plain tilted rounded square (O2 stand-in for the oracle's mascot), in the bot's
// colour when it has one; a bot made with a shape shows that shape.
export function Face({size, shape, colour, picture}: {size: number} & Looks) {
  if (picture) return <Picture size={size} picture={picture} className="face-img" />
  const fill = colourFill(colour)
  return LooksFace({size, shape, colour, className: 'face-looks'}) ?? <span className="face" style={{width: size, height: size * 0.88, ...(fill && {background: fill})}} />
}

// The same face drawn inside a size x size picture, as the oracle's pill draws its mascot: an img of
// 24 x 24 (oracle-main-1280 i55) with the tilt inside the image, not a CSS rotate on the box. The face
// is scaled so its tilted corners stay inside the square.
const TILT = 14, TALL = 0.88
export function FacePicture({size, shape, colour, picture}: {size: number} & Looks) {
  if (picture) return <Picture size={size} picture={picture} className="face-picture face-img" />
  const looks = LooksFace({size, shape, colour, className: 'face-picture face-looks'})
  if (looks) return looks
  const r = (TILT * Math.PI) / 180
  const w = size / (Math.cos(r) + TALL * Math.sin(r)), h = w * TALL, c = size / 2
  return (
    <svg className="face-picture" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <rect x={c - w / 2} y={c - h / 2} width={w} height={h} rx={w * 0.22} ry={h * 0.22} transform={`rotate(${-TILT} ${c} ${c})`} style={{fill: colourFill(colour) ?? 'var(--face)'}} />
    </svg>
  )
}
