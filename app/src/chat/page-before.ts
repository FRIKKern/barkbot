// What this page last read of each bot, for as long as the page is up. Going back to a bot shows what was read of it at once, and
// reads it again behind. When that read was refused, "Could not load your bots" took the place of all of it: the conversation, the
// list of bots, an open picture. Now the bot stays as it was read, and a line says that it may not be up to date.
// Only for a read that may do better the next time: a sign-in that is over, or an access that is taken away, is told as before.
// In the browser only: the server reads for everybody, and keeps nothing here.
import type {Chat, ChatLoadFailure} from './api'

/** The parts of a page's read (routes/index.tsx loadPage) that are looked at here. `asked`: the bot its address names, null for none. */
type Read = Omit<Chat, 'wants'> & {asked: string | null; readAt: number | null}

const NOT_NOW = 'Barkpark could not be read just now, so this page may not be up to date. It is read again when you open a bot.'

const reads = new Map<string, Read>()
let newest: Read | null = null
let first = '' // the bot that an address with none opened

const olderThan = (before: Read | null | undefined, read: Read) => !before || (before.readAt ?? 0) <= (read.readAt ?? 0)

/** A read that came. The page keeps the server's, that it was loaded with, by itself. */
export function keepRead(read: Read): void {
  if (!read.host) return // no computer: that page says what to do, and has its own Check again
  if (olderThan(reads.get(read.botId), read)) reads.set(read.botId, read)
  if (!olderThan(newest, read)) return
  newest = read
  if (read.asked === null) first = read.botId
}

/** The page for the address: as it was read now, or, when it could not be, as this bot was read before, with the newest list of bots. */
export function orBefore<P extends object>(page: P, asked: string | null): P {
  if (typeof window === 'undefined') return page
  const now = page as unknown as Read & {loadFailure?: ChatLoadFailure}
  // Another bot was opened in its place, as its own record could not be read.
  const unread = !now.loadFailure && now.missed === 'unread'
  if (!now.loadFailure && !unread) {
    keepRead(now)
    return page
  }
  const had = unread || now.loadFailure === 'unavailable' ? reads.get(asked ?? first) : undefined
  const its = had && newest?.bots.find((b) => b.id === had.botId)
  if (!had || !newest || !its) return page
  const {bots, sessions, readAt} = newest
  // Its first message may have opened its conversation since.
  const sessionId = sessions[had.botId] ?? had.sessionId
  return {...had, asked, bots, sessions, readAt, bot: its.name, sessionId, startedAt: sessionId === had.sessionId ? had.startedAt : null, missed: undefined, notice: NOT_NOW} as unknown as P
}
