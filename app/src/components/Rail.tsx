// The rail: the main bot, the pinned bots, New Bot, Connect apps, the account (fixture rail, 0..88).
import {memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode} from 'react'
import {useRouter} from '@tanstack/react-router'
import type {Scene} from './Shell'
import {Icon} from './Composer'
import {Face} from './parts'
import {Preview, Tooltip, useHover} from './tips'
import {agoWord} from '../chat/when'
import {useLocalDay} from './useLocalDay'
import {RailEdges} from './railEdges'
import {useTileMenu} from './TileMenu'
import {useHidden} from '../chat/hidden'
import {useHasWords} from '../chat/drafts'
import {useMuted} from '../chat/mute'
import {arrange, setRailOrder, useRailOrder} from '../chat/railOrder'

// A working bot's tile says so in its name, last: "Oracle, Working", "Oracle, Unread activity,
// Working" (traces say-hi, storage). Nothing else on the tile changes while it works.
// Not for the bot that is open: on 0.79.3 its tile never says Working (traces/2026-11-09-long-
// answer.json, no rail change in the whole turn). UNVERIFIED on 0.79.3 for a bot that is not
// open: that label comes from the 0.79.2 traces of 2026-11-08 and waits for a re-record.
// A bot with unread activity gets a dot on its face and ", Unread activity" in its name
// (trace say-hi-2 at 5071.6 ms). Where "Main Bot" goes in that order is not captured; it stays first.
// A bot that is not open and halts to ask (fleet state blocked) ends its label ', Waiting for you'
// and shows a mark on its face until it is idle or working again. Not captured on the oracle.
// Every bot is known by its id: picking, the current tile, Working and Unread. `names`: bots the
// person renamed (details panel), by id, shown in place of their own name (rename trace: the tile
// label follows on Enter). Two bots may share a name and stay two bots. `onRename`: the tile menu's
// Rename (TileMenu.tsx), by the bot's id. A bot whose desktop alerts are off in this browser
// (chat/mute.ts: its Activity tab or its tile menu) ends its label ', Alerts off' and shows a
// struck-out bell at its face's top-left. Not captured on the oracle.
export function Rail({scene, onPick, onRename, working = [], openWorking = false, waiting = [], unread = [], names = {}}: {scene: Scene; onPick?: (id: string) => void; onRename?: (id: string) => void; working?: string[]; openWorking?: boolean; waiting?: string[]; unread?: string[]; names?: Record<string, string>}) {
  const shown = (b: {id: string; name: string}) => names[b.id] ?? b.name
  const active = scene.active ?? ''
  // An unreachable computer leaves the fleet's last state behind. Keep Working in the open
  // bot's preview only for a turn the conversation itself still shows.
  const previewWorking = (id: string) => working.includes(id) && (id !== active || scene.computer !== 'Unreachable' || openWorking)
  const asking = (id: string) => waiting.includes(id) && id !== active
  const muted = useMuted()
  const busy = (id: string, label: string) => [label, unread.includes(id) && 'Unread activity', working.includes(id) && id !== active && 'Working', asking(id) && 'Waiting for you', muted.includes(id) && 'Alerts off'].filter(Boolean).join(', ')
  const main = scene.bots.find((b) => b.main)
  const notify = scene.prefs?.notify ?? true
  // A bot switched off in Settings > General > Bots in the rail has no tile and no ⌘ digit; its
  // unread activity shows as a dot on the account button instead (chat/hidden.ts). One opened anyway
  // (⌘K, a ?bot= link) keeps a dimmed tile labelled ', Hidden', still with no ⌘ digit, until
  // another bot is picked, so the rail's current tile and Tab stop stay on the open bot, and its unread
  // dot is on that tile, no longer on the account button (hidden-unread-dot.mjs). A hidden bot
  // that is not open and halts to ask puts the waiting mark on the account button in the same way,
  // until it is idle or working again. The button describes both marks, waiting first. Not captured on the oracle.
  const hidden = useHidden()
  // The pinned bots in the order kept in this browser (chat/railOrder.ts); ⌘ digits, Up and Down follow it.
  const pinned = arrange(scene.bots.filter((b) => !b.main), useRailOrder())
  // What a tile does goes by functions that stay the same from drawing to drawing, so they do not draw it again.
  const acts = useRef({onPick, onRename})
  acts.current = {onPick, onRename}
  const pick = useCallback((id: string) => acts.current.onPick?.(id), [])
  // Hand off once at commit. Let Composer take the server's words in layout before pick calls flushSync.
  useLayoutEffect(() => {
    const id = (window as Window & {barkbotTakePick?: () => string | undefined}).barkbotTakePick?.()
    if (id && id !== active && scene.bots.some((b) => b.id === id)) queueMicrotask(() => pick(id))
  }, [])
  const rename = useCallback((id: string) => acts.current.onRename?.(id), [])
  // The transcript's day change leaves the rail untouched. Refresh even on an idle page,
  // so a new age draws its tile and any open preview again.
  useLocalDay()
  const now = new Date()
  const ago = (id: string) => {
    const when = scene.previewTimes?.[id]
    return when ? agoWord(when, now) : null
  }
  const others = pinned.filter((b) => !hidden.includes(b.id) || b.id === active)
  const hiddenUnread = scene.bots.some((b) => !b.main && hidden.includes(b.id) && b.id !== active && unread.includes(b.id))
  const hiddenWaiting = scene.bots.some((b) => !b.main && hidden.includes(b.id) && asking(b.id))
  const waitingLabel = hiddenWaiting ? 'Waiting for you in a hidden bot' : undefined
  const unreadLabel = hiddenUnread ? 'Unread activity in a hidden bot' : undefined
  const accountDescription = [waitingLabel, unreadLabel].filter(Boolean).join(', ') || undefined
  const held = useCommandHeld()
  const listRef = useRef<HTMLDivElement>(null)
  // ⌘1 on the main bot, ⌘2 on the first pinned bot, and so on (trace say-hi; only two bots captured).
  // Only ⌘1 to ⌘9: no key presses ⌘10, and it does not fit the hint box.
  const hint = (i: number) => (held && i < 9 ? `⌘${i + 1}` : undefined)
  // ⌘1 to ⌘9 pick the bot whose hint they are, in the hints' own order.
  const order = [...(main ? [main] : []), ...others].map((b) => b.id).filter((id) => !hidden.includes(id))
  useCommandDigit(order, onPick)
  // One Tab stop among the bot tiles, the open bot's (the first tile if none is open), so Tab leaves
  // the rail in one step. Down and Up move the focus to the next and previous tile, Home and End to
  // the first and last, no wrap; they open nothing. Enter or Space opens the focused bot as a press does.
  const stop = active === main?.id || others.some((b) => b.id === active) ? active : order[0]
  // Option+Up or Option+Down on a pinned tile, or a drag onto another, moves that bot to the other's
  // place (before it going up, after it going down); the Main Bot stays first. A screen reader hears
  // the new place. Not captured on the oracle.
  const [said, setSaid] = useState('')
  const [drag, setDrag] = useState<{id: string; over?: string} | null>(null)
  const refocus = useRef<string | null>(null)
  const move = (id: string, target: string) => {
    const ids = pinned.map((b) => b.id)
    const from = ids.indexOf(id)
    const to = ids.indexOf(target)
    const bot = pinned[from]
    if (!bot || to < 0 || from === to) return false
    ids.splice(from, 1)
    ids.splice(to, 0, id)
    setRailOrder(ids)
    // Counted among the tiles that are drawn, as the number it is said "of" is: a hidden bot that is open has one.
    const place = ids.filter((x) => others.some((b) => b.id === x)).indexOf(id) + 1
    setSaid(`${shown(bot)} moved to ${place} of ${others.length} in Pinned Bots`)
    return true
  }
  // React moves the tile's node to its new place; the focus is put back on it if that dropped it.
  useEffect(() => {
    const id = refocus.current
    if (!id) return
    refocus.current = null
    const tile = [...(listRef.current?.querySelectorAll<HTMLElement>('[data-bot]') ?? [])].find((d) => d.dataset.bot === id)?.querySelector<HTMLButtonElement>('.rail-tile')
    if (tile && document.activeElement !== tile) tile.focus()
  })
  const walk = (e: ReactKeyboardEvent<HTMLElement>) => {
    // Enter held down opens a bot once, and none when it was pressed on Unread below, which hands the focus to a tile (railEdges.tsx).
    if (e.key === 'Enter' && e.repeat && (e.target as HTMLElement).matches('.rail-tile:not(.rail-me)')) return e.preventDefault()
    if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.nativeEvent.isComposing && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      const id = (e.target as HTMLElement).closest<HTMLElement>('.rail-list [data-bot]')?.dataset.bot
      if (!id) return
      e.preventDefault()
      const at = others.findIndex((b) => b.id === id)
      const next = others[e.key === 'ArrowUp' ? at - 1 : at + 1]
      if (next && move(id, next.id)) refocus.current = id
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
        {/* Grok 1.11.1 draws no mark of its own on the main bot; the tile's name still says Main Bot. */}
        {main && (
          <Tile id={main.id} shown={shown(main)} label={busy(main.id, `${shown(main)}, Main Bot`)} current={main.id === active} line={scene.previews?.[main.id]} when={scene.previewTimes?.[main.id]} working={previewWorking(main.id)} ago={ago(main.id)} onPick={pick} onRename={onRename && rename} unread={unread.includes(main.id)} waiting={asking(main.id)} muted={muted.includes(main.id)} notify={notify} hint={hint(0)} stop={main.id === stop} shape={main.shape} colour={main.colour} main />
        )}
      </div>
      <div className="rail-rule" />
      <div className="rail-list" role="list" aria-label="Pinned Bots" ref={listRef}>
        {others.map((b, i) => {
          const off = hidden.includes(b.id)
          return (
          <div
            role="listitem"
            key={b.id}
            data-bot={b.id}
            draggable
            className={drag?.id === b.id ? 'rail-dragged' : drag?.over === b.id ? (others.findIndex((x) => x.id === drag?.id) > i ? 'rail-drop-before' : 'rail-drop-after') : undefined}
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = 'move'
              e.dataTransfer.setData('application/x-barkbot-bot', b.id)
              setDrag({id: b.id})
            }}
            onDragOver={(e) => {
              if (!drag) return
              e.preventDefault()
              e.dataTransfer.dropEffect = 'move'
              if (drag.over !== b.id) setDrag({id: drag.id, over: b.id})
            }}
            onDrop={(e) => {
              if (!drag) return
              e.preventDefault()
              move(drag.id, b.id)
              setDrag(null)
            }}
            onDragEnd={() => setDrag(null)}
          >
            <Tile id={b.id} shown={shown(b)} label={busy(b.id, off ? `${shown(b)}, Hidden` : shown(b))} current={b.id === active} line={scene.previews?.[b.id]} when={scene.previewTimes?.[b.id]} working={previewWorking(b.id)} ago={ago(b.id)} onPick={pick} onRename={onRename && rename} unread={unread.includes(b.id)} waiting={asking(b.id)} muted={muted.includes(b.id)} notify={notify} hint={off ? undefined : hint(order.indexOf(b.id))} stop={b.id === stop} off={off} shape={b.shape} colour={b.colour} />
          </div>
          )
        })}
      </div>
      <div className="sr-only rail-said" aria-live="polite">
        {said}
      </div>
      <RailEdges list={listRef} unread={unread} waiting={waiting.filter((id) => id !== active)} bots={others.length} />
      <div className="rail-foot">
        <div className="rail-slot">
          <IconTip label="New Bot">
            <Icon d="M7.5 1.9v12.2M1.4 8h12.2" />
          </IconTip>
        </div>
        <div className="rail-slot">
          <IconTip label="Connect apps">
            <Icon d="M1 1.5h5v5H1zM9 1.5h5v5H9zM1 9.5h5v5H1zM11.5 9.6v4.8M9.1 12h4.8" />
          </IconTip>
        </div>
        <div className="rail-account">
          <button className="rail-tile rail-me" aria-label="Open account menu" aria-description={accountDescription} aria-haspopup="menu">
            <span className="me person" />
            {hiddenUnread && <span className="unread" role="status" aria-label={unreadLabel} />}
            {hiddenWaiting && <span className="rail-waiting" role="status" aria-label={waitingLabel} />}
          </button>
        </div>
      </div>
    </aside>
  )
}

