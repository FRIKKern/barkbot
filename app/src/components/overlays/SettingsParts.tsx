// The pieces every Settings page is built from (fixtures/states/oracle-settings*.json, Grok Bot 1.3.0, decision 0011; first built on 1.2.3).
// Long descriptions are kept as lengths in the fixtures, so they are placeholders of the captured
// size: a wrapped one fills its row (lines: 2), a one-line one has its measured width.
import {createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode} from 'react'
import {Icon} from '../Composer'
import {SETTINGS, fit} from './fit'
import {filler} from '../../chat/turn'
import {inView} from './Menus'

export const x = <Icon d="M4 4l8 8M12 4l-8 8" />
const tick = <Icon d="M3.5 8.5l3 3 6-7" />
export const chevronDown = <Icon d="M4.5 6.5L8 10l3.5-3.5" />
export const info = <Icon d="M8 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM8 7.25V11M8 5v.25" />
export const Bar = ({w, h = 10}: {w: number | string; h?: number}) => <span className="ph" style={{width: w, height: h}} />

// The controls with nothing behind them yet: a press shows '<control> is not in BarkBot yet' in a polite
// status line under it; the next such press on the page moves it, and leaving the page clears it.
export function useNotYet() {
  const [noted, setNoted] = useState<string | null>(null)
  const dead = (name: string) => () => setNoted(name)
  // A div, not a p: the promo's own p rules would restyle it.
  const note = (names: string[], style?: CSSProperties) =>
    noted !== null && names.includes(noted) && (
      <div key={noted} ref={inView} className="set-note" role="status" aria-live="polite" style={style}>
        {`${noted} is not in BarkBot yet`}
      </div>
    )
  return {dead, note}
}

// `len`: the length of the oracle's copy there, when a capture shows it (fixtures/states/oracle-settings-*.json
// textLength; npm run check holds each to its capture).
export type Desc = {lines: 2; len?: number} | {width: number}

// A gate scene (no live page under it): a wrapped description its capture shows is placeholder words
// of the captured length, marked so Gate A judges it as the oracle's redacted text, a text box by
// its place (the Weekly usage rule, task-f19cd92181342b3b). The live page draws no stand-in: it has
// one short line of our own (`says`), or nothing.
export const SceneText = createContext(false)

export function Description({desc, says}: {desc: Desc; says?: string}) {
  const two = 'lines' in desc
  const scene = useContext(SceneText)
  if (!scene) return says ? <span className="set-desc">{says}</span> : null
  if (two && desc.len)
    return (
      <span className="set-desc two" data-barkbot-placeholder="">
        {filler(desc.len)}
      </span>
    )
  return (
    <span className={`set-desc${two ? ' two' : ''}`}>
      {two ? (
        <>
          <Bar w="100%" />
          <Bar w="70%" />
        </>
      ) : (
        <Bar w={desc.width} />
      )}
    </span>
  )
}

export function Label({text, nested, children}: {text: string; nested?: boolean; children?: ReactNode}) {
  return (
    <div className="set-label">
      {nested ? (
        <span className="set-nested">
          <span style={fit(SETTINGS, text)}>{text}</span>
        </span>
      ) : (
        <span style={fit(SETTINGS, text)}>
          {text}
          {children}
        </span>
      )}
      <span className="set-info">{info}</span>
    </div>
  )
}

// A row with a label (and its info mark), a description under it and an optional control at its right. `stack`: a list or
// button too wide to stand beside the words on a phone goes under them there, as in SettingRow.
export function DescRow({label, desc, says, nested, stack, children}: {label: string; desc: Desc; says?: string; nested?: boolean; stack?: boolean; children?: ReactNode}) {
  return (
    <div className={`set-drow${'lines' in desc ? ' fill' : ''}${stack ? ' stack' : ''}`}>
      <div>
        <Label text={label} nested={nested} />
        <Description desc={desc} says={says} />
      </div>
      {children && <div>{children}</div>}
    </div>
  )
}

// 1.2.3's plain row: 56 tall, the label with no info mark over a one-line description
// (General's Send with ⌘↵, Permissions' App permissions). `stack`: as in DescRow.
export function PlainRow({label, width, says, stack, children}: {label: string; width: number; says?: string; stack?: boolean; children: ReactNode}) {
  return (
    <div className={`set-prow${stack ? ' stack' : ''}`}>
      <div>
        <div className="set-plabel">
          <span style={fit(SETTINGS, label)}>{label}</span>
        </div>
        <Description desc={{width}} says={says} />
      </div>
      <div>{children}</div>
    </div>
  )
}

// General's rows: a label with its info mark, the control at the right. `stack`: a control too wide to
// stand beside its label on a phone goes under it there.
export function SettingRow({label, short, stack, children}: {label: string; short?: boolean; stack?: boolean; children: ReactNode}) {
  return (
    <div className={`set-row${short ? ' short' : ''}${stack ? ' stack' : ''}`}>
      <div>
        <Label text={label} />
      </div>
      <div>{children}</div>
    </div>
  )
}

