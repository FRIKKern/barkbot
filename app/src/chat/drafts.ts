// Words typed in a bot's Prompt but not sent, kept in this browser by bot id (barkbot.draft.<id>),
// so a reload or a restart finds them in Prompt (routes/index.tsx) and the rail marks the bot's tile
// (Rail.tsx). Waiting pictures and files are kept beside them in chat/waiting-kept.ts. Blocked
// storage changes nothing: the words are then kept for the page's life only, and no tile is marked.
import {useSyncExternalStore} from 'react'

export const wordsKey = (botId: string) => `barkbot.draft.${botId}`
const told = new Set<() => void>()

export function readWords(botId: string): string | null {
  try {
    return window.localStorage.getItem(wordsKey(botId))
  } catch {
    return null
  }
}

export function keepWords(botId: string, words: string) {
  try {
    if (words) window.localStorage.setItem(wordsKey(botId), words)
    else window.localStorage.removeItem(wordsKey(botId))
  } catch {
    return
  }
  told.forEach((f) => f())
}

// A change in another tab comes as a storage event; one in this tab through keepWords.
function listen(f: () => void) {
  told.add(f)
  const other = (e: StorageEvent) => (e.key === null || e.key.startsWith('barkbot.draft.')) && f()
  window.addEventListener('storage', other)
  return () => {
    told.delete(f)
    window.removeEventListener('storage', other)
  }
}

/** Whether this bot has unsent words kept; false on the server and before the first paint. */
export function useHasWords(botId: string): boolean {
  return useSyncExternalStore(listen, () => !!readWords(botId), () => false)
}
