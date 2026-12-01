// The picture viewer: a press on a message's picture tile opens it over the conversation, at that
// picture (fixtures/states/oracle-picture-viewer.json: the second tile, "2 / 5"; -rest.json: the +3
// tile opens the third, "3 / 5"). It covers everything right of the rail. Over the pictures: the
// picture's name in a pill, Copy image (ours: the picture on the clipboard as PNG), Mark up, Download
// and Back to chat; under it the name and place, a strip
// of all the message's pictures, and a composer about this picture: Enter sends its words with this
// picture, by id, as one message, and the viewer closes. Mark up is drawn only (A2).
import {createContext, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent} from 'react'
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
  // What Copy image last said (Copied, Could not copy), shown on it for 2 s; null: its own name.
  const [copied, setCopied] = useState<string | null>(null)
  const zoomed = zoomable && zoomAt === at
  // A picture that no longer outgrows the stage lets go of its zoom too.
  const measure = (img: HTMLImageElement) => {
    const stage = img.parentElement
    const fits = !stage || (img.naturalWidth <= stage.clientWidth && img.naturalHeight <= stage.clientHeight)
    setLarge(fits ? null : img.getAttribute('src'))
    if (fits) setZoomAt(null)
  }
  // The stage follows the window, so a resize asks again whether the shown picture outgrows it.
  const stageRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const stage = stageRef.current
    if (!stage || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(() => {
      const img = stage.querySelector('img')
      if (img?.complete && img.naturalWidth) measure(img)
    })
    watch.observe(stage)
    return () => watch.disconnect()
  }, [])
  const zoom = () => {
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
    setFailed(null)
    setCopied(null)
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
  // Copy image: the picture by the same route, as PNG (the clipboard takes image/png), drawn to PNG
  // first when it is another type. The bytes go to ClipboardItem as a promise, so the press still
  // counts as the person's own. Copied (or Could not copy, where the browser refuses) shows on the
  // button for 2 s and is said through the viewer's polite status.
  const copyTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(copyTimer.current), [])
  const copy = async () => {
    if (!src || broken) return
    const shown = (word: string) => {
      setCopied(word)
      setSaid(word)
      clearTimeout(copyTimer.current)
      copyTimer.current = setTimeout(() => setCopied(null), 2000)
    }
    try {
      const png = (async () => {
        const res = await fetch(src)
        if (!res.ok) throw new Error(`picture ${res.status}`)
        const blob = await res.blob()
        if (blob.type === 'image/png') return blob
        const bmp = await createImageBitmap(blob)
        const c = document.createElement('canvas')
        c.width = bmp.width
        c.height = bmp.height
        c.getContext('2d')?.drawImage(bmp, 0, 0)
        return await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no png'))), 'image/png'))
      })()
      await navigator.clipboard.write([new ClipboardItem({'image/png': png})])
      await png
      shown('Copied')
    } catch {
      shown('Could not copy')
    }
  }
  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-labelledby="viewer-name" ref={root} onKeyDown={wrap}>
      <div className="viewer-top">
        <span className="viewer-pill">
          <span id="viewer-name">{name}</span>
        </span>
        <div className="viewer-actions">
          {/* Left of Mark up, so the oracle's three rounds keep their places (the row grows left). */}
          <button className="viewer-round viewer-copy" aria-label={copied ?? 'Copy image'} title={copied ?? 'Copy image'} onClick={copy} disabled={broken}>
            <Icon d={copied === 'Copied' ? 'M3.5 8.5l3 3 6-7' : 'M5.5 5.5h7v7h-7zM3.5 10.5v-7h7'} />
          </button>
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
        <div className={`viewer-stage${zoomed ? ' zoomed' : ''}`} ref={stageRef}>
          {broken ? (
            <p className="viewer-broken">This picture could not be loaded</p>
          ) : src && (
            <img
              src={src}
              alt={name}
              onLoad={(e) => measure(e.currentTarget)}
              onError={() => setFailed(src)}
              {...(zoomable ? {
                role: 'button',
                tabIndex: 0,
                'aria-label': zoomed ? 'Zoom out' : 'Zoom in',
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
