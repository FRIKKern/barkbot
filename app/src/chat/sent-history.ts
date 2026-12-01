// The messages sent from Prompt to a bot, newest first, kept in this browser by a key (the bot id), so
// Up and Down in an empty Prompt walk them after a reload or a switch of bots. Fifty at most; sending
// the newest again does not add it twice. Blocked or broken storage changes nothing: the list is then
// kept for the page's life only, in `kept`.
export const SENT_KEEP = 50
const sentKey = (key: string) => `barkbot.sent.${key}`

export function readSent(key: string | undefined, kept: string[]): string[] {
  if (!key) return kept
  try {
    const raw = window.localStorage.getItem(sentKey(key))
    const list: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? list.filter((s): s is string => typeof s === 'string' && s !== '').slice(0, SENT_KEEP) : kept
  } catch {
    return kept
  }
}

export function addSent(key: string | undefined, kept: string[], text: string): string[] {
  const list = readSent(key, kept)
  const next = list[0] === text ? list : [text, ...list].slice(0, SENT_KEEP)
  if (key) {
    try {
      window.localStorage.setItem(sentKey(key), JSON.stringify(next))
    } catch {}
  }
  return next
}
