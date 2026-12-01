// Find in the conversation: Command+F (Ctrl+F off a Mac) opens a small bar over the transcript.
// Every case-insensitive match in the bubbles and answered cards is marked, the current one marked
// stronger and scrolled into view, with "2 of 7" beside the field. Enter and Shift+Enter (and the
// bar's arrows) step, wrapping; Escape closes it and clears the marks, and is taken, so Shell's
// Escape leaves the details panel open. A second Command+F with the bar focused is the browser's.
// Marks are CSS Custom Highlights, so the transcript's DOM (React's) is never touched and a copy
// holds no extra markup; where the API is missing the current match is the page's selection.
import {useCallback, useEffect, useRef, useState, type KeyboardEvent} from 'react'
import {Icon} from './Composer'

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
const hasHighlights = () => typeof CSS !== 'undefined' && 'highlights' in CSS && typeof Highlight === 'function'

// Every match of `q` in the transcript's turns, as ranges in document order.
function rangesFor(log: Element | null, q: string): Range[] {
  if (!log || !q) return []
  const want = q.toLowerCase()
  const out: Range[] = []
  for (const turn of log.querySelectorAll('.turn')) {
    // Words only a screen reader hears (a bubble's "You" or the bot's name) are not on screen to find.
    const walk = document.createTreeWalker(turn, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement?.closest('.sr-only, [aria-hidden="true"]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    })
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const text = (n.nodeValue ?? '').toLowerCase()
      for (let i = text.indexOf(want); i >= 0; i = text.indexOf(want, i + want.length)) {
        const r = document.createRange()
        r.setStart(n, i)
        r.setEnd(n, i + want.length)
        out.push(r)
      }
    }
  }
  return out
}

function clearMarks() {
  if (!hasHighlights()) return
  CSS.highlights.delete('find-match')
  CSS.highlights.delete('find-current')
}

export function FindBar() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [at, setAt] = useState(0)
  const [ranges, setRanges] = useState<Range[]>([])
  const bar = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const from = useRef<HTMLElement | null>(null)
  const log = () => bar.current?.closest('.convo')?.querySelector('[role=log]') ?? null

  // Command+F opens the bar and focuses its field; with the field already focused the browser's find runs.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'f' || !(MAC ? e.metaKey : e.ctrlKey) || e.altKey || e.shiftKey || e.isComposing) return
      if (bar.current?.contains(document.activeElement)) return
      if (document.querySelector('[role=dialog]:not(.preview), [role=menu], [role=listbox]')) return
      e.preventDefault()
      from.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      setOpen(true)
      requestAnimationFrame(() => {
        field.current?.focus()
        field.current?.select()
      })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const current = ranges.length ? Math.min(at, ranges.length - 1) : -1
  // Only a step or a new query moves the view, not the conversation changing under the bar. This
  // runs before the search below, so a new query's move waits for that query's matches.
  const move = useRef(false)
  useEffect(() => {
    if (!move.current || current < 0) return
    move.current = false
    const r = ranges[current]
    r.startContainer.parentElement?.scrollIntoView({block: 'center'})
    if (!hasHighlights()) {
      const sel = getSelection()
      sel?.removeAllRanges()
      sel?.addRange(r)
    }
  }, [ranges, current])

  // The matches for a new query, the first one current; found again as the conversation changes.
  useEffect(() => {
    if (!open) return
    const el = log()
    move.current = true
    setAt(0)
    setRanges(rangesFor(el, query))
    if (!el) return
    const mo = new MutationObserver(() => setRanges(rangesFor(el, query)))
    mo.observe(el, {subtree: true, childList: true, characterData: true})
    return () => mo.disconnect()
  }, [open, query])

  // Marks: all matches, and the current one on top.
  useEffect(() => {
    if (!open || current < 0) return clearMarks()
    if (hasHighlights()) {
      CSS.highlights.set('find-match', new Highlight(...ranges))
      CSS.highlights.set('find-current', new Highlight(ranges[current]))
    }
    return clearMarks
  }, [open, ranges, current])

  const step = useCallback((by: number) => {
    if (!ranges.length) return
    move.current = true
    setAt((a) => (Math.min(a, ranges.length - 1) + by + ranges.length) % ranges.length)
  }, [ranges.length])
  const close = () => {
    setOpen(false)
    setQuery('')
    clearMarks()
    const back = from.current
    from.current = null
    ;(back?.isConnected ? back : (log() as HTMLElement | null))?.focus()
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Escape') {
      e.preventDefault()
      close()
    } else if (e.key === 'Enter') {
      e.preventDefault()
      step(e.shiftKey ? -1 : 1)
    }
  }

  if (!open) return null
  return (
    <div ref={bar} className="find-bar" role="search" aria-label="Find in conversation">
      <input ref={field} className="find-field" aria-label="Find in conversation" placeholder="Find" value={query} spellCheck={false} onChange={(e) => setQuery(e.target.value)} onKeyDown={onKey} />
      <span className="find-count" role="status" aria-live="polite">
        {query ? `${current + 1} of ${ranges.length}` : ''}
      </span>
      <button className="find-step" aria-label="Previous match" disabled={!ranges.length} onClick={() => step(-1)}>
        <Icon d="M4 10l4-4 4 4" />
      </button>
      <button className="find-step" aria-label="Next match" disabled={!ranges.length} onClick={() => step(1)}>
        <Icon d="M4 6l4 4 4-4" />
      </button>
      <button className="find-step" aria-label="Close find" onClick={close}>
        <Icon d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
      </button>
    </div>
  )
}
