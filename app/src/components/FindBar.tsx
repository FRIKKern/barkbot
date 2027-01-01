// Command+F (Ctrl+F off a Mac): a find bar over the open conversation. Typing marks every match in
// the bubbles, file names and answered cards (case-insensitive), the current one ringed and scrolled into view,
// with '3 of 7' beside the field. Enter and Shift+Enter (or the bar's Down and Up) step, wrapping;
// so do Command+G and Shift+Command+G (Ctrl off a Mac) while the bar is open, wherever the focus is.
// Escape or the Close button closes it, clears the marks and puts the focus on the message with the
// current match; with no match, back where it was before Command+F (Prompt, the transcript, a
// message), if that is still in the page. Escape is taken, so Shell's Escape
// leaves the panel open.
// A second Command+F while the bar has the focus is the browser's own find. Not drawn until opened.
// With one match, a step goes back to it, wherever the conversation has been scrolled to.
// While the bar is open, Jump to latest and a letter typed on a message or a button come back to the field (toFind.ts), not to
// Prompt: Enter there would send what stands in it.
// The last search is kept for the page's life: Command+F reopens on it, selected, its marks and count
// back, so Enter finds it again and typing replaces it. Picking another bot draws the page anew
// (Home is keyed by the bot): a bar open then stays open on the new page, with its words, and
// searches that bot's conversation, the focus left where the pick put it.
import {useEffect, useLayoutEffect, useRef, useState} from 'react'
import {Icon} from './Composer'
import {rowOf, topOf} from '../chat/scroll-kept'
import type {StoredWord} from '../chat/stored-known'
import {centerInTranscript, finishFind, inSight, matchShown, mayShowCarriedMatch, watchCentering} from './reveal'
import {goTo, standOn} from './oneMessage'
import {takeEscape} from './takeEscape'
import {FIND_EVENT} from './toFind'
import {findText, foldText} from './findText'

// Each file's name stands alone, apart from its size, its actions and the message's words.
const AREAS = '.transcript .bubble-text, .transcript .qcard, .transcript .file-card .file-label'
const SKIP = 'button, .sr-only, .code-status'
const AREA = '.bubble-text, .qcard, .file-label'

// A change find could see: inside a bubble's text or a card, or one that adds or takes away one.
// The working line's words and its seconds counter change every step and every second: not one.
function touchesAreas(r: MutationRecord): boolean {
  const at = r.target instanceof Element ? r.target : r.target.parentElement
  if (at?.closest(AREA)) return true
  const has = (n: Node) => n instanceof Element && (n.matches(AREA) || !!n.querySelector(AREA))
  return [...r.addedNodes].some(has) || [...r.removedNodes].some(has)
}

// Inline formatting leaves a run whole. A real line end (including a table cell's br) is
// searchable whitespace. Blocks and skipped content end a run, even an empty button.
const BLOCK = 'p, li, pre, h1, h2, h3, h4, h5, h6, blockquote, td, th, div, section, hr'
type Part = {node: Text; from: number; to: number}
type Run = {text: string; index: ReturnType<typeof foldText>; parts: Part[]}
type Spot = {area: Element; runs: Run[]; start: number; end: number}
const wordsOf = (runs: Run[]) => runs.map((r) => r.text).join('\n')
function readArea(area: Element, old?: Run[]) {
  const runs: Run[] = []
  let text = '', parts: Part[] = []
  const finish = () => {
    const prior = old?.[runs.length]
    if (parts.length) runs.push({text, parts, index: prior?.text === text ? prior.index : foldText(text)})
    text = ''
    parts = []
  }
  const walk = (parent: Element) => {
    for (const n of parent.childNodes) {
      if (n instanceof Text && n.length) {
        parts.push({node: n, from: text.length, to: text.length + n.length})
        text += n.data
      } else if (n instanceof Element) {
        if (n.matches(SKIP)) finish()
        else if (n.tagName === 'BR') text += '\n'
        else if (n.matches(BLOCK)) {
          finish()
          walk(n)
          finish()
        } else walk(n)
      }
    }
  }
  walk(area)
  finish()
  return runs
}

