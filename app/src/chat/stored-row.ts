// A stored row (Barkpark's event: message, replayed on every stream open) put among the bubbles the page shows.
// Barkpark stores a turn's answer as ONE row, each of its messages a paragraph apart, when the turn is over; the page
// shows each message as it is heard. One rule makes the two one:
//   every answer heard live carries the number of the turn it was heard in (`turn`), and a person's message the number of
//   the turn that answers it. A stored answer is ONE turn's: it claims what was heard of that turn, wherever a person's
//   message or an answered card stands between, and only what was not heard is added, under it.
//   What is not on the page goes in by its number (seq): under all that is older, above all whose own row is still to come.
//   An answered card is a row like the others, and has its number: it is of the first answer stored after it, so it stands
//   under every answer stored before it, and never under the words of one stored after its own.
// Rows come in order, so a turn whose question has no row yet cannot own the answer that came.
// In doubt the row is added whole: twice is better than not at all.
import type {Bubble} from './useConversation'

export type Row = Omit<Bubble, 'key'> & {seq: number}

/** The words alone, without any white space: a live bubble and its stored row may break lines differently. */
export const flat = (s: string) => s.replace(/\s+/g, '')

/** The pictures and files a message carries: a picture by its id, which Barkpark makes of its bytes, and never by its name. */
const holds = (b: Omit<Bubble, 'key'>) => JSON.stringify([b.images ?? [], (b.files ?? []).map((f) => [f.id, f.name])])

const person = (b: Bubble) => b.role === 'user' && !b.answered
const sentHere = (b: Bubble) => !b.key.startsWith('seq-')
const answer = (b: Bubble) => b.role === 'assistant' && !b.answered
// Barkpark has it: a message on its way is so no more, whenever the send is answered.
const claim = (b: Row) => (x: Bubble): Bubble => ({...x, seq: b.seq, ...(x.sending && {sending: undefined}), ...(b.at ? {at: b.at} : {}), ...(b.imageKinds ? {imageKinds: b.imageKinds} : {})})

/** One turn as this page knows it. `at`: what was heard live of it and is in no row yet. `asked`: the message it answers.
 *  `turn` is missing where nothing says whose the words are. */
type Turn = {turn?: number; at: number[]; asked?: number}
/** The turns heard live and in no row yet, in the order they stand: the list is gone through once. */
function heardIn(all: Bubble[]): Turn[] {
  const by = new Map<number, Turn>()
  const heard: Turn[] = []
  const of = (turn: number) => by.get(turn) ?? by.set(turn, {turn, at: []}).get(turn)!
  let above = -1 // the last bubble that is no card
  for (const [i, b] of all.entries()) {
    if (b.answered) continue
    if (person(b)) {
      if (b.turn) of(b.turn).asked = i
    } else if (b.seq === undefined) {
      const last = heard.at(-1)
      const t = b.turn !== undefined ? of(b.turn) : last && last.turn === undefined ? last : {at: []}
      if (!t.at.length) {
        // Another tab's question, its row come since, stands right above what was heard. One sent here has a turn of its own.
        const q = all[above]
        if (q && person(q) && !(sentHere(q) && t.turn !== undefined)) t.asked = above
        heard.push(t)
      }
      t.at.push(i)
    }
    above = i
  }
  return heard
}

/** Turn `turn` has begun: it answers the oldest message sent from here that no turn has answered. (Another tab's is said to
 *  no stream; its row stands above what was heard once it comes.) */
export function begun(all: Bubble[], turn: number): Bubble[] {
  const at = all.findIndex((x) => person(x) && x.turn === undefined && sentHere(x))
  return at < 0 ? all : all.map((x, i) => (i === at ? {...x, turn} : x))
}

/** Turn `turn` is over, and was heard from its start to its end: its row says what was heard, no more. One that said
 *  nothing has no row, and its question waits for none. */
export function closed(all: Bubble[], turn: number, interrupted = false): Bubble[] {
  const last = all.filter((x) => answer(x) && x.turn === turn).at(-1)
  return all.map((x) => (x.turn !== turn ? x : last ? {...x, whole: true, ...(interrupted && x === last && {interrupted: true as const})} : {...x, turn: 0}))
}

