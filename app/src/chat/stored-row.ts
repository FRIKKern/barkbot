// A stored row (Barkpark's event: message, replayed on every stream open) put among the bubbles the
// page shows. A row the page already holds (its seq) changes nothing. A row that matches what the page
// showed live claims it, instead of doubling it. Barkpark stores a turn as ONE row: the text of each of
// its model messages, joined a paragraph apart (since #25471; before, only the last). So a row claims
// one live bubble, or a run of them whose texts joined are its text. An answered card (an Allow or Deny,
// or a question's choice) lands between a turn's messages, while the turn waits for the person: a run
// passes over it, as Barkpark's row does, and the card stays as it is. Without that, a reply around an
// ask was shown twice after a reconnect: its live bubbles, then the whole row again under them.
// A stream that dropped in a turn heard only its first messages: the row claims those, and only the rest
// of it is added under them (unheard). In doubt the whole row is added: twice is better than not at all.
import type {Bubble} from './useConversation'

export type Row = Omit<Bubble, 'key'> & {seq: number}

/** The words alone, without any white space: a live bubble and its stored row may break lines differently. */
export const flat = (s: string) => s.replace(/\s+/g, '')

const open = (x: Bubble, role: Bubble['role']) => x.seq === undefined && !x.answered && x.role === role

/** What a stored reply holds after the messages this page heard live, for a turn whose stream dropped: which bubbles
 *  they are, and the rest of the words. Null unless they stand last, right under a stored message of the person's
 *  older than the row (so they are of its turn), and the row begins with exactly them, each ending where a paragraph does. */
function unheard(all: Bubble[], b: Row): {run: number[]; rest: string} | null {
  const run: number[] = []
  let i = all.length - 1
  for (; i >= 0 && (all[i].answered || open(all[i], 'assistant')); i--) if (!all[i].answered) run.unshift(i)
  const before = all[i]
  if (!run.length || before?.role !== 'user' || before.seq === undefined || before.seq >= b.seq) return null
  // The row's paragraphs are taken one at a time until they are a message's own words.
  const ends = [...b.text.matchAll(/\n[^\S\n]*\n\s*/g)]
  let from = 0
  for (const k of run) {
    const words = flat(all[k].text)
    const end = words ? ends.find((m) => m.index >= from && flat(b.text.slice(from, m.index)) === words) : undefined
    if (!end) return null
    from = end.index + end[0].length
  }
  const rest = b.text.slice(from)
  return rest.trim() ? {run, rest} : null
}

/** Where a stored row goes that is none of the bubbles: rows come in order, so while the message just sent has had
 *  no row of its own, what comes is from before it and stands above it, and the message stays last. Once a stored row
 *  stands under it, it is not known to be last any more: at the end, as ever. */
export function placeOf(all: Bubble[]): number {
  const sent = all.findIndex((x) => open(x, 'user'))
  return sent < 0 || all.slice(sent).some((x) => x.seq !== undefined) ? all.length : sent
}

/** The same words, but for spaces, invisible characters and how a letter is written. Barkpark keeps a message as it was
 *  sent; were it ever tidied on the way, its row is still known. */
const tidy = (s: string) => s.normalize('NFKC').replace(/[\s\p{C}\uFFFD]+/gu, '')
export const like = (a: string, b: string) => flat(a) === flat(b) || (!!tidy(a) && tidy(a) === tidy(b))

// A row of a stream that opened well before the message was sent is an older one's, whatever it says ("ok", again).
const LEAD_MS = 500
const older = (b: Row, x: Bubble, opened?: number) => opened !== undefined && x.role === 'user' && opened + LEAD_MS < Date.parse(x.at ?? '') && !(Date.parse(b.at ?? '') >= Date.parse(x.at ?? ''))

/** The bubbles with the stored row `b` in place: claiming the live bubbles it is, else added where it belongs.
 *  `opened`: when the stream it came on opened, by the page's clock. */
export function withRow(all: Bubble[], b: Row, opened?: number): Bubble[] {
  if (all.some((x) => x.seq === b.seq)) return all
  const claim = (x: Bubble): Bubble => ({...x, seq: b.seq, ...(b.at ? {at: b.at} : {}), ...(b.imageKinds ? {imageKinds: b.imageKinds} : {})})
  const want = flat(b.text)
  const at = placeOf(all)
  const added = (row: Row) => [...all.slice(0, at), {...row, key: `seq-${b.seq}`}, ...all.slice(at)]
  // A message of pictures alone has no words to claim by: it claims the live bubble with the same pictures.
  if (!want) {
    const same = (x: Bubble) => open(x, b.role) && !older(b, x, opened) && !flat(x.text) && (x.images ?? []).join() === (b.images ?? []).join() && (x.files ?? []).map((f) => f.name).join() === (b.files ?? []).map((f) => f.name).join()
    return all.some(same) ? all.map((x) => (same(x) && !all.slice(0, all.indexOf(x)).some(same) ? claim(x) : x)) : added(b)
  }
  // Nothing under the message just sent is an older answer: the same words there are the next turn's.
  for (let i = 0; i < (b.role === 'assistant' ? at : all.length); i++) {
    if (!open(all[i], b.role) || older(b, all[i], opened)) continue
    let got = ''
    const run: number[] = []
    for (let j = i; j < all.length && got.length < want.length; j++) {
      // An answered card inside the reply's run is passed over: never claimed, never part of the words.
      if (b.role === 'assistant' && all[j].answered) continue
      if (!open(all[j], b.role)) break
      got += flat(all[j].text)
      run.push(j)
    }
    if (got === want) return all.map((x, k) => (run.includes(k) ? claim(x) : x))
  }
  const near = b.role === 'user' ? all.findIndex((x) => open(x, 'user') && !older(b, x, opened) && like(x.text, b.text)) : -1
  if (near >= 0) return all.map((x, k) => (k === near ? claim(x) : x))
  const part = b.role === 'assistant' ? unheard(all, b) : null
  if (part) return [...all.map((x, k) => (part.run.includes(k) ? claim(x) : x)), {...b, text: part.rest, key: `seq-${b.seq}`}]
  return added(b)
}
