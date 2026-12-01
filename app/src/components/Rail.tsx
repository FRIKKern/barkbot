// The rail: the main bot, the pinned bots, New Bot, Connect apps, the account (fixture rail, 0..88).
import {useEffect, useRef, useState, type KeyboardEvent, type ReactNode} from 'react'
import type {Scene} from './Shell'
import {Icon} from './Composer'
import {Face, type Looks} from './parts'
import {Preview, Tooltip, useHover} from './tips'

// A working bot's tile says so in its name, last: "Oracle, Working", "Oracle, Unread activity,
// Working" (traces say-hi, storage). Nothing else on the tile changes while it works.
// Not for the bot that is open: on 0.79.3 its tile never says Working (traces/2026-11-09-long-
// answer.json, no rail change in the whole turn). UNVERIFIED on 0.79.3 for a bot that is not
// open: that label comes from the 0.79.2 traces of 2026-11-08 and waits for a re-record.
// A bot with unread activity gets a dot on its face and ", Unread activity" in its name
// (trace say-hi-2 at 5071.6 ms). Where "Main Bot" goes in that order is not captured; it stays first.
// Every bot is known by its id: picking, the current tile, Working and Unread. `names`: bots the
// person renamed (details panel), by id, shown in place of their own name (rename trace: the tile
// label follows on Enter). Two bots may share a name and stay two bots.
export function Rail({scene, onPick, working = [], unread = [], names = {}}: {scene: Scene; onPick?: (id: string) => void; working?: string[]; unread?: string[]; names?: Record<string, string>}) {
  const shown = (b: {id: string; name: string}) => names[b.id] ?? b.name
  const active = scene.active ?? ''
  const busy = (id: string, label: string) => [label, unread.includes(id) && 'Unread activity', working.includes(id) && id !== active && 'Working'].filter(Boolean).join(', ')
  const main = scene.bots.find((b) => b.main)
  const pinned = scene.bots.filter((b) => !b.main)
  // The pinned bots in the order the person gave them (Option+Up/Down or a drag), kept in this
  // browser by bot id; a bot not in it (just made) goes last, a removed one is not shown.
  const [kept, keep] = useKeptOrder()
  const place = (id: string) => (kept.includes(id) ? kept.indexOf(id) : kept.length)
  const others = pinned.map((b, i) => ({b, i})).sort((x, y) => place(x.b.id) - place(y.b.id) || x.i - y.i).map((x) => x.b)
  const [said, say] = useState('')
  const [dragged, setDragged] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const refocus = useRef<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const id = refocus.current
    refocus.current = null
    if (id) listRef.current?.querySelector<HTMLButtonElement>(`.rail-tile[data-bot="${CSS.escape(id)}"]`)?.focus()
  })
  // Moves a pinned bot to place `to` (0 the first pinned) and says its new place for screen readers.
  const move = (id: string, to: number) => {
    const ids = others.map((b) => b.id).filter((x) => x !== id)
    const at = Math.max(0, Math.min(ids.length, to))
    ids.splice(at, 0, id)
    keep(ids)
    const b = others.find((x) => x.id === id)
    if (b) say(`${shown(b)}, place ${at + 1} of ${ids.length} in Pinned Bots`)
  }
  const held = useCommandHeld()
  // ⌘1 on the main bot, ⌘2 on the first pinned bot, and so on (trace say-hi; only two bots captured).
  // Only ⌘1 to ⌘9: no key presses ⌘10, and it does not fit the hint box.
  const hint = (i: number) => (held && i < 9 ? `⌘${i + 1}` : undefined)
  // ⌘1 to ⌘9 pick the bot whose hint they are, in the hints' own order.
  const order = [...(main ? [main] : []), ...others].map((b) => b.id)
  useCommandDigit(order, onPick)
  // One Tab stop among the bot tiles, the open bot's (the first tile if none is open), so Tab leaves
  // the rail in one step. Down and Up move the focus to the next and previous tile, Home and End to
  // the first and last, no wrap; they open nothing. Enter or Space opens the focused bot as a press does.
  const stop = order.includes(active) ? active : order[0]
  const walk = (e: KeyboardEvent<HTMLElement>) => {
    // Option+Up and Option+Down move the focused pinned bot one place; the focus stays on it.
    if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.nativeEvent.isComposing && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      const id = (e.target as HTMLElement).closest?.('.rail-list .rail-tile')?.getAttribute('data-bot')
      const at = others.findIndex((b) => b.id === id)
      if (!id || at < 0) return
      e.preventDefault()
      const to = at + (e.key === 'ArrowUp' ? -1 : 1)
      if (to < 0 || to >= others.length) return
      refocus.current = id
      move(id, to)
      return
    }
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.nativeEvent.isComposing) return
    const tiles = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('.rail-tile:not(.rail-me)')]
    const at = tiles.indexOf(e.target as HTMLButtonElement)
    if (at < 0) return
    const last = tiles.length - 1
    const to = ({ArrowDown: Math.min(last, at + 1), ArrowUp: Math.max(0, at - 1), Home: 0, End: last} as Record<string, number>)[e.key]
    if (to === undefined) return
    e.preventDefault()
    tiles[to]?.focus()
  }
  return (
    <aside className="rail" aria-label="Bots" onKeyDown={walk}>
      <div className="rail-main">
        {main && (
          <Tile id={main.id} shown={shown(main)} label={busy(main.id, `${shown(main)}, Main Bot`)} current={main.id === active} line={scene.previews?.[main.id]} onPick={onPick} unread={unread.includes(main.id)} hint={hint(0)} stop={main.id === stop}>
            <span className="face face-main" />
            <span className="badge" role="img" aria-label="Main Bot" />
          </Tile>
        )}
      </div>
      <div className="rail-rule" />
      <div className="rail-list" role="list" aria-label="Pinned Bots" ref={listRef}>
        {others.map((b, i) => (
          <div
            role="listitem"
            key={b.id}
            className={[dragged === b.id && 'rail-dragged', over === b.id && dragged && dragged !== b.id && (others.findIndex((x) => x.id === dragged) < i ? 'rail-drop-after' : 'rail-drop-before')].filter(Boolean).join(' ') || undefined}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = 'move'
              e.dataTransfer.setData('application/x-barkbot-bot', b.id)
              setDragged(b.id)
            }}
            onDragOver={(e) => {
              if (!dragged) return
              e.preventDefault()
              e.dataTransfer.dropEffect = 'move'
              if (over !== b.id) setOver(b.id)
            }}
            onDrop={(e) => {
              if (!dragged) return
              e.preventDefault()
              if (dragged !== b.id) move(dragged, i)
              setDragged(null)
              setOver(null)
            }}
            onDragEnd={() => {
              setDragged(null)
              setOver(null)
            }}
          >
            <Tile pinned id={b.id} shown={shown(b)} label={busy(b.id, shown(b))} current={b.id === active} line={scene.previews?.[b.id]} onPick={onPick} unread={unread.includes(b.id)} hint={hint(main ? i + 1 : i)} stop={b.id === stop} looks={{shape: b.shape, colour: b.colour}}>
              <Face size={34} shape={b.shape} colour={b.colour} />
            </Tile>
          </div>
        ))}
      </div>
      <span className="rail-said" role="status" aria-live="polite">
        {said}
      </span>
      <div className="rail-foot">
        <div className="rail-slot">
          <IconTip label="New Bot">
            <Icon d="M8 2.5v11M2.5 8h11" />
          </IconTip>
        </div>
        <div className="rail-slot">
          <IconTip label="Connect apps">
            <Icon d="M2.5 2.5h4v4h-4zM9.5 2.5h4v4h-4zM2.5 9.5h4v4h-4zM11.5 9v5M9 11.5h5" />
          </IconTip>
        </div>
        <div className="rail-account">
          <button className="rail-tile rail-me" aria-label="Open account menu" aria-haspopup="menu">
            <span className="me" />
          </button>
        </div>
      </div>
    </aside>
  )
}

