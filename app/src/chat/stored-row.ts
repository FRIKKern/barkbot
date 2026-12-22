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

/** Where the rows of the `from`th reading end among the bubbles. Barkpark reads a stream's rows all at once, after it has
 *  opened (chat_controller.ex, replay). So a message sent when one of them had come is not among them: they are older, and
 *  stand above it. One sent before the first of them may be: they are matched, as ever. */
export function endOf(all: Bubble[], from = Infinity): number {
  const at = all.findIndex((x) => x.on !== undefined && x.on >= from)
  return at < 0 ? all.length : at
}

/** The bubbles with the stored row `b` in place: claiming the live bubbles it is, else added at the end (of its stream's rows). */
export function withRow(all: Bubble[], b: Row, from?: number): Bubble[] {
  if (all.some((x) => x.seq === b.seq)) return all
  const end = endOf(all, from)
  if (end < all.length) return [...withRow(all.slice(0, end), b), ...all.slice(end)]
  const claim = (x: Bubble): Bubble => ({...x, seq: b.seq, ...(b.at ? {at: b.at} : {}), ...(b.imageKinds ? {imageKinds: b.imageKinds} : {})})
  const want = flat(b.text)
  // An answer stored before a message just sent, whose own row has not come (rows come in order), stands above
  // it, and nothing under it is that answer: the same words there are the next turn's.
  const sent = b.role === 'assistant' ? all.findIndex((x) => open(x, 'user')) : -1
  const at = sent < 0 || all.slice(sent).some((x) => x.seq !== undefined) ? all.length : sent
  // A message of pictures alone has no words to claim by: it claims the live bubble with the same pictures.
  if (!want) {
    const same = (x: Bubble) => open(x, b.role) && !flat(x.text) && (x.images ?? []).join() === (b.images ?? []).join() && (x.files ?? []).map((f) => f.name).join() === (b.files ?? []).map((f) => f.name).join()
    return all.some(same) ? all.map((x) => (same(x) && !all.slice(0, all.indexOf(x)).some(same) ? claim(x) : x)) : [...all, {...b, key: `seq-${b.seq}`}]
  }
  for (let i = 0; i < at; i++) {
    if (!open(all[i], b.role)) continue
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
  const part = b.role === 'assistant' ? unheard(all, b) : null
  if (part) return [...all.map((x, k) => (part.run.includes(k) ? claim(x) : x)), {...b, text: part.rest, key: `seq-${b.seq}`}]
  return [...all.slice(0, at), {...b, key: `seq-${b.seq}`}, ...all.slice(at)]
}
