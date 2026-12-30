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
//             (chat/when.ts agoWord), and while the bot's turn runs, Working... in place of its line and time
import {useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode} from 'react'
import {createPortal, flushSync} from 'react-dom'
import {FacePicture, type Pictured} from './parts'
import {agoWord} from '../chat/when'
import {outOfPanel} from './inPanel'

type Box = {left: number; top: number; right: number; bottom: number; width: number}

// Whether the control, or anything it stands in, is on its way somewhere: the phone's list sliding in or out.
const slides = (el: Element | null): boolean => !!el && (el.getAnimations().some((a) => a instanceof CSSTransition && a.playState === 'running') || slides(el.parentElement))
// Whether a person can see and use the control: not in a closed panel, nor in the phone's list when it is shut or on
// its way out, nor scrolled under the panel's head, and a bot's middle, where its card is centred, inside the scrolled list.
const inSight = (el: Element) => {
  const list = el.closest('.rail-list')?.getBoundingClientRect(), {top, bottom} = el.getBoundingClientRect(), middle = (top + bottom) / 2
  const shut = el.closest('.rail') && !el.closest('[data-rail-open]') && matchMedia('(max-width: 599.98px)').matches
  return !el.closest('[inert]') && !shut && !outOfPanel(el) && (!list || (middle >= list.top && middle <= list.bottom))
}

// Spread `on` onto the control; `box` is its rectangle while the pointer is over it. With `focus`,
// also while the keyboard has it (:focus-visible, so a click that focuses brings nothing extra):
// a tooltip, and a bot tile's preview as Tab or Up and Down reach the tile. Escape hides the box of
// a control the keyboard is on and is taken (Shell's Escape skips a taken one), so the panel stays open and the
// focus stays put. Under the pointer the box waits `after` ms (1.11.1: a tooltip comes about 0.3 s after the
// pointer lands), and never comes if the pointer has left by then; the keyboard's focus waits for
// nothing. A bot's preview passes 0: its wait is not recorded.
// A press takes the box away, or the one still waiting; so do a window that loses the focus or changes its size and a
// control that goes out of sight (inSight). Only an enter starts one, so the pointer has to leave and come again.
// Never two at once: the control reached last, by pointer or keyboard, cancels one that waits, and as its own box shows
// it takes away the one before it, which does not come back by itself. So passing over a button whose hint never comes
// takes nothing away.
// While it shows, the box follows its control through a slide (the phone's list takes the focus as it starts to come
// in), a scroll (Up and Down move the focus first, then the list) and a new place in the list (Option+Up and Down).
const TIP_AFTER = 300

// Where each kind of pointer last was. When a person moves onto a control, the browser sends its enter before the
// move (Chrome, Firefox and Safari alike: w3c/pointerevents#454), so this is still the place it came from. An enter at
// that very place is the page moving under a still pointer (a picked bot's tile drawn anew, a list that scrolls, a
// dialog closed) and starts nothing. A tap counts too: the browser may leave its mouse there.
const last: Record<string, {x: number; y: number}> = {}
const still = (e: {clientX: number; clientY: number}) => Object.values(last).some((p) => p.x === e.clientX && p.y === e.clientY)
// What takes away the one box that shows, and the one that waits.
let showing: (() => void) | null = null
let waiting: (() => void) | null = null
let moved = false // the pointer's newest move was a person's: it came to another place
let finger = false // what a person used last was a finger, not a mouse, a pen or a key
const checks = new Set<() => void>() // each control's own, run when anything turns inert and as the phone's list opens or shuts
if (typeof document !== 'undefined') {
  const note = (e: PointerEvent) => {
    moved = last[e.pointerType]?.x !== e.clientX || last[e.pointerType]?.y !== e.clientY
    last[e.pointerType] = {x: e.clientX, y: e.clientY}
    finger = e.pointerType === 'touch'
  }
  document.addEventListener('keydown', () => void (finger = false), {capture: true, passive: true})
  for (const type of ['pointermove', 'pointerdown'] as const) document.addEventListener(type, note, {capture: true, passive: true})
  new MutationObserver(() => checks.forEach((check) => check())).observe(document, {attributeFilter: ['inert', 'data-rail-open'], subtree: true})
}

