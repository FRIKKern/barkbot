// What was seen of each conversation: the highest stored row number (seq) the page showed while the
// tab was visible, kept in this browser (localStorage) per conversation. The transcript reads it once
// when a conversation opens and draws a New line over the first reply stored after it
// (Transcript.tsx). Without storage there is simply no line.
import type {Bubble} from './useConversation'

const seenKey = (place: string) => `barkbot.seen.${place}`

/** The seq last seen in this conversation, or null when none is kept (never opened here, or no storage). */
export function seenSeq(place: string): number | null {
  try {
    const raw = window.localStorage.getItem(seenKey(place))
    const n = raw === null ? NaN : Number(raw)
    return Number.isFinite(n) ? n : null
  } catch {
    return null
  }
}

/** The newest stored row among the bubbles, kept as seen when the tab is visible and it is newer than what is kept. */
export function markSeen(place: string, bubbles: Bubble[]) {
  const top = Math.max(-Infinity, ...bubbles.flatMap((b) => (b.seq !== undefined ? [b.seq] : [])))
  if (!Number.isFinite(top)) return
  try {
    if (document.visibilityState !== 'visible') return
    const was = seenSeq(place)
    if (was === null || top > was) window.localStorage.setItem(seenKey(place), String(top))
  } catch {}
}

/** The first reply stored after `seen` and written before `openedAt` (a reply arriving while the
 *  conversation is open is not one you missed): the New line goes above it. */
export function firstUnseen(bubbles: Bubble[], seen: number | null, openedAt: number): string | null {
  if (seen === null) return null
  const b = bubbles.find((x) => x.role === 'assistant' && !x.answered && x.seq !== undefined && x.seq > seen && !(x.at && Date.parse(x.at) >= openedAt))
  return b?.key ?? null
}