// A bot's tile; the pointer on it brings up the bot's chat preview (oracle-hover-bot-tile-2).
function Tile({pinned, id, shown, label, current, line, onPick, unread, hint, stop, looks, children}: {pinned?: boolean; id: string; shown: string; label: string; current?: boolean; line?: string; onPick?: (id: string) => void; unread?: boolean; hint?: string; stop?: boolean; looks?: Looks; children: ReactNode}) {
  const h = useHover()
  const ref = useRef<HTMLButtonElement>(null)
  // With many bots the list scrolls: the open bot's tile is brought into view, as after ⌘ and a digit.
  useEffect(() => {
    if (current) ref.current?.scrollIntoView({block: 'nearest'})
  }, [current])
  // Command (or Ctrl) and a click, or a middle click, opens the bot's page in a new tab as a link
  // would, and this tab stays on the bot it shows: two bots can be watched side by side.
  const away = () => window.open(`/?bot=${encodeURIComponent(id)}`, '_blank', 'noopener')
  return (
    <>
      <button
        ref={ref}
        className="rail-tile"
        data-bot={pinned ? id : undefined}
        aria-label={label}
        aria-current={current ? 'page' : undefined}
        tabIndex={stop ? 0 : -1}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey) away()
          else onPick?.(id)
        }}
        // A middle press starts no autoscroll on the tile; its auxclick opens the new tab.
        onMouseDown={(e) => e.button === 1 && e.preventDefault()}
        onAuxClick={(e) => {
          if (e.button === 1) away()
        }}
        {...h.on}
      >
        {children}
        {unread && <span className="unread" role="status" aria-label="Unread activity" />}
        {hint && <span className="rail-hint">{hint}</span>}
      </button>
      <Preview box={h.box} name={shown} line={line ?? ''} looks={looks} />
    </>
  )
}

