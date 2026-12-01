// The text reader: a press on a sent text or code file's card (Cards.tsx FileCard) opens its text over
// the conversation, never a download. The file comes from the same route the card's link names
// (routes/api/chat.$id.attachments.$aid.ts), same origin, read as text here: the route's headers are
// unchanged and still make a new tab download it. At the top the name and size, Copy, Download and
// Close; under them the lines, numbered, in a monospace scroll. A file over 1 MB, or not UTF-8, says
// so and offers Download only. Modal as the picture viewer is (Viewer.tsx): the page behind is inert,
// Tab wraps, Escape closes, and the card that opened it gets focus back.
import {useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent} from 'react'
import {Icon} from './Composer'

const MAX_BYTES = 1024 * 1024

type Read = {text: string} | {why: string} | null

async function readText(href: string): Promise<Read> {
  const r = await fetch(href)
  if (!r.ok) return {why: 'This file could not be loaded'}
  if (Number(r.headers.get('content-length') ?? 0) > MAX_BYTES) return {why: 'This file is over 1 MB, too large to show here'}
  const bytes = await r.arrayBuffer()
  if (bytes.byteLength > MAX_BYTES) return {why: 'This file is over 1 MB, too large to show here'}
  try {
    return {text: new TextDecoder('utf-8', {fatal: true}).decode(bytes)}
  } catch {
    return {why: 'This file is not UTF-8 text, so it cannot be shown here'}
  }
}

/** The file's lines; a last line break ends the last line, it does not start an empty one. */
const linesOf = (text: string) => {
  const lines = text.split(/\r?\n/)
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop()
  return lines
}

export function TextFile({name, size, href, onClose}: {name: string; size: string; href: string; onClose: () => void}) {
  const root = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  const [read, setRead] = useState<Read>(null)
  const [said, setSaid] = useState('')
  useEffect(() => {
    let live = true
    readText(href).then((r) => live && setRead(r), () => live && setRead({why: 'This file could not be loaded'}))
    return () => void (live = false)
  }, [href])
  // The page behind is let go before onClose, which gives focus back to the card behind it.
  const behind = useRef<Element[]>([])
  const letGo = () => {
    behind.current.forEach((c) => c.removeAttribute('inert'))
    behind.current = []
  }
  const shut = () => {
    letGo()
    close.current()
  }
  useEffect(() => {
    const el = root.current
    el?.querySelector<HTMLElement>('[aria-label="Close"]')?.focus()
    behind.current = el?.parentElement ? [...el.parentElement.children].filter((c) => c !== el && !c.classList.contains('overlay') && !c.hasAttribute('inert')) : []
    behind.current.forEach((c) => c.setAttribute('inert', ''))
    const key = (e: KeyboardEvent) => {
      if (e.isComposing || e.defaultPrevented || e.key !== 'Escape') return
      e.preventDefault()
      shut()
    }
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('keydown', key)
      letGo()
    }
  }, [])
  const wrap = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab' || !root.current) return
    const all = [...root.current.querySelectorAll<HTMLElement>('button, [tabindex]')].filter((x) => x.tabIndex >= 0 && !x.hasAttribute('disabled') && x.getClientRects().length > 0)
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
    try {
      await navigator.clipboard.writeText(text)
      setSaid('Copied')
    } catch {
      setSaid('Could not copy')
    }
  }
  // Download: the same link the card names, whose headers save it under its name.
  const download = () => {
    const a = document.createElement('a')
    a.href = href
    a.download = name
    a.click()
  }
  return (
    <div className="reader" role="dialog" aria-modal="true" aria-labelledby="reader-name" ref={root} onKeyDown={wrap}>
      <div className="reader-top">
        <div className="reader-title">
          <span id="reader-name" className="reader-name">{name}</span>
          <span className="reader-size">{size}</span>
        </div>
        <div className="reader-actions">
          {text !== null && (
            <button className="viewer-round" aria-label="Copy" onClick={copy}>
              <Icon d="M5.5 5.5V3h7.5v7.5h-2.5M3 5.5h7.5V13H3z" />
            </button>
          )}
          <button className="viewer-round" aria-label="Download" onClick={download}>
            <Icon d="M8 2.5V10M5 7l3 3 3-3M3 12.5h10" />
          </button>
          <button className="viewer-round" aria-label="Close" onClick={shut}>
            <Icon d="M4 4l8 8M12 4l-8 8" />
          </button>
        </div>
      </div>
      <span className="sr-only" role="status" aria-live="polite">{said}</span>
      {read && 'why' in read && <p className="reader-why">{read.why}</p>}
      {text !== null && (
        <div className="reader-scroll" tabIndex={0} role="group" aria-label={`Text of ${name}`}>
          <ol className="reader-lines">
            {linesOf(text).map((line, i) => (
              <li key={i}>
                <span className="reader-n" aria-hidden="true">{i + 1}</span>
                <code className="reader-line">{line}</code>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}
