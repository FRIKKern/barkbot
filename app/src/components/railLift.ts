// A pinned bot carried by a finger on an iPhone or an iPad (longPress.ts, Rail.tsx). It lands as one dragged with a mouse does: before the bot
// under the finger going up, after it going down, with the same line in the gap. The bot itself follows the finger up and down, and near the
// list's top or foot the list scrolls. Only the drawing moves until the finger leaves.

type Place = {top: number; bottom: number}

/** Which of the places the bot at `from` lands on with the finger at `y`, or -1 for its own. Past either end is the end. */
export function landing(places: Place[], from: number, y: number): number {
  const up = places.findIndex((p, i) => i < from && y < p.bottom)
  if (up >= 0) return up
  let down = -1
  places.forEach((p, i) => { if (i > from && y > p.top) down = i })
  return down
}

/** How near the list's edge, in px, the finger makes it scroll, and how fast, in px a ms. */
const EDGE = 20
const SPEED = 0.35

type Rail = {
  list: HTMLElement | null
  /** Draws which bot is carried and which one it is over; null when none is. */
  show: (drag: {id: string; over?: string; finger: true} | null) => void
  move: (id: string, target: string) => void
}

/** `rail` answers the rail as it is now. */
export function railLift(rail: () => Rail) {
  let rows: HTMLElement[] = []
  let from = -1
  let start = 0 // the finger's place as the bot was taken, in the list's own measure
  let y = 0
  let over: string | undefined
  let frame = 0
  const place = () => {
    const {list, show} = rail(), row = rows[from]
    if (!list || !row) return
    // No further than the first and the last bot's places: past them the list would grow, and scroll on for ever.
    const least = rows[0].offsetTop - row.offsetTop, most = rows[rows.length - 1].offsetTop - row.offsetTop
    row.style.transform = `translateY(${Math.max(least, Math.min(most, y + list.scrollTop - start))}px)`
    const now = rows[landing(rows.map((r) => r.getBoundingClientRect()), from, y)]?.dataset.bot
    if (now !== over) show({id: row.dataset.bot!, over: (over = now), finger: true})
  }
  const scroll = (was: number) => {
    frame = requestAnimationFrame((now) => {
      const {list} = rail()
      if (!list) return
      const box = list.getBoundingClientRect(), at = list.scrollTop
      const way = y < box.top + EDGE ? -1 : y > box.bottom - EDGE ? 1 : 0
      if (way) list.scrollTop = at + way * SPEED * Math.min(50, Math.max(0, now - was))
      if (list.scrollTop !== at) place()
      scroll(now)
    })
  }
  const drop = (stays: boolean) => {
    cancelAnimationFrame(frame)
    const row = rows[from], target = over
    rows = []
    from = -1
    over = undefined
    if (!row) return
    row.style.transform = ''
    rail().show(null)
    if (stays && target) rail().move(row.dataset.bot!, target)
  }
  return {
    take: (id: string, at: number) => {
      drop(false)
      const {list, show} = rail()
      if (!list) return
      rows = [...list.querySelectorAll<HTMLElement>('[data-bot]')]
      from = rows.findIndex((r) => r.dataset.bot === id)
      if (from < 0) return
      y = at
      start = at + list.scrollTop
      show({id, finger: true})
      scroll(performance.now())
    },
    to: (at: number) => {
      y = at
      place()
    },
    drop,
  }
}
export type RailLift = ReturnType<typeof railLift>