/** The bubble `key` of the conversation as it stood (`was`), in the same one read anew from its rows (`now`, those read so far). What was
 *  heard or sent here has a key of the page's own, and mostly no number: its row comes only with the next stream. So its words tell. An
 *  answer's row begins with all that was heard of its turn; `over` is what stands above the bubble in it. A card's key is the same in both.
 *  `more`: the row continues past the words heard live. Null while its row is not there. */
export function foundAgain(was: Bubble[], key: string | undefined, now: Bubble[]): {at: Bubble; over: string[]; more: boolean} | null {
  const i = was.findIndex((b) => b.key === key), mine = was[i]
  const found = (at: Bubble | undefined, over: string[] = []) => (at ? {at, over, more: false} : null)
  if (!mine) return null
  if (mine.answered) return found(now.find((b) => b.key === key))
  // What one row holds: the answers that have its number, or were heard in its turn and have none.
  const its = (b: Bubble) => answer(mine) && answer(b) && b.seq === mine.seq && (b.seq !== undefined || (b.turn !== undefined && b.turn === mine.turn))
  const over = was.slice(0, i).filter(its).map((b) => b.text)
  if (mine.seq !== undefined) return found(now.find((b) => !b.answered && b.seq === mine.seq), over)
  const want = flat([...over, mine.text].join('')), carried = holds(mine)
  const like = (b: Bubble, said: string) => (answer(mine) ? said.startsWith(want) : said === want && holds(b) === carried)
  // Those that have no row yet stand under the last that has one, in the order their rows come: of several that say the same, it is as
  // far down among the new rows as it was here.
  let from = i
  while (from > 0 && was[from - 1].seq === undefined) from--
  const above = was[from - 1]?.seq ?? -1
  const before = new Map<Bubble | number, {b: Bubble; said: string}>()
  for (const b of was.slice(from, i)) {
    if (b.answered || b.role !== mine.role || its(b)) continue
    const of = (answer(b) && b.turn) || b
    before.set(of, {b, said: (before.get(of)?.said ?? '') + flat(b.text)})
  }
  const nth = [...before.values()].filter(({b, said}) => like(b, said)).length
  const at = now.filter((b) => !b.answered && b.role === mine.role && (b.seq ?? -1) > above && like(b, flat(b.text)))[nth]
  return at ? {at, over, more: flat(at.text).length > want.length} : null
}

/** The answer `b` heard live in turn `turn`. */
export const withHeard = (all: Bubble[], b: Bubble, turn: number): Bubble[] => [...all, {...b, turn}]

/** Answered cards from their stored row `seq`: a card the page has gets the row's number, and any other stands where that
 *  number says, under what was heard live of its turn, above a later card. No card stands above an answer stored before it:
 *  one that does as its number comes goes under that answer. */
export function withCards(all: Bubble[], cards: Bubble[], seq: number): Bubble[] {
  const last = (l: Bubble[]) => l.reduce((n, x, i) => (answer(x) && (x.seq ?? Infinity) < seq ? i : n), -1)
  const its = (x: Bubble) => x.seq === undefined && cards.some((b) => b.key === x.key)
  const up = all.filter((x, i) => its(x) && i < last(all))
  const fresh = [...up, ...cards.filter((b) => !all.some((x) => x.key === b.key))].map((b) => ({...b, seq}))
  const now = all.filter((x) => !up.includes(x)).map((x) => (its(x) ? {...x, seq} : x))
  // It is of the newest turn heard whose question is older than it.
  const of = heardIn(now).filter((t) => (now[t.asked ?? -1]?.seq ?? Infinity) < seq).at(-1)?.turn
  const later = now.findIndex((x, i) => x.answered && x.seq === undefined && i > last(now))
  const at = Math.min(place(now, seq, (x) => !up.length && x.turn === of), later < 0 ? Infinity : later)
  return [...now.slice(0, at), ...fresh, ...now.slice(at)]
}

