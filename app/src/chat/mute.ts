// Activity > Notifications > Desktop alerts for this bot: the ids of the bots switched off there,
// kept in this browser (localStorage barkbot.mutedBots). A muted bot's replies and asks raise no
// desktop notification (routes/index.tsx skips notifyReply and notifyAsk for it); every other bot's
// still do. Settings' Notifications switch stays the master one. A browser that keeps nothing
// mutes for the page's life only. A change made in another tab comes as a storage event: this tab
// drops its copy and tells its subscribers, so the switch and the alerts follow at once.
import {useSyncExternalStore} from 'react'

export const MUTED_KEY = 'barkbot.mutedBots'
const NONE: string[] = []
let now: string[] | null = null
const told = new Set<() => void>()
let heard = false

function read(): string[] {
  if (now) return now
  if (!heard) {
    heard = true
    window.addEventListener('storage', (e) => {
      if (e.key !== null && e.key !== MUTED_KEY) return
      now = null
      told.forEach((f) => f())
    })
  }
  try {
    const v: unknown = JSON.parse(window.localStorage.getItem(MUTED_KEY) ?? '[]')
    now = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    now = []
  }
  return now
}

/** Whether this bot's desktop alerts are off in this browser. */
export const isMuted = (id: string) => read().includes(id)

/** Turn one bot's desktop alerts off or on, and keep the choice in this browser. */
export function setMuted(id: string, mute: boolean) {
  const was = read()
  if (was.includes(id) === mute) return
  now = mute ? [...was, id] : was.filter((x) => x !== id)
  try {
    window.localStorage.setItem(MUTED_KEY, JSON.stringify(now))
  } catch {
    // Kept for the page's life only.
  }
  told.forEach((f) => f())
}

/** The muted bots' ids; none on the server and before the first paint reads them. */
export function useMuted(): string[] {
  return useSyncExternalStore(
    (f) => {
      told.add(f)
      return () => told.delete(f)
    },
    read,
    () => NONE,
  )
}
