import type {Bubble} from '../chat/useConversation'

// How many pictures and files the Library holds (one per picture and per file, as its list has),
// and how many of them came since the Library was last on show for this bot. Seen counts live for
// the page's life only; a fresh page starts every bot at none seen.
export function libraryCount(bubbles: Bubble[]): number {
  let n = 0
  for (const b of bubbles) n += (b.images?.length ?? 0) + (b.files?.length ?? 0)
  return n
}

const seen = new Map<string, number>()

export function unseen(bot: string, count: number): number {
  return Math.max(0, count - (seen.get(bot) ?? 0))
}

export function markSeen(bot: string, count: number) {
  seen.set(bot, count)
}
