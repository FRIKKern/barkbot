// With many bots the rail's list scrolls and draws no scrollbar (styles/rail.css), so a bot with
// unread activity whose tile is scrolled out of sight would never show its dot. A small pill at that
// edge of the list says so, "Unread above" or "Unread below"; a press brings the nearest such tile
// into view, and the pill goes once every unread tile in that direction is fully in the list.
// Not captured on the oracle: our own addition for a rail longer than the window.
import {useEffect, useState, type RefObject} from 'react'

type Side = 'above' | 'below'

// `list`: the scrolling list, whose items carry data-bot (the bot's id). `unread`: the unread bots'
// ids. `order`: the listed bots' ids, so a list that changes is observed anew.
export function RailEdges({list, unread, order}: {list: RefObject<HTMLDivElement | null>; unread: string[]; order: string[]}) {
  const [out, setOut] = useState<Record<string, Side>>({})
  const key = unread.join('\n')
  const listed = order.join('\n')
  useEffect(() => {
    setOut({})
    const root = list.current
    if (!root || !key || typeof IntersectionObserver !== 'function') return
    const ids = key.split('\n')
    const io = new IntersectionObserver(
      (entries) =>
        setOut((o) => {
          const next = {...o}
          for (const e of entries) {
            const id = (e.target as HTMLElement).dataset.bot ?? ''
            const top = e.rootBounds?.top ?? root.getBoundingClientRect().top
            if (e.intersectionRatio >= 0.99) delete next[id]
            else next[id] = e.boundingClientRect.top < top ? 'above' : 'below'
          }
          return next
        }),
      {root, threshold: [0, 1]},
    )
    for (const el of root.querySelectorAll<HTMLElement>('[data-bot]')) if (ids.includes(el.dataset.bot ?? '')) io.observe(el)
    return () => io.disconnect()
  }, [list, key, listed])
  // The nearest hidden unread tile on that side: the first below, the last above, in list order.
  const go = (side: Side) => {
    const hidden = [...(list.current?.querySelectorAll<HTMLElement>('[data-bot]') ?? [])].filter((el) => out[el.dataset.bot ?? ''] === side)
    ;(side === 'below' ? hidden[0] : hidden.at(-1))?.scrollIntoView({block: 'nearest'})
  }
  const sides = new Set(Object.values(out))
  return (
    <>
      {sides.has('above') && (
        <button type="button" className="rail-edge rail-edge-above" onClick={() => go('above')}>
          Unread above
        </button>
      )}
      {sides.has('below') && (
        <button type="button" className="rail-edge rail-edge-below" onClick={() => go('below')}>
          Unread below
        </button>
      )}
    </>
  )
}
