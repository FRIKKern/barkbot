// The text reader: a press on a sent text or code file's card opens it over the conversation, read
// from the same attachment route the card's download uses (routes/api/chat.$id.attachments.$aid.ts,
// same origin). The name and size at the top, Copy, Download and Close; the text in a monospace scroll,
// each line numbered. A file over 1 MB, or one that is not UTF-8, says so and offers Download only.
// Modal as the picture viewer is (Viewer.tsx): the page behind is inert, Tab wraps, Escape closes,
// and the focus goes back to the card. Copy works without the clipboard API too (copyText's hidden
// textarea), reads Copied for 2 s and says so to a screen reader.
import {useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent} from 'react'
import {createPortal} from 'react-dom'
import {copyText} from '../chat/share'
import {Icon} from './Composer'

const MAX = 1_000_000
/** A line's height in px: .reader-text's line-height (styles/cards.css). */
const LINE = 20
/** Lines drawn above and below the view, so a short scroll never shows a gap. */
const MORE = 100

type Read = {lines: string[]; text: string} | {why: string} | null

/** `href`: the file at our route; Download opens it in a new tab, where the route's headers make it a download. */
export function TextFile({name, size, href, from, onClose}: {name: string; size: string; href: string; from?: HTMLElement | null; onClose: () => void}) {
  const root = useRef<HTMLDivElement>(null)
  const [read, setRead] = useState<Read>(null)
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    let live = true
    fetch(href)
      .then(async (r) => {
        if (!r.ok) return {why: 'This file could not be loaded'}
        const bytes = new Uint8Array(await r.arrayBuffer())
        if (bytes.length > MAX) return {why: 'This file is over 1 MB, too large to show here'}
        try {
          const text = new TextDecoder('utf-8', {fatal: true}).decode(bytes)
          const lines = text.split(/\r?\n/)
          if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop()
          return {lines, text}
        } catch {
          return {why: 'This file is not UTF-8 text, so it cannot be shown here'}
        }
      })
      .catch(() => ({why: 'This file could not be loaded'}))
      .then((r) => live && setRead(r))
    return () => void (live = false)
  }, [href])
  // The page behind is let go before the focus goes back to the card.
  const behind = useRef<Element[]>([])
  const shut = () => {
    behind.current.forEach((c) => c.removeAttribute('inert'))
    behind.current = []
    close.current()
    from?.focus()
  }
  useEffect(() => {
    const el = root.current
    el?.querySelector<HTMLElement>('[aria-label="Close"]')?.focus()
    behind.current = [...document.body.children].filter((c) => c !== el && !c.classList.contains('overlay') && !c.hasAttribute('inert'))
    behind.current.forEach((c) => c.setAttribute('inert', ''))
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing || e.defaultPrevented) return
      e.preventDefault()
      shut()
    }
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('keydown', key)
      behind.current.forEach((c) => c.removeAttribute('inert'))
      behind.current = []
    }
  }, [])
  const wrap = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab' || !root.current) return
    const all = [...root.current.querySelectorAll<HTMLElement>('button, [tabindex]')].filter((x) => x.tabIndex >= 0 && !x.hasAttribute('disabled'))
    if (all.length === 0) return
    const first = all[0], last = all[all.length - 1]
    const at = document.activeElement
    if (e.shiftKey ? at === first || !root.current.contains(at) : at === last || !root.current.contains(at)) {
      e.preventDefault()
      ;(e.shiftKey ? last : first).focus()
    }
  }
  const text = read && 'text' in read ? read.text : null
  const copy = async () => {
    if (text === null) return
    // The fallback's textarea takes the focus; it comes back to Copy so Tab stays in the reader.
    const at = document.activeElement
    const ok = await copyText(text)
    if (at instanceof HTMLElement && !root.current?.contains(document.activeElement)) at.focus()
    if (!ok) return
    setCopied(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 2000)
  }
  return createPortal(
    <div className="text-reader" role="dialog" aria-modal="true" aria-labelledby="text-reader-name" ref={root} onKeyDown={wrap}>
      <div className="reader-top">
        <div className="reader-title">
          <span id="text-reader-name" className="reader-name">{name}</span>
          <span className="reader-size">{size}</span>
        </div>
        <div className="reader-actions">
          {text !== null && (
            <>
              <button className="reader-button" onClick={copy}>
                {copied ? 'Copied' : 'Copy'}
              </button>
              <span className="sr-only reader-said" role="status" aria-live="polite">
                {copied ? 'Copied' : ''}
              </span>
            </>
          )}
          <button className="reader-button" onClick={() => window.open(href, '_blank', 'noopener,noreferrer')}>
            Download
          </button>
          <button className="viewer-round" aria-label="Close" onClick={shut}>
            <Icon d="M4 4l8 8M12 4l-8 8" />
          </button>
        </div>
      </div>
      {read === null ? (
        <p className="reader-why" role="status">Loading</p>
      ) : 'why' in read ? (
        <p className="reader-why" role="status">{read.why}</p>
      ) : (
        <Lines name={name} lines={read.lines} />
      )}
    </div>,
    document.body,
  )
}

/** The text in a scroll that draws only the lines in view and MORE either side, inside a spacer as tall
 * as every line: a 50,000-line file opens at once. End, Page Down and find work on what is drawn. The
 * spacer is as wide as the longest line, so the side scroll does not change as other lines come in. */
function Lines({name, lines}: {name: string; lines: string[]}) {
  const box = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(0)
  const [rows, setRows] = useState(() => Math.ceil(window.innerHeight / LINE))
  const wide = useMemo(() => lines.reduce((m, l) => Math.max(m, l.length), 0), [lines])
  const look = () => {
    const el = box.current
    if (!el) return
    setAt(Math.floor(el.scrollTop / LINE))
    setRows(Math.ceil(el.clientHeight / LINE))
  }
  useEffect(() => {
    const el = box.current
    if (!el) return
    look()
    const seen = new ResizeObserver(look)
    seen.observe(el)
    return () => seen.disconnect()
  }, [])
  const first = Math.max(0, at - MORE)
  const last = Math.min(lines.length, at + rows + MORE)
  return (
    <div className="reader-text" tabIndex={0} role="region" aria-label={`Text of ${name}`} ref={box} onScroll={look}>
      <div style={{height: lines.length * LINE, paddingTop: first * LINE, minWidth: `calc(${wide}ch + 76px)`}}>
        {lines.slice(first, last).map((line, j) => (
          <div className="reader-line" key={first + j}>
            <span className="reader-num" aria-hidden="true">{first + j + 1}</span>
            <span className="reader-code">{line}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
