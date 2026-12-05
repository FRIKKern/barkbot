// Settings > General > Bots in the rail: the ids of the bots switched off there, kept in this
// browser (localStorage barkbot.hiddenBots). A hidden bot has no tile and no ⌘ digit; a link to it
// (?bot=, ⌘-click) still opens it. A browser that keeps nothing hides for the page's life only.
import {useSyncExternalStore} from 'react'

export const HIDDEN_KEY = 'barkbot.hiddenBots'
const NONE: string[] = []
let now: string[] | null = null
const told = new Set<() => void>()

function read(): string[] {
  if (now) return now
  try {
    const v: unknown = JSON.parse(window.localStorage.getItem(HIDDEN_KEY) ?? '[]')
    now = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    now = []
  }
  return now
}

/** Show or hide one bot's tile, and keep the choice in this browser. */
export function setHidden(id: string, hide: boolean) {
  const was = read()
  if (was.includes(id) === hide) return
  now = hide ? [...was, id] : was.filter((x) => x !== id)
  try {
    window.localStorage.setItem(HIDDEN_KEY, JSON.stringify(now))
  } catch {
    // Kept for the page's life only.
  }
  told.forEach((f) => f())
}

/** The hidden bots' ids; none on the server and before the first paint reads them. */
export function useHidden(): string[] {
  return useSyncExternalStore(
    (f) => {
      told.add(f)
      return () => told.delete(f)
    },
    read,
    () => NONE,
  )
}
