// Words typed but not sent, kept in this browser by bot id, so a reload or a restart finds them in
// Prompt, and the rail can mark a bot that holds some. Pictures and files are not kept: their bytes
// are stored only by a send. Blocked storage changes nothing: the words are then kept for the page's
// life only, as before.
import {useEffect, useState} from 'react'

export const wordsKey = (botId: string) => `barkbot.draft.${botId}`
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
  } catch {}
}

/** Whether this bot has words waiting, read after each draw (the server has no storage) and on a
 *  change made in another tab. Never for the open bot (`skip`): its words are in the box. */
export function useHasWords(botId: string, skip: boolean): boolean {
  const [has, setHas] = useState(false)
  useEffect(() => {
    setHas(!skip && !!readWords(botId))
  })
  useEffect(() => {
    const on = (e: StorageEvent) => {
      if (e.key === null || e.key === wordsKey(botId)) setHas(!skip && !!readWords(botId))
    }
    window.addEventListener('storage', on)
    return () => window.removeEventListener('storage', on)
  }, [botId, skip])
  return has
}