// A bot's tile; the pointer on it brings up the bot's chat preview (oracle-hover-bot-tile-2), and so
// does the keyboard's focus (Tab into the rail, Up and Down along it); Escape hides it (useHover).
// `when`: when its line was written (ISO); `working`: its turn runs, so the card reads Working...
// `waiting`: it is stopped on a question (not the open bot), so the card reads Waiting for you.
// Drawn again only when something it is given has changed: the page draws itself many times for one send. So it is given
// words, yes or no, and functions that stay the same, never something made anew at each drawing (scripts/rail-tiles.test.mjs).
// `ago`: not read here; it is what draws the tile again when "5 min ago" turns to 6, or the day turns.
const Tile = memo(function Tile({id, shown, label, current, line, when, working, onPick, onRename, unread, waiting, muted, notify, hint, stop, off, shape, colour, main}: {id: string; shown: string; label: string; current?: boolean; line?: string; when?: string; working?: boolean; onPick?: (id: string) => void; onRename?: (id: string) => void; unread?: boolean; waiting?: boolean; muted?: boolean; notify: boolean; hint?: string; stop?: boolean; off?: boolean; ago?: string | null; shape?: string; colour?: string; main?: boolean}) {
  const h = useHover({focus: true, after: 0})
  const ref = useRef<HTMLButtonElement>(null)
  // Words waiting unsent in this bot's Prompt (chat/drafts.ts) mark its tile with a pencil and end
  // its name with ", Draft", after Unread activity and Working. Not the open bot's: its box is in view.
  const draft = useHasWords(id) && !current
  // With many bots the list scrolls: the open bot's tile is brought into view, as after ⌘ and a digit.
  // Only the list moves. scrollIntoView also scrolls every scrollable ancestor, the page among them,
  // and moved the whole window up 40 pt on the oracle scene (the rail's hints and the panel's Close
  // with it; behaviour run 46767472137). Once was not enough: a layout that lands after the pick left
  // the tile cut off at the list's foot (gate-a, rail-many). So it is brought into view again on the
  // next frame, when the list's size changes and when tiles come or go, for as long as it is open.
  // Scrolling by hand changes neither, so the list stays where the person put it.
  // And again after each navigation has rendered: picking a bot navigates, and the router then puts
  // back every scroll place it remembers for that address (scrollRestoration, router.tsx), the list's
  // too, with no size or tile change to tell. When that landed after the pick's own reveal, the list
  // went back and the tile stayed cut off (gate-a, rail-many: ⌘9 picks Bot 7). The router's own
  // onRendered runs first, as it subscribed first.
  const router = useRouter({warn: false})
  useEffect(() => {
    const tile = ref.current
    const list = tile?.closest<HTMLElement>('.rail-list')
    if (!current || !tile || !list) return
    const reveal = () => {
      const t = tile.getBoundingClientRect()
      const l = list.getBoundingClientRect()
      if (t.top < l.top) list.scrollTop -= l.top - t.top
      else if (t.bottom > l.bottom) list.scrollTop += Math.min(t.bottom - l.bottom, t.top - l.top)
    }
    reveal()
    const frame = requestAnimationFrame(reveal)
    const sized = new ResizeObserver(reveal)
    sized.observe(list)
    const tiles = new MutationObserver(reveal)
    tiles.observe(list, {childList: true})
    const rendered = router?.subscribe('onRendered', reveal)
    return () => {
      cancelAnimationFrame(frame)
      sized.disconnect()
      tiles.disconnect()
      rendered?.()
    }
  }, [current, router])
  // Command (or Ctrl) and a click, or a middle click, opens the bot's page in a new tab as a link
  // would, and this tab stays on the bot it shows: two bots can be watched side by side.
  const away = () => window.open(`/?bot=${encodeURIComponent(id)}`, '_blank', 'noopener')
  // A right-click, Shift+F10 or the context-menu key opens the tile's own menu (TileMenu.tsx); the
  // chat preview stays hidden while it shows, as both would sit beside the tile.
  const menu = useTileMenu({id, name: shown, muted, notify, tile: ref, onOpen: () => onPick?.(id), onAway: away, onRename: onRename && (() => onRename(id))})
  // The hover preview is a dialog at the page's end, tied to no tile, so a screen reader moving along
  // the rail hears the bot's last line and how long ago it came here: "Deploy is green, 5 min ago".
  // A bot with no conversation has no line and no description. Not captured on the oracle.
  const ago = line && when ? agoWord(when, new Date()) : null
  const said = line ? (ago ? `${line}, ${ago}` : line) : undefined
  return (
    <>
      <button
        ref={ref}
        className={off ? 'rail-tile rail-off' : 'rail-tile'}
        data-pick-bot={id}
        aria-label={draft ? `${label}, Draft` : label}
        aria-description={said}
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
        onContextMenu={menu.on.onContextMenu}
        onKeyDown={menu.on.onKeyDown}
        {...h.on}
      >
        <Face size={34} shape={shape} colour={colour} main={main} />
        {unread && <span className="unread" role="status" aria-label="Unread activity" />}
        {waiting && <span className="rail-waiting" aria-hidden="true" />}
        {muted && (
          <span className="rail-muted" aria-hidden="true">
            <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 11.5V7.5a4 4 0 0 1 6.5-3.1M12 7v4.5l1 1H5.5M6.8 14h2.4M2.5 2.5l11 11" />
            </svg>
          </span>
        )}
        {hint && <span className="rail-hint">{hint}</span>}
        {draft && (
          <span className="rail-draft" aria-hidden="true">
            <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 2.5l2.5 2.5L6 12.5 2.5 13.5 3.5 10z" />
            </svg>
          </span>
        )}
      </button>
      <Preview box={menu.open ? null : h.box} name={shown} line={line ?? ''} looks={{shape, colour, main}} when={when} working={working} waiting={waiting} />
      {menu.menu}
    </>
  )
})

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
