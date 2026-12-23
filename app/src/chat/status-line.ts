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

/** What was said last, a card the person answered left out: that is no reply. An answer goes under its own question, so one asked on
 *  another device meanwhile can stand below it: by the rows' numbers the answer is the newer. */
function newest(bubbles: Bubble[]): Bubble | undefined {
  const said = bubbles.filter((b) => !b.answered), last = said.at(-1)
  if (last?.role !== 'user' || last.seq === undefined) return last
  const reply = said.filter((b) => b.role === 'assistant').at(-1)
  return reply?.seq !== undefined && reply.seq > last.seq ? reply : last
}

/** What the status says. `reply`: the key of the reply that the words tell of, '' where they tell of something else (a question, work).
 *  Another reply is said anew, also where the words are the same (a whole turn was missed in a drop, so no line stood between
 *  the two). A key for what holds the words: a new element in the live region is read out. */
export type Said = {words: string; reply: string}
const SILENT: Said = {words: '', reply: ''}
/** The words, once for each reply: when they have gone and come back over the same one, nothing is said. `m` is the page's memory. */
export function once(m: {told?: string; telling?: boolean}, said: Said): Said {
  if (said.reply && said.reply === m.told && !m.telling) return SILENT
  m.telling = !!said.reply
  if (said.reply) m.told = said.reply
  return said
}

/** The words the status holds now. `live` false (a gate scene): the captured state as it was, a last
 *  reply said as replied. `old`: the last bubble there was when the person last sent a message. */
export function statusLine(bot: string, s: {ask?: Ask | null; working: Working; bubbles: Bubble[]; live: boolean; openedAt: number; turned: boolean; awaited?: boolean; old?: string}): Said {
  const other = (words: string): Said => ({words, reply: ''}), replied = (): Said => ({words: `${bot} replied`, reply: newest(s.bubbles)?.key ?? ''})
  if (s.ask?.questions) return other(`${bot} asked: ${s.ask.questions[0].question}`)
  if (s.ask) return other(`${bot} asks to ${s.ask.what}`)
  if (s.working && !s.working.leaving && !s.working.ended) return other(`${bot} is working`)
  if (s.awaited) return SILENT // over, but its answer is not on the page
  const last = s.bubbles.at(-1)
  if (!s.live) return last?.role === 'assistant' ? replied() : SILENT
  if (last && last.key === s.old) return SILENT // its message came back to the box: the answer above it is not new again
  return newReply(newest(s.bubbles), s.openedAt, s.turned) ? replied() : SILENT
}
