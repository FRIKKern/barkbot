// Small pieces shared by the panes. The bot's face is a plain stand-in (O2), never the oracle's art.
import {createContext, useContext, useId, type CSSProperties, type ReactNode} from 'react'
import {Icon} from './Composer'
import {colourFill, shapes, speedText} from './overlays/data'
import {MARK, MARKS, MARK_ASLEEP} from './mark'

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
// A bot name with nothing to see (blankName.ts): Create and the Bot name field take it as empty.
export {blankName} from './blankName'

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

// With `href` the row is a link to that page in a new tab, so Command-click, a middle click and Copy
// link work and a screen reader hears a link; a plain click still opens it through window.open.
// `note`: one line under the row in a polite live region (outside the button, so its name stays
// its label), as the account menu's rows with no page in BarkBot say so (overlays/Menus.tsx).
// `after`: a second control beside the row, outside it (Open work's Show in conversation, Details.tsx).
export function Row({
  icon,
  label,
  onClick,
  href,
  note,
  after,
}: {
  icon: ReactNode
  label: string
  onClick?: () => void
  href?: string
  note?: string
  after?: ReactNode
}) {
  const inside = (
    <>
      <span className="row-icon">{icon}</span>
      <span className="row-label">
        <span>{label}</span>
      </span>
      {/* The arrow is for a row that leads somewhere: Create a routine has none on 1.11.1. */}
      {href && (
        <span className="row-chevron">
          <Icon d="M6 4l4 4-4 4" />
        </span>
      )}
    </>
  )
  return (
    <li className={after ? 'row-after' : undefined}>
      {href ? (
        <a
          className="row"
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            // A modified click is the browser's own (a background tab, a new window); a plain one opens here.
            if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
            e.preventDefault()
            window.open(href, '_blank', 'noopener,noreferrer')
          }}
        >
          {inside}
        </a>
      ) : (
        <button className="row" onClick={onClick}>
          {inside}
        </button>
      )}
      {after}
      {note !== undefined && (
        <p className="row-note" role="status" aria-live="polite">
          {note}
        </p>
      )}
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

/** The shape and colour a bot was made with in Create new Bot (server/bots.ts trusted). */
export type Looks = {shape?: string; colour?: string}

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

// The Main Bot's picture is BarkBot's own mark (0001), where the oracle draws its mascot (0005: never its art):
// the still Linjetegning Labrador (mark.ts, from scripts/marks/), the same dog in every place the bot appears. Its
// line is the bot colour mixed with the theme's ink, as in the README flock. A picked colour is the dog's colour; a
// picked shape is drawn instead of the dog. Stitches stay whole pixels: the finest drawing that fills the size
// (16 px: 16 of 1; 20: 10 of 2; 24: 12 of 2; 34: 16 of 2; 52: 16 of 3), centred in it. The 16-stitch drawing
// stands half a stitch high in its grid, so at 3 px a stitch it is moved down 1. `asleep`: its eyes are closed.
function MainFace({size, colour, asleep, className = ''}: {size: number; colour?: string; asleep?: boolean; className?: string}) {
  const n = ([16, 12, 10] as const).find((n) => Math.floor(size / n) * n >= size * 0.9) ?? 16
  const px = Math.floor(size / n) || size / n // one stitch
  const box = (size * 2) / px
  const pad = (box - n * 2) / 2
  const down = n === 16 && px > 2 ? 2 / px : 0
  const mark = asleep && n === 10 ? MARK_ASLEEP : MARKS[n]
  const own = colourFill(colour) ?? MARK.colour
  return (
    <span className={`face face-main ${className}`.trim()} style={{width: size, height: size}} aria-hidden="true">
      <svg className="mark" width={size} height={size} viewBox={`${-pad} ${-pad - down} ${box} ${box}`} shapeRendering="crispEdges">
        <path d={mark.fill} style={{fill: `color-mix(in srgb, ${own} 22%, transparent)`}} />
        <path d={mark.line} style={{fill: `color-mix(in srgb, ${own} 72%, var(--ink))`}} />
        <path d={mark.ink} style={{fill: 'var(--ink-90)'}} />
      </svg>
    </span>
  )
}

/** Whose picture to draw: its looks, and whether it is the Main Bot (the Labrador until it has a shape). */
export type Pictured = Looks & {main?: boolean}

