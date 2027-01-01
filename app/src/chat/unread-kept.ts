// The unread dots, kept across a reload. The page's own dots (Shell.tsx useUnread) are React state,
// so a reload cleared them. Now each bot's last seen time is kept in this browser (localStorage
// barkbot.botSeen.<bot id>): the newest row time (its preview's `at`) the page showed for it while
// its dot was off, or, for the open bot, now. A new conversation starts at its server time.
// After a load, the first preview read of a bot that is
// not open and whose newest row is a reply later than its kept time marks it unread again. A bot with no
// kept time (never seen in this browser, or no storage) is never marked. Opening it, or the window
// getting focus, clears the dot, as it does a live one.
import {useEffect, useRef, useState} from 'react'
import type {Last} from './previews'

const seenKey = (botId: string) => `barkbot.botSeen.${botId}`

/** When this bot was last seen here (ms), or null when nothing is kept. */
export function botSeenAt(botId: string): number | null {
  try {
    const raw = window.localStorage.getItem(seenKey(botId))
    const n = raw === null ? NaN : Number(raw)
    return Number.isFinite(n) ? n : null
  } catch {
    return null
  }
}

/** Keeps `at` (ms) as this bot's last seen time when it is later than what is kept. */
export function markBotSeen(botId: string, at: number) {
  if (!Number.isFinite(at)) return
  try {
    const was = botSeenAt(botId)
    if (was === null || at > was) window.localStorage.setItem(seenKey(botId), String(at))
  } catch {}
}

/** Whether a bot whose newest row was written at `at` has a reply not seen since `seen`. */
export const unseenSince = (seen: number | null, at: number) => seen !== null && Number.isFinite(at) && at > seen

/** Weigh the first timed preview once. Your own row also sets the seen time,
 *  but only a reply can bring back a dot. Live dots are the page's own. */
export function useKeptUnread(open: string, rows: Record<string, Pick<Last, 'at' | 'yours'>>, live: string[], opened: Record<string, string>) {
  const [kept, setKept] = useState<string[]>([])
  // Bots whose first preview time on this page was already weighed against the kept time.
  const weighed = useRef(new Set<string>())
  const shown = kept.filter((id) => id !== open)
  useEffect(() => {
    const fresh: string[] = []
    for (const [id, {at, yours}] of Object.entries(rows)) {
      if (!at || weighed.current.has(id)) continue
      weighed.current.add(id)
      // For a conversation started on this page even the first preview is live. Focus decides its dot.
      if (!opened[id] && !yours && id !== open && unseenSince(botSeenAt(id), Date.parse(at))) fresh.push(id)
    }
    if (fresh.length) setKept((k) => [...new Set([...k, ...fresh])])
    // A bot with no dot is seen up to its newest row; the open one up to now.
    for (const [id, {at: iso}] of Object.entries(rows)) {
      if (!iso || fresh.includes(id) || live.includes(id) || shown.includes(id)) continue
      const at = Date.parse(iso)
      markBotSeen(id, id === open ? Math.max(Date.now(), at) : at)
    }
  }, [open, rows, live.join(' '), shown.join(' '), opened])
  // Opening a bot reads it.
  useEffect(() => {
    if (kept.includes(open)) setKept((k) => k.filter((id) => id !== open))
  }, [open, kept.join(' ')])
  // Reading in another window clears only the restored dot whose reply it reached.
  useEffect(() => {
    if (!kept.length) return
    const read = (e: StorageEvent) => {
      const id = kept.find((id) => e.key === seenKey(id))
      if (!id) return
      const at = rows[id]?.at
      const seen = botSeenAt(id)
      if (at && seen !== null && seen >= Date.parse(at)) setKept((k) => k.filter((other) => other !== id))
    }
    window.addEventListener('storage', read)
    return () => window.removeEventListener('storage', read)
  }, [kept, rows])
  // The window getting focus clears every dot, as it does the live ones.
  useEffect(() => {
    const clear = () => setKept([])
    window.addEventListener('focus', clear)
    return () => window.removeEventListener('focus', clear)
  }, [])
  return shown
}
