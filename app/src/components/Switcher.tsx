// Go to bot (ours; the oracle has none): ⌘K opens a box listing every bot in rail order, the Main Bot
// first and renamed bots by their new name. Typing narrows it by name, its words in any order, case
// and accents aside (matchWords, as Library and Connect apps: 'zoe' finds Zoë); Up and Down move the
// highlighted row; Enter opens that bot as a tile press does; Escape, ⌘K once more or a press outside
// closes it and gives the focus back. ⌘ and a digit stop at 9, so this is how the 14th bot is reached.
// It opens on `last`, the bot open before this one (Shell.tsx lastBot), so ⌘K then Enter goes back to
// it; with no other bot opened since the load, or that bot not listed, on the first row.
// The mouse moves the highlight only when a person moves it. The box opens, scrolls and narrows under a mouse that
// lies still, and Enter would else open the bot that came to lie under it. A turn of the wheel over the list is a person's
// too: the row that comes in under the mouse is lit, or the lit one would be out of sight and Enter open that. Any key ends it,
// also while a trackpad rolls on by itself: the wheel counts again once it has rested.
import {useEffect, useLayoutEffect, useRef, useState} from 'react'
import type {SceneBot} from './Shell'
import {promptHere, resumeBox} from './Composer'
import {arrange, useRailOrder} from '../chat/railOrder'
import {colourName, searchRows} from './overlays/data'
import {Face} from './parts'
import {byHand} from './tips'
import {toBox} from './toFind'

// Not while a dialog, menu or list is open (as Rail.tsx's ⌘ and a digit).
const BLOCKED = '[role=dialog]:not(.preview), [role=menu], [role=listbox]'

// The open box for the page's life, as Find's bar (FindBar.tsx). A bot's page that arrives makes all of this anew: the box
// closed under the person's hands, and the rest of the name and its Enter went to that bot's message box.
const SHUT = {open: false, query: '', selected: null as string | null, from: null as HTMLElement | null}
let box = SHUT

