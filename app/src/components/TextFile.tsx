// The text reader: a press on a sent text or code file's card opens it over the conversation, read
// from the same attachment route the card's download uses (routes/api/chat.$id.attachments.$aid.ts,
// same origin). The name and size at the top, Copy, Download and Close; the text in a monospace scroll,
// each line numbered. For a PDF, a file over 1 MB or a file that is not UTF-8, the reader explains why
// it cannot show the file and offers Download and Close. A temporary fetch failure also offers Try again.
// Modal as the picture viewer is (Viewer.tsx): the page behind is inert, Tab wraps, Escape closes,
// and the focus goes back to the card. Copy works without the clipboard API too (copyText's hidden
// textarea), reads Copied, or Could not copy, for 2 s and says so to a screen reader. Command+A (Ctrl+A off a Mac) takes
// the whole text, and a copy of it is the whole file, not only the drawn lines. Command+F (Ctrl+F) opens the
// reader's own find over the whole text, not only the drawn lines: Enter and Command+G (Ctrl+G) step to each match, scrolled
// into view and marked, with a count; Escape closes the find first, then the reader.
import {useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {Icon} from './Composer'
import {useCopy} from './overlays/copied'
import {findText, foldText} from './findText'

const MAX = 1_000_000
/** A line's height in px: .reader-text's line-height (styles/cards.css). */
const LINE = 20
/** Lines drawn above and below the view, so a short scroll never shows a gap. */
const MORE = 100

/** Where an end of the selection stands in the text: its line and column. Null when it is not in a line. */
const spot = (node: Node | null | undefined, offset: number) => {
  const row = (node instanceof Element ? node : node?.parentElement)?.closest('.reader-line'), code = row?.lastElementChild
  if (!node || !row || !code) return null
  const before = document.createRange()
  before.setStart(code, 0)
  before.setEnd(node, offset) // an end before the words takes the start with it: column 0
  return {line: Number(row.firstElementChild?.textContent) - 1, col: before.toString().length}
}

type Read = {lines: string[]; text: string} | {why: string; retry?: boolean} | null

/** `href`: the file at our route; Download opens it in a new tab, where the route's headers make it a download. */
export function TextFile({name, size, href, from, onClose}: {name: string; size: string; href: string; from?: HTMLElement | null; onClose: () => void}) {
  const root = useRef<HTMLDivElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const [read, setRead] = useState<Read>(null)
  const [attempt, setAttempt] = useState(0)
  const [said, copy] = useCopy()
  /** 0: no find; each Command+F counts up, so a second one takes the field again. */
  const [find, setFind] = useState(0)
  const finding = useRef(false)
  finding.current = find > 0
  const file = read && 'text' in read ? read : null
  const text = file?.text ?? null
  const shown = useRef(file)
  shown.current = file
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const request = new AbortController()
    fetch(href, {signal: request.signal})
      .then(async (r) => {
        if (r.status === 401 || r.status === 403) return {why: 'You don’t have access to this file'}
        if (!r.ok) return {why: 'This file could not be loaded', retry: r.status >= 500 || r.status === 429}
        if (r.headers.get('content-type')?.startsWith('application/pdf')) {
          void r.body?.cancel()
          return {why: 'This is a PDF, so it cannot be shown here'}
        }
        const bytes = new Uint8Array(await r.arrayBuffer())
        if (bytes.length > MAX) return {why: 'This file is over 1 MB, too large to show here'}
        try {
          const text = new TextDecoder('utf-8', {fatal: true}).decode(bytes)
          const lines = text.split(/\r\n?|\n/)
          if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop()
          return {lines, text}
        } catch {
          return {why: 'This file is not UTF-8 text, so it cannot be shown here'}
        }
      })
      .catch(() => ({why: 'This file could not be loaded', retry: true}))
      .then((r) => {
        if (!request.signal.aborted) setRead(r)
      })
    return () => request.abort()
  }, [href, attempt])
  const retry = () => {
    // The retry button goes during the request. Close stays in the tab order throughout.
    closeButton.current?.focus()
    setRead(null)
    setAttempt((n) => n + 1)
  }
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
    closeButton.current?.focus()
    // A live region stays out of it, so a Library download that ends behind the reader is still announced.
    behind.current = [...document.body.children].filter((c) => c !== el && !c.classList.contains('overlay') && !c.hasAttribute('inert') && !c.matches('[aria-live]'))
    behind.current.forEach((c) => c.setAttribute('inert', ''))
    const mac = /Mac|iPhone|iPad/.test(navigator.platform)
    const key = (e: KeyboardEvent) => {
      if (e.isComposing || e.defaultPrevented) return
      if (e.key.toLowerCase() === 'f' && (mac ? e.metaKey : e.ctrlKey) && !e.altKey && !e.shiftKey) {
        if (shown.current === null) return
        e.preventDefault()
        setFind((n) => n + 1)
        return
      }
      if (e.key.toLowerCase() === 'a' && (mac ? e.metaKey : e.ctrlKey) && !e.altKey && !e.shiftKey) {
        const box = root.current?.querySelector('.reader-text')
        if (!box || document.activeElement?.matches('input')) return // the find field's own words
        e.preventDefault()
        // By the box, not by its lines: they come and go as it scrolls.
        getSelection()?.selectAllChildren(box)
        return
      }
      if (e.key !== 'Escape') return
      e.preventDefault()
      if (!finding.current) return shut()
      // Find goes first, wherever the focus is; from its own buttons (or from nowhere) the focus goes to the text, as from its field.
      const el = root.current, on = document.activeElement
      if (!on || !el?.contains(on) || on.closest('.reader-find')) el?.querySelector<HTMLElement>('.reader-text')?.focus()
      setFind(0)
    }
    // Only the lines near the view are in the page: a copy of all of them would be a part of the file, with nothing to say so.
    const whole = (e: ClipboardEvent) => {
      const box = root.current?.querySelector('.reader-text'), chosen = getSelection()
      if (!box || !shown.current?.text || !chosen?.rangeCount || (e.target instanceof Element && e.target.matches('input, textarea'))) return
      const range = chosen.getRangeAt(0)
      let words = shown.current.text
      if (!range.isPointInRange(box, 0) || !range.isPointInRange(box, box.childNodes.length)) {
        // A part, from line to line: the browser's own copy when all of it is drawn in the window, else the file's own lines.
        const from = spot(range.startContainer, range.startOffset), to = spot(range.endContainer, range.endOffset)
        const drawn = [...box.querySelectorAll<HTMLElement>('.reader-line')].filter((row) => !row.style.position && range.intersectsNode(row))
        if (!from || !to || range.collapsed || drawn.length > to.line - from.line) return
        const part = shown.current.lines.slice(from.line, to.line + 1)
        words = [...part.slice(0, -1), part[part.length - 1].slice(0, to.col)].join('\n').slice(from.col)
      }
      e.preventDefault()
      e.clipboardData?.setData('text/plain', words)
    }
    window.addEventListener('keydown', key)
    window.addEventListener('copy', whole)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('copy', whole)
      behind.current.forEach((c) => c.removeAttribute('inert'))
      behind.current = []
    }
  }, [])
  const wrap = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab' || !root.current) return
    const all = [...root.current.querySelectorAll<HTMLElement>('button, input, [tabindex]')].filter((x) => x.tabIndex >= 0 && !x.hasAttribute('disabled'))
    if (all.length === 0) return
    const first = all[0], last = all[all.length - 1]
    const at = document.activeElement
    if (e.shiftKey ? at === first || !root.current.contains(at) : at === last || !root.current.contains(at)) {
      e.preventDefault()
      ;(e.shiftKey ? last : first).focus()
    }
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
              <button className="reader-button" onClick={() => void copy(text)}>
                {said ?? 'Copy'}
              </button>
              <span className="sr-only reader-said" role="status" aria-live="polite">
                {said ?? ''}
              </span>
            </>
          )}
          <button className="reader-button" onClick={() => window.open(href, '_blank', 'noopener,noreferrer')}>
            Download
          </button>
          <button ref={closeButton} className="viewer-round" aria-label="Close" onClick={shut}
            onKeyDown={(e) => e.repeat && (e.key === 'Enter' || e.key === ' ') && e.preventDefault()}>
            <Icon d="M4 4l8 8M12 4l-8 8" />
          </button>
        </div>
      </div>
      {read === null || 'why' in read ? (
        <div className="reader-state">
          <p className="reader-why" role="status">{read?.why ?? 'Loading'}</p>
          {read?.retry && <button type="button" className="reader-button reader-retry" onClick={retry}>Try again</button>}
        </div>
      ) : (
        <Lines name={name} lines={read.lines} text={read.text} find={find} onFindClose={() => setFind(0)} />
      )}
    </div>,
    document.body,
  )
}

