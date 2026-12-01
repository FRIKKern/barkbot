// Bots hidden from the rail (Settings > General > Bots in the rail), kept in this browser by id so a
// reload keeps them hidden. A hidden bot still opens by ?bot= and a Command-click link; only its
// tile and its ⌘ digit go. Blocked storage changes nothing: the choice then lasts the page's life.
import {useSyncExternalStore} from 'react'

const KEY = 'barkbot.hidden'
const NONE: ReadonlySet<string> = new Set()
const heard = new Set<() => void>()
let raw: string | null = null
let now: ReadonlySet<string> = NONE
let own: string | null = null // the page's own list when storage is blocked

function read(): string | null {
  try {
    return window.localStorage.getItem(KEY)
  } catch {
    return own
  }
}

function snapshot(): ReadonlySet<string> {
  const r = read()
  if (r !== raw) {
    raw = r
    let ids: unknown = []
    try {
      ids = JSON.parse(r ?? '[]')
    } catch {}
    now = new Set(Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [])
  }
  return now
}

function subscribe(fn: () => void) {
  heard.add(fn)
  window.addEventListener('storage', fn) // another tab of this browser hid or showed one
  return () => {
    heard.delete(fn)
    window.removeEventListener('storage', fn)
  }
}

/** The ids of the bots hidden from the rail, kept up to date. */
export function useHidden(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, snapshot, () => NONE)
}

/** Shows (`shown` true) or hides one bot's tile in the rail. */
export function showInRail(id: string, shown: boolean) {
  const ids = new Set(snapshot())
  if (shown) ids.delete(id)
  else ids.add(id)
  const next = ids.size ? JSON.stringify([...ids]) : null
  own = next
  try {
    if (next) window.localStorage.setItem(KEY, next)
    else window.localStorage.removeItem(KEY)
  } catch {}
  heard.forEach((fn) => fn())
}
