// Find in the conversation: Command+F (Ctrl+F off a Mac) opens a small bar at the top of the
// conversation. Typing marks every match in the bubbles and answered cards, case-insensitive, the
// current one stronger and scrolled into view, "3 of 7" beside the field. Enter and Shift+Enter (and
// the Up and Down buttons) step through them, wrapping; Escape closes it and is taken, so Shell's
// Escape leaves the details panel open. A second Command+F with the focus in the bar is the
// browser's own find. Marks use the CSS Custom Highlight API and never touch the DOM React owns;
// where it is missing the count and the scroll still work. Nothing is drawn until it is opened.
import {useCallback, useEffect, useRef, useState} from 'react'
import {Icon} from './Composer'

const log = () => document.querySelector<HTMLElement>('main.convo > [role=log]')

// Every match of `query` in the conversation's bubbles and answered cards, in reading order. The
// live Allow/Deny card, buttons and hidden parts are not conversation text.
function findAll(query: string): Range[] {
  const root = log()
  const q = query.toLocaleLowerCase()
  if (!root || !q) return []
  const out: Range[] = []
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => {
      const p = n.parentElement
      return p?.closest('.turn:not(.turn-ask)') && !p.closest('button, [aria-hidden="true"]') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT
    },
  })
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const text = (n.nodeValue ?? '').toLocaleLowerCase()
    for (let at = text.indexOf(q); at >= 0; at = text.indexOf(q, at + q.length)) {
      const r = document.createRange()
      r.setStart(n, at)
      r.setEnd(n, at + q.length)
      out.push(r)
    }
  }
  return out
}

type Registry = {set(name: string, h: unknown): void; delete(name: string): void}
const highlights = () => (typeof CSS !== 'undefined' && 'highlights' in CSS ? (CSS as unknown as {highlights: Registry}).highlights : null)
const HighlightOf = () => (globalThis as unknown as {Highlight?: new (...r: Range[]) => unknown}).Highlight

function paint(ranges: Range[], at: number) {
  const reg = highlights()
  const H = HighlightOf()
  if (!reg || !H) return
  reg.set('find-match', new H(...ranges))
  if (ranges[at]) reg.set('find-current', new H(ranges[at]))
  else reg.delete('find-current')
}
function unpaint() {
  highlights()?.delete('find-match')
  highlights()?.delete('find-current')
}

const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

export function FindBar() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [at, setAt] = useState(0)
  // Each step is counted, so a step that lands on the same match (one in all) scrolls it back too.
  const [steps, setSteps] = useState(0)
  // The matches and the words they were found for: a step scrolls only once they agree.
  const [found, setFound] = useState<{q: string; ranges: Range[]}>({q: '', ranges: []})
  const ranges = found.ranges
  const field = useRef<HTMLInputElement>(null)
  const from = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'f' || e.altKey || e.shiftKey || e.isComposing || e.defaultPrevented) return
      if (isMac() ? !e.metaKey || e.ctrlKey : !e.ctrlKey || e.metaKey) return
      // A second Command+F in the bar is the browser's own find.
      if (field.current && document.activeElement === field.current) return
      e.preventDefault()
      if (!field.current) from.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      setOpen(true)
      requestAnimationFrame(() => field.current?.select())
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // The matches, found again when the words change or the conversation does (a reply landing).
  useEffect(() => {
    if (!open) return
    const again = () => setFound({q: query, ranges: findAll(query)})
    again()
    const root = log()
    if (!root || typeof MutationObserver === 'undefined') return
    const watch = new MutationObserver(again)
    watch.observe(root, {childList: true, subtree: true, characterData: true})
    return () => watch.disconnect()
  }, [open, query])
  useEffect(() => setAt(0), [query])
  const current = ranges.length ? Math.min(at, ranges.length - 1) : -1

  useEffect(() => {
    if (!open) return unpaint()
    paint(ranges, current)
    return unpaint
  }, [open, ranges, current])
  // Only a step (or new words) scrolls; a reply landing does not pull the view away.
  const scrolled = useRef<string | null>(null)
  useEffect(() => {
    const step = `${query}\n${steps}`
    if (current < 0 || found.q !== query || scrolled.current === step) return
    scrolled.current = step
    const el = ranges[current].startContainer.parentElement
    el?.scrollIntoView({block: 'center'})
  }, [found, ranges, current, query, steps])

  const stepBy = useCallback((d: number) => {
    setAt((a) => (ranges.length ? (Math.min(a, ranges.length - 1) + d + ranges.length) % ranges.length : 0))
    setSteps((n) => n + 1)
  }, [ranges.length])
  const close = () => {
    setOpen(false)
    setQuery('')
    scrolled.current = null
    const back = from.current
    from.current = null
    if (back?.isConnected) back.focus()
    else log()?.focus()
  }

  if (!open) return null
  return (
    <div className="find-bar" role="search">
      <input
        ref={field}
        className="find-field"
        aria-label="Find in conversation"
        placeholder="Find"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Escape') {
            e.preventDefault()
            close()
          } else if (e.key === 'Enter') {
            e.preventDefault()
            stepBy(e.shiftKey ? -1 : 1)
          }
        }}
      />
      <span className="find-count" role="status" aria-live="polite">
        {query ? (ranges.length ? `${current + 1} of ${ranges.length}` : 'No matches') : ''}
      </span>
      <button className="find-step" aria-label="Previous match" disabled={!ranges.length} onClick={() => stepBy(-1)}>
        <Icon d="M4 10l4-4 4 4" />
      </button>
      <button className="find-step" aria-label="Next match" disabled={!ranges.length} onClick={() => stepBy(1)}>
        <Icon d="M4 6l4 4 4-4" />
      </button>
      <button className="find-step" aria-label="Close find" onClick={close}>
        <Icon d="M4 4l8 8M12 4l-8 8" />
      </button>
    </div>
  )
}
