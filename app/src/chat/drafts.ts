// Words typed in a bot's Prompt but not sent, kept in this browser by bot id (barkbot.draft.<id>),
// so a reload or a restart finds them in Prompt (routes/index.tsx) and the rail marks the bot's tile
// (Rail.tsx). Waiting pictures and files are kept beside them in chat/waiting-kept.ts, which also sets
// a small barkbot.waiting.<id> flag here, so a bot holding only a picture is marked too. Blocked
// storage changes nothing: the words are then kept for the page's life only, and no tile is marked.
import {useSyncExternalStore} from 'react'
import {putIn} from './sent-notes'

export const wordsKey = (botId: string) => `barkbot.draft.${botId}`
export const waitingKey = (botId: string) => `barkbot.waiting.${botId}`
const told = new Set<() => void>()

export function readWords(botId: string): string | null {
  try {
    return window.localStorage.getItem(wordsKey(botId))
  } catch {
    return null
  }
}

/** Answers whether the browser kept them. */
export function keepWords(botId: string, words: string): boolean {
  const set = () => {
    try {
      if (words) putIn(wordsKey(botId), words)
      else window.localStorage.removeItem(wordsKey(botId))
      return true
    } catch {
      return false
    }
  }
  const had = !!readWords(botId)
  if (!set() && !beforeMark(set)) return false
  // The tiles say only whether there are words. Told of each letter, every bot's tile read the storage again.
  if (had !== !!words) told.forEach((f) => f())
  return true
}

/** Marks (or unmarks) this bot as holding waiting pictures or files; waiting-kept.ts calls it. */
export function markWaiting(botId: string, on: boolean) {
  try {
    if (on) putIn(waitingKey(botId), '1')
    else window.localStorage.removeItem(waitingKey(botId))
  } catch {
    return
  }
  told.forEach((f) => f())
}

/** The browser had no room for words: the marks of all bots give them their place, and each stands again if there is room for it. Answers whether `set` kept them. */
export function beforeMark(set: () => boolean): boolean {
  let marks: string[] = []
  try {
    marks = Object.keys(window.localStorage).filter((k) => k.startsWith(waitingKey(''))).map((k) => k.slice(waitingKey('').length))
  } catch {}
  if (!marks.length) return false
  for (const id of marks) markWaiting(id, false)
  const kept = set()
  for (const id of marks) markWaiting(id, true)
  return kept
}

let behind = new Set<string>() // the bots a closed tab left words for that are in no box, as this page last looked (left-behind.ts)
export function leftBehind(ids: string[]) {
  if (ids.length === behind.size && ids.every((id) => behind.has(id))) return
  behind = new Set(ids)
  told.forEach((f) => f())
}

function hasWaiting(botId: string): boolean {
  try {
    return window.localStorage.getItem(waitingKey(botId)) !== null
  } catch {
    return false
  }
}

// A change in another tab comes as a storage event; one in this tab through keepWords or markWaiting.
function listen(f: () => void) {
  told.add(f)
  const other = (e: StorageEvent) => (e.key === null || e.key.startsWith('barkbot.draft.') || e.key.startsWith('barkbot.waiting.')) && f()
  window.addEventListener('storage', other)
  return () => {
    told.delete(f)
    window.removeEventListener('storage', other)
  }
}

export const hasWords = (botId: string) => !!readWords(botId) || hasWaiting(botId) || behind.has(botId)
/** Whether this bot has unsent words, or waiting pictures or files, kept; false on the server and before the first paint. */
export function useHasWords(botId: string): boolean {
  return useSyncExternalStore(listen, () => hasWords(botId), () => false)
}