// Read the page on the first search and after mutations. On a keystroke even the text
// nodes of a long transcript stay untouched. A replaced area has a new element as its key.
function findRanges(query: string, areas: Map<Element, Run[]>, dirty?: Set<Element>, spots: Spot[] = []) {
  if ((dirty && areas.size) || (query && !areas.size)) {
    const before = new Map(areas)
    areas.clear()
    for (const area of document.querySelectorAll(AREAS)) {
      const old = before.get(area)
      areas.set(area, old && !dirty?.has(area) ? old : readArea(area, old))
    }
  }
  const q = foldText(query).text, out: Range[] = []
  if (!q) return out
  let offset = 0
  for (const [area, runs] of areas) for (const [n, {parts, index}] of runs.entries()) {
    offset = n ? offset + runs[n - 1].text.length + 1 : 0
    let i = 0
    for (const {start, end} of findText(index, q)) {
      while (i < parts.length && parts[i].to <= start) i++
      if (i === parts.length || parts[i].from >= end) continue // just a br
      let j = i
      while (j + 1 < parts.length && parts[j + 1].from < end) j++
      const r = document.createRange()
      r.setStart(parts[i].node, Math.max(0, start - parts[i].from))
      r.setEnd(parts[j].node, Math.min(end - parts[j].from, parts[j].node.length))
      out.push(r)
      spots.push({area, runs, start: offset + start, end: offset + end})
    }
  }
  return out
}

/** Room left beside a match brought into sight in a box of its own, in px. */
const BESIDE = 24
/** How far a box of its own goes to have `from`..`to` between its edges: not at all when it is there already. A match wider than the
 *  box shows its beginning. */
function stepTo(from: number, to: number, first: number, last: number) {
  const room = Math.max(0, Math.min(BESIDE, (last - first - (to - from)) / 2))
  if (from < first) return from - first - room
  return to > last ? Math.min(to - last + room, from - first - room) : 0
}
// A match may stand in a box that scrolls by itself: off to the side in a wide table or code block, or further down in a plan that
// waits for an answer. The conversation's own scroll cannot bring it out, so each such box round it is scrolled first, inmost first.
// Only for a match just asked for: somebody who moves the box after that is left alone.
function bringOutOfBoxes(transcript: HTMLElement, match: HTMLElement | Range, node: Node | null) {
  for (let e = node?.parentElement; e && e !== transcript; e = e.parentElement) {
    if (!(e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight)) continue
    const {overflowX, overflowY} = getComputedStyle(e)
    const scrolls = (overflow: string) => overflow === 'auto' || overflow === 'scroll'
    if (!scrolls(overflowX) && !scrolls(overflowY)) continue
    const r = match.getBoundingClientRect(), box = e.getBoundingClientRect()
    const left = box.left + e.clientLeft, top = box.top + e.clientTop
    const across = scrolls(overflowX) ? stepTo(r.left, r.right, left, left + e.clientWidth) : 0
    const down = scrolls(overflowY) ? stepTo(r.top, r.bottom, top, top + e.clientHeight) : 0
    if (across) e.scrollLeft += across
    if (down) e.scrollTop += down
  }
}

// Wrapping cuts the original Range. A match can span a coloured keyword and its name,
// or a file's stem and extension. Measure from the first marked letter to the last.
function markedRange(marks: HTMLElement[]) {
  const r = document.createRange()
  r.setStartBefore(marks[0])
  r.setEndAfter(marks[marks.length - 1])
  return r
}

