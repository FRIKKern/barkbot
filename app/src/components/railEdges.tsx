// More bots than the rail shows: the list draws no scrollbar (rail.css), so a bot's unread dot on a
// tile scrolled out of sight was never seen. A small pill at that edge of the list says Unread above
// or Unread below; a press scrolls the nearest such tile fully into view, and the pill goes once
// every unread tile is in sight. Only the list moves, as for the open bot's tile (Rail.tsx Tile).
// A bot stopped on a question (its tile's .rail-waiting mark) counts too, and outranks a dot: that
// side's pill then says Waiting above or Waiting below, since that bot can do nothing until answered.
// A pill pressed with a key that goes with its press hands the focus to the bot it brought into view: before, it took the focus
// with it, onto the page's body. One that stays, as there are more such tiles further on, keeps it for the next press.
import {useEffect, useState, type RefObject} from 'react'

// Each side: no pill, an Unread pill, or a Waiting pill (some tile out of sight there is waiting).
type Side = '' | 'Unread' | 'Waiting'
type Edges = {above: Side; below: Side; top: number; bottom: number}
const NONE: Edges = {above: '', below: '', top: 0, bottom: 0}

// The unread or waiting tiles in the list, each with how far it lies past the list's top (< 0) or foot (> 0).
const past = (list: HTMLElement) => {
  const box = list.getBoundingClientRect()
  return [...list.querySelectorAll<HTMLElement>('.rail-tile')]
    .filter((t) => t.querySelector('.unread, .rail-waiting'))
    .map((t) => {
      const r = t.getBoundingClientRect()
      return {t, r, waiting: !!t.querySelector('.rail-waiting'), by: r.top < box.top - 0.5 ? r.top - box.top : r.bottom > box.bottom + 0.5 ? r.bottom - box.bottom : 0}
    })
}
const side = (out: ReturnType<typeof past>): Side => (out.some((x) => x.waiting) ? 'Waiting' : out.length ? 'Unread' : '')

export function RailEdges({list, unread, waiting, bots}: {list: RefObject<HTMLDivElement | null>; unread: string[]; waiting: string[]; bots: number}) {
  const [edges, setEdges] = useState<Edges>(NONE)
  const key = `${unread.join()}|${waiting.join()}`
  useEffect(() => {
    const l = list.current
    if (!l) return
    const look = () => {
      const out = past(l)
      const above = side(out.filter((x) => x.by < 0))
      const below = side(out.filter((x) => x.by > 0))
      const top = l.offsetTop
      const bottom = (l.offsetParent?.clientHeight ?? 0) - l.offsetTop - l.offsetHeight
      setEdges((e) => (e.above === above && e.below === below && e.top === top && e.bottom === bottom ? e : {above, below, top, bottom}))
    }
    // A tile crossing the list's edge, the list's own size, and a dot or a wait coming or going (this effect's keys).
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

  const go = (down: boolean, pill: HTMLElement) => {
    const l = list.current
    if (!l) return
    const box = l.getBoundingClientRect()
    const that = () => past(l).filter((x) => (down ? x.by > 0 : x.by < 0))
    const all = that()
    // A Waiting pill goes to the nearest waiting tile, an Unread one to the nearest unread tile.
    const out = all.some((x) => x.waiting) ? all.filter((x) => x.waiting) : all
    const near = out.sort((a, b) => Math.abs(a.by) - Math.abs(b.by))[0]
    if (!near) return
    if (down) l.scrollTop += Math.min(near.r.bottom - box.bottom, near.r.top - box.top)
    else l.scrollTop -= box.top - near.r.top
    if (document.activeElement === pill && pill.matches(':focus-visible') && !that().length) near.t.focus({preventScroll: true})
  }

  return (
    <>
      {edges.above && (
        <button className={edges.above === 'Waiting' ? 'rail-edge rail-edge-waiting' : 'rail-edge'} style={{top: edges.top + 6}} onClick={(e) => go(false, e.currentTarget)}>
          {edges.above} above
        </button>
      )}
      {edges.below && (
        <button className={edges.below === 'Waiting' ? 'rail-edge rail-edge-waiting' : 'rail-edge'} style={{bottom: edges.bottom + 6}} onClick={(e) => go(true, e.currentTarget)}>
          {edges.below} below
        </button>
      )}
    </>
  )
}
