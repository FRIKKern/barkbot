// The messages sent from Prompt, kept in this browser by bot id (oldest first, the 50 newest), so Up
// and Down in an empty Prompt walk back through them after a reload or a switch of bots. A send that
// repeats the newest is not added twice. Blocked storage changes nothing: the list is then kept for
// the page's life only.
const MAX = 50
const sentKey = (key: string) => `barkbot.sent.${key}`
const memory = new Map<string, string[]>()

export function sentList(key: string): string[] {
  if (key) {
    try {
      const raw = window.localStorage.getItem(sentKey(key))
      const list: unknown = raw === null ? null : JSON.parse(raw)
      if (Array.isArray(list)) return list.filter((s): s is string => typeof s === 'string' && !!s).slice(-MAX)
    } catch {}
  }
  return memory.get(key) ?? []
}

export function addSent(key: string, text: string) {
  if (!text) return
  const list = sentList(key)
  if (list[list.length - 1] !== text) list.push(text)
  const kept = list.slice(-MAX)
  memory.set(key, kept)
  if (!key) return
  try {
    window.localStorage.setItem(sentKey(key), JSON.stringify(kept))
  } catch {}
}
