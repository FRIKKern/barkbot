// The conversation's live status (Transcript's .sr-status, a polite role=status): what a screen reader
// hears while the focus stays in Prompt. As the oracle's, it says "<bot> replied" for a reply that
// lands while the conversation is open (oracle-replying, -after-long, -pictures-sent, -file-sent,
// -choice-answered), and nothing for one that was already there when it opened: the 1.3.0 captures of
// a resting conversation whose last row is the bot's (oracle-turn-1040, -main-1280, -library) have the
// status empty. Ours said "<bot> replied" each time a bot was opened or the page reloaded, as soon as
// the stored rows replayed: an old reply heard as a new one.
import type {Ask, Bubble, Working} from './useConversation'

/** A reply that came while this conversation was open: heard live (no stored row yet), stored at or
 *  after it opened (a reconnect's tail lands the turn as a stored row), or the reply to a turn this
 *  page saw (Working or a question), whatever the server's clock says. */
export function newReply(b: Bubble | undefined, openedAt: number, turned: boolean): boolean {
  if (!b || b.role !== 'assistant') return false
  if (turned || b.seq === undefined) return true
  const at = b.at ? Date.parse(b.at) : NaN
  return Number.isFinite(at) && at >= openedAt
}

/** The newest reply there is: a card the person answered is none. A person's message may stand below it: one that crossed. */
export const lastReply = (bubbles: Bubble[]): Bubble | undefined => bubbles.filter((b) => b.role === 'assistant' && !b.answered).at(-1)

/** What was said last, by anyone. */
const lastSaid = (bubbles: Bubble[]): Bubble | undefined => bubbles.filter((b) => !b.answered).at(-1)

/** What the status says. `reply`: the key of the reply that the words tell of, '' where they tell of something else (a question, work).
 *  Another reply is said anew, also where the words are the same (a whole turn was missed in a drop, so no line stood between
 *  the two). A key for what holds the words: a new element in the live region is read out. */
export type Said = {words: string; reply: string; stopped?: true}
const SILENT: Said = {words: '', reply: ''}
/** The words, once for each reply: when they have gone and come back over the same one, nothing is said. `m` is the page's memory. */
export function once(m: Pick<Memory, 'told' | 'telling'>, said: Said): Said {
  // Keep the first wording while this reply stands: a rename would change the live text and announce it again.
  // That the reply was stopped is news, and is said while the words still stand.
  if (m.told && said.reply === m.told.reply && (!m.telling || said.stopped === m.told.stopped)) return m.telling ? m.told : SILENT
  m.telling = !!said.reply
  if (said.reply) m.told = said
  return said
}

/** What the page remembers of a conversation, from the moment it opened (`at`). `old`: the reply there was before it saw a turn. */
export type Memory = {at: number; turned: boolean; old?: string; under?: string; told?: Said; telling?: boolean}
/** Told of each drawing, before the words are asked for. */
export function remember(m: Memory, s: {ask?: Ask | null; working: Working; bubbles: Bubble[]}): void {
  const reply = lastReply(s.bubbles), last = lastSaid(s.bubbles)
  if (!m.turned && !newReply(reply, m.at, false)) m.old = reply?.key
  if (s.ask || (s.working && !s.working.leaving && !s.working.ended)) m.turned = true
  // A new message stands under the reply: the words go, and are not back if it does not go and its words are in the box again.
  if (last?.role === 'user' && last.key !== m.under) (m.under = last.key), (m.telling = false)
}

/** The words the status holds now. `live` false (a gate scene): the captured state as it was, a last
 *  reply said as replied. `old`: `Memory`'s. */
export function statusLine(bot: string, s: {ask?: Ask | null; working: Working; bubbles: Bubble[]; live: boolean; openedAt: number; turned: boolean; awaited?: boolean; old?: string}): Said {
  const other = (words: string): Said => ({words, reply: ''}), reply = lastReply(s.bubbles)
  const replied = (): Said => ({words: reply?.interrupted ? `${bot} stopped` : `${bot} replied`, reply: reply?.key ?? '', ...(reply?.interrupted && {stopped: true as const})})
  if (s.ask?.questions) return other(`${bot} asked: ${s.ask.questions[0].question}`)
  if (s.ask) return other(`${bot} asks to ${s.ask.what}`)
  if (s.working && !s.working.leaving && !s.working.ended) return other(`${bot} is working`)
  if (s.awaited) return SILENT // over, but its answer is not on the page, or maybe not all of it
  if (!s.live) return s.bubbles.at(-1)?.role === 'assistant' ? replied() : SILENT
  if (reply?.key === s.old) return SILENT // it was there before
  const last = lastSaid(s.bubbles), under = last?.role === 'user' // a message that crossed, or waits for its own
  if (under && last.seq === undefined && !reply?.whole) return SILENT // the rows are still coming in: its own is not here
  return newReply(reply, s.openedAt, s.turned && !under) ? replied() : SILENT
}
