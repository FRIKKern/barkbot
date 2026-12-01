// A bot's desktop alerts, per bot, in this browser: Activity's Notifications card turns them off
// for one bot, and that bot's replies and asks then raise no desktop notification (routes/index.tsx
// asks before each). Kept as one localStorage list of muted bot ids; storage that cannot be read
// or written (private mode, a server render) reads as none muted.
const KEY = 'barkbot.muted'

function read(): string[] {
  try {
    const v: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

/** Whether this bot's desktop alerts are off in this browser. */
export const isMuted = (id: string) => read().includes(id)

/** Turns this bot's desktop alerts off (muted) or back on. */
export function setMuted(id: string, muted: boolean) {
  const ids = read().filter((x) => x !== id)
  if (muted) ids.push(id)
  try {
    if (ids.length) window.localStorage.setItem(KEY, JSON.stringify(ids))
    else window.localStorage.removeItem(KEY)
  } catch {}
}
