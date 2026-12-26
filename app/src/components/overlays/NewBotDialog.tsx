// Create new Bot, as Grok 1.11.1 has it (decision 0014, `new-bot` in scripts/lib/grok-1.11.1.mjs): 440 x 524, centred over a
// 70% black scrim. A preview of the character, its name, 13 shapes in 7 and 6, 12 colours in one row; Create stays disabled
// until the bot has a name (blankName: one with something to see). The shapes are plain geometric stand-ins drawn here, never the
// oracle's character art (O2). Create makes the bot (onCreate): it reads Creating… while that is
// in flight, as the oracle's does (traces/2026-11-08-create-oracle.json: at 349 ms), and the
// dialog closes once the bot is made. In a gate scene there is no onCreate, and Create does nothing.
// A half-made bot may come with words (`first`: a Bot template's opening words, or a First message typed while this dialog
// had a box for one). The dialog does not show them; Create hands them on, and they lie unsent in the new bot's Prompt.
// What was typed and picked is a half-made bot (chat/new-bot-draft.ts): the next open, and on the live
// page a reload, carries on from it; a Create that lands clears it.
import {useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type CSSProperties} from 'react'
import {Icon} from '../Composer'
import {colourFill, colourName, colours, eyeInk, shapes, shapeRows} from './data'
import {blankName, fit} from '../parts'
import {CREATE_UNSURE, CreateRetry} from '../../chat/create-unsure'
import {BLANK, doubtDraft, keepDraft, madeDraft, openDraft, setDraft, wordsOnly} from '../../chat/new-bot-draft'
import {shapeEyes, shapeView} from '../eyes'
import type {CreateBot} from '.'

export function Shape({name, size}: {name: string; size: number}) {
  const [x, y, side] = shapeView(name, size)
  return (
    <svg className="shape" viewBox={`${x} ${y} ${side} ${side}`} width={size} height={size} aria-hidden="true">
      <path d={shapes[name]} />
      <path className="eyes" d={shapeEyes(name, size)} />
    </svg>
  )
}