/** Where a row goes: under all that is older, and under what was heard live and has no row yet where that is `older` too;
 *  else it is newer. */
function place(all: Bubble[], seq: number, older: (x: Bubble) => boolean): number {
  let at = all.length
  while (at > 0 && !((all[at - 1].seq ?? Infinity) < seq)) at--
  for (; at < all.length; at++) {
    const x = all[at]
    if (person(x) || x.seq !== undefined) break
    if (x.turn !== undefined && !older(x)) break
  }
  return at
}

/** The person's message at `i` has just got its number. Another device's older one can stand under it: that came by its number while
 *  this one had none, under a card answered after this one was sent. Then this one goes under all that is older, as it is stored.
 *  Not if words of its own turn stand there: a question is never put under its answer. What is stored before it is no answer to it,
 *  whatever turn it has: a page that joins a turn in its middle takes a message sent since for the one that turn answers. */
function under(all: Bubble[], i: number): Bubble[] {
  const mine = all[i], older = (x: Bubble) => x.seq !== undefined && x.seq < mine.seq!
  if (!person(mine) || !all.some((x, k) => k > i && person(x) && older(x))) return all
  let to = all.length - 1
  while (!older(all[to])) to--
  if (all.slice(i + 1, to + 1).some((x) => mine.turn && x.turn === mine.turn && !older(x))) return all
  return [...all.slice(0, i), ...all.slice(i + 1, to + 1), mine, ...all.slice(to + 1)]
}

/** What the stored words hold after the messages `said`, if they begin with exactly them, each a whole number of paragraphs. */
function rest(said: string[], stored: string): string | null {
  const ends = [...stored.matchAll(/\n(?:[^\S\n]*\n)+/g)].map((m) => ({to: m.index, next: m.index + m[0].length}))
  let at = 0
  for (const w of said.map(flat)) {
    const end = w ? ends.find((e) => flat(stored.slice(at, e.to)) === w) : undefined
    if (!end) return null
    at = end.next
  }
  return stored.slice(at)
}

/** The answer `b` found among the turns heard live: which messages it claims, and what it holds beside them. */
function found(all: Bubble[], heard: Turn[], b: Row, running?: number): {t: Turn; at: number[]; after: string} | null {
  const want = flat(b.text)
  for (const t of heard) {
    if ((t.turn !== undefined && t.turn === running) || (t.asked !== undefined && !((all[t.asked].seq ?? Infinity) < b.seq))) continue
    // All of it, or some of its messages in a row: an older recorder kept only the last one, and what a turn had
    // half said as it failed may be stored nowhere.
    for (let i = 0; i < t.at.length; i++) {
      let got = ''
      for (let j = i; j < t.at.length && got.length < want.length; j++) {
        got += flat(all[t.at[j]].text)
        if (got === want) return {t, at: t.at.slice(i, j + 1), after: ''}
      }
    }
    // The stream dropped in it: only its first messages were heard. Not if nothing says whose they are.
    if (all[t.at[0]].whole || (t.turn === undefined && t.asked === undefined)) continue
    const after = rest(t.at.map((k) => all[k].text), b.text)
    if (after) return {t, at: t.at, after}
  }
  return null
}

/** The cards stored before row `seq` that stand under bubble `at` go above it. */
function raised(all: Bubble[], seq: number, at: number): Bubble[] {
  const low = (x: Bubble, i: number) => at >= 0 && i > at && !!x.answered && (x.seq ?? Infinity) < seq
  return all.some(low) ? [...all.slice(0, at), ...all.filter(low), ...all.slice(at).filter((x, i) => !low(x, i + at))] : all
}

/** Turn `turn`'s answer is row `seq`: where the words of a later turn begin. A card stored before that row is of none, though it may
 *  have been put among them. An answer stored before that row is no later one, whatever turn it was heard in: a turn that ended
 *  without a word leaves its question waiting, and the next row that comes is then taken for its answer. */
const after = (all: Bubble[], seq: number, turn = Infinity) => all.findIndex((x) => answer(x) && (x.turn ?? 0) > turn && (x.seq ?? Infinity) > seq)

