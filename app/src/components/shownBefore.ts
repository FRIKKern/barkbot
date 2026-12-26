// What each bot's conversation showed when it was left, in page memory (not across reloads). A pick remounts the page and its
// stream reads every row again from the first, so a bot seen a moment ago stood empty until they had come. Its page starts
// with these instead, and the rows take their places as they are read: they have the same keys (scroll-kept.ts keyOf).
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
  let seq = 0
  const bubbles = now.bubbles.filter((b) => !b.sending).map((b) => {
    seq = b.seq ?? seq + 0.0001
    return {...b, seq, key: b.answered ? b.key : `seq-${seq}`}
  })
  if (!bubbles.length || bubbles.length > MOST_ROWS) return
  left.set(botId, {...now, bubbles})
  if (left.size > MOST_BOTS) left.delete(left.keys().next().value!)
}

/** Whether as much has been read again as was shown. Where a row is gone for good, the page stops waiting when all is read
 *  (stored-known.ts). */
export const caughtUp = (was: LeftAs, bubbles: Bubble[]) => bubbles.filter((b) => b.seq !== undefined).length >= was.bubbles.length
