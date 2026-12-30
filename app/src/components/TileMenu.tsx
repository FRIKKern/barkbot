// A bot tile's own menu (Rail.tsx Tile). A right-click on the tile, or Shift+F10 or the context-menu
// key while it has the focus, opens it beside the tile in place of the browser's menu for a button:
// Open (as a press), Open in new tab (as a Command-click), Copy link to this bot (the page's
// /?bot=<id> address, with a short Copied note, the focus kept on the tile when the copy
// command's fallback takes it), Turn off desktop alerts (Turn on desktop alerts while
// they are off: chat/mute.ts, the same choice as the Activity tab's switch; one this browser did not
// keep, or may not have kept, says so in the tile's note) and Rename (Shell opens
// the bot and puts the focus in the details panel's Bot name, its text selected). Up and Down move along the rows, wrapping, Home
// and End go to the ends, Enter or Space picks one, Escape or Tab closes it: each gives the focus back
// to the tile, but Rename, whose field takes it. A press elsewhere closes it and leaves the focus where
// the press put it. A scroll that moves the tile (the rail's list under a wheel) closes it too, so a
// pick never lands on a bot no longer beside it. A letter moves to the next row starting with it,
// wrapping. The mouse lights a row only when a person moves it (litRow.ts). While it is open, Command and a digit and Shell's
// Escape do nothing (role=menu: Rail.tsx BLOCKED, Shell.tsx). Not captured on the oracle.
import {useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject} from 'react'
import {createPortal} from 'react-dom'
import {alertReason} from './BotAlerts'
import {notifyPermission} from '../chat/notify'
import {copyText} from '../chat/share'
import {setMuted} from '../chat/mute'
import type {Kept} from '../chat/kept-list'
import {useLitRow} from './litRow'
import {Tooltip} from './tips'

export const MUTE_NOT_SAVED = "Not saved in this browser. The bot's Notifications card says why"
export const MUTE_MAY_NOT = 'May not have been saved in this browser; reload to see what was kept'
/** The tile's note for a mute's answer: sure words only when nothing was written (none when kept). */
export const muteNote = (k: Kept): string | null => (k === 'refused' ? MUTE_NOT_SAVED : k === 'unsure' ? MUTE_MAY_NOT : null)
const noteText = (storage: string, text: string) => [storage, text].filter(Boolean).join('. ')

type Act = 'open' | 'away' | 'copy' | 'mute' | 'rename'
// Rename stays last, so Up from Open still wraps to it.
const rowsFor = (muted: boolean): [Act, string][] => [
  ['open', 'Open'],
  ['away', 'Open in new tab'],
  ['copy', 'Copy link to this bot'],
  ['mute', muted ? 'Turn on desktop alerts' : 'Turn off desktop alerts'],
  ['rename', 'Rename'],
]

// Spread `on` onto the tile and draw `menu` beside it; `open` while the menu shows. `muted`: this
// bot's own choice. `warning`: what its Notifications card still reports. `notify`: Settings' switch for every bot.
export function useTileMenu({id, name, muted = false, warning, notify, tile, onOpen, onAway, onRename}: {id: string; name: string; muted?: boolean; warning: string | null; notify: boolean; tile: RefObject<HTMLButtonElement | null>; onOpen: () => void; onAway: () => void; onRename?: () => void}) {
  const [at, setAt] = useState<{left: number; top: number} | null>(null)
  const [note, setNote] = useState<{box: DOMRect; text: string; storage: string; reminder: boolean} | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const live = useRef(false)
  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
      clearTimeout(timer.current)
    }
  }, [])
  const show = () => {
    if (note?.reminder) setNote(null)
    const r = tile.current?.getBoundingClientRect()
    if (r) setAt({left: r.right + 8, top: r.top})
  }
  const close = (back: boolean) => {
    setAt(null)
    if (back) tile.current?.focus()
  }
  const say = (text: string, {alerts = false, storage = ''} = {}) => {
    const box = tile.current?.getBoundingClientRect()
    if (!box) return
    clearTimeout(timer.current)
    setNote({box, text, storage, reminder: alerts && !!text})
    timer.current = setTimeout(() => setNote(null), alerts ? 6000 : 1500)
  }
  const act = (a: Act) => {
    close(a !== 'rename')
    if (a === 'open') onOpen()
    else if (a === 'away') onAway()
    else if (a === 'rename') onRename?.()
    else if (a === 'mute')
      // Not kept (or maybe not) in this browser: the choice holds for the page, and the bot's
      // Notifications card carries the line with its cause and Try again (chat/kept-list.ts).
      // WCAG 3.3.1: said here too, for up to 6 s, long enough to read (WCAG 2.2.1), and only while the
      // tile is mounted (scripts/kept-list.test.mjs runs this hook's code).
      void setMuted(id, !muted).then((k) => {
        // Turn on changes only this bot. Keep any storage warning first in the same announcement.
        const reminder = muted ? (alertReason(notifyPermission(), notify, true) ?? '') : ''
        const storage = muteNote(k) ?? ''
        if ((storage || reminder) && live.current) say(reminder, {alerts: true, storage})
      })
    else
      void copyText(new URL(`/?bot=${encodeURIComponent(id)}`, location.origin).href).then((ok) => {
        // The copy command's hidden textarea took the focus and dropped it on the page: back to the tile.
        if (document.activeElement === document.body || !document.activeElement) tile.current?.focus()
        say(ok ? 'Copied' : 'Could not copy')
      })
  }
  const on = {
    onContextMenu: (e: {preventDefault: () => void}) => {
      e.preventDefault()
      show()
    },
    onKeyDown: (e: ReactKeyboardEvent<HTMLElement>) => {
      if (e.key !== 'ContextMenu' && !(e.key === 'F10' && e.shiftKey)) return
      e.preventDefault()
      show()
    },
  }
  // Only a menu pick starts a note. Retire its warning when kept so another pick on the
  // card cannot revive it. Leave the reminder in the same live node on its original clock.
  const storage = note?.storage && warning ? warning : ''
  if (note?.storage && !warning) setNote(note.text ? {...note, storage: ''} : null)
  const text = note ? noteText(storage, note.text) : ''
  const menu = (
    <>
      {at && <Menu at={at} tile={tile} name={name} items={rowsFor(muted)} onAct={act} onClose={close} />}
      <Tooltip box={text && note ? note.box : null} wrap={note?.reminder}>{note?.reminder ? <span aria-hidden="true">{text}</span> : text}</Tooltip>
      <span className="sr-only" role="status" aria-live="polite">
        {storage && <span>{storage}{note?.reminder && '. '}</span>}
        {note?.text}
      </span>
    </>
  )
  return {open: !!at, on, menu}
}

