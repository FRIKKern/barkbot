// With more bots than the rail shows, an unread bot's tile can be scrolled out of the list, whose
// scrollbar is hidden (rail.css), so its dot is never seen. A small Unread above or Unread below pill
// at that edge of the list says so; a press scrolls the nearest such tile into view. The pill goes
// once every unread tile on its side is in sight. Tiles are watched with an IntersectionObserver
// rooted at the list, by their data-bot id.
import {useEffect, useState, type RefObject} from 'react'

type Where = 'above' | 'in' | 'below'

export function RailEdges({list, ids, unread}: {list: RefObject<HTMLDivElement | null>; ids: string[]; unread: string[]}) {
  const [where, setWhere] = useState<Record<string, Where>>({})
  const key = ids.join('\n')
  useEffect(() => {
    const root = list.current
    if (!root || typeof IntersectionObserver === 'undefined') return
    const seen = new IntersectionObserver(
      (entries) => {
        const box = root.getBoundingClientRect()
        setWhere((w) => {
          const next = {...w}
          for (const e of entries) {
            const id = (e.target as HTMLElement).dataset.bot
            if (!id) continue
            const r = e.boundingClientRect
            next[id] = r.top >= box.top - 0.5 && r.bottom <= box.bottom + 0.5 ? 'in' : r.top < box.top ? 'above' : 'below'
          }
          return next
        })
      },
      {root, threshold: [0, 0.99, 1]},
    )
    for (const el of root.querySelectorAll<HTMLElement>('.rail-tile[data-bot]')) seen.observe(el)
    return () => seen.disconnect()
  }, [list, key])
  // In list order: the nearest above is the last of those above, the nearest below the first below.
  const off = (side: Where) => ids.filter((id) => unread.includes(id) && where[id] === side)
  const above = off('above')
  const below = off('below')
  const go = (id?: string) => {
    const tile = id ? [...(list.current?.querySelectorAll<HTMLElement>('.rail-tile[data-bot]') ?? [])].find((t) => t.dataset.bot === id) : undefined
    tile?.scrollIntoView({block: 'nearest'})
  }
  return (
    <>
      {above.length > 0 && (
        <button type="button" className="rail-edge rail-edge-above" onClick={() => go(above.at(-1))}>
          Unread above
        </button>
      )}
      {below.length > 0 && (
        <button type="button" className="rail-edge rail-edge-below" onClick={() => go(below[0])}>
          Unread below
        </button>
      )}
    </>
  )
}
