// What you have seen of a conversation: the highest stored row number (seq) shown while the tab was
// visible, kept in this browser per conversation. Transcript draws its New line above the first row
// past it. Blocked storage keeps nothing: then there is simply no line.
const seenKey = (id: string) => `barkbot.seen.${id}`

export function seenSeq(id: string | null | undefined): number | null {
  if (!id) return null
  try {
    const n = Number(window.localStorage.getItem(seenKey(id)) ?? NaN)
    return Number.isFinite(n) ? n : null
  } catch {
    return null
  }
}

/** Keeps `seq` as seen, never lower than before, and only while the tab is shown. */
export function markSeen(id: string | null | undefined, seq: number | undefined) {
  if (!id || seq === undefined || typeof document === 'undefined' || document.visibilityState !== 'visible') return
  try {
    const was = seenSeq(id)
    if (was === null || seq > was) window.localStorage.setItem(seenKey(id), String(seq))
  } catch {}
}