/** The text in a scroll that draws only the lines in view and MORE either side, inside a spacer as tall
 * as every line: a 50,000-line file opens at once. End and Page Down work on what is drawn; the find
 * (`find` over 0) searches every line and scrolls its match into the drawn window. The spacer is as
 * wide as the longest line, so the side scroll does not change as other lines come in. */
function Lines({name, lines, text, find, onFindClose}: {name: string; lines: string[]; text: string; find: number; onFindClose: () => void}) {
  const box = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [cur, setCur] = useState(0)
  const open = find > 0
  const index = useMemo(() => {
    if (!open) return null
    let offset = 0
    const starts = lines.map((line) => {
      const from = offset
      offset += line.length
      offset += text.startsWith('\r\n', offset) ? 2 : 1
      return from
    })
    return {starts, ...foldText(text)}
  }, [open, lines, text])
  // One stop on the first line, one piece on each line the match covers. The break itself
  // occupies no column, whether the original file uses LF, CRLF or CR.
  const {hits, pieces} = useMemo(() => {
    const hits: number[] = [], pieces = new Map<number, {id: number; from: number; to: number}[]>()
    if (!index) return {hits, pieces}
    const {starts} = index
    let line = 0
    for (const {start, end} of findText(index, foldText(query).text)) {
      while (line + 1 < starts.length && starts[line + 1] <= start) line++
      const id = hits.length
      for (let n = line; n < starts.length && starts[n] < end; n++) {
        const from = Math.max(0, start - starts[n]), to = Math.min(lines[n].length, end - starts[n])
        if (to <= from) continue
        if (id === hits.length) hits.push(n)
        const row = pieces.get(n) ?? []
        row.push({id, from, to})
        pieces.set(n, row)
      }
    }
    return {hits, pieces}
  }, [index, lines, query])
  const i = hits.length ? Math.min(cur, hits.length - 1) : 0
  const hit = hits[i]
  useEffect(() => {
    if (find) field.current?.select()
  }, [find])
  // Each press counts up: the only match, asked for again, is the same one, and is gone back to all the same.
  const [presses, setPresses] = useState(0)
  const step = (by: number) => {
    setCur((n) => (hits.length ? (Math.min(n, hits.length - 1) + by + hits.length) % hits.length : 0))
    setPresses((n) => n + 1)
  }
  // Command+G and Shift+Command+G step wherever the focus is in the reader, as FindBar's do. A dialog on top of it keeps its keys.
  useEffect(() => {
    if (!open) return
    const mac = /Mac|iPhone|iPad/.test(navigator.platform)
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'g' || !(mac ? e.metaKey : e.ctrlKey) || e.altKey || e.isComposing || e.defaultPrevented) return
      if (box.current?.closest('[inert]') || document.activeElement?.closest('[role$=dialog]')?.contains(box.current) === false) return
      e.preventDefault()
      step(e.shiftKey ? -1 : 1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [open, hits.length])
  const shut = () => {
    onFindClose()
    box.current?.focus()
  }
  // A match off the drawn lines: the window scrolls to it first, then it is brought fully into view.
  const want = useRef(false)
  const firstMark = useRef<HTMLElement>(null)
  const bring = () => {
    const el = box.current, mark = firstMark.current
    if (!el || !mark) return
    want.current = false
    const v = el.getBoundingClientRect(), r = mark.getBoundingClientRect()
    if (r.top < v.top || r.bottom > v.bottom || r.left < v.left || r.right > v.right) mark.scrollIntoView({block: 'nearest', inline: 'nearest'})
  }
  useEffect(() => {
    const el = box.current
    if (!el || hit === undefined) return
    if (hit * LINE < el.scrollTop || (hit + 1) * LINE > el.scrollTop + el.clientHeight - 24) {
      want.current = true
      el.scrollTop = Math.max(0, hit * LINE - el.clientHeight / 2)
      look()
    }
    bring() // drawn already, it is brought in now; if not, once it is drawn (below)
  }, [query, i, hit, presses])
  useLayoutEffect(() => {
    if (want.current) bring()
  })
  const paint = (line: string, n: number) => {
    const row = pieces.get(n)
    if (!row) return line
    const out: ReactNode[] = []
    let from = 0
    for (const {from: col, to, id} of row) {
      out.push(line.slice(from, col))
      out.push(
        <mark key={col} ref={id === i && n === hit ? firstMark : undefined} className={id === i ? 'find-mark find-current' : 'find-mark'}>
          {line.slice(col, to)}
        </mark>,
      )
      from = to
    }
    out.push(line.slice(from))
    return out
  }
  const [at, setAt] = useState(0)
  const [rows, setRows] = useState(() => Math.ceil(window.innerHeight / LINE))
  const wide = useMemo(() => lines.reduce((m, l) => Math.max(m, l.length), 0), [lines])
  const [measured, setMeasured] = useState(0)
  const look = () => {
    const el = box.current
    if (!el) return
    // A tab can span several columns. Keep the width scrolled across before the wide rows
    // leave the page, or the browser pulls the reader sideways as it scrolls down.
    if (el.scrollLeft > 0 && lines.length > MORE) {
      const width = el.scrollWidth
      setMeasured((was) => Math.max(was, width))
    }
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
  // A line that holds an end of the selection stays in the page, at its own place, wherever the view goes: taken out, the browser
  // would move that end to the nearest line still drawn, and a Shift-press or a copy would go from there.
  const chosen = getSelection(), drawn = new Set(lines.slice(first, last).map((_, j) => first + j))
  for (const end of [spot(chosen?.anchorNode, 0), spot(chosen?.focusNode, 0)]) if (end) drawn.add(end.line)
  // The width counted in "0"s is for lines that are not drawn. A file this short always has them all drawn, wherever it is scrolled, and
  // they say it themselves: on a machine with no fixed-width letters a "0" is wider than most, and it went a little sideways for nothing.
  const all = lines.length <= MORE
  return (
    <>
      {find > 0 && (
        <div className="reader-find" role="search" aria-label="Find in file">
          <input
            ref={field}
            className="find-field"
            autoFocus
            aria-label="Find in file"
            placeholder="Find"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setCur(0)
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Enter') {
                e.preventDefault()
                step(e.shiftKey ? -1 : 1)
              } else if (e.key === 'Escape') {
                e.preventDefault()
                shut()
              }
            }}
          />
          <span className="find-count" aria-live="polite">
            {query ? (hits.length ? `${i + 1} of ${hits.length}` : 'No matches') : ''}
          </span>
          <button className="find-step" aria-label="Previous match" disabled={!hits.length} onClick={() => step(-1)}>
            <Icon d="M4 10l4-4 4 4" />
          </button>
          <button className="find-step" aria-label="Next match" disabled={!hits.length} onClick={() => step(1)}>
            <Icon d="M4 6l4 4 4-4" />
          </button>
          <button className="find-step find-close" aria-label="Close find" onClick={shut}>
            <Icon d="M4 4l8 8M12 4l-8 8" />
          </button>
        </div>
      )}
      <div className="reader-text" tabIndex={0} role="region" aria-label={`Text of ${name}`} ref={box} onScroll={look}>
        <div style={{position: 'relative', height: lines.length * LINE, paddingTop: first * LINE, minWidth: all ? undefined : `max(${wide}ch + 76px, ${measured}px)`}}>
          {[...drawn].sort((a, b) => a - b).map((n) => (
            <div className="reader-line" key={n} style={n < first || n >= last ? {position: 'absolute', top: n * LINE} : undefined}>
              <span className="reader-num" aria-hidden="true">{n + 1}</span>
              <span className="reader-code">{paint(lines[n], n)}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}
