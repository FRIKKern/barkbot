// The picture viewer: a press on a message's picture tile opens it over the conversation, at that
// picture (fixtures/states/oracle-picture-viewer.json: the second tile, "2 / 5"; -rest.json: the +3
// tile opens the third, "3 / 5"). It covers everything right of the rail. Over the pictures: the
// picture's name in a pill, Mark up, Download and Back to chat; under it the name and place, a strip
// of all the message's pictures, and a composer about this picture: Enter sends its words with this
// picture, by id, as one message, and the viewer closes. Mark up is drawn only (A2).
import {createContext, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent} from 'react'
import {Composer, Icon} from './Composer'

/** What is open: the message's pictures by id, name and media type (`kinds`, where known), which
 *  one, how each loads, and the tile pressed, which gets focus back when the viewer closes. `waiting`: pictures still in the composer,
 *  not sent, so there is nothing to message about: the viewer's own message box is not shown. */
export type Viewing = {ids: string[]; names: string[]; kinds?: string[]; at: number; picture: (id: string) => string | null; from?: HTMLElement | null; waiting?: boolean}

/** Opens the viewer: Shell provides it, a picture tile calls it. Outside a Shell a tile opens nothing. */
export const OpenViewer = createContext<((v: Viewing) => void) | null>(null)

/** A picture's name as the viewer shows it: the name it was sent with, else "image". */
const nameOf = (v: Viewing, i: number) => v.names[i] || 'image'

/** The name Download saves a picture under: its shown name, with the extension of its media type
 *  added when the name has no picture extension, so a nameless picture saves as image.jpg, not "image". */
const EXT: Record<string, string> = {'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp'}
const saveName = (name: string, kind?: string) => {
  const ext = kind && EXT[kind]
  return ext && !/\.(png|jpe?g|gif|webp)$/i.test(name) ? `${name}.${ext}` : name
}

