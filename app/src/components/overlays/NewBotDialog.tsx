// Create new Bot (fixtures/states/oracle-new-bot-dialog.json): 440 x 579, centred over a 70%
// black scrim. A preview of the character, its name, 13 shapes, 11 colours; Create stays disabled
// until the bot has a name (blankName: one with something to see). The shapes are plain geometric stand-ins drawn here, never the
// oracle's character art (O2). Create makes the bot (onCreate): it reads Creating… while that is
// in flight, as the oracle's does (traces/2026-11-08-create-oracle.json: at 349 ms), and the
// dialog closes once the bot is made. In a gate scene there is no onCreate, and Create does nothing.
import {useState, type KeyboardEvent} from 'react'
import {Icon} from '../Composer'
import {colours, shapes, shapeRows} from './data'
import {blankName, fit} from '../parts'
import {CREATE_UNSURE, CreateRetry} from '../../chat/create-unsure'
import type {CreateBot} from '.'

export function Shape({name, size}: {name: string; size: number}) {
  return (
    <svg className="shape" viewBox="0 0 36 36" width={size} height={size} aria-hidden="true">
      <path d={shapes[name]} />
    </svg>
  )
}

// A half-made bot: what was typed and picked before Cancel, Close or Escape, kept for the page's
// life so the next open carries on; a Create that lands clears it. Its shape and colour are kept
// together, once either is picked; until then an open takes freshLooks.
type Draft = {name: string; shape?: string; colour?: string}
const BLANK: Draft = {name: ''}
let draft = BLANK

// The looks a fresh Create new Bot opens on, so a new bot is told apart from the rail at a glance:
// hex and Blue (the oracle's own opening) when no bot has them, else the first shape and colour pair
// in the grid's order (shapes as laid out, each through the colours) that no bot has; with every
// pair taken, the least used. A bot made with no looks (its plain face) takes no pair.
export function freshLooks(looks: {shape?: string; colour?: string}[]): {shape: string; colour: string} {
  const used = new Map<string, number>()
  for (const {shape, colour} of looks) if (shape && colour) used.set(`${shape} ${colour}`, (used.get(`${shape} ${colour}`) ?? 0) + 1)
  const pairs = [{shape: 'hex', colour: 'Blue'}, ...shapeRows.flat().flatMap((shape) => colours.map(([colour]) => ({shape, colour})))]
  let best = pairs[0]
  let least = Infinity
  for (const p of pairs) {
    const n = used.get(`${p.shape} ${p.colour}`) ?? 0
    if (n < least) [best, least] = [p, n]
  }
  return best
}

// `pick`: the shape and colour it opens on (a gate scene passes its capture's, which wins over a draft).
// `looks`: the shape and colour of each bot in the rail; with no pick and no kept looks, freshLooks.
// `names`: the names of the bots already in the rail. A typed name that is one of them (trimmed, case
// aside) says so in a quiet line under the field; Create stays on, as two bots may share a name.
// `computerName`: the computer Barkpark lists, which the bot will run on; `computer`: the page's card
// word for it ('Unreachable' while the page's check cannot reach it). A quiet line above Create names
// it, and says when it is unreachable now; Create stays on. A gate scene has neither, and no line.
export function NewBotDialog({onClose, onCreate, pick, names = [], looks = [], computerName, computer}: {onClose?: () => void; onCreate?: CreateBot; pick?: {shape: string; colour: string}; names?: string[]; looks?: {shape?: string; colour?: string}[]; computerName?: string | null; computer?: string}) {
  const [name, setName] = useState(draft.name)
  const typed = name.trim().toLowerCase()
  const same = typed ? names.find((n) => n.trim().toLowerCase() === typed) : undefined
  const keep = (d: Partial<typeof draft>) => (draft = {...draft, ...d})
  const [creating, setCreating] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  // Barkpark did not say whether the bot was made: the line says so as it is, and Create stays off
  // while this dialog is open, so no second bot is made blind.
  const [unsure, setUnsure] = useState(false)
  // A record write that got no answer may have saved the bot: its id, kept while this dialog is open
  // so every later Create finishes that same bot and never leaves its record off the list.
  const [retry, setRetry] = useState<string | undefined>()
  const create = async () => {
    if (!onCreate || creating || unsure || blankName(name)) return
    setCreating(true)
    setFailed(null)
    try {
      await onCreate({name: name.trim(), shape, colour, ...(retry && {retry})})
      draft = BLANK
      onClose?.()
    } catch (e) {
      // A TypeError is the page's own call to its server lost (fetch rejects, "Failed to fetch"): the
      // bot may well be made all the same, so it is as unsure as a lost list add.
      const why = (e as Error).message
      const lost = e instanceof TypeError || why.includes(CREATE_UNSURE)
      if (e instanceof CreateRetry) setRetry(e.retry)
      if (lost) setUnsure(true)
      setFailed(e instanceof CreateRetry ? why : lost ? CREATE_UNSURE : `The bot was not made: ${why}`)
      setCreating(false)
    }
  }
  const [start] = useState(() => pick ?? (draft.shape && draft.colour ? {shape: draft.shape, colour: draft.colour} : freshLooks(looks)))
  const [shape, setShape] = useState(start.shape)
  const [colour, setColour] = useState(start.colour)
  const fill = colours.find(([c]) => c === colour)?.[1]
  return (
    <>
      <div className="scrim" />
      <div role="dialog" tabIndex={-1} aria-modal="true" aria-labelledby="new-bot-title" className="dialog new-bot">
        <button aria-label="Close dialog" className="dialog-close" onClick={onClose}>
          <Icon d="M4 4l8 8M12 4l-8 8" />
        </button>
        <div className="dialog-head">
          <h2 id="new-bot-title">Create new Bot</h2>
        </div>
        <div className="dialog-body">
          <div className="new-bot-form">
            <span className="new-bot-preview" style={{color: fill}}>
              <Shape name={shape} size={96} />
            </span>
            {/* While `retry` is kept, a landed record is adopted as first saved: the name and looks stay as sent. */}
            {/* Enter here is a press on Create (same guards); an input method's Enter only confirms its word. */}
            <input
              aria-label="Bot name"
              className="new-bot-name"
              autoFocus
              maxLength={200}
              aria-describedby={same ? 'new-bot-same' : undefined}
              readOnly={!!retry}
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                keep({name: e.target.value})
              }}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
                e.preventDefault()
                void create()
              }}
            />
            {same && (
              <span id="new-bot-same" className="new-bot-same" aria-live="polite">
                You already have a bot named {same.trim()}
              </span>
            )}
            <CharacterLooks
              shape={shape}
              colour={colour}
              onShape={(s) => {
                setShape(s)
                keep({shape: s, colour})
              }}
              onColour={(c) => {
                setColour(c)
                keep({shape, colour: c})
              }}
              disabled={!!retry}
            />
            {computerName && (
              <span className="new-bot-computer" aria-live="polite">
                {computer === 'Unreachable' ? `Runs on ${computerName}, unreachable now: messages wait until it is back` : `Runs on ${computerName}`}
              </span>
            )}
          </div>
        </div>
        <div className="dialog-foot">
          <button className="pill" onClick={onClose}>
            <span style={fit('Cancel')}>Cancel</span>
          </button>
          {failed && <span className="new-bot-failed" role="alert">{failed}</span>}
          <button className="pill primary" disabled={blankName(name) || creating || unsure} onClick={() => void create()}>
            <span style={fit(creating ? 'Creating…' : 'Create')}>{creating ? 'Creating…' : 'Create'}</span>
          </button>
        </div>
      </div>
    </>
  )
}