// Only the current file name or decision detail, only while cut. Its width can change with the window or panel.
function revealName(line: HTMLElement, hit: Range) {
  const stem = line.querySelector<HTMLElement>('.file-base') ?? line
  const clear = () => {
    line.scrollLeft = 0
    line.removeAttribute('data-find')
  }
  const reveal = () => {
    if (!line.isConnected) return
    // On widening, try the normal layout again. A split stem may still have its old fitted width.
    if (line.hasAttribute('data-find') && line.scrollWidth <= line.clientWidth) clear()
    if (!line.hasAttribute('data-find') && stem.scrollWidth <= stem.clientWidth && line.scrollWidth <= line.clientWidth) return
    line.setAttribute('data-find', '')
    const r = hit.getBoundingClientRect(), box = line.getBoundingClientRect()
    line.scrollLeft += stepTo(r.left, r.right, box.left, box.right)
  }
  reveal()
  const watch = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(reveal)
  watch?.observe(line)
  return () => {
    watch?.disconnect()
    clear()
  }
}

// Marks with the CSS Custom Highlight API: nothing is added to the page, so copied text and React's
// own nodes stay as they are.
type Registry = {set: (name: string, h: unknown) => void; delete: (name: string) => void}
const page = globalThis as unknown as {CSS?: {highlights?: Registry}; Highlight?: new (...r: Range[]) => {add(r: Range): void}}
const highlights = () => (page.CSS?.highlights && page.Highlight ? {reg: page.CSS.highlights, Mark: page.Highlight} : null)

