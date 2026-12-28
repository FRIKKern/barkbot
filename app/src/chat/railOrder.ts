// The pinned bots' order in the rail, moved by Option+Up/Down or a drag (Rail.tsx): their ids, kept
// in this browser (localStorage barkbot.railOrder). A bot not in it (just made) goes last, in record
// order. An id this page has no bot for keeps its place. A browser that keeps nothing keeps the order for the page's life.
// A move made in another window comes as a storage event: this one reads the order again and draws it at once. Before, it went
// on with the order it was opened with, and the next move here wrote that whole old order over the other window's.
import {useSyncExternalStore} from 'react'

export const ORDER_KEY = 'barkbot.railOrder'
const NONE: string[] = []
let now: string[] | null = null
const told = new Set<() => void>()
let heard = false

function read(): string[] {
  if (!heard && typeof window !== 'undefined') {
    heard = true
    window.addEventListener('storage', (e) => {
      if (e.key !== null && e.key !== ORDER_KEY) return
      now = null
      told.forEach((f) => f())
    })
  }
  if (now) return now
  try {
    const v: unknown = JSON.parse(window.localStorage.getItem(ORDER_KEY) ?? '[]')
    now = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    now = []
  }
  return now
}

/** Keep this order of bot ids in this browser. */
export function setRailOrder(ids: string[]) {
  const all = [...ids]
  read().forEach((id, i, was) => {
    if (!all.includes(id)) all.splice(i ? all.indexOf(was[i - 1]) + 1 : 0, 0, id)
  })
  now = all
  try {
    window.localStorage.setItem(ORDER_KEY, JSON.stringify(all))
  } catch {
    // Kept for the page's life only.
  }
  told.forEach((f) => f())
}

/** `bots` in the kept order: the kept ones first, as kept, then the rest as they came. */
export function arrange<T extends {id: string}>(bots: T[], kept: string[]): T[] {
  const at = (b: T) => {
    const i = kept.indexOf(b.id)
    return i < 0 ? kept.length : i
  }
  return bots.map((b, i) => ({b, i})).sort((x, y) => at(x.b) - at(y.b) || x.i - y.i).map((x) => x.b)
}

/** The kept order; none on the server and before the first paint reads it. */
export function useRailOrder(): string[] {
  return useSyncExternalStore(
    (f) => {
      told.add(f)
      return () => told.delete(f)
    },
    read,
    () => NONE,
  )
}