/** The bubbles with the stored row `b` in place: claiming the live bubbles it is, else added where it belongs. `running`:
 *  the turn being heard, whose answer is stored only when it is over: the row is not taken for its. */
export function withRow(all: Bubble[], b: Row, running?: number): Bubble[] {
  if (all.some((x) => x.seq === b.seq)) return all
  const fresh = (more: Partial<Bubble> = {}): Bubble => ({...b, key: `seq-${b.seq}`, ...more})
  const put = (to: Bubble[], at: number, x: Bubble) => [...to.slice(0, at), x, ...to.slice(at)]
  // An answer nothing was heard of: every card stored before it stands above it.
  const whole = (to: Bubble[], at: number, x: Bubble) => raised(put(to, at, x), b.seq, at)
  // Only replies can break lines differently in storage. A space in a person's message can separate two words.
  const words = (text: string) => b.role === 'user' ? text : flat(text)
  const want = words(b.text)
  const its = holds(b), same = (x: Bubble) => words(x.text) === want && holds(x) === its
  const heard = heardIn(all)
  if (b.role === 'user' || !want) {
    const i = all.findIndex((x) => x.role === b.role && !x.answered && x.seq === undefined && same(x))
    if (i >= 0) return under(all.map((x, k) => (k === i ? claim(b)(x) : x)), i)
    // Above what was heard live and has no row yet, as it is stored.
    return put(all, place(all, b.seq, () => false), fresh())
  }
  const got = found(all, heard, b, running)
  if (got) {
    const {t, at, after: more} = got
    // A card stored before an answer older than this one is not of this one: it goes above its words.
    const before = all.reduce((n, x) => (answer(x) && (x.seq ?? Infinity) < b.seq ? Math.max(n, x.seq!) : n), 0)
    const up = raised(raised(all, b.seq, after(all, b.seq, t.turn)), before, at[0])
    if (up !== all) return withRow(up, b, running)
    const mine = new Set(at)
    const now = all.map((x, k) => (mine.has(k) ? claim(b)(x) : x))
    if (!more.trim()) {
      // With no new bubble to carry them, show the attachments above the reply as on reload.
      const first = now[at[0]]
      if (b.files) first.files = b.files
      if (b.images) first.images = b.images
      if (b.imageNames) first.imageNames = b.imageNames
      if (b.interrupted) now[at.at(-1)!].interrupted = true
      return now
    }
    let end = at.at(-1)! + 1
    while (now[end]?.answered) end++
    return put(now, end, fresh({text: more}))
  }
  // Nothing of it was heard. It answers the oldest stored message that has no answer: one no turn has taken, or one whose
  // turn said nothing here yet.
  const taken = new Set(heard.map((t) => t.asked))
  const stored = new Set(all.map((x) => (answer(x) && x.seq !== undefined ? x.turn : undefined)))
  const waits = (x: Bubble, i: number) => person(x) && !taken.has(i) && x.seq !== undefined && (x.turn === undefined || (x.turn > 0 && !stored.has(x.turn)))
  const about = all.findIndex(waits)
  // Never under an answer that is newer: one heard whole, or being heard, whose own row would else have come first.
  const newer = heard.find((t) => t.turn !== undefined && (all[t.at[0]].whole || t.turn === running))?.at[0] ?? Infinity
  const above = (at: number) => Math.min(at, Math.max(newer, about + 1))
  // No message waits for it: then it is of a turn heard in part, whose words it does not begin with.
  if (about < 0) return whole(all, above(place(all, b.seq, () => true)), fresh())
  const turn = all[about].turn
  if (turn !== undefined) {
    const up = raised(all, b.seq, after(all, b.seq, turn))
    return up !== all ? withRow(up, b, running) : whole(all, above(place(all, b.seq, (x) => x.turn === turn)), fresh({turn}))
  }
  // Of messages nothing here has answered, all before this row are done with: a stopped turn leaves no answer.
  const now = all.map((x, i) => (waits(x, i) ? {...x, turn: 0} : x))
  return whole(now, above(place(now, b.seq, () => false)), fresh())
}
