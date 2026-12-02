// Find in the conversation: Command+F (Ctrl+F off a Mac) opens a small bar at the top of the
// conversation. Typing marks every match in the bubbles and answered cards (case-insensitive), the
// current one picked out and scrolled into view, "3 of 7" beside the field. Enter and Shift+Enter (and
// the bar's Up and Down) step to the next and previous match, wrapping. Escape closes it and clears
// the marks, and is taken, so Shell's Escape leaves the details panel open. A second Command+F with
// the focus in the bar lets the browser's own find run. Nothing is drawn until it is opened.
// The marks are CSS Custom Highlights (styles/convo.css ::highlight): the page's text is never
// rewrapped, so React's nodes and a copy stay as they were. A browser without them still counts,
// steps and scrolls.
import {useCallback, useEffect, useRef, useState} from 'react'

const WHERE = '.transcript .bubble-text, .transcript .turn-card'
type Registry = {set(name: string, h: object): void; delete(name: string): void}
type HighlightCtor = new (...ranges: Range[]) => object
const marks = (): {reg: Registry; Highlight: HighlightCtor} | null => {
  const reg = typeof CSS !== 'undefined' ? (CSS as unknown as {highlights?: Registry}).highlights : undefined
  const Highlight = (globalThis as unknown as {Highlight?: HighlightCtor}).Highlight
  return reg && Highlight ? {reg, Highlight} : null
}
const clearMarks = () => {
  const m = marks()
  m?.reg.delete('find-match')
  m?.reg.delete('find-current')
}
const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform)

// Every match of `q` in the conversation's text, in reading order, as ranges.
function findAll(q: string): Range[] {
  if (!q) return []
  const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')
  const out: Range[] = []
  for (const root of document.querySelectorAll(WHERE)) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const text = n.nodeValue ?? ''
      for (const m of text.matchAll(re)) {
        const r = document.createRange()
        const i = m.index ?? 0
        r.setStart(n, i)
        r.setEnd(n, i + m[0].length)
        out.push(r)
      }
    }
  }
  return out
}

export function FindBar() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [count, setCount] = useState(0)
  const [at, setAtState] = useState(0)
  const atRef = useRef(0)
  const setAt = (i: number) => setAtState((atRef.current = i))
  const field = useRef<HTMLInputElement>(null)
  const ranges = useRef<Range[]>([])
  const back = useRef<HTMLElement | null>(null)

  const close = useCallback(() => {
    setOpen(false)
    setQuery('')
    ranges.current = []
    setCount(0)
    setAt(0)
    clearMarks()
    const to = back.current
    if (to?.isConnected) to.focus()
  }, [])

  // Command+F opens the bar (or takes the focus back to it); the focus already in it lets the
  // browser's find run. Escape, anywhere while it is open, closes it unless something took it first.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing) return
      const inBar = !!field.current && document.activeElement === field.current
      if (e.key === 'Escape') {
        if (!open || e.defaultPrevented) return
        if (!inBar && document.querySelector('[role=dialog]:not(.preview), [role=menu], [role=listbox]')) return
        e.preventDefault()
        close()
        return
      }
      const cmd = isMac() ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey
      if (!cmd || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'f' || e.defaultPrevented) return
      if (inBar) return
      if (document.querySelector('[role=dialog]:not(.preview), [role=menu], [role=listbox]')) return
      e.preventDefault()
      if (!open) back.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
      setOpen(true)
      requestAnimationFrame(() => field.current?.select())
      field.current?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, close])

  useEffect(() => {
    if (open) field.current?.focus()
  }, [open])

  // Draw the marks, the current one apart; `show` scrolls the current one into view.
  const paint = useCallback((list: Range[], i: number, show: boolean) => {
    const m = marks()
    if (m) {
      m.reg.set('find-match', new m.Highlight(...list.filter((_, j) => j !== i)))
      m.reg.set('find-current', new m.Highlight(...(list[i] ? [list[i]] : [])))
    }
    if (show && list[i]) {
      const el = list[i].startContainer.parentElement
      el?.scrollIntoView({block: 'center', inline: 'nearest'})
    }
  }, [])

  // A new query finds again from the first match; the conversation changing under an open bar
  // (a reply streaming in) finds again and keeps the place, without scrolling.
  useEffect(() => {
    if (!open) return
    const run = (show: boolean, keep: boolean) => {
      const list = findAll(query)
      ranges.current = list
      setCount(list.length)
      const i = keep ? Math.min(atRef.current, Math.max(0, list.length - 1)) : 0
      setAt(i)
      paint(list, i, show)
    }
    run(true, false)
    const log = document.querySelector('.transcript')
    if (!log) return
    const watch = new MutationObserver(() => run(false, true))
    watch.observe(log, {childList: true, subtree: true, characterData: true})
    return () => watch.disconnect()
  }, [open, query, paint])

  useEffect(() => clearMarks, [])

  const step = (by: number) => {
    const n = ranges.current.length
    if (!n) return
    const i = (atRef.current + by + n) % n
    setAt(i)
    paint(ranges.current, i, true)
  }

  if (!open) return null
  return (
    <div className="find-bar" role="search" aria-label="Find in conversation">
      <input
        ref={field}
        className="find-field"
        type="text"
        aria-label="Find in conversation"
        placeholder="Find"
        value={query}
        spellCheck={false}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
          e.preventDefault()
          step(e.shiftKey ? -1 : 1)
        }}
      />
      <span className="find-count" aria-live="polite">
        {query ? `${count ? at + 1 : 0} of ${count}` : ''}
      </span>
      <button type="button" className="find-step" aria-label="Previous match" disabled={!count} onClick={() => step(-1)}>
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4 10l4-4 4 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <button type="button" className="find-step" aria-label="Next match" disabled={!count} onClick={() => step(1)}>
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <button type="button" className="find-step" aria-label="Close find" onClick={close}>
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  )
}
