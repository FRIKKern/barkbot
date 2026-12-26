// What each bot's conversation showed when it was left, in page memory (not across reloads). A pick remounts the page and its
// stream reads every row again from the first, so a bot seen a moment ago stood empty until they had come. Its page starts
// with these instead, and the rows take their places as they are read: they have the same keys (scroll-kept.ts namesOf).
import type {Bubble} from '../chat/useConversation'

export type LeftAs = {sessionId: string; hostId: string; startedAt: string | null; bubbles: Bubble[]; picture: (id: string) => string | null}

/** A longer conversation is read anew, some rows a frame, as before: all of it in one drawing is one long task. */
const MOST_ROWS = 400
/** The bots whose words are kept, the ones left last. */
const MOST_BOTS = 8
const left = new Map<string, LeftAs>()

/** What a bot's conversation showed. `sessionId`: only if it is still that conversation. */
export function shownBefore(botId: string | null, sessionId?: string | null): LeftAs | undefined {
  const was = botId === null ? undefined : left.get(botId)
  return was && (sessionId === undefined || was.sessionId === sessionId) ? was : undefined
}

/** The bot is left. A message on its way is not kept: it may yet come back to the box. What was heard live has no row here yet
 *  (Barkpark sends none to a stream that is open), so it gets a number between its neighbours' till its own is read: with
 *  none it would be taken for a reply that comes now (seen.ts, status-line.ts), and slide in (Transcript.tsx STANDS). */
export function leftShowing(botId: string, now: LeftAs) {
  left.delete(botId)
  const all = now.bubbles.filter((b) => !b.sending)
  const asked = all.map((b) => b.role === 'user' && !b.answered).lastIndexOf(true)
  const used = new Set<string>()
  let seq = 0
  const bubbles = all.map((b, i): Bubble => {
    seq = b.seq ?? seq + 0.0001
    // An answer heard in several parts has one row, so the parts have one number: each has a key of its own all the same.
    let key = b.answered ? b.key : `seq-${seq}`
    for (let n = 2; used.has(key); n++) key = `seq-${seq}-${n}`
    used.add(key)
    const live = b.role === 'assistant' && !b.answered && (b.seq === undefined || !!b.rowless)
    // `open`: said to the last message there, by a turn whose end was not heard here. It may run still (chat/left-words.ts).
    const rowless: Bubble['rowless'] = asked >= 0 && i > asked && !b.whole ? 'open' : 'over'
    return {...b, seq, key, ...(b.seq === undefined && {heardAs: b.key}), ...(live && {rowless})}
  })
  if (!bubbles.length || bubbles.length > MOST_ROWS) return
  left.set(botId, {...now, bubbles})
  if (left.size > MOST_BOTS) left.delete(left.keys().next().value!)
}

/** Whether as much has been read again as was shown. Where a row is gone for good, the page stops waiting when all is read
 *  (stored-known.ts). So it does for the words of a turn that ran: only then is it known whether they have a row. */
export const caughtUp = (was: LeftAs, bubbles: Bubble[]) =>
  bubbles.filter((b) => b.seq !== undefined).length >= was.bubbles.length && was.bubbles.every((w) => w.rowless !== 'open' || bubbles.some((b) => b.key === w.key))
