// What you have seen of a conversation: the highest stored row number (seq) the page showed while
// its tab was visible, kept in this browser by conversation id. The transcript reads it once when a
// conversation opens and draws a New line above the first reply past it (Transcript.tsx). Blocked
// storage changes nothing but that: no line.
export const seenKey = (sessionId: string) => `barkbot.seen.${sessionId}`

/** The seq last seen in this conversation, or null when none is kept (or storage is blocked). */
export function readSeen(sessionId: string): number | null {
  try {
    const n = Number(window.localStorage.getItem(seenKey(sessionId)) ?? NaN)
    return Number.isInteger(n) && n >= 0 ? n : null
  } catch {
    return null
  }
}

/** Keeps `seq` as seen, only while the tab is visible and only forward (a replay never lowers it). */
export function markSeen(sessionId: string, seq: number) {
  if (typeof document === 'undefined' || document.visibilityState !== 'visible') return
  try {
    const before = readSeen(sessionId)
    if (before === null || seq > before) window.localStorage.setItem(seenKey(sessionId), String(seq))
  } catch {}
}