// The eyes of a bot with no look, our own: square and well apart, as the Labrador's (mark.ts) and as big as its in the
// rail (4 px) and the panel (6 px), 3 px at least so they read at 16. Tall and close they were a wall socket's slots
// once the square stands upright. Closed they are a wide lid. In whole pixels; `step`: from one eye to the other.
const TALL = 0.88 // the square's height of its width
const EYES_AT = 0.43 // how far down the square they are
const eyesOf = (size: number, asleep = false) => {
  const e = Math.max(3, 2 * Math.floor(size / 16))
  const lid = 2 * Math.round(e / 3)
  return {w: asleep ? e + lid : e, h: asleep ? lid : e, step: size < 20 ? 2 * e : 3 * e}
}
// Drawn by rail.css .eyed, from the square's top left: they turn with it and are no element of their own.
const eyed = (size: number, tall: number, asleep = false) => {
  const {w, h, step} = eyesOf(size, asleep)
  return {'--eye-w': `${w}px`, '--eye-h': `${h}px`, '--eye-step': `${step}px`, '--eye-x': `${Math.round((size - step - w) / 2)}px`, '--eye-y': `${Math.round(tall * EYES_AT - h / 2)}px`} as CSSProperties
}
// The same eyes as a path, for a face drawn as an svg: around x, y, in that drawing's own units.
const eyesPath = (x: number, y: number, {w, h, step}: ReturnType<typeof eyesOf>) => {
  const one = `h${w}v${h}h${-w}z`, left = x - (step + w) / 2, top = y - h / 2
  return `M${left} ${top}${one}M${left + step} ${top}${one}`
}

// The bot's face: a plain tilted rounded square with eyes (O2 stand-in for the oracle's mascot), in the bot's
// colour when it has one; a bot made with a shape shows that shape, the Main Bot the Labrador.
export function Face({size, shape, colour, main, asleep}: {size: number; asleep?: boolean} & Pictured) {
  const fill = colourFill(colour)
  const looks = LooksFace({size, shape, colour, className: 'face-looks'})
  if (looks) return looks
  if (main) return <MainFace size={size} colour={colour} asleep={asleep} />
  return <span className="face eyed" style={{width: size, height: size * TALL, ...eyed(size, size * TALL, asleep), ...(fill && {background: fill})}} />
}

// The same face drawn inside a size x size picture, as the oracle's pill draws its mascot: an img of
// 24 x 24 (oracle-main-1280 i55) with the tilt inside the image, not a CSS rotate on the box. The face
// is scaled so its tilted corners stay inside the square.
const TILT = 14
export function FacePicture({size, shape, colour, main}: {size: number} & Pictured) {
  const looks = LooksFace({size, shape, colour, className: 'face-picture face-looks'})
  if (looks) return looks
  if (main) return <MainFace size={size} colour={colour} className="face-picture" />
  const r = (TILT * Math.PI) / 180
  const w = size / (Math.cos(r) + TALL * Math.sin(r)), h = w * TALL, c = size / 2
  const tilt = `rotate(${-TILT} ${c} ${c})`
  return (
    <svg className="face-picture" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <rect x={c - w / 2} y={c - h / 2} width={w} height={h} rx={w * 0.22} ry={h * 0.22} transform={tilt} style={{fill: colourFill(colour) ?? 'var(--face)'}} />
      <path className="eyes" d={eyesPath(c, c + (EYES_AT - 0.5) * h, eyesOf(size))} transform={tilt} />
    </svg>
  )
}

// The working line's 20 px mark: the picture of the bot whose conversation it is, in the element that leans and squashes
// (transcript.css .work-tilt), so the motion is the same whoever works. A bot with no look and not the Main Bot is the
// plain square with its eyes, upright: this one leans by itself. The bot comes from Shell through OpenBot; Transcript has its name only.
export const OpenBot = createContext<Pictured | undefined>(undefined)
export function WorkFace() {
  const bot = useContext(OpenBot)
  const drawn = bot && (bot.main || (bot.shape && shapes[bot.shape]))
  if (drawn) return <span className="work-tilt" style={{background: 'none', borderRadius: 0}}><FacePicture size={20} shape={bot.shape} colour={bot.colour} main={bot.main} /></span>
  return <span className="work-tilt eyed" style={{...eyed(20, 20), background: colourFill(bot?.colour)}} />
}