export function Switcher({bots, names, waiting, last, onPick}: {bots: SceneBot[]; names: Record<string, string>; waiting: string[]; last?: () => string | undefined; onPick: (id: string) => void}) {
  const [open, setOpen] = useState(() => box.open)
  const [query, setQuery] = useState(() => box.query)
  // Keep the bot's id across pages. A bot above it may be missing from the next read.
  const [selected, setSelected] = useState(() => box.selected)
  // A pending pick changes which bot to offer on ⌘K, even before the new page arrives.
  const latestLast = useRef(last)
  useLayoutEffect(() => { latestLast.current = last }, [last])
  const from = useRef(box.from)
  const list = useRef<HTMLDivElement>(null)
  const wheeled = useRef(false) // what moved the list last was the wheel, not a key
  const turned = useRef(0) // when the wheel last turned
  // The pinned bots as the rail orders them (Option+Up/Down or a drag, chat/railOrder.ts).
  const kept = useRailOrder()
  useLayoutEffect(() => {
    const now = (box = open ? {open, query, selected, from: from.current} : SHUT)
    // Gone with no new page in its place (the bots could not be read): it does not open by itself with a later one.
    return () => queueMicrotask(() => {
      if (box === now) box = SHUT
    })
  }, [open, query, selected])
  const close = () => {
    setOpen(false)
    if (from.current?.isConnected) return from.current.focus()
    // It went with the page before: the new page's message box, the caret after its words, or Find while that is open.
    const prompt = promptHere()
    toBox(prompt)
    if (prompt) resumeBox(prompt, null)
  }
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (!e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.isComposing || e.defaultPrevented) return
      if (e.key.toLowerCase() !== 'k') return
      // Before BLOCKED: the open box is a dialog itself. A key held down closes or opens it once.
      if (!box.open && document.querySelector(BLOCKED)) return
      e.preventDefault()
      if (e.repeat) return
      if (box.open) return close()
      from.current = document.activeElement as HTMLElement | null
      setQuery('')
      setSelected(latestLast.current?.() ?? null)
      wheeled.current = false
      setOpen(true)
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])
  // The highlighted row is kept in view as Up and Down move it; only the list scrolls (see Rail.tsx Tile).
  useEffect(() => {
    const l = list.current
    const row = l?.querySelector<HTMLElement>('[aria-selected=true]')
    if (!l || !row) return
    if (row.offsetTop < l.scrollTop) l.scrollTop = row.offsetTop
    else if (row.offsetTop + row.offsetHeight > l.scrollTop + l.clientHeight) l.scrollTop = row.offsetTop + row.offsetHeight - l.clientHeight
  })
  if (!open) return null
  // Count namesakes before filtering. A run of spaces shows as one, and a separate accent looks the same as a joined one.
  // Even different descriptions can look alike when shortened, so the number always has its own room.
  const groups = new Map<string, number>()
  const ordered = [...bots.filter((b) => b.main), ...arrange(bots.filter((b) => !b.main), kept)].map((b) => {
    const name = names[b.id] ?? b.name
    const group = name.trim().replace(/[ \t\r\n]+/g, ' ').toLowerCase().normalize('NFC')
    const place = (groups.get(group) ?? 0) + 1
    groups.set(group, place)
    return {...b, name, group, place}
  })
  const rows = searchRows(ordered, query, (b) => [b.name])
  const lit = rows.length ? Math.max(0, rows.findIndex((b) => b.id === selected)) : -1
  // A new search or a missing choice lights the first match. Remember that bot too.
  const highlighted = rows[lit]?.id ?? null
  if (selected !== highlighted) setSelected(highlighted)
  const go = (id: string) => {
    close()
    onPick(id)
  }
  return (
    <>
      <div className="switcher-scrim" onMouseDown={close} />
      <div className="switcher" role="dialog" aria-modal="true" aria-label="Go to bot">
        <input
          className="switcher-field"
          autoFocus
          role="combobox"
          aria-autocomplete="list"
          aria-expanded="true"
          aria-controls="switcher-list"
          aria-activedescendant={lit >= 0 ? `switcher-${lit}` : undefined}
          aria-label="Bot name"
          placeholder="Go to bot"
          value={query}
          onChange={(e) => {
            wheeled.current = false // words pasted or spoken come with no key
            setQuery(e.target.value)
            setSelected(null)
          }}
          onKeyDown={(e) => {
            wheeled.current = false
            if (e.nativeEvent.isComposing) return
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              const next = Math.max(0, Math.min(rows.length - 1, lit + (e.key === 'ArrowDown' ? 1 : -1)))
              setSelected(rows[next]?.id ?? null)
            } else if (e.key === 'Enter') {
              e.preventDefault()
              if (rows[lit]) go(rows[lit].id)
            } else if (e.key === 'Tab') {
              // The box is modal and the field is its one stop: Tab and Shift+Tab stay on it.
              e.preventDefault()
            } else if (e.key === 'Escape') {
              // Taken here, so Shell's Escape does not also close the details panel.
              e.preventDefault()
              close()
            }
          }}
        />
        <div ref={list} className="switcher-list" id="switcher-list" role="listbox" aria-label="Bots" onWheel={(e) => {
          if (e.timeStamp - turned.current > 200) wheeled.current = true
          turned.current = e.timeStamp
        }}>
          {rows.map((b, i) => {
            const status = waiting.includes(b.id) ? 'Waiting for you' : ''
            const total = groups.get(b.group)!
            const place = total > 1 ? `${b.place} of ${total}` : ''
            const looks = [b.colour && colourName(b.colour), b.shape].filter(Boolean).join(' ')
            const clue = [b.main && 'Main Bot', looks, b.description?.trim()].filter(Boolean).join(' · ')
            return (
              <div key={b.id} id={`switcher-${i}`} className={status ? 'switcher-row switcher-asking' : 'switcher-row'} role="option" aria-selected={i === lit}
                aria-label={place || status ? [b.name, place, place && clue, status].filter(Boolean).join(', ') : undefined}
                onMouseDown={(e) => e.preventDefault()} onPointerMove={() => i !== lit && byHand() && setSelected(b.id)}
                onMouseEnter={() => i !== lit && wheeled.current && setSelected(b.id)} onClick={() => go(b.id)}>
                {place ? (
                  <span className="switcher-pair">
                    <Face size={24} main={b.main} shape={b.shape} colour={b.colour} />
                    <span className="switcher-words">
                      <span>{b.name}</span>
                      {clue && <span className="switcher-clue">{clue}</span>}
                    </span>
                    <span className="switcher-place">{place}</span>
                  </span>
                ) : status ? <span className="switcher-name">{b.name}</span> : b.name}
                {status && <span className="switcher-waiting">{status}</span>}
              </div>
            )
          })}
        </div>
        <div className="switcher-none" role="status" aria-live="polite">{rows.length ? null : 'No bot by that name'}</div>
      </div>
    </>
  )
}
