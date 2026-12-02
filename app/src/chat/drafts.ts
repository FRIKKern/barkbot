// Words typed but not sent, kept in this browser by bot id, so a reload or a restart finds them in
// Prompt, and the rail marks that bot's tile. Pictures and files are not kept: their bytes are stored
// only by a send. Blocked storage changes nothing: the words are then kept for the page's life only.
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
