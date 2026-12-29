// The messages sent from Prompt, kept in this browser by bot id (oldest first, the 50 newest), so Up
// and Down in an empty Prompt walk back through them after a reload or a switch of bots. A send that
// repeats the newest is not added twice. Blocked storage changes nothing: the list is then kept for
// the page's life only. So is a list storage still reads but would not write (full, or a browser that
// refuses writes only): the page's own copy, newest send and all, wins until a write is kept again,
// so a send is never dropped from Up for the older list still in storage.
import {place} from './account.ts'
import {putIn} from './sent-notes.ts'
const MAX = 50
const sentKey = (key: string) => `barkbot${place}.sent.${key}`
const memory = new Map<string, string[]>()
const pageOnly = (key: string) => !key || key.startsWith('viewer:')

export function sentList(key: string): string[] {
  if (!pageOnly(key) && !memory.has(key)) {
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
  if (pageOnly(key)) return
  try {
    putIn(sentKey(key), JSON.stringify(kept))
    // Kept: storage holds the newest again, and is read from there (another tab's sends too).
    memory.delete(key)
  } catch {}
}