/** For a control's own pointermove: whether a person moved the pointer. Safari sends a move also when the page moved under a still one. */
export const byHand = () => moved

// The focus given back to a control whose page was made anew (Shell.tsx): the person did not come to it now, so it brings
// no box. A bot's card would else lie over the conversation just opened. The next key that moves the focus brings one as ever,
// but the window left and come back to does not: the browser then tells the same control of its focus once more.
let quiet = false
export function focusQuietly(el: HTMLElement, options?: FocusOptions) {
  quiet = true
  try {
    el.focus(options)
  } finally {
    quiet = false
  }
}

// `touch` false: a focus that a finger's press leaves, or gives back as what it opened closes, brings nothing. A browser may
// call that one visible too (a script's focus, with none or a visible one before it), and no pointer is there to leave and take the box away.
export function useHover({focus = false, after = TIP_AFTER, touch = true}: {focus?: boolean; after?: number; touch?: boolean} = {}) {
  const [box, setBox] = useState<Box | null>(null)
  const keyed = useRef(false) // the keyboard's focus is on the control, whatever brought its box up
  const hushed = useRef(false) // its focus came quietly and has not left it since
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const of = useRef<Element | null>(null) // the control a box shows or waits for
  // One function for the control's whole life, so `showing` and `waiting` can tell whose box it is.
  const hide = useCallback(() => {
    clearTimeout(timer.current)
    of.current = null
    if (showing === hide) showing = null
    if (waiting === hide) waiting = null
    setBox(null)
  }, [])
  const show = (el: Element, wait = 0) => {
    clearTimeout(timer.current)
    of.current = el
    if (waiting !== hide) waiting?.()
    waiting = wait ? hide : null
    if (wait) return void (timer.current = setTimeout(() => (inSight(el) ? show(el) : hide()), wait))
    if (showing !== hide) showing?.()
    showing = hide
    setBox(el.getBoundingClientRect())
  }
  useEffect(() => {
    const check = () => of.current && !inSight(of.current) && hide()
    checks.add(check)
    window.addEventListener('blur', hide)
    window.addEventListener('resize', hide)
    return () => {
      hide()
      checks.delete(check)
      window.removeEventListener('blur', hide)
      window.removeEventListener('resize', hide)
    }
  }, [])
  const up = box !== null
  useEffect(() => {
    if (!up) return
    let frame = 0
    const step = () => {
      const el = of.current
      if (!el || !inSight(el)) return hide()
      const on = slides(el) // asked before the reading, so the last one is read with nothing moving
      const now = el.getBoundingClientRect()
      setBox((was) => (was && (was.left !== now.left || was.top !== now.top) ? now : was))
      frame = on ? requestAnimationFrame(step) : 0
    }
    const follow = () => void (frame ||= requestAnimationFrame(step))
    follow()
    // The list in a new order: at once, before it is drawn, so the box never stands beside the bot that took the place.
    const list = of.current?.closest('.rail-list'), order = new MutationObserver(() => {
      cancelAnimationFrame(frame)
      flushSync(step)
    })
    if (list) order.observe(list, {childList: true})
    window.addEventListener('transitionrun', follow, true)
    window.addEventListener('scroll', follow, true)
    return () => {
      cancelAnimationFrame(frame)
      order.disconnect()
      window.removeEventListener('transitionrun', follow, true)
      window.removeEventListener('scroll', follow, true)
    }
  }, [up])
  useEffect(() => {
    if (!up) return
    const onKey = (e: KeyboardEvent) => {
      if (!keyed.current || e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return
      e.preventDefault()
      hide()
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [up])
  const on = {
    onPointerEnter: (e: ReactPointerEvent) => {
      if (e.pointerType === 'touch' || !document.hasFocus() || still(e) || !inSight(e.currentTarget)) return
      show(e.currentTarget, after)
    },
    // The page moving the control from under a still pointer (Option+Up on the bot it rests on) leaves the keyboard's box.
    onPointerLeave: (e: ReactPointerEvent) => {
      if (!keyed.current || !still(e)) hide()
    },
    onPointerDown: hide,
    ...(focus && {
      onFocus: (e: {currentTarget: Element}) => {
        keyed.current = (touch || !finger) && e.currentTarget.matches(':focus-visible')
        if (quiet) hushed.current = true
        if (!keyed.current || hushed.current) return
        // A bot's card waits for the list, which scrolls to the bot right after this event, so it comes once and in place.
        // A tooltip comes with the focus itself, unless its control is out of sight: then it is looked at again once the
        // browser has scrolled to it, or has not.
        show(e.currentTarget, after && inSight(e.currentTarget) ? 0 : 1)
      },
      onBlur: (e: {currentTarget: Element}) => {
        // A window that is left keeps its active element; a focus that moves on does not.
        if (document.activeElement !== e.currentTarget) hushed.current = false
        keyed.current = false
        hide()
      },
    }),
  }
  return {box, on, hide}
}

const EDGE = 8
const GAP = 8

export function Tooltip({box, side = 'top', wrap = false, children}: {box: Box | null; side?: 'top' | 'bottom'; wrap?: boolean; children: ReactNode}) {
  const ref = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<{left: number; height: number} | null>(null)
  useLayoutEffect(() => {
    if (!box || !ref.current) return setPlace(null)
    const {width: w, height} = ref.current.getBoundingClientRect()
    const centred = box.left + box.width / 2 - w / 2
    const left = Math.max(EDGE, Math.min(centred, window.innerWidth - EDGE - w))
    setPlace((was) => was?.left === left && was.height === height ? was : {left, height})
  }, [box, wrap ? children : null]) // A save warning can go away while its reminder stays.
  if (!box) return null
  const above = box.top - GAP - (wrap && place ? place.height : 24)
  const top = side === 'bottom' || (wrap && above < EDGE) ? box.bottom + GAP : above
  return createPortal(
    <div className="tip-wrap" role="presentation" style={{left: place?.left ?? box.left, top, visibility: place === null ? 'hidden' : undefined}}>
      <div ref={ref} className="tip" role="tooltip" data-wrap={wrap || undefined}>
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
// its top on a whole pixel of the screen, or its edge would be drawn half on two rows. `when`: when the line was
// written (ISO), shown as a short word after the name; `working`: the bot's turn is running, so its
// line is stale and the card reads Working... in its place; `waiting`: the bot is stopped on a
// question for you, so the card reads Waiting for you in its place, as its rail tile does. Neither has
// a time: `when` is the older line's, and over these words it would say how long the bot has worked or waited.
export function Preview({box, name, line, looks, when, working, waiting}: {box: Box | null; name: string; line: string; looks?: Pictured; when?: string; working?: boolean; waiting?: boolean}) {
  const ref = useRef<HTMLDivElement>(null)
  const [top, setTop] = useState<number | null>(null)
  useLayoutEffect(() => {
    if (!box || !ref.current) return setTop(null)
    const h = ref.current.getBoundingClientRect().height
    const centred = (box.top + box.bottom - h) / 2, dots = window.devicePixelRatio || 1
    setTop(Math.round(Math.max(EDGE, Math.min(centred, window.innerHeight - EDGE - h)) * dots) / dots)
  }, [box, line, working, waiting])
  if (!box) return null
  const ago = when && !working && !waiting ? agoWord(when, new Date()) : null
  return createPortal(
    <div ref={ref} className="preview-wrap" role="presentation" style={{left: box.right + 8, maxWidth: window.innerWidth - EDGE - box.right - 8, top: top ?? box.top, visibility: top === null ? 'hidden' : undefined}}>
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