/** The menu itself, a message's too (MessageActions.tsx): `tile` is the control it opened from; `icon` goes before each row, or says which. */
export function Menu<A extends string>({at, tile, name, items, icon, className, onAct, onClose}: {at: {left: number; top: number}; tile: RefObject<HTMLElement | null>; name: string; items: [A, string][]; icon?: ReactNode | ((a: A) => ReactNode); className?: string; onAct: (a: A) => void; onClose: (back: boolean) => void}) {
  const box = useRef<HTMLDivElement>(null)
  const lit = useLitRow()
  // Kept 8 inside the window's bottom; the first row takes the focus.
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    el.style.top = `${Math.max(8, Math.min(at.top, window.innerHeight - 8 - el.offsetHeight))}px`
    el.querySelector<HTMLElement>('[role=menuitem]')?.focus()
  }, [at])
  const shut = useRef(onClose)
  shut.current = onClose
  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) shut.current(false)
    }
    const off = () => shut.current(false)
    // Scroll does not bubble; caught on the way down, it closes only when the tile has moved.
    const was = tile.current?.getBoundingClientRect()
    const checkPosition = () => {
      const now = tile.current?.getBoundingClientRect()
      if (!was || !now || Math.abs(now.top - was.top) > 0.5 || Math.abs(now.left - was.left) > 0.5) shut.current(false)
    }
    // Another window can reorder the pinned bots without scrolling this list.
    const list = tile.current?.closest('.rail-list')
    const tiles = list ? new MutationObserver(checkPosition) : null
    if (list) tiles?.observe(list, {childList: true})
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('scroll', checkPosition, true)
    window.addEventListener('resize', off)
    return () => {
      tiles?.disconnect()
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('scroll', checkPosition, true)
      window.removeEventListener('resize', off)
    }
  }, [tile])
  const keys = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const rows = [...e.currentTarget.querySelectorAll<HTMLElement>('[role=menuitem]')]
    const i = rows.indexOf(document.activeElement as HTMLElement)
    const last = rows.length - 1
    const to = ({ArrowDown: i >= last ? 0 : i + 1, ArrowUp: i <= 0 ? last : i - 1, Home: 0, End: last} as Record<string, number>)[e.key]
    if (to !== undefined) rows[to]?.focus()
    else if (e.key === 'Enter' || e.key === ' ') {
      if (!e.repeat && i >= 0) onAct(items[i][0])
    } else if (e.key === 'Escape' || e.key === 'Tab') onClose(true)
    else if (e.key.length === 1 && e.key !== ' ' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.nativeEvent.isComposing) {
      // Typeahead: the next row after the focused one whose label starts with the letter, wrapping.
      const c = e.key.toLowerCase()
      for (let n = 1; n <= rows.length; n++) {
        const row = rows[(i + n + rows.length) % rows.length]
        if ((row.textContent ?? '').trim().toLowerCase().startsWith(c)) {
          row.focus()
          break
        }
      }
    } else return
    // Taken: Shell's Escape closes no panel, the rail's arrows move no tile.
    e.preventDefault()
    e.stopPropagation()
  }
  return createPortal(
    <div ref={box} role="menu" tabIndex={-1} aria-label={`${name} actions`} className={`pop menu tile-menu${className ? ` ${className}` : ''}`} style={{left: at.left, top: at.top}} onKeyDown={keys} onContextMenu={(e) => e.preventDefault()}>
      {items.map(([a, label]) => (
        <div key={a} role="menuitem" tabIndex={-1} className="menu-item" onClick={() => onAct(a)} {...lit}>
          {icon && <span className="menu-icon">{typeof icon === 'function' ? icon(a) : icon}</span>}
          <div className="menu-label">
            <span>{label}</span>
          </div>
        </div>
      ))}
    </div>,
    document.body,
  )
}