// New Bot, Connect apps: a round icon whose name shows above it on hover (oracle-hover-new-bot, -connect-apps).
function IconTip({label, children}: {label: string; children: ReactNode}) {
  const h = useHover({focus: true})
  return (
    <>
      <button className="rail-icon" aria-label={label} {...h.on}>
        {children}
      </button>
      <Tooltip box={h.box}>{label}</Tooltip>
    </>
  )
}

// The pinned bots' order, kept in this browser by bot id. Read after the first paint, so the server's
// page and the first client render agree; blocked storage keeps the order for the page's life only.
const ORDER_KEY = 'barkbot.rail.order'
function useKeptOrder(): [string[], (ids: string[]) => void] {
  const [ids, setIds] = useState<string[]>([])
  useEffect(() => {
    try {
      const got = JSON.parse(window.localStorage.getItem(ORDER_KEY) ?? '[]')
      if (Array.isArray(got)) setIds(got.filter((x): x is string => typeof x === 'string'))
    } catch {}
  }, [])
  const keep = (next: string[]) => {
    setIds(next)
    try {
      window.localStorage.setItem(ORDER_KEY, JSON.stringify(next))
    } catch {}
  }
  return [ids, keep]
}

// A dialog, menu or list is open: ⌘ and a digit do nothing then, so no hint shows either.
const BLOCKED = '[role=dialog]:not(.preview), [role=menu], [role=listbox]'
const blocked = () => !!document.querySelector(BLOCKED)

// While ⌘ is held the bot tiles show their shortcut; letting go, or the window losing focus, hides
// them in the same frame (trace say-hi: added at 7129.1 and 9990.2 ms, removed at 8752.9 and
// 11214.1, opacity 1 from the first sample, no fade). The keys themselves: useCommandDigit.
// Not while a dialog, menu or list is open; a ⌘ key that opens one (⌘, opens Settings) with ⌘
// still held hides them once it is drawn.
function useCommandHeld() {
  const [held, setHeld] = useState(false)
  useEffect(() => {
    let frame = 0
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Meta') setHeld(!blocked())
      else if (e.metaKey) {
        cancelAnimationFrame(frame)
        frame = requestAnimationFrame(() => blocked() && setHeld(false))
      }
    }
    const up = (e: KeyboardEvent) => e.key === 'Meta' && setHeld(false)
    const off = () => setHeld(false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', off)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', off)
    }
  }, [])
  return held
}

// ⌘ and a digit picks that bot as a tile press does: ⌘1 the first tile, ⌘2 the next, up to ⌘9.
// The digit never reaches Prompt. A digit past the last bot, a digit without ⌘ (or with another
// modifier), or any key while a dialog, menu or list is open does nothing.
function useCommandDigit(ids: string[], onPick?: (id: string) => void) {
  const now = useRef({ids, onPick})
  now.current = {ids, onPick}
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (!e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.isComposing || e.defaultPrevented) return
      if (!/^[1-9]$/.test(e.key)) return
      if (blocked()) return
      const {ids, onPick} = now.current
      const id = ids[Number(e.key) - 1]
      if (!id || !onPick) return
      e.preventDefault()
      onPick(id)
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])
}
