// The Library tab's number and dot: how many pictures and files the conversation holds (as many as
// the Library lists), and how many came since the Library was last on show for this bot. A bot whose
// Library was never opened on this page counts all of them new. Kept per bot for the page's life.
import type {Bubble} from '../chat/useConversation'

export function libraryCount(bubbles: Bubble[]): number {
  return bubbles.reduce((n, b) => n + (b.images?.length ?? 0) + (b.files?.length ?? 0), 0)
}

const seen = new Map<string, number>()
export const librarySeen = (bot: string) => seen.get(bot) ?? 0
export const markLibrarySeen = (bot: string, count: number) => void seen.set(bot, count)
