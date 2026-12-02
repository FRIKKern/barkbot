// A bot tile's own menu: a right-click on the tile, or Shift+F10 or the context-menu key while it has
// the focus. Open (as a press), Open in new tab (as Command-click), Copy link to this bot (the page's
// /?bot=<id> address; the row then reads Copied), Rename (opens the bot, the focus in Bot name with
// its text selected). Up and Down move along the rows, Enter picks one, Escape closes the menu and
// the focus goes back to the tile; a press outside it or the focus leaving it closes it too.
// Not on the oracle (our own, 0005 waits on it): it hangs 8 right of the tile, top level with it.
import {useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent} from 'react'
import {createPortal} from 'react-dom'
import {copyText} from '../chat/share'

export type TileActs = {open: () => void; away: () => void; rename: () => void}

export function TileMenu({id, name, tile, acts, onClose}: {id: string; name: string; tile: HTMLElement; acts: TileActs; onClose: (back: boolean) => void}) {
  const box = useRef<HTMLDivElement>(null)
  const [copied, setCopied] = useState(false)
  const [top, setTop] = useState<number | null>(null)
  const t = tile.getBoundingClientRect()
  // Kept 8 inside the window's bottom; the first row has the focus.
  useLayoutEffect(() => {
    const h = box.current?.offsetHeight ?? 0
    setTop(Math.max(8, Math.min(t.top, window.innerHeight - 8 - h)))
    box.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus()
  }, [])
  useEffect(() => {
    const down = (e: PointerEvent) => !box.current?.contains(e.target as Node) && onClose(false)
    document.addEventListener('pointerdown', down, true)
    return () => document.removeEventListener('pointerdown', down, true)
  }, [onClose])
  const done = (act: () => void) => () => {
    onClose(true)
    act()
  }
  const copy = () => {
    void copyText(`${location.origin}/?bot=${encodeURIComponent(id)}`).then((ok) => ok && setCopied(true))
  }
  const rows: [string, () => void][] = [
    ['Open', done(acts.open)],
    ['Open in new tab', done(acts.away)],
    [copied ? 'Copied' : 'Copy link to this bot', copy],
    ['Rename', () => {
      onClose(false)
      acts.rename()
    }],
  ]
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.nativeEvent.isComposing) return
    const items = [...(box.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])]
    const at = items.indexOf(document.activeElement as HTMLElement)
    const step = ({ArrowDown: 1, ArrowUp: -1} as Record<string, number>)[e.key]
    if (step) items[(at + step + items.length) % items.length]?.focus()
    else if (e.key === 'Home' || e.key === 'End') items[e.key === 'Home' ? 0 : items.length - 1]?.focus()
    else if (e.key === 'Enter' || e.key === ' ') items[at]?.click()
    else if (e.key === 'Escape') onClose(true)
    else if (e.key === 'Tab') return onClose(false)
    else return
    // Taken: Shell's Escape (the panel) and the rail's own arrows leave it alone.
    e.preventDefault()
    e.stopPropagation()
  }
  return createPortal(
    <div
      ref={box}
      role="menu"
      aria-label={name}
      tabIndex={-1}
      className="pop menu tile-menu"
      style={{left: t.right + 8, top: top ?? t.top, visibility: top === null ? 'hidden' : undefined}}
      onKeyDown={onKeyDown}
      onBlur={(e) => e.relatedTarget && !box.current?.contains(e.relatedTarget as Node) && onClose(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {rows.map(([label, pick], i) => (
        <div key={i} role="menuitem" tabIndex={-1} className="menu-item" onClick={pick}>
          <div className="menu-label">
            <span>{label}</span>
          </div>
        </div>
      ))}
      <span className="share-status" role="status" aria-live="polite">
        {copied ? 'Copied' : ''}
      </span>
    </div>,
    document.body,
  )
}
