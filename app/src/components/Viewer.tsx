// The picture viewer: a press on a message's picture tile opens it over the conversation, at that
// picture (fixtures/states/oracle-picture-viewer.json: the second tile, "2 / 5"; -rest.json: the +3
// tile opens the third, "3 / 5"). It covers everything right of the rail and looks as on 1.11.1 (styles/viewer.css). Over
// the pictures: the picture's name at the left, Mark up, Download and Back to chat at the right; under it the name and place, a strip
// of all the message's pictures, and a panel with the bot's last words and a composer about this picture: Enter sends its words with this
// picture, by id, as one message, and the viewer closes. Mark up draws on the picture (MarkUp.tsx);
// its Done puts the marked copy in the conversation's composer and closes the viewer. A right-click on the
// picture (or the keyboard's menu key on it) opens its menu: Download and Copy image. A Mac has no such key, so Copy image
// is also a button after the three, out of sight until the keyboard has it.
import {createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode} from 'react'
import {besideOthers} from '../chat/useConversation'
import {type Box, type Lost, ATTACH_FILES_EVENT, type AttachFilesEvent, Composer, Icon, type ComposerStart} from './Composer'
import {MarkUp} from './MarkUp'
import {toBox} from './toFind'
import {downloadIcon, copyIcon} from './menu-icons'
import {cameBack, FAILURE, failedAfter, probe, retryUrl, sayAgain, type PictureFailure} from './pictureFailure'
import {saveName, savePicture} from './savePicture'
import {Menu} from './TileMenu'

/** What is open: the message's pictures by id, name and media type (`kinds`, where known), which
 *  one, how each loads, and the tile pressed, which gets focus back when the viewer closes. `waiting`: pictures still in the composer,
 *  not sent, so there is nothing to message about: the viewer's own message box is not shown. */
export type Viewing = {ids: string[]; names: string[]; kinds?: string[]; at: number; picture: (id: string) => string | null; from?: HTMLElement | null; waiting?: boolean}

/** Whose conversation it is, for the panel round the message box: its face, its last message's words on one line and as
 *  the whole message. `placeholder`: a gate scene's stand-in words. */
export type ViewerBot = {name: string; face: ReactNode; line: string; all: ReactNode; placeholder?: boolean}

/** How much larger a press draws a picture that fits (1.11.1: 256 to 640). */
const GROWN = 2.5
/** Fit and stepped zoom share the space reserved by viewer.css, in pixels. */
const nameRoom = (stage: HTMLElement) => parseFloat(getComputedStyle(stage).getPropertyValue('--name-room'))
const lowWindow = () => typeof matchMedia === 'function' && matchMedia('(max-height: 399.98px)').matches

/** On a touch screen the viewer never puts the focus in its message box by itself, as the conversation does not (Composer.tsx idle): that
 *  brings the screen's keyboard up over the picture that was pressed. Back to chat has it, and a press in the box is the person's own. */
const byFinger = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches

/** Opens the viewer: Shell provides it, a picture tile calls it. Outside a Shell a tile opens nothing. */
export const OpenViewer = createContext<((v: Viewing) => void) | null>(null)

/** The account's composer settings, as Prompt gets them (Send with ⌘↵, Check spelling while typing,
 *  the bot's dictation language and voice chat switch): the live page provides them round Shell, so the viewer's box
 *  follows them too. Outside it the box keeps the Composer's defaults. */
export const ComposerSettings = createContext<{sendWithCmd?: boolean; spellCheck?: boolean; lang?: string; voiceChat?: boolean; onVoiceChat?: () => void; waits?: string; stays?: () => string | null; lost?: Lost; unkept?: boolean; onBox?: (box: Box | null) => void}>({})

/** A picture's name as the viewer shows it: the name it was sent with, else "image". */
const nameOf = (v: Viewing, i: number) => v.names[i] || 'image'

/** A name so short and plain that it can stand in one text with its place, as Grok's line does: 16 of the widest letters and the place
 *  fit in a window of 320, and none is written from the right. Any other is a part of its own under the picture: cut where the room ends,
 *  its place never, and one in Arabic or Hebrew does not turn the place after it round ("4 / 1" for "1 / 4"). */
const PLAIN = /^[ -~]{1,16}$/

