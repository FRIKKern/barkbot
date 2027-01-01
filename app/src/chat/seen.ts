// What was seen of each conversation: the highest stored row number (seq) the page showed while the
// tab was visible, kept in this browser (localStorage) per conversation. The transcript reads it once
// when a conversation opens and draws a New line over the first reply stored after it
// (Transcript.tsx). Without storage there is simply no line. A reply heard live has no seq until a
// later replay gives it one, so while such a reply is on the page the time is kept too: a reply stored
// before it was read, not as new.
import type {Bubble} from './useConversation'

const seenKey = (place: string) => `barkbot.seen.${place}`
const seenAtKey = (place: string) => `barkbot.seen.${place}.at`

/** A reply heard live: on the page, not yet given its stored row's seq. */
export const heardLive = (bubbles: Bubble[]) => bubbles.some((b) => b.role === 'assistant' && !b.answered && b.seq === undefined)

/** When this conversation was last watched with a live reply on the page (ms), or null. */
export function seenAt(place: string): number | null {
  try {
    const raw = window.localStorage.getItem(seenAtKey(place))
    const n = raw === null ? NaN : Number(raw)
    return Number.isFinite(n) ? n : null
  } catch {
    return null
  }
}

/** Keeps now as seen: called while a live reply is on the page and the tab is visible, or as it hides. */
export function markSeenAt(place: string) {
  try {
    window.localStorage.setItem(seenAtKey(place), String(Date.now()))
  } catch {}
}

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
    if (was !== null && top <= was) return
    window.localStorage.setItem(seenKey(place), String(top))
    if (!heardLive(bubbles)) window.localStorage.removeItem(seenAtKey(place))
  } catch {}
}

/** The first reply that landed while the tab was hidden: not on the page as it hid (`had`), and no row of the opening history. */
export const firstHidden = (bubbles: Bubble[], had: Set<string>): string | null =>
  bubbles.find((b) => b.role === 'assistant' && !b.answered && b.replay !== 'opening' && !had.has(b.key))?.key ?? null

/** Only opening history without a pending live read can use sequence alone. */
export function firstUnseen(bubbles: Bubble[], seen: number | null, openedAt: number, watched: number | null = null): string | null {
  if (seen === null) return null
  const b = bubbles.find((x) => {
    if (x.role !== 'assistant' || x.answered || x.seq === undefined || x.seq <= seen) return false
    if (watched !== null && x.at && Date.parse(x.at) <= watched) return false
    return x.replay !== undefined && ((x.replay === 'opening' && watched === null) || !(x.at && Date.parse(x.at) >= openedAt))
  })
  return b?.key ?? null
}
