// Bots hidden from the rail (Settings > General > Bots in the rail), by id, kept per browser. A
// hidden bot keeps its page: ?bot= and a Command-click still open it. The Main Bot is never hidden.
import {useSyncExternalStore} from 'react'

const KEY = 'barkbot.rail.hidden'
const NONE: string[] = []
const heard = new Set<() => void>()
let kept: string[] | null = null

// Storage can be missing or refused (a private window, a server render): then nothing is hidden.
function read(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : NONE
  } catch {
    return NONE
  }
}

export function hiddenBots(): string[] {
  return (kept ??= read())
}

export function setHidden(id: string, hide: boolean) {
  const rest = hiddenBots().filter((x) => x !== id)
  kept = hide ? [...rest, id] : rest
  try {
    localStorage.setItem(KEY, JSON.stringify(kept))
  } catch {}
  heard.forEach((f) => f())
}

// Another tab's change is heard too.
function listen(f: () => void) {
  const other = (e: StorageEvent) => {
    if (e.key !== KEY) return
    kept = read()
    f()
  }
  heard.add(f)
  window.addEventListener('storage', other)
  return () => {
    heard.delete(f)
    window.removeEventListener('storage', other)
  }
}

export function useHidden(): string[] {
  return useSyncExternalStore(listen, hiddenBots, () => NONE)
}