// The picked shape's ring: its ground (.shape-on, 44; 48 for the two that reach past their place) masked to a line one
// px wide, 3 out, along the shape's own outline.
const ringOf = (name: string): CSSProperties => {
  const [x, y, side] = shapeView(name, 36), px = side / 36, out = name === 'sparkle' || name === 'star' ? 6 : 4
  const all = `x="${x - out * px}" y="${y - out * px}" width="${side + 2 * out * px}" height="${side + 2 * out * px}"`
  const line = (ink: string, w: number) => `<path d="${shapes[name]}" fill="${ink}" stroke="${ink}" stroke-width="${w * px}" stroke-linejoin="round"/>`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x - out * px} ${y - out * px} ${side + 2 * out * px} ${side + 2 * out * px}"><mask id="m" maskUnits="userSpaceOnUse" ${all}>${line('#fff', 8)}${line('#000', 6)}</mask><rect ${all} mask="url(#m)"/></svg>`
  const wide = 36 + 2 * out, at = `calc(50% - ${wide / 2}px)`
  return {left: at, top: at, width: wide, height: wide, maskImage: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`}
}

// A Bot template's pick (Connect apps): the half-made bot becomes its name and opening words, on looks
// no bot has, so Create new Bot opens filled in; nothing is made until Create. Each keep holds the name
// and looks, so a draft keeps the looks it opened on as well as those picked; `first` is the opening words.
export function startFrom(t: {name: string; first: string}, looks: {shape?: string; colour?: string}[] = []) {
  setDraft({...freshLooks(looks), name: t.name, first: t.first})
}

// The looks a fresh dialog opens on, so a new bot is told apart from the rail at a glance: hex and
// Blue while no bot has them, else the first shape and colour pair in the grid's order (shapes by
// row, then colours) that no bot has; with every pair taken, the least used one. A bot with no looks
// of its own takes no pair.
export function freshLooks(looks: {shape?: string; colour?: string}[]): {shape: string; colour: string} {
  const used = new Map<string, number>()
  for (const l of looks) if (l.shape && l.colour) used.set(`${l.shape} ${l.colour}`, (used.get(`${l.shape} ${l.colour}`) ?? 0) + 1)
  const pairs = [{shape: BLANK.shape, colour: BLANK.colour}, ...shapeRows.flat().flatMap((shape) => colours.map(([colour]) => ({shape, colour})))]
  const count = (p: {shape: string; colour: string}) => used.get(`${p.shape} ${p.colour}`) ?? 0
  return pairs.reduce((best, p) => (count(p) < count(best) ? p : best))
}

// `pick`: the shape and colour it opens on (a gate scene passes its capture's, which wins over a draft).
// `looks`: the shape and colour of each bot in the rail; a blank draft opens on freshLooks(looks).
// `names`: the names of the bots already in the rail. A typed name that is one of them (trimmed, case
// aside) says so in a quiet line under the field; Create stays on, as two bots may share a name.
// `computerName`: the computer Barkpark lists, which the bot will run on; `computer`: the page's card
// word for it ('Unreachable' while the page's check cannot reach it). While it is unreachable a quiet line above Create
// names it and says so; Create stays on. When it answers, or that is not known, no line is seen, as in Grok Bot, and only
// a screen reader has the words. A gate scene has neither, and no words.
export function NewBotDialog({onClose, onCreate, pick, names = [], looks = [], computerName, computer}: {onClose?: () => void; onCreate?: CreateBot; pick?: {shape: string; colour: string}; names?: string[]; looks?: {shape?: string; colour?: string}[]; computerName?: string | null; computer?: string}) {
  // The live page (it can Create) keeps the half-made bot in the browser too; a gate scene never does.
  const live = !!onCreate
  const [draft] = useState(() => openDraft(live))
  const [name, setName] = useState(draft.name)
  const typed = name.trim().toLowerCase()
  const same = typed ? names.find((n) => n.trim().toLowerCase() === typed) : undefined
  const [creating, setCreating] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  // Barkpark did not say whether the bot was made: the line says so as it is, and Create stays off
  // while this dialog is open, so no second bot is made blind.
  const [unsure, setUnsure] = useState(false)
  // A record write that got no answer may have saved the bot: its id, kept while this dialog is open
  // so every later Create finishes that same bot and never leaves its record off the list.
  const [retry, setRetry] = useState<string | undefined>()
  const keep = (d: Parameters<typeof keepDraft>[0]) => keepDraft(d, {live, unsure: unsure || !!retry || creating})
  // Create is off while it creates, and a button that is off loses the focus to the page. Not made: it has it back
  // (the dialog, where Create stays off), unless the focus has gone somewhere else since.
  const button = useRef<HTMLButtonElement>(null)
  const pressed = useRef(false)
  useEffect(() => {
    if (creating || !pressed.current) return
    pressed.current = false
    if (document.activeElement !== document.body) return
    const b = button.current
    ;(b?.disabled ? b.closest<HTMLElement>('[role=dialog]') : b)?.focus()
  }, [creating])
  const create = async () => {
    if (!onCreate || creating || unsure || blankName(name)) return
    pressed.current = document.activeElement === button.current
    setCreating(true)
    setFailed(null)
    // Until Barkpark answers the bot may be made: a reload or a closed tab must not offer to make it again.
    doubtDraft()
    try {
      await onCreate({name: name.trim(), shape, colour, ...(retry && {retry}), ...(draft.first.trim() && {first: draft.first})})
      madeDraft()
      onClose?.()
    } catch (e) {
      // A TypeError is the page's own call to its server lost (fetch rejects, "Failed to fetch"): the
      // bot may well be made all the same, so it is as unsure as a lost list add.
      const why = (e as Error).message
      const lost = e instanceof TypeError || why.includes(CREATE_UNSURE)
      if (e instanceof CreateRetry) setRetry(e.retry)
      if (lost) setUnsure(true)
      // Not made, and no record kept to finish: the browser keeps the half-made bot again.
      if (!lost && !(e instanceof CreateRetry) && !retry) keepDraft({}, {live})
      setFailed(e instanceof CreateRetry ? why : lost ? CREATE_UNSURE : `The bot was not made: ${why}`)
      setCreating(false)
    }
  }
  const unreachable = computer === 'Unreachable'
  // The line may come or go while the window is open. The window stands in the page's middle, so its foot would move, and a
  // press on its way to Create would land beside it, or on the dark page, which closes the window. So the window grows and
  // shrinks from its foot: Cancel and Create stay where they were as it opened. Only a window with no room over it is held
  // 16 inside the page instead, and there they do move, straight up or down.
  const line = useRef<HTMLSpanElement>(null)
  const began = useRef<number | null>(null)
  useLayoutEffect(() => {
    const words = line.current, box = button.current?.closest<HTMLElement>('.dialog')
    const stay = () => {
      const takes = words?.matches('.new-bot-computer') ? words.getBoundingClientRect().bottom - words.previousElementSibling!.getBoundingClientRect().bottom : 0
      began.current ??= takes
      const more = takes - began.current
      if (box) box.style.transform = more ? `translate(-50%, clamp(16px - 50dvh, -50% - ${more / 2}px, 50dvh - 16px - 100%))` : ''
    }
    stay()
    if (!words) return
    const seen = new ResizeObserver(stay)
    seen.observe(words)
    return () => seen.disconnect()
  }, [!!computerName])
  // A kept draft carries on; a blank one, or only words, opens on looks no bot has (a gate scene's pick wins over both).
  const [opening] = useState(() => pick ?? (draft === BLANK || wordsOnly(draft) ? freshLooks(looks) : draft))
  const [shape, setShape] = useState(opening.shape)
  const [colour, setColour] = useState(opening.colour)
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
            <span className="new-bot-preview" style={{'--shape': colourFill(colour), ...eyeInk(colour)} as CSSProperties}>
              <Shape name={shape} size={84} />
            </span>
            {/* While `retry` is kept, a landed record is adopted as first saved: the name and looks stay as sent. */}
            {/* Enter here is a press on Create (same guards); an input method's Enter only confirms its word. */}
            {/* Read once, as Bot name: the field's own name holds the label's word. */}
            <label htmlFor="new-bot-name" className="new-bot-label">
              Name
            </label>
            <input
              id="new-bot-name"
              aria-label="Bot name"
              className="new-bot-name"
              placeholder="Name your Bot"
              autoFocus
              maxLength={200}
              aria-describedby={same ? 'new-bot-same' : undefined}
              readOnly={!!retry}
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                keep({name: e.target.value, shape, colour})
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
            <span id="new-bot-avatar" className="new-bot-label">
              Avatar
            </span>
            <CharacterLooks
              wide
              labelledBy="new-bot-avatar"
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
              <span ref={line} className={unreachable ? 'new-bot-computer' : 'sr-only'} aria-live="polite">
                {unreachable ? `Runs on ${computerName}, unreachable now: messages wait until it is back` : `Runs on ${computerName}`}
              </span>
            )}
          </div>
        </div>
        <div className="dialog-foot">
          <button className="pill" onClick={onClose}>
            <span style={fit('Cancel')}>Cancel</span>
          </button>
          {failed && <span className="new-bot-failed" role="alert">{failed}</span>}
          <button ref={button} className="pill primary" disabled={blankName(name) || creating || unsure} onClick={() => void create()}>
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
// As 1.11.1 lays them out: New Bot wide, the avatar editor narrow.
const SHAPES = shapeRows.flat(), COLOURS = colours.map(([c]) => c)
const LAID = {wide: [SHAPES.slice(0, 7), SHAPES.slice(7)], narrow: shapeRows}

// The rows as they stand on the page: the dots go in one or two, by the width (styles/overlays.css).
function rowsOf(group: HTMLElement, names: string[]): string[][] {
  const rows = new Map<number, string[]>()
  group.querySelectorAll('button').forEach((b, i) => {
    const top = Math.round(b.getBoundingClientRect().top)
    rows.set(top, [...(rows.get(top) ?? []), names[i]])
  })
  return [...rows.values()]
}

function arrows(names: string[], at: string, pick: (s: string) => void, disabled?: boolean) {
  return (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled || e.altKey || e.ctrlKey || e.metaKey) return
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
    const next = walk(rowsOf(e.currentTarget, names), at, e.key)
    e.preventDefault()
    if (!next) return
    pick(next)
    e.currentTarget.querySelectorAll('button')[names.indexOf(next)]?.focus()
  }
}

// The 13 shapes, in the picked colour (Grok 1.11.1), and 12 colours, shared by Create new Bot (`wide`: rows of 7 and 6, and 12, on a phone 6 and 6)
// and the avatar editor (rows of 5, 5, 3, and 6, 6).
export function CharacterLooks({
  shape,
  colour,
  onShape,
  onColour,
  disabled,
  wide = false,
  labelledBy,
}: {
  shape: string
  colour: string
  onShape: (s: string) => void
  onColour: (c: string) => void
  disabled?: boolean
  wide?: boolean
  labelledBy?: string
}) {
  const laid = LAID[wide ? 'wide' : 'narrow']
  return (
    <div className="new-bot-looks" data-laid={wide ? 'wide' : 'narrow'} role={labelledBy && 'group'} aria-labelledby={labelledBy}>
      <div role="group" aria-label="Character shape" className="shapes" style={{'--shape': colourFill(colour), ...eyeInk(colour)} as CSSProperties} onKeyDown={arrows(SHAPES, shape, onShape, disabled)}>
        {laid.map((row) => (
          <div key={row[0]} className="shape-row">
            {row.map((s) => (
              <button key={s} aria-label={`${s} character shape`} aria-pressed={s === shape} className="shape-btn" tabIndex={s === shape ? 0 : -1} disabled={disabled} onClick={() => onShape(s)}>
                <span>
                  <Shape name={s} size={36} />
                </span>
                {s === shape && <span className="shape-on" style={ringOf(s)} />}
              </button>
            ))}
          </div>
        ))}
      </div>
      <div role="group" aria-label="Character color" className="swatches" onKeyDown={arrows(COLOURS, colour, onColour, disabled)}>
        {colours.map(([c, rgb]) => (
          <button key={c} aria-label={`${colourName(c)} character color`} aria-pressed={c === colour} className="swatch" tabIndex={c === colour ? 0 : -1} disabled={disabled} onClick={() => onColour(c)}>
            <span style={{background: rgb}} />
          </button>
        ))}
      </div>
    </div>
  )
}
