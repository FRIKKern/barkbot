// A bot tile's own menu: a right-click on the tile, or Shift+F10 or the context-menu key on it,
// opens it beside the tile (Rail.tsx Tile). The focus starts on its first row; Up and Down move it
// (wrapping), Home and End go to the ends, Enter or Space picks the row. Escape or Tab closes it and
// gives the focus back to the tile; the focus leaving it any other way (a click elsewhere) closes it.
// role=menu holds ⌘ and a digit and Shell's Escape off while it is open (Rail.tsx BLOCKED, Shell.tsx).
import {useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent} from 'react'

export type TileAction = 'open' | 'tab' | 'copy' | 'rename'
const rows: [TileAction, string][] = [
  ['open', 'Open'],
  ['tab', 'Open in new tab'],
  ['copy', 'Copy link to this bot'],
  ['rename', 'Rename'],
]
const EDGE = 8

export function TileMenu({box, name, onPick, onClose}: {box: DOMRect; name: string; onPick: (a: TileAction) => void; onClose: (back: boolean) => void}) {
  const ref = useRef<HTMLDivElement>(null)
  // Beside the tile, its top level with the tile's, and kept inside the window's bottom.
  const [top, setTop] = useState<number | null>(null)
  useLayoutEffect(() => {
    const h = ref.current?.getBoundingClientRect().height ?? 0
    setTop(Math.max(EDGE, Math.min(box.top, window.innerHeight - EDGE - h)))
  }, [box])
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus()
  }, [])
  const items = () => [...(ref.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])]
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.nativeEvent.isComposing) return
    const all = items()
    const at = all.indexOf(document.activeElement as HTMLElement)
    const last = all.length - 1
    const to = ({ArrowDown: at < 0 || at === last ? 0 : at + 1, ArrowUp: at <= 0 ? last : at - 1, Home: 0, End: last} as Record<string, number>)[e.key]
    if (to !== undefined) {
      e.preventDefault()
      e.stopPropagation()
      all[to]?.focus()
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault()
      e.stopPropagation()
      onClose(true)
    } else if (e.key === 'Enter' && at >= 0) {
      e.preventDefault()
      e.stopPropagation()
      onPick(rows[at][0])
    } else if (e.key === ' ') e.preventDefault()
  }
  // Space picks on its release: picked on its press, the focus would be back on the tile by then,
  // and the tile, a button, takes a Space's release as a press.
  const up = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = items().indexOf(document.activeElement as HTMLElement)
    if (e.key !== ' ' || at < 0) return
    e.preventDefault()
    onPick(rows[at][0])
  }
  return (
    <div role="presentation" className="pop menu-pop tile-menu" style={{left: box.right + EDGE, top: top ?? box.top, visibility: top === null ? 'hidden' : undefined}}>
      <div
        ref={ref}
        role="menu"
        tabIndex={-1}
        aria-label={`${name} actions`}
        className="menu"
        onKeyDown={keys}
        onKeyUp={up}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onClose(false)
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        {rows.map(([a, label]) => (
          <div key={a} role="menuitem" tabIndex={-1} className="menu-item" onClick={() => onPick(a)} onMouseMove={(e) => e.currentTarget.focus()}>
            <div className="menu-label">
              <span>{label}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
