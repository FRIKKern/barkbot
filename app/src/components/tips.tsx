// What the pointer brings up: tooltips and a bot's chat preview (fixtures/states/oracle-hover-*.json).
// Both hang at the end of <body>, as the oracle's do, so they never shift the page's own order.
//
//   tooltip   24 high, 12/16 type on the raised ground, radius 6, 8 from its control, centred on it,
//             kept 8 inside the window (Connect apps: x 8, not centred)
//   preview   260 wide, 8 right of the bot's tile and centred on it: face 16 (the bot's own shape
//             and colour as its tile draws them; a bot with no looks keeps the grey square), name 13/500, the bot's
//             last message at 66% ink, two lines at most (1.2.3, oracle-hover-bot-tile-2: 78 tall,
//             12 above the tile; 0.79.3 and 1.3.0's 39 characters show one line, 60 tall, 3 above), kept 8 inside the
//             window top and bottom; after the name, how long ago that message was written
//             (chat/when.ts agoWord), and while the bot's turn runs, Working... in place of its line
import {useEffect, useLayoutEffect, useRef, useState, type ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {Face, type Looks} from './parts'
import {agoWord} from '../chat/when'

type Box = {left: number; top: number; right: number; bottom: number; width: number}

// Spread `on` onto the control; `box` is its rectangle while the pointer is over it. With `focus`,
// also while the keyboard has it (:focus-visible, so a click that focuses brings nothing extra):
// a tooltip, and a bot tile's preview as Tab or Up and Down reach the tile. Escape hides a box the
// focus brought up and is taken (Shell's Escape skips a taken one), so the panel stays open and the
// focus stays put. Under the pointer the box waits `after` ms (1.11.1: a tooltip comes about 0.3 s after the
// pointer lands), and never comes if the pointer has left by then; the keyboard's focus waits for
// nothing. A bot's preview passes 0: its wait is not recorded.
const TIP_AFTER = 300
export function useHover({focus = false, after = TIP_AFTER}: {focus?: boolean; after?: number} = {}) {
  const [box, setBox] = useState<Box | null>(null)
  const [byFocus, setByFocus] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const stop = () => clearTimeout(timer.current)
  useEffect(() => stop, [])
  const show = (e: {currentTarget: Element}) => {
    stop()
    setBox(e.currentTarget.getBoundingClientRect())
  }
  const point = (e: {currentTarget: Element}) => {
    if (after === 0) return show(e)
    const el = e.currentTarget
    stop()
    timer.current = setTimeout(() => el.isConnected && setBox(el.getBoundingClientRect()), after)
  }
  const hide = () => {
    stop()
    setBox(null)
    setByFocus(false)
  }
  useEffect(() => {
    if (!box || !byFocus) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return
      e.preventDefault()
      hide()
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [box, byFocus])
  const on = {
    onMouseEnter: point,
    onMouseLeave: hide,
    ...(focus && {
      onFocus: (e: {currentTarget: Element}) => {
        if (!e.currentTarget.matches(':focus-visible')) return
        show(e)
        setByFocus(true)
      },
      onBlur: hide,
    }),
  }
  return {box, on}
}

const EDGE = 8
const GAP = 8

export function Tooltip({box, side = 'top', children}: {box: Box | null; side?: 'top' | 'bottom'; children: ReactNode}) {
  const ref = useRef<HTMLDivElement>(null)
  const [left, setLeft] = useState<number | null>(null)
  useLayoutEffect(() => {
    if (!box || !ref.current) return setLeft(null)
    const w = ref.current.getBoundingClientRect().width
    const centred = box.left + box.width / 2 - w / 2
    setLeft(Math.max(EDGE, Math.min(centred, window.innerWidth - EDGE - w)))
  }, [box])
  if (!box) return null
  const top = side === 'top' ? box.top - GAP - 24 : box.bottom + GAP
  return createPortal(
    <div className="tip-wrap" role="presentation" style={{left: left ?? box.left, top, visibility: left === null ? 'hidden' : undefined}}>
      <div ref={ref} className="tip" role="tooltip">
        {children}
      </div>
    </div>,
    document.body,
  )
}

// Keys inside a tooltip ("Click or hold ⌘ D to dictate").
export function Keys({keys}: {keys: string[]}) {
  return (
    <span className="tip-keys">
      <span>
        {keys.map((k) => (
          <span key={k} className="tip-key">
            {k}
          </span>
        ))}
      </span>
    </span>
  )
}

// Centred on the tile, as Tooltip is on its control, and kept 8 inside the window top and bottom:
// the wrap's top is the card's middle (translateY(-50%), base.css). `when`: when the line was
// written (ISO), shown as a short word after the name; `working`: the bot's turn is running, so its
// line is stale and the card reads Working... in its place; `waiting`: the bot is stopped on a
// question for you, so the card reads Waiting for you in its place, as its rail tile does.
export function Preview({box, name, line, looks, when, working, waiting}: {box: Box | null; name: string; line: string; looks?: Looks; when?: string; working?: boolean; waiting?: boolean}) {
  const ref = useRef<HTMLDivElement>(null)
  const [mid, setMid] = useState<number | null>(null)
  useLayoutEffect(() => {
    if (!box || !ref.current) return setMid(null)
    const h = ref.current.getBoundingClientRect().height
    const centred = (box.top + box.bottom) / 2
    setMid(Math.max(EDGE + h / 2, Math.min(centred, window.innerHeight - EDGE - h / 2)))
  }, [box, line, working, waiting])
  if (!box) return null
  const ago = when ? agoWord(when, new Date()) : null
  return createPortal(
    <div ref={ref} className="preview-wrap" role="presentation" style={{left: box.right + 8, top: mid ?? (box.top + box.bottom) / 2, visibility: mid === null ? 'hidden' : undefined}}>
      <div className="preview" role="dialog" aria-label={`${name} chat preview`}>
        <div className="preview-body">
          <div className="preview-head">
            {looks?.shape || looks?.colour ? <Face size={16} shape={looks.shape} colour={looks.colour} /> : <span className="preview-face" />}
            <span className="preview-name">{name}</span>
            {ago && <span className="preview-when">{ago}</span>}
          </div>
          <span className="preview-line" dir="auto">{waiting ? 'Waiting for you' : working ? 'Working...' : line}</span>
        </div>
      </div>
    </div>,
    document.body,
  )
}