export function Viewer({viewing, onClose, onSend}: {viewing: Viewing; onClose: () => void; onSend?: (text: string, id: string, name: string) => Promise<string | null>}) {
  const [at, setAt] = useState(viewing.at)
  const root = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  const total = viewing.ids.length
  const name = nameOf(viewing, at)
  const src = viewing.picture(viewing.ids[at])
  // A press on a picture larger than the stage shows it at its own pixel size, the stage scrolling
  // round it; another press fits it back. Both are kept by picture, so another picture opens fitted.
  // A picture that fits the stage already is not a button and does not zoom.
  const [large, setLarge] = useState<string | null>(null)
  const [zoomAt, setZoomAt] = useState<number | null>(null)
  const zoomable = !!src && large === src
  // A picture whose bytes did not load (the route answered 404 or 502, the link dropped) shows one
  // plain line in the stage, not the browser's broken-image mark, and cannot be downloaded. Held for
  // the picture shown only: stepping away and back asks for it again.
  const [failed, setFailed] = useState<string | null>(null)
  const broken = !!src && failed === src
  // Any picture also zooms in steps: + and = by 25% of its fitted size up to 400%, - back down to fit,
  // 0 fits it; Command+scroll and a pinch zoom about the pointer. A '150%' pill shows for a second.
  const stageRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const k = useRef(1)
  const [fit, setFit] = useState<{src: string; w: number; h: number} | null>(null)
  const scaled = scale > 1 && !broken && !!src && fit?.src === src
  const zoomed = zoomable && zoomAt === at && !scaled
  // A picture that no longer outgrows the stage lets go of its zoom too.
  const measure = (img: HTMLImageElement) => {
    const stage = img.parentElement
    const fits = !stage || (img.naturalWidth <= stage.clientWidth && img.naturalHeight <= stage.clientHeight)
    setLarge(fits ? null : img.getAttribute('src'))
    if (fits) setZoomAt(null)
    const f = stage ? Math.min(1, stage.clientWidth / img.naturalWidth, stage.clientHeight / img.naturalHeight) : 1
    setFit({src: img.getAttribute('src') ?? '', w: img.naturalWidth * f, h: img.naturalHeight * f})
  }
  const [pill, setPill] = useState<string | null>(null)
  const pillTimer = useRef<number | undefined>(undefined)
  // The point under the pointer (or the stage's middle) stays put as the picture grows or shrinks.
  const anchor = useRef<{fx: number; fy: number; x: number; y: number} | null>(null)
  const scaleTo = (next: number, at?: {x: number; y: number}) => {
    const stage = stageRef.current
    const img = stage?.querySelector('img')
    if (!stage || !img || !img.naturalWidth) return
    next = Math.min(4, Math.max(1, next))
    const r = img.getBoundingClientRect(), s = stage.getBoundingClientRect()
    const x = at?.x ?? s.left + s.width / 2, y = at?.y ?? s.top + s.height / 2
    const part = (v: number) => Math.min(1, Math.max(0, v))
    anchor.current = {fx: part((x - r.left) / (r.width || 1)), fy: part((y - r.top) / (r.height || 1)), x, y}
    setZoomAt(null)
    k.current = next
    setScale(next)
    setPill(`${Math.round(next * 100)}%`)
    window.clearTimeout(pillTimer.current)
    pillTimer.current = window.setTimeout(() => setPill(null), 1000)
  }
  useLayoutEffect(() => {
    const stage = stageRef.current, img = stage?.querySelector('img'), a = anchor.current
    anchor.current = null
    if (!stage || !img || !a) return
    const r = img.getBoundingClientRect()
    stage.scrollLeft += r.left + a.fx * r.width - a.x
    stage.scrollTop += r.top + a.fy * r.height - a.y
  }, [scale])
  // The stage follows the window, so a resize asks again whether the shown picture outgrows it.
  useEffect(() => {
    const stage = stageRef.current
    if (!stage || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(() => {
      const img = stage.querySelector('img')
      if (img?.complete && img.naturalWidth) measure(img)
    })
    watch.observe(stage)
    // Command+scroll, and a trackpad pinch (a wheel with ctrlKey), zoom about the pointer.
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      scaleTo(k.current * Math.exp(-e.deltaY * 0.01), {x: e.clientX, y: e.clientY})
    }
    stage.addEventListener('wheel', wheel, {passive: false})
    return () => {
      watch.disconnect()
      stage.removeEventListener('wheel', wheel)
      window.clearTimeout(pillTimer.current)
    }
  }, [])
  // A zoomed picture pans by drag as well as scroll; a drag is not a press, so it does not zoom out.
  const drag = useRef<{x: number; y: number; left: number; top: number; id: number} | null>(null)
  const dragged = useRef(false)
  const zoom = () => {
    if (dragged.current) { dragged.current = false; return }
    if (scaled) { k.current = 1; setScale(1); return }
    if (zoomable) setZoomAt(zoomed ? null : at)
  }
  // The oracle's viewer opens with its composer's Prompt focused (the box's border is the focused
  // 0.22, oracle-picture-viewer 340). Escape closes from anywhere in it, as Back to chat does, but
  // not an Escape something else already took (the composer menu closes alone: overlays/index.tsx).
  // It is modal: the page behind is inert while it is open (no focus, no clicks), each attribute
  // taken back on close only where this set it; an overlay it opens (the composer menu) is not.
  // Tab and Shift+Tab wrap at its ends, so focus never leaves it.
  // The page behind is let go before onClose, which gives focus back to the tile behind it.
  const behind = useRef<Element[]>([])
  const letGo = () => {
    behind.current.forEach((c) => c.removeAttribute('inert'))
    behind.current = []
  }
  const shut = () => {
    letGo()
    close.current()
  }
  // A send that answers after the viewer closed (Escape meanwhile) closes nothing more.
  const open = useRef(true)
  useEffect(() => () => void (open.current = false), [])
  const send = onSend && (async (text: string) => {
    const why = await onSend(text, viewing.ids[at], name)
    if (why === null && open.current) shut()
    return why
  })
  useEffect(() => {
    const el = root.current
    ;(el?.querySelector<HTMLElement>('.prompt') ?? el?.querySelector<HTMLElement>('[aria-label="Back to chat"]'))?.focus()
    behind.current = el?.parentElement ? [...el.parentElement.children].filter((c) => c !== el && !c.classList.contains('overlay') && !c.hasAttribute('inert')) : []
    behind.current.forEach((c) => c.setAttribute('inert', ''))
    const key = (e: KeyboardEvent) => {
      if (e.isComposing || e.defaultPrevented) return // an input method's Escape drops its word only
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
        // Left and Right step through the pictures, stopping at the ends; Home and End go to the
        // first and the last. Focus stays where it is. Not with a modifier, and not while the
        // focused Prompt holds words: there they move the caret.
        if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
        const on = document.activeElement
        if (on instanceof HTMLElement && on.closest('.prompt') && (on.closest('.prompt') as HTMLElement).innerText.trim()) return
        e.preventDefault()
        const last = viewing.ids.length - 1
        if (e.key === 'Home' || e.key === 'End') { setAt(e.key === 'Home' ? 0 : last); return }
        const step = e.key === 'ArrowRight' ? 1 : -1
        setAt((i) => Math.min(Math.max(i + step, 0), last))
        return
      }
      if (e.key === '+' || e.key === '=' || e.key === '-' || e.key === '0') {
        // + and = zoom in a step, - out a step, 0 fits back. Not with Command, Control or Option (the
        // browser's own zoom), and not while the focused Prompt holds words: there they are typed.
        if (e.altKey || e.ctrlKey || e.metaKey) return
        const on = document.activeElement
        if (on instanceof HTMLElement && on.closest('.prompt') && (on.closest('.prompt') as HTMLElement).innerText.trim()) return
        e.preventDefault()
        const q = k.current * 4
        scaleTo(e.key === '0' ? 1 : e.key === '-' ? Math.ceil(q - 1e-6) / 4 - 0.25 : Math.floor(q + 1e-6) / 4 + 0.25)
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
  // The strip's current thumb stays in view as the arrows move it (not on open: nothing moved yet).
  const moved = useRef(false)
  // Each move is said once, politely, out of sight: "<name>, 3 of 5". Opening says nothing more than
  // the dialog's name does; the caption and the group's label change silently for a screen reader.
  const [said, setSaid] = useState('')
  // Leaving a picture lets go of its zoom, so coming back to it shows it fitted.
  useEffect(() => {
    setZoomAt((z) => (z === at ? z : null))
    if (k.current !== 1) { k.current = 1; setScale(1) }
    setFailed(null)
    if (!moved.current) { moved.current = true; return }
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
    if (!src || broken) return
    const a = document.createElement('a')
    a.href = src
    a.download = saveName(name, viewing.kinds?.[at])
    a.click()
  }
  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-labelledby="viewer-name" ref={root} onKeyDown={wrap}>
      <div className="viewer-top">
        <span className="viewer-pill">
          <span id="viewer-name">{name}</span>
        </span>
        <div className="viewer-actions">
          <button className="viewer-round" aria-label="Mark up image" aria-disabled="true">
            <Icon d="M10.5 3l2.5 2.5-7 7H3.5V10zM9 4.5L11.5 7" />
          </button>
          <button className="viewer-round" aria-label="Download media" onClick={download} disabled={broken}>
            <Icon d="M8 2.5V10M5 7l3 3 3-3M3 12.5h10" />
          </button>
          <button className="viewer-round" aria-label="Back to chat" onClick={shut}>
            <Icon d="M4 4l8 8M12 4l-8 8" />
          </button>
        </div>
      </div>
      <div className="viewer-media" role="group" aria-label={`Media ${at + 1} of ${total}`}>
        <div
          className={`viewer-stage${zoomed || scaled ? ' zoomed' : ''}`}
          ref={stageRef}
          onPointerDown={(e) => {
            dragged.current = false
            if ((zoomed || scaled) && e.button === 0) drag.current = {x: e.clientX, y: e.clientY, left: e.currentTarget.scrollLeft, top: e.currentTarget.scrollTop, id: e.pointerId}
          }}
          onPointerMove={(e) => {
            const d = drag.current
            if (!d || d.id !== e.pointerId) return
            const dx = e.clientX - d.x, dy = e.clientY - d.y
            if (!dragged.current && Math.abs(dx) + Math.abs(dy) < 4) return
            if (!dragged.current) { dragged.current = true; e.currentTarget.setPointerCapture(e.pointerId) }
            e.currentTarget.scrollLeft = d.left - dx
            e.currentTarget.scrollTop = d.top - dy
          }}
          onPointerUp={() => void (drag.current = null)}
          onPointerCancel={() => void (drag.current = null)}
        >
          {broken ? (
            <p className="viewer-broken">This picture could not be loaded</p>
          ) : src && (
            <img
              src={src}
              alt={name}
              onLoad={(e) => measure(e.currentTarget)}
              onError={() => setFailed(src)}
              draggable={false}
              style={scaled && fit ? {width: fit.w * scale, height: fit.h * scale} : undefined}
              {...(zoomable ? {
                role: 'button',
                tabIndex: 0,
                'aria-label': zoomed || scaled ? 'Zoom out' : 'Zoom in',
                onClick: zoom,
                onKeyDown: (e: ReactKeyboardEvent<HTMLImageElement>) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return
                  e.preventDefault()
                  zoom()
                },
              } : {})}
            />
          )}
        </div>
        {pill && <span className="viewer-zoom">{pill}</span>}
        <span className="viewer-caption">{`${name} · ${at + 1} / ${total}`}</span>
        <span className="sr-only viewer-said" role="status" aria-live="polite">{said}</span>
        <div className="viewer-strip">
          {viewing.ids.map((id, i) => {
            const thumb = viewing.picture(id)
            return (
              <button key={i} className={`viewer-thumb${i === at ? ' on' : ''}`} aria-label={`View media ${i + 1} of ${total}`} aria-current={i === at ? 'true' : undefined} onClick={() => setAt(i)}>
                {thumb && <img src={thumb} alt="" />}
              </button>
            )
          })}
        </div>
      </div>
      {!viewing.waiting && (
        <div className="viewer-composer">
          <div className="viewer-compose" role="group" aria-label={`Message about “${name}”`}>
            <Composer placeholder={`Message about ${name}`} onSend={send} disabled={!send} wordsOnly />
          </div>
        </div>
      )}
    </div>
  )
}