export function Viewer({viewing, botId, bot, onClose, onSend, onLeft, onHolds}: {viewing: Viewing; botId?: string; bot?: ViewerBot | null; onClose: (toBox?: boolean) => void; onSend?: (text: string, id: string, name: string, at: {id: string; here: () => boolean}) => Promise<string | null>; onLeft?: (left: ComposerStart | null, id: string, name: string) => void; onHolds?: (words: string, line: string | undefined, id: string, name: string, message: string) => void}) {
  const settings = useContext(ComposerSettings)
  const [at, setAt] = useState(viewing.at)
  const root = useRef<HTMLDivElement>(null)
  // Keep the single-line positions from viewer.css. A taller panel takes its own height below the strip.
  useLayoutEffect(() => {
    const viewer = root.current
    const panel = viewer?.querySelector('.viewer-composer')
    if (!viewer || !panel || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(() => {
      const taller = panel.querySelector('.composer[data-over], .viewer-all, .composer-lines > :not(:empty)')
      viewer.style.setProperty('--box', taller ? `${panel.getBoundingClientRect().height}px` : '')
    })
    watch.observe(panel)
    return () => {
      watch.disconnect()
      viewer.style.removeProperty('--box')
    }
  }, [viewing.waiting])
  const close = useRef(onClose)
  close.current = onClose
  const total = viewing.ids.length
  const name = nameOf(viewing, at)
  const sentName = viewing.names[at] ?? '' // "image" is only a label when no name was sent
  const src = viewing.picture(viewing.ids[at])
  // Try again loads the picture by a fresh address (retryUrl) out of sight; once it is in, the stage
  // shows that address, kept by picture so the strip's thumb and coming back to it show it too.
  const [retried, setRetried] = useState<Record<string, string>>({})
  const shown = src ? retried[src] ?? src : src
  // A press on a picture draws it 2.5 times as large about the place pressed (1.11.1); one larger than the
  // stage shows at its own pixel size instead, the stage scrolling round it. Another press fits it back.
  // Both are kept by picture, so another picture opens fitted.
  const [large, setLarge] = useState<string | null>(null)
  const [zoomAt, setZoomAt] = useState<number | null>(null)
  const zoomable = !!shown && large === shown
  // A picture whose bytes did not load (the route answered 404, 401/403 or 502, the link dropped) shows one
  // plain line in the stage, not the browser's broken-image mark, and cannot be downloaded. Held for
  // the picture shown only: stepping away and back asks for it again. `why` is null while the address
  // is asked once more for its status (pictureFailure.ts probe); then the line says why, the polite
  // status says it once, and a failure that may pass offers Try again.
  const [failed, setFailed] = useState<{src: string; why: PictureFailure | null} | null>(null)
  const broken = !!src && failed?.src === src
  const why = failed && broken ? failed.why : null
  const [trying, setTrying] = useState(false)
  const tries = useRef(0)
  const refocus = useRef(false)
  const srcNow = useRef(src)
  srcNow.current = src
  // Coming back to a picture gives it the same address. Give each visit and retry a number
  // of its own, so only its own load or status check can change the failure on the stage.
  const latest = useRef(0)
  const [attempt, setAttempt] = useState(0)
  useLayoutEffect(() => { setAttempt(++latest.current) }, [at, src])
  // The picture's own menu, where it was asked for, and what had the focus then.
  const [menu, setMenu] = useState<{left: number; top: number} | null>(null)
  const menuNow = useRef(false)
  menuNow.current = !!menu
  const picture = useRef<HTMLElement | null>(null)
  const before = useRef<HTMLElement | null>(null)
  // The bot's whole last message, open over its line.
  const [whole, setWhole] = useState(false)
  const wholeId = useId()
  const zoomed = zoomable && zoomAt === at
  // Mark up: the shown picture's <img> while it is marked, fitted (Escape leaves it before the viewer).
  const [marking, setMarking] = useState<HTMLImageElement | null>(null)
  const markingNow = useRef(false)
  markingNow.current = !!marking
  // A picture that no longer outgrows the stage lets go of its zoom too.
  const measure = (img: HTMLImageElement) => {
    const stage = img.parentElement
    const fits = !stage || (img.naturalWidth <= stage.clientWidth && img.naturalHeight <= stage.clientHeight - nameRoom(stage))
    setLarge(fits ? null : img.getAttribute('src'))
    if (fits) setZoomAt(null)
    return fits
  }
  // The stage follows the window, so a resize asks again whether the shown picture outgrows it.
  const stageRef = useRef<HTMLDivElement>(null)
  // The picture gives way to a line when it cannot be loaded, and Try again to the next picture. Where that takes what has the
  // focus, it goes to the shown picture's thumb in the strip, always there: left on the page it was nowhere, behind the viewer.
  const onStage = useRef(false)
  const noteStage = () => void (onStage.current = !!stageRef.current?.contains(document.activeElement))
  useLayoutEffect(() => {
    if (!onStage.current) return
    onStage.current = false
    if (!document.activeElement || document.activeElement === document.body) root.current?.querySelector<HTMLElement>('.viewer-thumb.on')?.focus({preventScroll: true})
  })
  // Stepped to a picture that has not come yet, the browser goes on drawing the one before in the same <img>, under the new one's name.
  // Till the new one is in, the stage says Loading and draws neither (viewer.css). Asked before the page is painted, so one the browser
  // has already is there at once. `late` is the address waited for; the <img> stays, and the focus with it.
  const [late, setLate] = useState<string | null>(null)
  const loading = !!shown && !broken && late === shown
  useLayoutEffect(() => {
    const img = stageRef.current?.querySelector('img')
    setLate(img && !img.complete ? shown : null)
  }, [shown, broken])
  // The status says it once, for a picture that is a second late, and no longer when it is in.
  useEffect(() => {
    if (!loading) return
    const say = setTimeout(() => setSaid('Loading'), 1000)
    return () => {
      clearTimeout(say)
      setSaid((was) => (was === 'Loading' ? '' : was))
    }
  }, [loading, shown])
  // Keep the stage size too: its middle can move even when the other dimension limits the fit.
  const [fit, setFit] = useState({w: 0, h: 0, wide: 0, high: 0})
  const refit = (stage: HTMLElement, img: HTMLImageElement, s = stage.getBoundingClientRect()) => {
    const k = Math.min(1, s.width / img.naturalWidth, Math.max(1, s.height - nameRoom(stage)) / img.naturalHeight)
    const w = img.naturalWidth * k, h = img.naturalHeight * k
    setFit((old) => old.w === w && old.h === h && old.wide === s.width && old.high === s.height ? old : {w, h, wide: s.width, high: s.height})
    return w
  }
  useEffect(() => {
    const stage = stageRef.current
    if (!stage || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(() => {
      const img = stage.querySelector('img')
      if (img?.complete && img.naturalWidth) {
        measure(img)
        if (scaleNow.current > 1) refit(stage, img)
      }
      // On opening or turning the phone the column may hold only one whole thumb.
      if (lowWindow()) {
        const thumb = root.current?.querySelector('.viewer-thumb:focus') ?? root.current?.querySelector('.viewer-thumb.on')
        thumb?.scrollIntoView({block: 'nearest', inline: 'nearest'})
      }
    })
    // The picture can bring scrollbars with it. Only the outside of the stage sets the fit.
    watch.observe(stage, {box: 'border-box'})
    return () => watch.disconnect()
  }, [])
  // Any picture zooms in steps: + and = by 25% up to 400%, or to its own pixel size where that is more (or a
  // step in from there would make it smaller), - back down to fitted, 0 fits it; Command+scroll
  // and a pinch (a wheel with ctrlKey) about the pointer. The scale is of the fitted size and drawn as
  // width and height; 1 is fitted. A '150%' pill shows for a second after each step, and the polite
  // status says it. Let go on stepping
  // to another picture. A press-zoomed picture steps on from its own pixel size.
  const [scale, setScale] = useState(1)
  const scaleNow = useRef(1)
  scaleNow.current = scale
  const zoomedNow = useRef(false)
  zoomedNow.current = zoomed
  const keep = useRef<{fx: number; fy: number; x: number; y: number} | null>(null)
  const [pill, setPill] = useState<string | null>(null)
  const pillTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (pillTimer.current) clearTimeout(pillTimer.current) }, [])
  const flash = (text: string, ms: number) => {
    setPill(text)
    if (pillTimer.current) clearTimeout(pillTimer.current)
    pillTimer.current = setTimeout(() => setPill(null), ms)
  }
  // `quiet`: a press on the picture, whose own label says it (Zoom out); no pill, as on 1.11.1.
  const stepTo = (want: (was: number) => number, about?: {x: number; y: number}, quiet = false) => {
    const stage = stageRef.current
    const img = stage?.querySelector('img')
    if (!stage || !img || !img.complete || !img.naturalWidth) return
    const s = stage.getBoundingClientRect()
    const r = img.getBoundingClientRect()
    // A key can arrive before the observer has seen the new stage.
    const own = img.naturalWidth / refit(stage, img, s)
    const was = scaleNow.current === 1 && zoomedNow.current ? own : scaleNow.current
    // In whole per cents, but the rounding never turns a step round: one in is never under `was`, one out never over it.
    const to = want(was)
    const near = Math.round(to * 100) / 100
    const step = to > was ? Math.max(near, was) : to < was ? Math.min(near, was) : was
    // A wider fit can put the current percentage above the new limit. Don't shrink on +.
    const next = Math.min(Math.max(step, 1), Math.max(4, own, was))
    const p = about ?? {x: s.x + s.width / 2, y: s.y + s.height / 2}
    // Until the new fit is drawn, a key needs the saved middle too.
    const resizing = !about && scale > 1 && (s.width !== fit.wide || s.height !== fit.high)
    // Two wheels can share a drawing. Compare with the picture under the pointer.
    keep.current = resizing || next === scale ? null : {
      fx: r.width ? (p.x - r.x) / r.width : 0.5, fy: r.height ? (p.y - r.y) / r.height : 0.5, x: p.x, y: p.y,
    }
    scaleNow.current = next
    setZoomAt(null)
    setScale(next)
    if (quiet) return
    // The pill has no role, so the zoom is said through the polite status too: "150%", or Fitted.
    setSaid(next === 1 ? 'Fitted' : `${Math.round(next * 100)}%`)
    flash(`${Math.round(next * 100)}%`, 1000)
  }
  // Remember the point in the middle after a step or a pan. By the time a resize is reported,
  // the browser may already have clamped the old scroll position to the new edges.
  const middle = useRef({fx: 0.5, fy: 0.5, left: 0, top: 0})
  const rememberMiddle = () => {
    const stage = stageRef.current
    if (scale === 1 || !stage) return
    const s = stage.getBoundingClientRect()
    if (s.width !== fit.wide || s.height !== fit.high) return
    const r = stage.querySelector('img')?.getBoundingClientRect()
    if (!r?.width || !r.height) return
    middle.current = {fx: (s.x + s.width / 2 - r.x) / r.width, fy: (s.y + s.height / 2 - r.y) / r.height, left: stage.scrollLeft, top: stage.scrollTop}
  }
  // A step holds the pointer still. A resize carries the old middle to the new one.
  useLayoutEffect(() => {
    const k = keep.current
    keep.current = null
    const stage = stageRef.current
    const img = stage?.querySelector('img')
    if (!stage || !img || (!k && scale === 1)) return
    const s = stage.getBoundingClientRect()
    const point = k ?? {...middle.current, x: s.x + s.width / 2, y: s.y + s.height / 2}
    const r = img.getBoundingClientRect()
    stage.scrollLeft += r.x + point.fx * r.width - point.x
    stage.scrollTop += r.y + point.fy * r.height - point.y
    if (k) rememberMiddle()
    // Ignore our own scroll event so rounding cannot add up over many small resizes.
    middle.current.left = stage.scrollLeft
    middle.current.top = stage.scrollTop
  }, [scale, fit])
  const steps = useRef(stepTo)
  steps.current = stepTo
  // Command+scroll and a pinch: not passive, so the page's own zoom does not take the pinch. While
  // marking up they zoom nothing: the canvas is placed on the fitted picture, and strokes must land on it.
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      if (markingNow.current) return
      const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
      steps.current((was) => was * Math.exp(-d / 100), {x: e.clientX, y: e.clientY})
    }
    stage.addEventListener('wheel', wheel, {passive: false})
    return () => stage.removeEventListener('wheel', wheel)
  }, [])
  const scaled = scale > 1
  // A zoomed picture pans by drag as well as scroll; a drag is no press, so it does not fit it back.
  const dragged = useRef(false)
  const endPan = useRef<(() => void) | null>(null)
  const refitPan = useRef<(() => void) | null>(null)
  useLayoutEffect(() => { refitPan.current?.() }, [fit])
  useLayoutEffect(() => () => endPan.current?.(), [at])
  const pan = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (endPan.current) return
    dragged.current = false
    const stage = stageRef.current
    if (!stage || e.button !== 0 || !(scaled || zoomed)) return
    const {pointerId} = e
    const from = {x: e.clientX, y: e.clientY, left: stage.scrollLeft, top: stage.scrollTop}
    // After the middle is restored, let the last mouse position give that scroll.
    // Keep measuring the drag from the original press for the click guard.
    let dx = 0, dy = 0
    if (e.pointerType === 'mouse') refitPan.current = () => {
      from.left = stage.scrollLeft + dx
      from.top = stage.scrollTop + dy
    }
    const move = (m: PointerEvent) => {
      if (m.pointerId !== pointerId) return
      dx = m.clientX - from.x
      dy = m.clientY - from.y
      if (Math.abs(dx) + Math.abs(dy) > 3) dragged.current = true
      stage.scrollLeft = from.left - dx
      stage.scrollTop = from.top - dy
    }
    const end = (m?: PointerEvent) => {
      if (m && m.pointerId !== pointerId) return
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      refitPan.current = null
      endPan.current = null
    }
    endPan.current = end
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }
  // A press on the menu's outside only closes it: that press does not grow the picture under it too.
  const shutMenu = useRef(false)
  // Asked at the press whether it fits, not from the last drawing: a press can come before the picture's load is taken in.
  const zoom = (about?: {x: number; y: number}) => {
    const img = stageRef.current?.querySelector('img')
    if (marking || !img?.complete || !img.naturalWidth) return
    setPill((was) => was?.endsWith('%') ? null : was)
    if (scaled) return void setScale(1)
    if (zoomed) return void setZoomAt(null)
    if (measure(img)) stepTo(() => GROWN, about, true)
    else setZoomAt(at)
  }
  // The oracle's viewer opens with its composer's Prompt focused (the box's border is the focused
  // 0.22, oracle-picture-viewer 340). Escape closes from anywhere in it, as Back to chat does, but
  // not an Escape something else already took (the composer menu closes alone: overlays/index.tsx).
  // It is modal: the page behind is inert while it is open (no focus, no clicks), each attribute
  // taken back on close only where this set it; an overlay it opens (the composer menu) is not.
  // Tab and Shift+Tab wrap at its ends, so focus never leaves it.
  // The page behind is let go before onClose, which gives focus back to the tile behind it. onClose(true): the message box gets it next.
  const behind = useRef<Element[]>([])
  const letGo = () => {
    behind.current.forEach((c) => c.removeAttribute('inert'))
    behind.current = []
  }
  const shut = () => {
    letGo()
    close.current()
  }
  // A send that answers after the viewer closed (Escape meanwhile) closes nothing more. Set again on
  // each mount: React's strict mode (the dev page) runs the cleanup once right after the first mount,
  // which left this false for good, so a send never closed the viewer.
  const open = useRef(true)
  useEffect(() => {
    open.current = true
    return () => void (open.current = false)
  }, [])
  const send = onSend && (async (text: string, _pictures: unknown, _files: unknown, message: {id: string; here: () => boolean}) => {
    const why = await onSend(text, viewing.ids[at], sentName, message)
    if (why === null && open.current) shut()
    return why
  })
  useEffect(() => {
    const el = root.current
    if (byFinger()) el?.querySelector<HTMLElement>('[aria-label="Back to chat"]')?.focus()
    else {
      ;(el?.querySelector<HTMLElement>('.prompt') ?? el?.querySelector<HTMLElement>('[aria-label="Back to chat"]'))?.focus()
    }
    behind.current = el?.parentElement ? [...el.parentElement.children].filter((c) => c !== el && !c.classList.contains('overlay') && !c.hasAttribute('inert')) : []
    behind.current.forEach((c) => c.setAttribute('inert', ''))
    const key = (e: KeyboardEvent) => {
      if (e.isComposing || e.defaultPrevented) return // an input method's Escape drops its word only
      if (menuNow.current) return // its own keys (TileMenu.tsx Menu)
      if (markingNow.current) {
        // While marking, the keys do not step or zoom the picture; Escape leaves mark-up only.
        if (e.key !== 'Escape') return
        e.preventDefault()
        setMarking(null)
        root.current?.querySelector<HTMLElement>('[aria-label="Mark up image"]')?.focus()
        return
      }
      const arrow = e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown'
      if (arrow || e.key === 'Home' || e.key === 'End') {
        // Left and Right step through the pictures, stopping at the ends; Home and End go to the
        // first and the last. Focus follows only in the column. Not with a modifier, and not while the
        // focused Prompt holds words: there they move the caret.
        if (e.altKey || e.ctrlKey || e.metaKey) return
        const on = document.activeElement
        if (on instanceof HTMLElement && on.closest('.prompt') && (on.closest('.prompt') as HTMLElement).innerText.trim()) return
        // The bot's whole message scrolls by its own keys, and a wide code block or table in it sideways too.
        const inWhole = on?.closest('.viewer-all')
        if (inWhole && ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || on?.closest('pre, .table-box'))) return
        // A zoomed picture's stage cannot take the focus, so while zoomed the arrows pan it, 40 px
        // a press, Shift for most of a screen; once fitted (0, or a press), and where all of it still shows, Left and Right step.
        const stage = stageRef.current
        if (arrow && stage && (zoomedNow.current || scaleNow.current > 1) && (stage.scrollWidth > stage.clientWidth || stage.scrollHeight > stage.clientHeight)) {
          e.preventDefault()
          const across = e.key === 'ArrowLeft' || e.key === 'ArrowRight'
          const by = (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) * (e.shiftKey ? 0.9 * (across ? stage.clientWidth : stage.clientHeight) : 40)
          if (across) stage.scrollLeft += by
          else stage.scrollTop += by
          return
        }
        // Only after panning: both pairs step in a low window, even just after a thumb press.
        const low = lowWindow()
        if (e.shiftKey || (!low && (e.key === 'ArrowUp' || e.key === 'ArrowDown'))) return
        e.preventDefault()
        noteStage()
        const last = viewing.ids.length - 1
        const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1
        const next = (i: number) => e.key === 'Home' ? 0 : e.key === 'End' ? last : Math.min(Math.max(i + step, 0), last)
        const strip = low && on?.closest('.viewer-strip')
        if (strip) {
          const thumbs = [...strip.querySelectorAll<HTMLButtonElement>('.viewer-thumb')]
          const index = next(thumbs.findIndex((b) => b === on))
          thumbs[index].focus()
          setAt(index)
        } else setAt(next)
        return
      }
      if (e.key === '+' || e.key === '=' || e.key === '-' || e.key === '0') {
        if (e.altKey || e.ctrlKey || e.metaKey) return
        const on = document.activeElement
        if (on instanceof HTMLElement && on.closest('.prompt') && (on.closest('.prompt') as HTMLElement).innerText.trim()) return
        e.preventDefault()
        if (e.key === '0') steps.current(() => 1)
        else if (e.key === '-') steps.current((was) => Math.ceil(was * 4 - 1e-6) / 4 - 0.25)
        else steps.current((was) => Math.floor(was * 4 + 1e-6) / 4 + 0.25)
        return
      }
      // On a touch screen Back to chat has the focus (byFinger). With a keyboard at hand the first letter still goes into the message
      // box, after what is there: it is given the focus before the letter lands, as the conversation's is (Composer.tsx).
      if (byFinger() && [...e.key].length === 1 && e.key !== ' ' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const box = root.current?.querySelector<HTMLElement>('.prompt')
        if (!box || document.activeElement === box) return
        box.focus()
        const end = document.createRange()
        end.selectNodeContents(box)
        end.collapse(false)
        const sel = window.getSelection()
        sel?.removeAllRanges()
        sel?.addRange(end)
        return
      }
      if (e.key !== 'Escape') return
      e.preventDefault()
      shut()
    }
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('keydown', key)
      letGo()
    }
  }, [])
  // A failed load: the line says so at once, then why, once the address has been asked again. Each
  // failure is said once through the viewer's own polite status (inside the dialog: aria-modal hides
  // everything outside it). An answer for a picture no longer shown says nothing.
  const fail = (of: string, address: string, n = attempt) => {
    if (n !== latest.current) return
    if (!refocus.current) noteStage() // after Try again the focus has a place of its own to go to (below)
    setFailed((f) => failedAfter(f, of, srcNow.current))
    void probe(address).then((w) => {
      if (srcNow.current !== of || n !== latest.current) return
      setFailed({src: of, why: w})
      setTrying(false)
      setSaid((was) => sayAgain(was, FAILURE[w].line))
    })
  }
  const tryAgain = () => {
    if (!src || trying || attempt !== latest.current) return
    const of = src
    const as = retryUrl(of, ++tries.current)
    const n = ++latest.current
    setAttempt(n)
    setTrying(true)
    refocus.current = true
    const im = new Image()
    im.onload = () => {
      cameBack(of, as) // its tile in the conversation shows it too, also when another picture is open by now
      if (srcNow.current !== of) return
      if (n !== latest.current) return
      setRetried((m) => ({...m, [of]: as}))
      setFailed(null)
      setTrying(false)
      setSaid((was) => sayAgain(was, `${name} loaded`))
    }
    im.onerror = () => fail(of, as, n)
    im.src = as
  }
  // Try again's button goes when the picture loads or the failure turns out lasting: the focus, left
  // on the page, comes back into the viewer, on its box (or Back to chat), as when it opened.
  useEffect(() => {
    if (!refocus.current || trying) return
    refocus.current = false
    const on = document.activeElement
    if (on && on !== document.body && root.current?.contains(on)) return
    if (byFinger()) return void root.current?.querySelector<HTMLElement>('[aria-label="Back to chat"]')?.focus()
    ;(root.current?.querySelector<HTMLElement>('.prompt') ?? root.current?.querySelector<HTMLElement>('[aria-label="Back to chat"]'))?.focus()
  })
  // Fit the new picture on the press so the next arrow cannot pan the previous picture's scale.
  const pickThumb = (i: number) => {
    if (i !== at && lowWindow()) setScale(1)
    setAt(i)
  }
  // The strip's current thumb stays in view as the arrows move it.
  // Kept as the picture last shown, not a first-run flag: strict mode runs the effect twice on
  // mount, and the second run said the opening picture as if it were a move.
  const shownAt = useRef(at)
  // Each move is said once, politely, out of sight: "<name>, 3 of 5". Opening says nothing more than
  // the dialog's name does; the caption and the group's label change silently for a screen reader.
  const [said, setSaid] = useState('')
  // Ask before Composer clears its box or Download takes the original.
  const beforeOriginal = useRef<(() => string) | null>(null)
  const needsDone = () => {
    const line = beforeOriginal.current?.()
    if (line) setSaid((was) => sayAgain(was, line))
    return !!line
  }
  // Leaving a picture lets go of its zoom, so coming back to it shows it fitted.
  useEffect(() => {
    setZoomAt((z) => (z === at ? z : null))
    setScale(1)
    setPill(null)
    setFailed(null)
    setTrying(false)
    setMenu(null)
    setMarking(null)
    if (shownAt.current === at) return
    shownAt.current = at
    setSaid(`${name}, ${at + 1} of ${total}`)
    root.current?.querySelector('.viewer-thumb.on')?.scrollIntoView({block: 'nearest', inline: 'nearest'})
  }, [at])
  const wrap = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab' || !root.current) return
    const all = [...root.current.querySelectorAll<HTMLElement>('button, [href], input, textarea, select, [contenteditable=true], [tabindex]')].filter((x) => x.tabIndex >= 0 && !x.hasAttribute('disabled') && x.getClientRects().length > 0)
    if (all.length === 0) return
    const first = all[0], last = all[all.length - 1]
    const at = document.activeElement
    if (e.shiftKey ? at === first || !root.current.contains(at) : at === last || !root.current.contains(at)) {
      e.preventDefault()
      ;(e.shiftKey ? last : first).focus()
    }
  }
  // Download: the picture by the same route its <img> loads (routes/api/chat.$id.attachments.$aid.ts),
  // saved under its name. The route serves only the four picture types, as themselves, nosniff.
  const download = () => {
    if (!shown || broken || needsDone()) return
    savePicture(shown, saveName(name, viewing.kinds?.[at]))
  }
  // Copy image: the same route's bytes onto the clipboard, which takes image/png, so a JPEG, GIF or
  // WebP is drawn to a PNG first. The blob is handed over as a promise so the write starts within the
  // press (Safari asks that). Copied for 2 s in the pill and through the polite status; a refusal
  // reads Could not copy the same way.
  const copy = async () => {
    if (!shown || broken) return
    const png = (async () => {
      const blob = await (await fetch(shown)).blob()
      if (blob.type === 'image/png') return blob
      const bitmap = await createImageBitmap(blob)
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      canvas.getContext('2d')?.drawImage(bitmap, 0, 0)
      return new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('no png'))), 'image/png'))
    })()
    png.catch(() => {}) // a refusal before the write takes it is said below, not left unhandled
    const of = src
    let word: 'Copied' | 'Could not copy' = 'Copied'
    try {
      await navigator.clipboard.write([new ClipboardItem({'image/png': png})])
    } catch {
      word = 'Could not copy'
    }
    if (!open.current || srcNow.current !== of) return // closed, or another picture shown meanwhile
    flash(word, 2000)
    setSaid((was) => sayAgain(was, word))
  }
  const askMenu = (e: ReactMouseEvent<HTMLElement>) => {
    // A long press on a touch screen keeps the browser's own menu, which saves and shares there.
    if (marking || (e.nativeEvent as PointerEvent).pointerType === 'touch') return
    e.preventDefault()
    const r = e.currentTarget.getBoundingClientRect()
    // The keyboard's menu key gives no place of its own: then the menu opens on the picture's middle.
    const on = e.clientX > 0 || e.clientY > 0 ? {x: e.clientX, y: e.clientY} : {x: r.x + r.width / 2, y: r.y + r.height / 2}
    picture.current = e.currentTarget
    if (!menu) before.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setMenu({left: Math.max(8, Math.min(on.x, window.innerWidth - 208)), top: on.y})
  }
  const closeMenu = (back: boolean) => {
    setMenu(null)
    if (back) return before.current?.focus()
    // Shut by a press: where that gives the focus to nothing else, it goes back where it was, not to the page.
    setTimeout(() => { if (open.current && document.activeElement === document.body) before.current?.focus() })
    // Shut by a press, not by the window's change or a scroll: then no press is on its way.
    if (window.event?.type !== 'pointerdown') return
    shutMenu.current = true
    window.addEventListener('pointerup', () => setTimeout(() => (shutMenu.current = false), 50), {once: true})
  }
  // Shut by the window's change or a scroll, the menu is drawn away a little later, and the focus goes with it only then.
  const menuUp = useRef(false)
  useEffect(() => {
    const went = menuUp.current && !menu
    menuUp.current = !!menu
    if (went && open.current && document.activeElement === document.body) before.current?.focus()
  }, [menu])
  // Mark up starts on a loaded picture, fitted; Done hands the copy to the conversation's composer
  // (Composer.tsx), which takes it as a pick, with its refusals, and closes the viewer. A box already
  // holding four turns it back: the viewer stays, and Mark up keeps the drawing and says why.
  // A taken copy leaves the focus in that composer's Prompt, beside it, not on the tile the close
  // hands it back to (Back to chat and Escape still do).
  const markUp = () => {
    if (marking) return setMarking(null)
    const img = stageRef.current?.querySelector('img')
    if (broken || !img?.complete || !img.naturalWidth) return
    setScale(1)
    setZoomAt(null)
    setMarking(img)
  }
  const marked = (file: File): 'taken' | 'full' | 'wait' | 'closed' => {
    const copy: AttachFilesEvent = new CustomEvent(ATTACH_FILES_EVENT, {detail: [file], cancelable: true})
    copy.botId = botId
    window.dispatchEvent(copy)
    // Back to chat during export: the same bot can still take it, without disturbing the new focus.
    if (!open.current) return copy.taken ? 'taken' : 'closed'
    if (copy.defaultPrevented) return 'full'
    if (!copy.taken) return 'wait'
    letGo()
    close.current(true)
    toBox(document.querySelector<HTMLElement>('.convo > .composer-wrap .prompt'))
    return 'taken'
  }
  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-labelledby="viewer-name" ref={root} onKeyDown={wrap} data-bare={!bot || viewing.waiting ? '' : undefined}>
      <div className="viewer-top">
        <span className="viewer-kind" aria-hidden="true">
          <Icon d="M1.6 3.2h12.8v9.6H1.6zM2 11.4l3.4-3.3 2.9 2.8 2.2-2.1 3.5 3.2" />
        </span>
        <span id="viewer-name">{name}</span>
        <div className="viewer-actions">
          <button className="viewer-button" aria-label="Mark up image" aria-pressed={!!marking} aria-disabled={broken || undefined} onClick={markUp}>
            <Icon d="M11.4 1L15 4.6 4.8 14.8H1.2v-3.6zM8.9 3.5l3.6 3.6" />
          </button>
          {/* aria-disabled, as Mark up: stepped past a picture that cannot be loaded, the focus stays on it for the next one. */}
          <button className="viewer-button" aria-label="Download media" aria-disabled={broken || undefined} onClick={download}>
            <Icon d="M8 1.4v9.3M4 6.7l4 4 4-4M1.6 9.8v4.6h12.8V9.8" />
          </button>
          <button className="viewer-button" aria-label="Back to chat" onClick={shut}>
            <Icon d="M2.7 2.7l10.6 10.6M13.3 2.7L2.7 13.3" />
          </button>
        </div>
      </div>
      {!marking && (
        <button type="button" className="viewer-copy" aria-disabled={broken || undefined} onClick={() => void copy()}>
          Copy image
        </button>
      )}
      <div className="viewer-media" role="group" aria-label={`Media ${at + 1} of ${total}`}>
        <div className={`viewer-stage${zoomed ? ' zoomed' : ''}${scaled ? ' scaled' : ''}`} ref={stageRef} onPointerDown={pan} onScroll={(e) => {
          if (e.currentTarget.scrollLeft !== middle.current.left || e.currentTarget.scrollTop !== middle.current.top) rememberMiddle()
        }} onClickCapture={(e) => {
          if (!dragged.current && !shutMenu.current) return
          dragged.current = false
          shutMenu.current = false
          e.stopPropagation()
        }}>
          {broken ? (
            <div className="viewer-broken">
              <p>{why ? FAILURE[why].line : 'This picture could not be loaded'}</p>
              {why && FAILURE[why].retry && (
                <div className="viewer-broken-actions">
                  {/* aria-disabled, not disabled, while it loads: a disabled button drops the focus to the page. */}
                  <button type="button" className="viewer-retry" aria-disabled={trying || undefined} aria-busy={trying || undefined} onClick={tryAgain}>
                    {trying ? 'Trying again…' : 'Try again'}
                  </button>
                </div>
              )}
            </div>
          ) : src && shown && (
            <img
              src={shown}
              alt={name}
              inert={!!marking}
              onLoad={(e) => {
                measure(e.currentTarget)
                cameBack(src, shown) // one its tile could not load came at once here
                if (e.currentTarget.complete) setLate(null) // not at the load of one stepped past meanwhile
              }}
              onError={() => fail(src, shown)}
              draggable={scaled || zoomed ? false : undefined}
              // Its corners grow with it (1.11.1), to 32 at most: rounder ones would cut into a long picture at its own size.
              style={scaled ? {width: fit.w * scale, height: fit.h * scale, borderRadius: 8 * Math.min(scale, 4)} : undefined}
              role="button"
              tabIndex={0}
              aria-label={zoomed || scaled ? 'Zoom out' : 'Zoom in'}
              // The label says what a press does; which picture it is comes after it.
              aria-description={name}
              onClick={(e) => zoom(e.detail ? {x: e.clientX, y: e.clientY} : undefined)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return
                e.preventDefault()
                zoom()
              }}
              onContextMenu={askMenu}
            />
          )}
          {loading && <p className="viewer-late">Loading</p>}
        </div>
        {marking && <MarkUp key={src} img={marking} src={src ?? ''} name={name} onDone={marked} beforeOriginal={beforeOriginal} />}
        {pill && <span className="viewer-zoom">{pill}</span>}
        <span className="viewer-caption">{PLAIN.test(name) ? `${name} · ${at + 1} / ${total}` : <><bdi>{name}</bdi><span>{` · ${at + 1} / ${total}`}</span></>}</span>
        <span className="sr-only viewer-said" role="status" aria-live="polite">{said}</span>
        <div className="viewer-strip">
          {viewing.ids.map((id, i) => {
            const got = viewing.picture(id)
            const thumb = got && (retried[got] ?? got)
            return (
              <button key={i} className={`viewer-thumb${i === at ? ' on' : ''}`} aria-label={`View media ${i + 1} of ${total}`} aria-current={i === at ? 'true' : undefined} onClick={() => pickThumb(i)}>
                {thumb && <img src={thumb} alt="" />}
              </button>
            )
          })}
        </div>
      </div>
      {!viewing.waiting && (
        <div className="viewer-composer" onClickCapture={(e) => {
          if (e.target instanceof Element && e.target.closest('button[aria-label="Send message"]') && needsDone()) e.stopPropagation()
        }} onKeyDownCapture={(e) => {
          if (e.key !== 'Enter' || e.shiftKey || e.repeat || e.nativeEvent.isComposing || (settings.sendWithCmd && !e.metaKey)) return
          if (e.target instanceof HTMLElement && e.target.isContentEditable && e.target.innerText.trim() && needsDone()) {
            e.preventDefault()
            e.stopPropagation()
          }
        }}>
          <div className="viewer-compose" role="group" aria-label={`Message about “${name}”`}>
            {bot && whole && (
              // Over its line, so the arrow stays under the pointer.
              <div className="viewer-all bubble-text" id={wholeId} role="region" aria-label={`${bot.name}'s last message`} tabIndex={0}>
                {bot.all}
              </div>
            )}
            {bot && (
              <div className="viewer-words">
                {bot.face}
                <span className="viewer-line" data-barkbot-placeholder={bot.placeholder && !whole ? '' : undefined}>{whole ? bot.name : bot.line}</span>
                {/* What the real app's arrow does was not recorded: ours opens the whole message, and shuts it. */}
                <button type="button" className="viewer-more" aria-label={whole ? 'Hide the whole message' : 'Show the whole message'} aria-expanded={whole} aria-controls={whole ? wholeId : undefined} onClick={() => setWhole((w) => !w)}>
                  <Icon d="M2.7 10.7L8 5.4l5.3 5.3" />
                </button>
              </div>
            )}
            <Composer placeholder={`Message about “${name}”`} onSend={send} disabled={!send} waits={settings.waits} stays={settings.stays} lost={settings.lost} unkept={settings.unkept} wordsOnly historyKey={botId && `viewer:${botId}`} onBox={settings.onBox} about={viewing.ids[at]} beside={besideOthers} onDraft={(d) => onLeft?.(d, viewing.ids[at], sentName)} onHolds={(d) => onHolds?.(d.text, d.line, viewing.ids[at], sentName, d.id)} sendWithCmd={settings.sendWithCmd} spellCheck={settings.spellCheck} lang={settings.lang} voiceChat={settings.voiceChat} onVoiceChat={settings.onVoiceChat} />
          </div>
        </div>
      )}
      {menu && (
        <Menu<'save' | 'copy'> at={menu} tile={picture} name="Picture" className="msg-menu" onClose={closeMenu}
          items={[['save', 'Download'], ['copy', 'Copy image']]} icon={(a) => (a === 'save' ? downloadIcon : copyIcon)}
          onAct={(a) => {
            closeMenu(true)
            if (a === 'save') download()
            else void copy()
          }} />
      )}
    </div>
  )
}
