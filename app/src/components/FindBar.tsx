import {useEffect, useRef, useState} from 'react'
import {Icon} from './Composer'

// Find in the conversation: Command+F (Ctrl+F off a Mac) opens a small bar over the transcript.
// Typing marks every match in the bubbles and answered cards (case-insensitive) with the CSS Custom
// Highlight API, so nothing is added to the conversation's DOM and a copy takes no marks; the
// current match is find-current and scrolled into view. Enter, Shift+Enter, Up and Down step,
// wrapping. Escape closes it and is taken (Shell's Escape leaves the panel open). A second
// Command+F with the focus in the bar is the browser's own find. Not drawn until opened.
// Where the Highlight API is missing, the current match is the page's selection instead.

const SCOPE = '.bubble-text, .qcard'
const log = () => document.querySelector('main.convo [role=log]')
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform)
const marks = () => (typeof Highlight === 'function' && typeof CSS !== 'undefined' && CSS.highlights ? CSS.highlights : null)

function findIn(query: string): Range[] {
  const box = log()
  if (!box || !query) return []
  const re = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')
  const out: Range[] = []
  for (const root of box.querySelectorAll(SCOPE)) {
    if (root.parentElement?.closest(SCOPE)) continue
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (n.parentElement?.closest('.sr-only')) continue
      const text = n.nodeValue ?? ''
      re.lastIndex = 0
      for (let m = re.exec(text); m; m = re.exec(text)) {
        const r = document.createRange()
        r.setStart(n, m.index)
        r.setEnd(n, m.index + m[0].length)
        out.push(r)
      }
    }
  }
  return out
}

// Scrolls the transcript so the match sits in its middle, unless it is already clear of the header and composer.
function show(r: Range | undefined) {
  const box = log()
  if (!r || !box) return
  const a = r.getBoundingClientRect()
  const b = box.getBoundingClientRect()
  if (a.top >= b.top + 64 && a.bottom <= b.bottom - 64) return
  box.scrollTop += a.top - (b.top + b.height / 2)
}

export function FindBar() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<Range[]>([])
  const [at, setAt] = useState(0)
  const bar = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const from = useRef<Element | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'f' || e.altKey || e.shiftKey || e.isComposing || e.defaultPrevented) return
      if (isMac() ? !e.metaKey || e.ctrlKey : !e.ctrlKey || e.metaKey) return
      if (bar.current?.contains(document.activeElement)) return
      e.preventDefault()
      if (!bar.current) from.current = document.activeElement
      setOpen(true)
      field.current?.focus()
      field.current?.select()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => {
    if (open) field.current?.focus()
  }, [open])

  // Every match, again whenever the conversation changes (a reply streaming in); only a new query jumps.
  useEffect(() => {
    if (!open) return
    const first = findIn(query)
    setFound(first)
    setAt(0)
    show(first[0])
    const watch = new MutationObserver((rs) => {
      if (rs.every((r) => bar.current?.contains(r.target))) return
      const f = findIn(query)
      setFound(f)
      setAt((a) => Math.min(a, Math.max(0, f.length - 1)))
    })
    const convo = document.querySelector('main.convo')
    if (convo) watch.observe(convo, {childList: true, subtree: true, characterData: true})
    return () => watch.disconnect()
  }, [open, query])

  useEffect(() => {
    const h = marks()
    const cur = found[at]
    if (!h) {
      if (cur) getSelection()?.setBaseAndExtent(cur.startContainer, cur.startOffset, cur.endContainer, cur.endOffset)
      return
    }
    if (found.length) h.set('find-match', new Highlight(...found))
    if (cur) {
      const now = new Highlight(cur)
      now.priority = 1
      h.set('find-current', now)
    }
    return () => {
      h.delete('find-match')
      h.delete('find-current')
    }
  }, [found, at])

  const step = (d: number) => {
    if (!found.length) return
    const n = (at + d + found.length) % found.length
    setAt(n)
    show(found[n])
  }
  const close = () => {
    setOpen(false)
    setFound([])
    if (!marks()) getSelection()?.removeAllRanges()
    const f = from.current
    if (f instanceof HTMLElement && f.isConnected) f.focus()
  }

  if (!open) return null
  return (
    <div
      className="find-bar"
      role="search"
      ref={bar}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return
        if (e.key === 'Escape') {
          e.preventDefault()
          close()
        } else if (e.key === 'Enter' && e.target === field.current) {
          e.preventDefault()
          step(e.shiftKey ? -1 : 1)
        }
      }}
    >
      <input ref={field} type="text" aria-label="Find in conversation" placeholder="Find" spellCheck={false} value={query} onChange={(e) => setQuery(e.target.value)} />
      <span className="find-count" aria-live="polite">
        {query ? `${found.length ? at + 1 : 0} of ${found.length}` : ''}
      </span>
      <button type="button" aria-label="Previous match" disabled={!found.length} onClick={() => step(-1)}>
        <Icon d="M4 10l4-4 4 4" />
      </button>
      <button type="button" aria-label="Next match" disabled={!found.length} onClick={() => step(1)}>
        <Icon d="M4 6l4 4 4-4" />
      </button>
      <button type="button" aria-label="Close find" onClick={close}>
        <Icon d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
      </button>
    </div>
  )
}