// With `options` and `onPick` (the live Theme row) a click or Down opens a small list under it: the
// overlay host walks its rows with the Language list's keys (arrows, Home, End, a letter, Enter or
// Space picks); Escape or a click away closes it, focus back on the row. Without them it opens nothing, and a press
// is `onPress`'s, which says so (useNotYet).
export function Select({label, value, options, onPick, onPress}: {label: string; value: string; options?: string[]; onPick?: (value: string) => void; onPress?: () => void}) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const live = !!options && !!onPick
  useEffect(() => {
    if (open) (list.current?.querySelector<HTMLElement>('[aria-selected=true]') ?? list.current?.querySelector<HTMLElement>('[role=option]'))?.focus()
  }, [open])
  const shut = () => {
    setOpen(false)
    button.current?.focus()
  }
  const select = (
    <button ref={button} role="combobox" aria-expanded={open} aria-label={label} className="set-select" onClick={live ? () => setOpen(!open) : onPress}>
      <span>
        <span style={fit(SETTINGS, value)}>{value}</span>
      </span>
      {chevronDown}
    </button>
  )
  // Look only: the bare button, as captured (Gate A's rows).
  if (!live) return select
  return (
    <span
      className="set-select-wrap"
      onBlur={(e) => open && !e.currentTarget.contains(e.relatedTarget as Node | null) && setOpen(false)}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return
        if (open && e.key === 'Escape') {
          e.preventDefault() // the overlay host leaves a taken Escape alone: Settings stays open
          shut()
        } else if (!open && e.key === 'ArrowDown' && e.target === button.current) {
          e.preventDefault()
          setOpen(true)
        }
      }}
    >
      {select}
      {open && options && (
        <div ref={list} role="listbox" aria-label={label} className="listbox set-list">
          {options.map((o) => (
            <div
              key={o}
              role="option"
              aria-selected={o === value}
              tabIndex={-1}
              className="option"
              onClick={() => {
                onPick?.(o)
                shut()
              }}
            >
              <span className="option-text">{o}</span>
              {o === value && <span className="option-check">{tick}</span>}
            </div>
          ))}
        </div>
      )}
    </span>
  )
}

// The switches' positions, kept by the dialog (Settings) so a flipped switch stays flipped when its
// page is left and opened again (a page's own state goes with the page on a tab change). Without a
// dialog around it a switch keeps its own. One that steers nothing yet is given `onPress` (useNotYet):
// it stays where it stands, so neither the eye nor a screen reader is told that something changed.
export const SwitchState = createContext<{flipped: Record<string, boolean>; flip: (label: string, on: boolean) => void} | null>(null)

export function Switch({label, on = true, onFlip, onPress}: {label: string; on?: boolean; onFlip?: (on: boolean) => void; onPress?: () => void}) {
  const kept = useContext(SwitchState)
  const [own, setOwn] = useState(on)
  const checked = kept ? (kept.flipped[label] ?? on) : own
  const flip = () => {
    if (kept) kept.flip(label, !checked)
    else setOwn(!checked)
    onFlip?.(!checked)
  }
  return (
    <button role="switch" aria-checked={checked} aria-label={label} className="set-switch" onClick={onPress ?? flip}>
      <span />
    </button>
  )
}

/** The settings that may not have been saved, by field, from the page (routes/index.tsx). */
export const SwitchNotes = createContext<Record<string, {says: string; trying: boolean; again: () => void}>>({})

/** Under a switch's row: that it may not have been saved, with Try again, as a bot's row in Bots in the rail has (RailBots.tsx).
 *  The page's own line lies behind Settings. Right after its row: Try again gives the focus to the switch there (chat/setting-again.ts). */
export function SwitchNote({field}: {field: string}) {
  const note = useContext(SwitchNotes)[field]
  if (!note) return null
  return (
    <p className="set-note kept-note" role="alert">
      {note.says}
      <button type="button" className="chat-retry kept-again setting-again" data-field={field} aria-disabled={note.trying || undefined} onClick={note.again}>
        Try again
      </button>
    </p>
  )
}

// A grey pill button: Check for updates, Update, Open apps. Each acts only when given onClick.
export function PillButton({text, label, onClick, busy}: {text: string; label?: string; onClick?: () => void; busy?: boolean}) {
  return (
    <button aria-label={label} aria-busy={busy || undefined} className="pill set-pill" onClick={onClick}>
      <span style={fit(SETTINGS, text)}>{text}</span>
    </button>
  )
}

export function GroupHead({title}: {title: string}) {
  return (
    <div className="set-group-head">
      <h3 style={fit(SETTINGS, title)}>{title}</h3>
      <span className="set-info">{info}</span>
    </div>
  )
}

export function Group({title, children}: {title: string; children: ReactNode}) {
  return (
    <section>
      <GroupHead title={title} />
      <div className="set-card">{children}</div>
    </section>
  )
}
