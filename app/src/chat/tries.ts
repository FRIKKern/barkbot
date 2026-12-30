// What is known of a message's tries (outbox.ts), wherever it is kept: this page, localStorage, the note in IndexedDB, and
// the note that it was sent at all. Nothing is picked: every try seen anywhere counts, and of each the surest outcome. A try
// that may have gone is so until its own outcome is known. So what one place has lost or not heard yet, another still says.
import type {Parts} from './useConversation'

/** `out`: sent, not answered. `safe`: no answer, but Barkpark knows its key. `look`: no answer, and it may not. `no`: it did
 *  not go. `ok`: it went. */
export type How = 'out' | 'safe' | 'look' | 'no' | 'ok'
/** One try: the key it went under, in which conversation (`to`, a hash), and when. `parts`: what Barkpark called its files;
 *  `files`: it had some. `next`: the key for the try after one that did not go. */
export type Try = {id: string; key: string; to: string; at: number; how: How; next?: string; parts?: Parts; files?: true}

const SURE: Record<How, number> = {out: 0, safe: 1, look: 2, no: 3, ok: 4}
// Barkpark remembers a key for 24 h: until an hour before that, sending the message again is safe.
const KEY_MS = 23 * 3600 * 1000
const KEPT = 6 // of those that did not go; one that may have gone is never let go of

/** All of them, oldest first. */
export function union(...all: (Try[] | undefined)[]): Try[] {
  const by = new Map<string, Try>()
  for (const t of all.flatMap((x) => x ?? [])) {
    const was = by.get(t.id)
    if (!was) by.set(t.id, {...t})
    else {
      const sure = SURE[t.how] > SURE[was.how] ? t : was
      by.set(t.id, {...was, ...sure, parts: sure.parts ?? was.parts ?? t.parts})
    }
  }
  const tries = [...by.values()].sort((a, b) => a.at - b.at)
  const over = tries.filter((t) => t.how === 'no').slice(0, -KEPT)
  return tries.filter((t) => !over.includes(t))
}
export const went = (tries: Try[]) => tries.some((t) => t.how === 'ok')
export const doubts = (tries: Try[]) => tries.filter((t) => t.how === 'out' || t.how === 'safe' || t.how === 'look')
// A replay does not renew the key. The first unresolved try in this conversation may already have used it.
const young = (t: Try, open: Try[]) => {
  const first = open.find((x) => x.to === t.to && x.key === t.key) ?? t
  return Date.now() - first.at < KEY_MS
}
const whole = (t: Try) => !t.files || !!t.parts // under one key it is the same files, by the same ids
/** The try that can be made again and run once, in this conversation: the last with a key Barkpark knows. */
export const again = (tries: Try[], to: string) => {
  const open = doubts(tries)
  return open.filter((t) => t.how === 'safe' && t.to === to && young(t, open) && whole(t)).at(-1)
}
// Two tabs may each have stored the files of one message: under its one key that is not the same request, and Barkpark says
// so (idempotency_key_reused), not that it went. What is not known here (a full store) may be so.
const asOne = (a: Try, b: Try) => (!a.files && !b.files) || (!!a.parts && !!b.parts && JSON.stringify(a.parts.refs) === JSON.stringify(b.parts.refs))
/** Those that may have gone and would not be found out by sending `to` this conversation. */
export const unsafe = (tries: Try[], to: string) => {
  const same = again(tries, to)
  return doubts(tries).filter((t) => t !== same && !(same && t.key === same.key && t.to === to && t.how === 'safe' && asOne(t, same)))
}
/** The key and the files the next try goes with. `first`: the message's own key, for its first. */
export function follow(tries: Try[], to: string, first: string, fresh: () => string): {key: string; parts?: Parts} {
  const same = again(tries, to)
  if (same) return {key: same.key, parts: same.parts}
  const last = tries.filter((t) => t.to === to).at(-1)
  if (!last) return {key: tries.length ? fresh() : first}
  // Refused: its files are stored anew, as the reason may be that Barkpark has them no more.
  if (last.how === 'no') return last.next && last.next !== last.key ? {key: last.next} : {key: last.key, parts: last.parts}
  // It may have gone, and its person knows. If Barkpark does know its key it still runs once: a key it has forgotten runs just
  // as a new one would, so here the age is the last try's own.
  return Date.now() - last.at < KEY_MS && whole(last) ? {key: last.key, parts: last.parts} : {key: fresh()}
}
/** For the store the tabs share: no words and no names. */
export const bare = (tries: Try[]): Try[] => tries.map(({parts, ...t}) => ({...t, files: t.files || (parts?.refs.length ? true : undefined)}))

// A BarkBot from before the list of tries says it with these, and may be open in another tab, or be gone back to: they are
// written beside the list as that one would have written them, and read when it wrote them last (`by`).
export type Old = {id: string; key: string; at: number; page: string; state?: string; parts?: Parts; went?: number; look?: true; session?: string; by?: string}
const byOf = (o: Old) => [o.page, o.key, o.went, o.look].join()
export function forOld<T extends Old & {sends?: Try[]}>(o: T): T {
  const open = doubts(o.sends ?? [])
  const now = {...o, went: open[0]?.at, look: open.some((t) => t.how === 'look' || (t.how === 'out' && o.state !== 'going')) || undefined}
  return {...now, by: byOf(now)}
}
export function fromOld(o: Old & {sends?: Try[]}, hash: (s: string) => string): Try[] {
  if (o.by === byOf(o)) return o.sends ?? []
  const own: Try[] = o.went === undefined && !o.look ? [] : [{id: `of ${o.key}`, key: o.key, to: o.session ? hash(o.session) : '', at: o.went ?? o.at, how: o.look ? 'look' : o.state === 'going' ? 'out' : 'safe', parts: o.parts, files: o.parts?.refs.length ? true : undefined}]
  return union(o.sends, own)
}
