// Command+F (Ctrl+F off a Mac): a find bar over the open conversation. Typing marks every match in
// the bubbles and answered cards (case-insensitive), the current one ringed and scrolled into view,
// with '3 of 7' beside the field. Enter and Shift+Enter (or the bar's Down and Up) step, wrapping;
// Escape or the Close button closes it, clears the marks and puts the focus back where it was before
// Command+F (Prompt, the transcript), if that is still in the page. Escape is taken, so Shell's Escape
// leaves the panel open.
// A second Command+F while the bar has the focus is the browser's own find. Not drawn until opened.
import {useEffect, useRef, useState} from 'react'
import {Icon} from './Composer'

// Where a match may be: a bubble's text and an answered card, never a button's label or the
// screen reader's speaker name.
const AREAS = '.transcript .bubble-text, .transcript .qcard'
const SKIP = 'button, .sr-only'

// Bold, a link or a code block's coloured words split a line into several text nodes: each area's
// nodes are read as one string, so a match may run across them ('const a' in a ts block). A new block
// (a paragraph, a list item, a cell) or a skipped node starts a new run, so two paragraphs never join.
const BLOCK = 'p, li, pre, td, th, h1, h2, h3, h4, h5, h6, blockquote, div, dt, dd, summary, figcaption'
const BREAK = '\0'

function findRanges(query: string): Range[] {
  const q = query.toLowerCase()
  if (!q) return []
  const out: Range[] = []
  for (const area of document.querySelectorAll(AREAS)) {
    const walk = document.createTreeWalker(area, NodeFilter.SHOW_TEXT)
    const segs: {node: Text; at: number}[] = []
    let text = ''
    let block: Element | null | undefined
    for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
      if (!n.parentElement || n.parentElement.closest(SKIP)) {
        text += BREAK
        block = undefined
        continue
      }
      if (!n.data) continue
      const own = n.parentElement.closest(BLOCK)
      if (block !== undefined && own !== block) text += BREAK
      block = own
      segs.push({node: n, at: text.length})
      // A letter whose lower case is longer (İ) would shift every offset after it: kept as it is.
      const low = n.data.toLowerCase()
      text += low.length === n.data.length ? low : n.data
    }
    // The node holding character i (the last one before i for a match's end).
    const seg = (i: number, end: boolean) => {
      let k = 0
      while (k + 1 < segs.length && (end ? segs[k + 1].at < i : segs[k + 1].at <= i)) k++
      return segs[k]
    }
    for (let at = text.indexOf(q); at >= 0; at = text.indexOf(q, at + q.length)) {
      const from = seg(at, false)
      const to = seg(at + q.length, true)
      const r = document.createRange()
      r.setStart(from.node, at - from.at)
      r.setEnd(to.node, at + q.length - to.at)
      out.push(r)
    }
  }
  return out
}

// Marks with the CSS Custom Highlight API: nothing is added to the page, so copied text and React's
// own nodes stay as they are.
type Registry = {set: (name: string, h: unknown) => void; delete: (name: string) => void}
const page = globalThis as unknown as {CSS?: {highlights?: Registry}; Highlight?: new (...r: Range[]) => unknown}
const highlights = () => (page.CSS?.highlights && page.Highlight ? {reg: page.CSS.highlights, Mark: page.Highlight} : null)

// Without it, each matched text node is cut into pieces with <mark>s after it, and put back whole
// (its own text, the pieces gone) before the next search: React keeps the node it made. A match over
// several nodes gets a <mark> in each.
type Cut = {node: Text; data: string; left: string; added: Node[]}
type Piece = {from: number; to: number; i: number}
function pieces(r: Range, i: number): [Text, Piece][] {
  const start = r.startContainer as Text
  const end = r.endContainer as Text
  if (start === end) return [[start, {from: r.startOffset, to: r.endOffset, i}]]
  const out: [Text, Piece][] = []
  const walk = document.createTreeWalker(r.commonAncestorContainer, NodeFilter.SHOW_TEXT)
  walk.currentNode = start
  for (let n: Text | null = start; n; n = n === end ? null : (walk.nextNode() as Text | null)) {
    const from = n === start ? r.startOffset : 0
    const to = n === end ? r.endOffset : n.data.length
    if (to > from) out.push([n, {from, to, i}])
  }
  return out
}
function wrap(ranges: Range[], current: number): Cut[] {
  const byNode = new Map<Text, Piece[]>()
  ranges.forEach((r, i) => pieces(r, i).forEach(([node, p]) => byNode.set(node, [...(byNode.get(node) ?? []), p])))
  const cuts: Cut[] = []
  for (const [node, ps] of byNode) {
    const data = node.data
    const added: Node[] = []
    let from = ps[0].from
    for (const p of ps) {
      if (p.from > from) added.push(document.createTextNode(data.slice(from, p.from)))
      const m = document.createElement('mark')
      m.className = p.i === current ? 'find-mark find-current' : 'find-mark'
      m.textContent = data.slice(p.from, p.to)
      added.push(m)
      from = p.to
    }
    if (from < data.length) added.push(document.createTextNode(data.slice(from)))
    const left = data.slice(0, ps[0].from)
    node.data = left
    node.after(...added)
    cuts.push({node, data, left, added})
  }
  return cuts
}
function unwrap(cuts: Cut[]) {
  for (const c of cuts) {
    c.added.forEach((n) => n.parentNode?.removeChild(n))
    // A node React has written since keeps React's text.
    if (c.node.data === c.left) c.node.data = c.data
  }
}

