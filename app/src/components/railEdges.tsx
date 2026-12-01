// Unread above / Unread below: the rail list draws no scrollbar (styles/rail.css), so a bot with unread
// activity whose tile is scrolled out of the list raises a pill at that edge. A press scrolls the
// nearest such tile into view; the pill goes once every unread tile is wholly inside the list.
import {useEffect, useState, type RefObject} from 'react'

type Edge = 'above' | 'below'

export function RailEdges({list, unread, bots}: {list: RefObject<HTMLDivElement | null>; unread: string[]; bots: string[]}) {
  const [out, setOut] = useState<Record<string, Edge>>({})
  const watch = unread.filter((id) => bots.includes(id)).join('\n')
  useEffect(() => {
    setOut({})
    const root = list.current
    if (!root || !watch || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      (entries) =>
        setOut((was) => {
          const now = {...was}
          for (const e of entries) {
            const id = (e.target as HTMLElement).dataset.bot ?? ''
            if (e.intersectionRatio >= 0.99) delete now[id]
            else now[id] = e.boundingClientRect.top < (e.rootBounds?.top ?? root.getBoundingClientRect().top) ? 'above' : 'below'
          }
          return now
        }),
      {root, threshold: [0, 0.99, 1]},
    )
    for (const id of watch.split('\n')) {
      const item = tileOf(root, id)
      if (item) io.observe(item)
    }
    return () => io.disconnect()
  }, [list, watch])
  // The nearest hidden tile: the highest one below the list, the lowest one above it.
  const go = (edge: Edge) => {
    const root = list.current
    if (!root) return
    const items = Object.keys(out)
      .filter((id) => out[id] === edge)
      .map((id) => tileOf(root, id))
      .filter((el): el is HTMLElement => !!el)
      .sort((a, b) => a.offsetTop - b.offsetTop)
    const to = edge === 'below' ? items[0] : items.at(-1)
    to?.scrollIntoView({block: 'nearest'})
  }
  const edges = (['above', 'below'] as const).filter((edge) => Object.values(out).includes(edge))
  return (
    <>
      {edges.map((edge) => (
        <button key={edge} type="button" className={`rail-edge rail-edge-${edge}`} onClick={() => go(edge)}>
          {edge === 'above' ? 'Unread above' : 'Unread below'}
        </button>
      ))}
    </>
  )
}

const tileOf = (root: HTMLElement, id: string) => [...root.querySelectorAll<HTMLElement>('[data-bot]')].find((el) => el.dataset.bot === id) ?? null
