// A stored row (Barkpark's event: message, replayed on every stream open) put among the bubbles the
// page shows. A row the page already holds (its seq) changes nothing. A row that matches what the page
// showed live claims it, instead of doubling it. Barkpark stores a turn as ONE row: the text of each of
// its model messages, joined a paragraph apart (since #25471; before, only the last). So a row claims
// one live bubble, or a run of them whose texts joined are its text. An answered card (an Allow or Deny,
// or a question's choice) lands between a turn's messages, while the turn waits for the person: a run
// passes over it, as Barkpark's row does, and the card stays as it is. Without that, a reply around an
// ask was shown twice after a reconnect: its live bubbles, then the whole row again under them.
import type {Bubble} from './useConversation'

export type Row = Omit<Bubble, 'key'> & {seq: number}

/** The words alone, without any white space: a live bubble and its stored row may break lines differently. */
export const flat = (s: string) => s.replace(/\s+/g, '')

const open = (x: Bubble, role: Bubble['role']) => x.seq === undefined && !x.answered && x.role === role

/** The bubbles with the stored row `b` in place: claiming the live bubbles it is, else added at the end. */
export function withRow(all: Bubble[], b: Row): Bubble[] {
  if (all.some((x) => x.seq === b.seq)) return all
  const claim = (x: Bubble): Bubble => ({...x, seq: b.seq, ...(b.at ? {at: b.at} : {}), ...(b.imageKinds ? {imageKinds: b.imageKinds} : {})})
  const want = flat(b.text)
  // A message of pictures alone has no words to claim by: it claims the live bubble with the same pictures.
  if (!want) {
    const same = (x: Bubble) => open(x, b.role) && !flat(x.text) && (x.images ?? []).join() === (b.images ?? []).join() && (x.files ?? []).map((f) => f.name).join() === (b.files ?? []).map((f) => f.name).join()
    return all.some(same) ? all.map((x) => (same(x) && !all.slice(0, all.indexOf(x)).some(same) ? claim(x) : x)) : [...all, {...b, key: `seq-${b.seq}`}]
  }
  for (let i = 0; i < all.length; i++) {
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
  return [...all, {...b, key: `seq-${b.seq}`}]
}