export function FindBar() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [count, setCount] = useState(0)
  const [at, setAt] = useState(0)
  // The page changes under the bar (a reply streaming in): each change searches again.
  const [turn, setTurn] = useState(0)
  const field = useRef<HTMLInputElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const cuts = useRef<Cut[]>([])
  const watcher = useRef<MutationObserver | null>(null)
  // The match last brought into view: a change in the page (turn) searches again but does not scroll.
  const shown = useRef('')
  // Where the focus was when Command+F opened the bar: it goes back there on close.
  const before = useRef<HTMLElement | null>(null)
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

  const close = () => {
    setOpen(false)
    setQuery('')
    shown.current = ''
    const back = before.current
    before.current = null
    if (back?.isConnected) back.focus()
  }
  const step = (by: number) => setAt((i) => (count ? (i + by + count) % count : 0))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A Command+F already taken (Settings' search) is left alone.
      if (e.key.toLowerCase() !== 'f' || !(mac ? e.metaKey : e.ctrlKey) || e.altKey || e.shiftKey || e.isComposing || e.defaultPrevented) return
      // A second Command+F from the bar itself: the browser's own find.
      if (bar.current?.contains(document.activeElement)) return
      e.preventDefault()
      const from = document.activeElement
      before.current = from instanceof HTMLElement && from !== document.body ? from : null
      setOpen(true)
      requestAnimationFrame(() => field.current?.select())
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mac])

  // Search, mark and bring the current match into view.
  useEffect(() => {
    unwrap(cuts.current)
    cuts.current = []
    const found = open ? findRanges(query) : []
    setCount(found.length)
    const i = found.length ? Math.min(at, found.length - 1) : 0
    if (i !== at) setAt(i)
    const hl = highlights()
    if (hl) {
      hl.reg.delete('find')
      hl.reg.delete('find-current')
      if (found.length) {
        hl.reg.set('find', new hl.Mark(...found))
        hl.reg.set('find-current', new hl.Mark(found[i]))
      }
    } else if (found.length) cuts.current = wrap(found, i)
    // The bar's own marks are not a change to search again for.
    watcher.current?.takeRecords()
    const cur = found[i]
    const which = `${query}\n${i}`
    if (cur && shown.current !== which) {
      shown.current = which
      const box = cur.getBoundingClientRect()
      const view = document.querySelector('.transcript')?.getBoundingClientRect()
      if (!view || box.top < view.top + 60 || box.bottom > view.bottom - 80) cur.startContainer.parentElement?.scrollIntoView({block: 'center'})
    }
  }, [open, query, at, turn])

  // Watch the transcript while the bar is open.
  useEffect(() => {
    const log = document.querySelector('.transcript')
    if (!open || !log) return
    const seen = new MutationObserver(() => setTurn((t) => t + 1))
    seen.observe(log, {subtree: true, childList: true, characterData: true})
    watcher.current = seen
    return () => {
      seen.disconnect()
      watcher.current = null
    }
  }, [open])

  // Gone with the bar: the marks too.
  useEffect(
    () => () => {
      unwrap(cuts.current)
      highlights()?.reg.delete('find')
      highlights()?.reg.delete('find-current')
    },
    [],
  )

  if (!open) return null
  return (
    <div className="find-bar" role="search" aria-label="Find in conversation" ref={bar}>
      <input
        ref={field}
        className="find-field"
        autoFocus
        aria-label="Find in conversation"
        placeholder="Find"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setAt(0)
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Enter') {
            e.preventDefault()
            step(e.shiftKey ? -1 : 1)
          }
        }}
      />
      <span className="find-count" aria-live="polite">
        {query ? (count ? `${at + 1} of ${count}` : 'No matches') : ''}
      </span>
      <button className="find-step" aria-label="Previous match" disabled={!count} onClick={() => step(-1)}>
        <Icon d="M4 10l4-4 4 4" />
      </button>
      <button className="find-step" aria-label="Next match" disabled={!count} onClick={() => step(1)}>
        <Icon d="M4 6l4 4 4-4" />
      </button>
      <button className="find-step find-close" aria-label="Close find" onClick={close}>
        <Icon d="M4 4l8 8M12 4l-8 8" />
      </button>
      <EscapeTaken onEscape={close} />
    </div>
  )
}

// Escape while the bar is open closes it and is taken before Shell's own Escape (the panel's) sees
// it: a capture listener runs ahead of every bubbling one. An open menu or dialog keeps its own.
function EscapeTaken({onEscape}: {onEscape: () => void}) {
  const fn = useRef(onEscape)
  fn.current = onEscape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return
      if (document.querySelector('[role=dialog]:not(.preview), [role=menu], [role=listbox]')) return
      e.preventDefault()
      fn.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])
  return null
}
