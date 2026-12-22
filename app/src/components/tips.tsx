// What the pointer brings up: tooltips and a bot's chat preview (fixtures/states/oracle-hover-*.json).
// Both hang at the end of <body>, as the oracle's do, so they never shift the page's own order.
//
//   tooltip   24 high, 12/16 type on the raised ground, radius 6, 8 from its control, centred on it,
//             kept 8 inside the window (Connect apps: x 8, not centred)
//   preview   260 wide, 8 right of the bot's tile and centred on it: face 16 (the bot's own
//             picture as its tile draws it, tilted inside its 16 box), name 13/500, the bot's
//             last message at 66% ink, two lines at most (1.2.3, oracle-hover-bot-tile-2: 78 tall,
//             12 above the tile; 0.79.3 and 1.3.0's 39 characters show one line, 60 tall, 3 above), kept 8 inside the
//             window top and bottom; after the name, how long ago that message was written
//             (chat/when.ts agoWord), and while the bot's turn runs, Working... in place of its line
import {useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {FacePicture, type Pictured} from './parts'
import {agoWord} from '../chat/when'

type Box = {left: number; top: number; right: number; bottom: number; width: number}
const SIDES = ['left', 'top', 'right', 'bottom'] as const

// Whether a transition of the control, or of anything it stands in, is running: the phone's list sliding in.
const slides = (el: Element | null): boolean => !!el && (el.getAnimations().some((a) => a instanceof CSSTransition && a.playState === 'running') || slides(el.parentElement))

// Spread `on` onto the control; `box` is its rectangle while the pointer is over it. With `focus`,
// also while the keyboard has it (:focus-visible, so a click that focuses brings nothing extra):
// a tooltip, and a bot tile's preview as Tab or Up and Down reach the tile. Escape hides a box the
// focus brought up and is taken (Shell's Escape skips a taken one), so the panel stays open and the
// focus stays put. Under the pointer the box waits `after` ms (1.11.1: a tooltip comes about 0.3 s after the
// pointer lands), and never comes if the pointer has left by then; the keyboard's focus waits for
// nothing. A bot's preview passes 0: its wait is not recorded.
// A press takes the box away, or the one still waiting, and it comes back only when the pointer has left
// and come again; so do a window that loses the focus and a control that turns inert (its panel closed).
// A touch brings none up: it has no pointer to rest.
// While it shows, the box follows its control: each frame of a slide (the phone's list takes the focus as it starts to
// come in), and after a scroll or a new window size. Following only moves a box that is up, it never brings one back,
// and a control that has gone out of sight (the phone's list closed) takes its box with it.
const TIP_AFTER = 300

// Where the last press was, until the pointer is somewhere else. Kept here, not in the hook: picking a bot
// draws its tile anew under a pointer that has not moved, and so does a dialog that opens and closes over a button.
let pressed: DOMRect | null = null
const within = (r: DOMRect, e: {clientX: number; clientY: number}) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
const moved = (e: PointerEvent) => pressed && !within(pressed, e) && forget()
const forget = () => {
  pressed = null
  document.removeEventListener('pointermove', moved, true)
  document.documentElement.removeEventListener('pointerleave', forget)
}

export function useHover({focus = false, after = TIP_AFTER}: {focus?: boolean; after?: number} = {}) {
  const [box, setBox] = useState<Box | null>(null)
  const [byFocus, setByFocus] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const of = useRef<Element | null>(null) // the control a box shows or waits for
  const show = (el: Element) => {
    clearTimeout(timer.current)
    of.current = el
    setBox(el.getBoundingClientRect())
  }
  const hide = () => {
    clearTimeout(timer.current)
    of.current = null
    setBox(null)
    setByFocus(false)
  }
  const shows = box !== null
  useEffect(() => {
    if (!shows) return
    let frame = 0
    const step = () => {
      frame = 0
      const el = of.current
      if (!el) return
      const on = slides(el) // asked before the reading, so the last reading is one with nothing moving
      if (!el.checkVisibility({visibilityProperty: true})) return hide()
      const now = el.getBoundingClientRect()
      setBox((was) => (was && SIDES.some((k) => was[k] !== now[k]) ? now : was))
      if (on) frame = requestAnimationFrame(step)
    }
    const follow = () => {
      if (!frame) frame = requestAnimationFrame(step)
    }
    follow()
    const moves = ['transitionrun', 'scroll', 'resize']
    for (const type of moves) window.addEventListener(type, follow, true)
    return () => {
      cancelAnimationFrame(frame)
      for (const type of moves) window.removeEventListener(type, follow, true)
    }
  }, [shows])
  useEffect(() => {
    const inert = new MutationObserver(() => of.current?.closest('[inert]') && hide())
    inert.observe(document.documentElement, {attributes: true, attributeFilter: ['inert'], subtree: true})
    window.addEventListener('blur', hide)
    return () => {
      clearTimeout(timer.current)
      inert.disconnect()
      window.removeEventListener('blur', hide)
    }
  }, [])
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
    onPointerEnter: (e: ReactPointerEvent) => {
      if (e.pointerType === 'touch' || (pressed && within(pressed, e))) return
      const el = e.currentTarget
      if (after === 0) return show(el)
      clearTimeout(timer.current)
      of.current = el
      timer.current = setTimeout(() => show(el), after)
    },
    onPointerLeave: hide,
    onPointerDown: (e: ReactPointerEvent) => {
      hide()
      if (e.pointerType === 'touch') return
      pressed = e.currentTarget.getBoundingClientRect()
      document.addEventListener('pointermove', moved, true)
      document.documentElement.addEventListener('pointerleave', forget)
    },
    ...(focus && {
      onFocus: (e: {currentTarget: Element}) => {
        if (!e.currentTarget.matches(':focus-visible')) return
        show(e.currentTarget)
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

// Centred on the tile, as Tooltip is on its control, and kept 8 inside the window top and bottom, and at its right,
// where a window too narrow for its 260 makes it narrower:
// the wrap's top is the card's middle (translateY(-50%), base.css). `when`: when the line was
// written (ISO), shown as a short word after the name; `working`: the bot's turn is running, so its
// line is stale and the card reads Working... in its place; `waiting`: the bot is stopped on a
// question for you, so the card reads Waiting for you in its place, as its rail tile does.
export function Preview({box, name, line, looks, when, working, waiting}: {box: Box | null; name: string; line: string; looks?: Pictured; when?: string; working?: boolean; waiting?: boolean}) {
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
    <div ref={ref} className="preview-wrap" role="presentation" style={{left: box.right + 8, maxWidth: window.innerWidth - EDGE - box.right - 8, top: mid ?? (box.top + box.bottom) / 2, visibility: mid === null ? 'hidden' : undefined}}>
      <div className="preview" role="dialog" aria-label={`${name} chat preview`}>
        <div className="preview-body">
          <div className="preview-head">
            <FacePicture size={16} {...looks} />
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