// Without it, each matched text node is cut into pieces with <mark>s after it, and put back whole
// (its own text, the pieces gone) before the next search: React keeps the node it made. A match over
// several nodes is a mark in each. Every piece is read before any node is cut: cutting moves the
// live Ranges.
type Cut = {node: Text; data: string; left: string; added: Node[]}
type Piece = {start: number; end: number; id: number}
function wrap(ranges: Range[], marks: HTMLElement[][]): Cut[] {
  const byNode = new Map<Text, Piece[]>()
  ranges.forEach((r, k) => {
    const walk = document.createTreeWalker(r.commonAncestorContainer, NodeFilter.SHOW_TEXT)
    walk.currentNode = r.startContainer
    for (let n: Text | null = r.startContainer as Text; n; n = n === r.endContainer ? null : (walk.nextNode() as Text | null)) {
      const start = n === r.startContainer ? r.startOffset : 0
      const end = n === r.endContainer ? r.endOffset : n.length
      if (end <= start) continue
      const pieces = byNode.get(n) ?? []
      pieces.push({start, end, id: k})
      byNode.set(n, pieces)
    }
  })
  const cuts: Cut[] = []
  for (const [node, ps] of byNode) {
    const data = node.data
    const added: Node[] = []
    let from = ps[0].start
    for (const p of ps) {
      if (p.start > from) added.push(document.createTextNode(data.slice(from, p.start)))
      const m = document.createElement('mark')
      m.className = 'find-mark'
      ;(marks[p.id] ??= []).push(m)
      m.textContent = data.slice(p.start, p.end)
      added.push(m)
      from = p.end
    }
    if (from < data.length) added.push(document.createTextNode(data.slice(from)))
    const left = data.slice(0, ps[0].start)
    node.data = left
    const fragment = document.createDocumentFragment()
    for (const piece of added) fragment.appendChild(piece)
    node.after(fragment)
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

// The bar's state for the page's life, read when a bar is drawn anew.
const kept = {open: false, query: ''}

export function FindBar({stored, between}: {stored?: StoredWord; between?: boolean}) {
  const [open, setOpen] = useState(() => kept.open)
  const [query, setQuery] = useState(() => kept.query)
  useEffect(() => {
    kept.open = open
    kept.query = query
  }, [open, query])
  const searching = open && !between
  // The stream has no end marker. A gap of more than a second in a replay can look like its end.
  const known = stored === undefined || stored === 'known'
  const [checked, setChecked] = useState(false)
  const [hits, setHits] = useState(0)
  // The words that count is of: the page can be drawn with new words before they are searched for.
  const [counted, setCounted] = useState<string | null>(null)
  const count = searching && counted === query ? hits : 0
  const [at, setAt] = useState(0)
  // The page changes under the bar (a reply streaming in): each change searches again.
  const [turn, setTurn] = useState(0)
  const field = useRef<HTMLInputElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const cuts = useRef<Cut[]>([])
  const areas = useRef(new Map<Element, Run[]>())
  const spots = useRef<Spot[]>([])
  const dirty = useRef(new Set<Element>())
  const result = useRef<{query: string | null; found: Range[]; marks: HTMLElement[][]; active: HTMLElement[]} | null>(null)
  const watcher = useRef<MutationObserver | null>(null)
  const changed = (records: MutationRecord[]) => {
    for (const r of records) {
      const area = (r.target instanceof Element ? r.target : r.target.parentElement)?.closest(AREA)
      if (area) dirty.current.add(area)
    }
    result.current = null
  }
  // Moves the watch to the transcript now in the page, if it is not the one watched.
  const follow = useRef(() => {})
  // Drawn open on a new page (a pick): the field does not take the focus.
  const quiet = useRef(kept.open)
  // A pick carries the words and marks. Typing or stepping asks to go there on this bot.
  const carried = useRef(!!kept.query)
  // The match last brought into view: a change in the page (turn) searches again but does not scroll.
  const shown = useRef('')
  const cancelJump = useRef<(() => boolean) | undefined>(undefined)
  // The text (or the mark) of the current match: closing puts the focus on its message.
  const match = useRef<Node | null>(null)
  const file = useRef<HTMLElement | null>(null)
  // Where the focus was when Command+F opened the bar: it goes back there on close when nothing matches.
  const before = useRef<HTMLElement | null>(null)
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

  const reading = useRef<{cancel: () => void; restore: () => boolean} | null>(null)

  const close = () => {
    quiet.current = false
    setOpen(false)
    setAt(0)
    shown.current = ''
    cancelJump.current?.()
    const back = before.current
    before.current = null
    // An empty field is a miss at once: its count is drawn a moment after the marks are gone, and Escape can come between.
    const missed = searching && (query === '' || counted === query) && count === 0
    const resumed = finishFind(document.querySelector<HTMLElement>('.transcript'), missed)
    // A match in a card that waits for an answer is in no message.
    if (goTo(match.current)) return
    const returned = resumed || (missed && reading.current?.restore())
    if (back?.isConnected) back.focus({preventScroll: !!returned})
  }
  // Reopened on the last search: its words selected before any key reaches the field.
  useLayoutEffect(() => {
    if (!open || quiet.current) return
    field.current?.select()
    // Keep one place before even the selected words can move it. A bar carried to another bot has none.
    const log = bar.current?.parentElement?.querySelector<HTMLElement>('.transcript')
    if (!log) return
    const at = Math.abs(log.scrollHeight - log.clientHeight - log.scrollTop) < 2 ? 'end' : topOf(log)
    if (!at) return
    const watch = watchCentering(log)
    const restore = () => {
      if (!watch.moved() || log !== document.querySelector('.transcript')) return false
      const top = log.scrollTop
      if (at === 'end') log.scrollTop = log.scrollHeight
      else {
        const row = rowOf(log, at.key)
        if (!row) return false
        log.scrollTop = top + row.getBoundingClientRect().top - log.getBoundingClientRect().top - at.offset
      }
      if (log.scrollTop === top) return false
      matchShown(true)
      return true
    }
    reading.current = {cancel: watch.cancel, restore}
    return () => {
      watch.cancel()
      reading.current = null
    }
  }, [open])
  const step = (by: number) => {
    if (count) carried.current = false
    if (count === 1) {
      shown.current = ''
      setTurn((t) => t + 1)
    }
    setAt((i) => (count ? (i + by + count) % count : 0))
  }

  useEffect(() => {
    const show = () => {
      if (!bar.current) carried.current = false
      const from = document.activeElement
      before.current = from instanceof HTMLElement && from !== document.body ? from : null
      quiet.current = false
      setOpen(true)
      requestAnimationFrame(() => {
        field.current?.focus()
        field.current?.select()
      })
    }
    const onKey = (e: KeyboardEvent) => {
      // A Command+F already taken (Settings' search) is left alone.
      if (e.key.toLowerCase() !== 'f' || !(mac ? e.metaKey : e.ctrlKey) || e.altKey || e.shiftKey || e.isComposing || e.defaultPrevented) return
      // A second Command+F from the bar itself: the browser's own find.
      if (bar.current?.contains(document.activeElement)) return
      // Leave the key to the browser's own find over a viewer or a dialog. Go to bot leaves the
      // conversation active, but taking focus from its field would strand its Escape key.
      if (document.querySelector('.transcript')?.closest('[inert]') || document.querySelector('[aria-modal=true]')) return
      e.preventDefault()
      // Neither Find bar should take focus from a menu. Its row needs the next Escape.
      if (document.querySelector('[role=menu]')) return
      show()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener(FIND_EVENT, show)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener(FIND_EVENT, show)
    }
  }, [mac])

  // Command+G and Shift+Command+G, the standard Find Next and Previous keys, step while the bar is
  // open, also with the focus on a message or Prompt. Left alone behind an open viewer or reader.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'g' || !(mac ? e.metaKey : e.ctrlKey) || e.altKey || e.isComposing || e.defaultPrevented) return
      if (document.querySelector('.transcript')?.closest('[inert]')) return
      e.preventDefault()
      step(e.shiftKey ? -1 : 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, count, mac])

  // Search, mark and bring the current match into view.
  useEffect(() => {
    const pending = watcher.current?.takeRecords()
    if (pending?.length) changed(pending)
    const hl = highlights()
    let same = -1
    if (!searching || !result.current || result.current.query !== query) {
      unwrap(cuts.current)
      cuts.current = []
      if (!searching) areas.current.clear()
      const old = spots.current[at]
      spots.current = []
      const found = searching ? findRanges(query, areas.current, result.current ? undefined : dirty.current, spots.current) : []
      if (old && shown.current === `${query}\n${at}` && areas.current.has(old.area)) {
        const was = wordsOf(old.runs), now = wordsOf(areas.current.get(old.area)!)
        const ahead = !now.startsWith(was) && now.endsWith(was.slice(old.start))
        const start = ahead ? now.length - was.length + old.start : now.startsWith(was.slice(0, old.end)) ? old.start : -1
        same = spots.current.findIndex((s) => s.area === old.area && s.start === start)
      }
      dirty.current.clear()
      const marks: HTMLElement[][] = []
      if (hl) {
        hl.reg.delete('find')
        if (found.length) {
          const all = new hl.Mark()
          for (const r of found) all.add(r)
          hl.reg.set('find', all)
        }
      } else if (found.length) cuts.current = wrap(found, marks)
      result.current = {query: searching ? query : null, found, marks, active: []}
    }
    const {found, marks, active} = result.current
    setHits(found.length)
    setCounted(searching ? query : null)
    // The last rows can be drawn together with 'known'. Check pending changes before reporting a miss.
    setChecked(searching && known)
    const i = same >= 0 ? same : found.length ? Math.min(at, found.length - 1) : 0
    if (i !== at) setAt(i)
    if (hl) {
      hl.reg.delete('find-current')
      if (found.length) hl.reg.set('find-current', new hl.Mark(found[i]))
    } else {
      for (const m of active) m.classList.remove('find-current')
      result.current.active = marks[i] ?? []
      for (const m of result.current.active) m.classList.add('find-current')
    }
    // The bar's own marks are not a change to search again for; a transcript put in place before
    // them was searched just now, and is watched from here on.
    watcher.current?.takeRecords()
    follow.current()
    const cur = hl ? found[i] : marks[i]?.[0]
    match.current = cur instanceof Range ? cur.startContainer : (cur ?? null)
    const line = match.current?.parentElement?.closest('.file-label, .decided-detail')
    const previous = file.current
    file.current = line instanceof HTMLElement ? line : null
    let clearName: (() => void) | undefined
    // Measure all pieces across the name. Center on the first mark so removing it stops the scroll.
    if (file.current && cur) clearName = revealName(file.current, cur instanceof Range ? cur : markedRange(marks[i]))
    const which = `${query}\n${i}`
    if (same >= 0) shown.current = which
    if (cur && shown.current === which && previous === file.current) return clearName
    const waited = cancelJump.current?.() // the match before this one was still to be looked for once more
    cancelJump.current = undefined
    shown.current = cur ? which : ''
    const transcript = document.querySelector<HTMLElement>('.transcript')
    if (!cur || !transcript || (carried.current && !mayShowCarriedMatch())) return clearName
    standOn(match.current)
    if (!file.current) bringOutOfBoxes(transcript, marks[i]?.length > 1 ? markedRange(marks[i]) : cur, match.current)
    const away = !inSight(transcript, cur)
    if (away) cancelJump.current = centerInTranscript(transcript, cur)
    const stopped = matchShown(away)
    if (stopped) reading.current?.cancel()
    // In the middle of Jump to latest the page can be behind the browser: the match is looked for once more when all stands still.
    // So is one asked for before that look came: the page may be behind still.
    if (!away && (stopped || waited)) cancelJump.current = centerInTranscript(transcript, cur, false, () => matchShown(true))
    return clearName
  }, [searching, query, at, turn, known])

  // Watch the transcript while the bar is open, and the box it sits in: a pick puts a new transcript
  // in the old one's place (the empty one while it leaves, then the new bot's), so the watch moves to
  // it and the bar searches again. A change outside the searched areas (the working line) is let be.
  useEffect(() => {
    const box = bar.current?.parentElement
    if (!open || !box) return
    let log: Element | null = null
    const seen = new MutationObserver((records) => {
      // The box's own children change when a pick puts a new transcript in place: always looked at.
      if (!records.some((r) => r.target === box || touchesAreas(r))) return
      if (log !== document.querySelector('.transcript')) setCounted(null)
      changed(records)
      follow.current()
      setTurn((t) => t + 1)
    })
    follow.current = () => {
      const now = document.querySelector('.transcript')
      if (now === log) return
      log = now
      seen.disconnect()
      seen.observe(box, {childList: true})
      if (log) seen.observe(log, {subtree: true, childList: true, characterData: true})
    }
    follow.current()
    watcher.current = seen
    return () => {
      seen.disconnect()
      watcher.current = null
      follow.current = () => {}
    }
  }, [open])

  // Gone with the bar: the marks too.
  useEffect(
    () => () => {
      cancelJump.current?.()
      unwrap(cuts.current)
      cuts.current = []
      result.current = null
      highlights()?.reg.delete('find')
      highlights()?.reg.delete('find-current')
    },
    [],
  )

  if (!open) return null
  const miss = stored === 'failed' ? 'Not loaded' : known && checked ? 'No matches' : ''
  return (
    <div className="find-bar" role="search" aria-label="Find in conversation" ref={bar}>
      <input
        ref={field}
        className="find-field"
        autoFocus={!quiet.current}
        aria-label="Find in conversation"
        placeholder="Find"
        value={query}
        onChange={(e) => {
          carried.current = false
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
        {!between && query && counted === query ? (count ? `${at + 1} of ${count}` : miss) : ''}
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
      <EscapeTaken onEscape={close} bar={bar} />
    </div>
  )
}

// Escape while the bar is open closes it and is taken before Shell's own Escape (the panel's) sees
// it. An open menu or dialog keeps its own, and so does a field outside the bar (takeEscape.ts).
function EscapeTaken({onEscape, bar}: {onEscape: () => void; bar: {current: HTMLElement | null}}) {
  const fn = useRef(onEscape)
  fn.current = onEscape
  useEffect(() => takeEscape(() => bar.current, () => fn.current()), [bar])
  return null
}
