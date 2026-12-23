// One turn of a conversation is over before the next message goes: while the bot works Enter sends nothing, and the words stay in
// the box (Composer.tsx `stays`). All of this rule is in this file and what asks it.
import type {BotState} from './useConversation'

/** From a turn's end till the next message goes: so long the bot has to finish. */
const AFTER_TURN_MS = 3000
/** A message Barkpark took has its turn within this. A guess, and rather long. */
const STARTS_MS = 30_000
/** Nothing heard of a bot for this long: its person may send all the same. */
const SILENT_MS = 120_000
/** Whether `ms` have not passed since `at`. A clock set back counts as passed: nothing is held for it. */
const within = (at: number, ms: number, now = Date.now()) => now >= at && now - at < ms

/** What a page has heard of its bot's turn. `runs`: it hears one, or a card waits for an answer. `sentAt`: when a message went
 *  from here that no turn has been heard of since (0: none). `heardAt`: when anything was heard. `endedAt`: when a turn was last
 *  heard to end. `going`: a message goes from here, or its files do. */
export type Turn = {state: BotState; runs: boolean; sentAt: number; heardAt: number; endedAt: number; going: boolean}
/** What a message would have to wait for: the bot, or the person's last one. */
export const heldBy = (t: Turn): 'bot' | 'ours' | null =>
  t.going ? 'ours' : t.runs || t.state === 'working' || t.state === 'blocked' ? (within(t.heardAt, SILENT_MS) ? 'bot' : null) : within(t.sentAt, STARTS_MS) ? 'ours' : null
/** How long a message sent now is on its way before it goes to Barkpark: what is left till the bot has finished. */
export const rest = (endedAt: number) => (within(endedAt, AFTER_TURN_MS) ? AFTER_TURN_MS - (Date.now() - endedAt) : 0)

// A message may get no turn of its own, and this page cannot always tell whose it was. So that is told while it may be one of this page's
// own: a line too many is the cheaper mistake. One is settled when a turn that began after Barkpark took it has run this long, and
// no message was said to get none meanwhile.
const SETTLES_MS = 5000
/** Of a conversation, for as long as this page lives, whichever bot is open. `went`: its messages not settled, by when they were
 *  taken; the first stands for those of a page before this one. `began`: when the last turn did (0: none was heard to, or it
 *  failed). `saidAt`: when the bot was last said not to have got one. `line`: whether that stands on the page. */
type Owed = {went: {taken?: number}[]; began: number; saidAt: number; line: boolean}
export const owed = new Map<string, Owed>()
export function owedOf(id: string): Owed {
  if (!owed.has(id)) owed.set(id, {went: [{taken: Date.now()}], began: 0, saidAt: 0, line: false})
  const o = owed.get(id)!, {began} = o
  if (began && Date.now() - Math.max(began, o.saidAt) >= SETTLES_MS) o.went = o.went.filter((m) => m.taken === undefined || m.taken >= began)
  return o
}
/** A message got no turn of its own: whether that is told here. */
export function saysNotGot(id: string): boolean {
  const o = owedOf(id)
  if (o.went.length) Object.assign(o, {saidAt: Date.now(), line: true})
  return o.went.length > 0
}