// Arrow keys in a looks group (rows of names, as laid out): Left and Right step to the previous and
// next name, Up and Down to the same column a row away (the last in a shorter row); no wrap. The
// step picks that name and moves the focus to it; only the picked button is a Tab stop.
function walk(rows: string[][], at: string, k: string): string | undefined {
  const flat = rows.flat()
  const i = flat.indexOf(at)
  if (i < 0) return undefined
  if (k === 'ArrowLeft' || k === 'ArrowRight') return flat[i + (k === 'ArrowRight' ? 1 : -1)]
  if (k !== 'ArrowUp' && k !== 'ArrowDown') return undefined
  const r = rows.findIndex((row) => row.includes(at))
  const row = rows[r + (k === 'ArrowDown' ? 1 : -1)]
  return row?.[Math.min(rows[r].indexOf(at), row.length - 1)]
}
const colourRows = [colours.slice(0, 6).map(([c]) => c), colours.slice(6).map(([c]) => c)]

function arrows(rows: string[][], at: string, pick: (s: string) => void, disabled?: boolean) {
  return (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled || e.altKey || e.ctrlKey || e.metaKey) return
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
    const next = walk(rows, at, e.key)
    e.preventDefault()
    if (!next) return
    pick(next)
    e.currentTarget.querySelectorAll('button')[rows.flat().indexOf(next)]?.focus()
  }
}

// The 13 shapes and 11 colours, shared by Create new Bot and the avatar editor (oracle-edit-avatar):
// both lay them out the same way, rows of 5, 5, 3 and 6, 5.
export function CharacterLooks({
  shape,
  colour,
  onShape,
  onColour,
  disabled,
}: {
  shape: string
  colour: string
  onShape: (s: string) => void
  onColour: (c: string) => void
  disabled?: boolean
}) {
  return (
    <div className="new-bot-looks">
      <div role="group" aria-label="Character shape" className="shapes" onKeyDown={arrows(shapeRows, shape, onShape, disabled)}>
        {shapeRows.map((row) => (
          <div key={row[0]} className="shape-row">
            {row.map((s) => (
              <button key={s} aria-label={`${s} character shape`} aria-pressed={s === shape} className="shape-btn" tabIndex={s === shape ? 0 : -1} disabled={disabled} onClick={() => onShape(s)}>
                <span>
                  <Shape name={s} size={36} />
                </span>
                {s === shape && <span className="shape-on" />}
              </button>
            ))}
          </div>
        ))}
      </div>
      <div role="group" aria-label="Character color" className="swatches" onKeyDown={arrows(colourRows, colour, onColour, disabled)}>
        {colours.map(([c, rgb]) => (
          <button key={c} aria-label={`${c} character color`} aria-pressed={c === colour} className="swatch" tabIndex={c === colour ? 0 : -1} disabled={disabled} onClick={() => onColour(c)}>
            <span style={{background: rgb}} />
          </button>
        ))}
      </div>
    </div>
  )
}
