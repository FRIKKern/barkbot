// More bots than the rail shows: the list draws no scrollbar (rail.css), so a bot's unread dot on a
// tile scrolled out of sight was never seen. A small pill at that edge of the list says Unread above
// or Unread below; a press scrolls the nearest such tile fully into view, and the pill goes once
// every unread tile is in sight. Only the list moves, as for the open bot's tile (Rail.tsx Tile).
import {useEffect, useState, type RefObject} from 'react'

type Edges = {above: boolean; below: boolean; top: number; bottom: number}
const NONE: Edges = {above: false, below: false, top: 0, bottom: 0}

// The unread tiles in the list, each with how far it lies past the list's top (< 0) or foot (> 0).
const past = (list: HTMLElement) => {
  const box = list.getBoundingClientRect()
  return [...list.querySelectorAll<HTMLElement>('.rail-tile')]
    .filter((t) => t.querySelector('.unread'))
    .map((t) => {
      const r = t.getBoundingClientRect()
      return {r, by: r.top < box.top - 0.5 ? r.top - box.top : r.bottom > box.bottom + 0.5 ? r.bottom - box.bottom : 0}
    })
}

export function RailEdges({list, unread, bots}: {list: RefObject<HTMLDivElement | null>; unread: string[]; bots: number}) {
  const [edges, setEdges] = useState<Edges>(NONE)
  const key = unread.join()
  useEffect(() => {
    const l = list.current
    if (!l) return
    const look = () => {
      const out = past(l)
      const above = out.some((x) => x.by < 0)
      const below = out.some((x) => x.by > 0)
      const top = l.offsetTop
      const bottom = (l.offsetParent?.clientHeight ?? 0) - l.offsetTop - l.offsetHeight
      setEdges((e) => (e.above === above && e.below === below && e.top === top && e.bottom === bottom ? e : {above, below, top, bottom}))
    }
    // A tile crossing the list's edge, the list's own size, and a dot coming or going (this effect's keys).
    const seen = new IntersectionObserver(look, {root: l, threshold: [0, 1]})
    l.querySelectorAll('.rail-tile').forEach((t) => seen.observe(t))
    const sized = new ResizeObserver(look)
    sized.observe(l)
    look()
    return () => {
      seen.disconnect()
      sized.disconnect()
    }
  }, [list, key, bots])

  const go = (down: boolean) => {
    const l = list.current
    if (!l) return
    const box = l.getBoundingClientRect()
    const out = past(l).filter((x) => (down ? x.by > 0 : x.by < 0))
    const near = out.sort((a, b) => Math.abs(a.by) - Math.abs(b.by))[0]
    if (!near) return
    if (down) l.scrollTop += Math.min(near.r.bottom - box.bottom, near.r.top - box.top)
    else l.scrollTop -= box.top - near.r.top
  }

  return (
    <>
      {edges.above && (
        <button className="rail-edge" style={{top: edges.top + 6}} onClick={() => go(false)}>
          Unread above
        </button>
      )}
      {edges.below && (
        <button className="rail-edge" style={{bottom: edges.bottom + 6}} onClick={() => go(true)}>
          Unread below
        </button>
      )}
    </>
  )
}
