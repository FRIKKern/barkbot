// The Library tab's number, which only a screen reader hears, and its dot: how many pictures and files the conversation holds (as many as
// the Library lists), and how many came since the Library was last on show for this bot. A bot whose
// Library was never opened in this browser counts all of them new. Kept per bot in this browser
// (localStorage barkbot.librarySeen.<bot id>), so a reload keeps what was seen; blocked storage
// counts nothing seen.
import type {Bubble} from '../chat/useConversation'

export function libraryCount(bubbles: Bubble[]): number {
  return bubbles.reduce((n, b) => n + (b.images?.length ?? 0) + (b.files?.length ?? 0), 0)
}

const seenKey = (bot: string) => `barkbot.librarySeen.${bot}`

export function librarySeen(bot: string): number {
  try {
    const n = Number(window.localStorage.getItem(seenKey(bot)) ?? 0)
    return Number.isFinite(n) && n > 0 ? n : 0
  } catch {
    return 0
  }
}

export function markLibrarySeen(bot: string, count: number) {
  try {
    window.localStorage.setItem(seenKey(bot), String(count))
  } catch {}
}
