// A bot left in the middle of its work, and picked again (components/shownBefore.ts keeps what it showed). What it had said
// of that turn is in no stored row till the turn is over, and the stream does not say it again. Two things happen to it here:
//
//   its row comes          the row is ONE for the whole turn. Where it says what was heard, or begins with it, the bubbles
//                          stay as they are and only what is new is added under them. Else the row stands, alone.
//   all rows are read      no row had it: it is kept only if its turn runs still. That is so when a turn runs, nobody has
//                          asked anything since, and nothing was answered since. In doubt it goes: words that are no longer
//                          true are worse than words that come back with the answer.
//
// A message sent while that turn runs gets no turn of its own, and Barkpark then stores what the turn has said so far UNDER that
// message (its recorder.ex; useConversation.ts gotNoTurn). The page hears of it (ranOn), and that row is the words over the message.
// Not heard, nothing tells it from an answer to the message in the same words: both stand, for twice is better than gone.
//
// The words are told apart by the message they answer, and one conversation's list is only ever put in that conversation. That message is
// known by its stored number, not by its words: a person may ask the same twice. One sent while the page was open has no number yet
// (a fraction, components/shownBefore.ts): it is the first, second, … message with those words.
import {flat, rest} from './stored-row'
import type {Bubble} from './useConversation'

const says = (b: Bubble) => b.role === 'assistant' && !b.answered
const person = (b: Bubble) => b.role === 'user' && !b.answered
/** The words with one space for any white space: "a part" is not "apart", though a live bubble and its row may break lines differently. */
const spaced = (s: string) => s.trim().replace(/\s+/g, ' ')
/** How many of the person's messages in `all` have the words `asked`. */
const times = (all: Bubble[], asked: string) => all.filter((b) => person(b) && flat(b.text) === asked).length

/** What stood under one message of the person's: its answer's bubbles, and the answered cards among them. `seq`: that message's stored
 *  number, if it had one. `nth`: which it is of those with the same words (0: no message stood over them). */
export type LeftTurn = {asked: string; seq?: number; nth: number; stands: Bubble[]}

/** The turns whose bubbles are not just their rows: heard live and in no row yet, or several with one row. */
export function leftTurns(left: Bubble[]): LeftTurn[] {
  const turns: LeftTurn[] = [{asked: '', nth: 0, stands: []}]
  for (const [i, b] of left.entries()) {
    if (person(b)) turns.push({asked: flat(b.text), seq: Number.isInteger(b.seq) ? b.seq : undefined, nth: times(left.slice(0, i + 1), flat(b.text)), stands: []})
    else turns.at(-1)!.stands.push(b)
  }
  return turns.filter(({stands}) => {
    const words = stands.filter(says)
    return words.some((b, i) => b.rowless || (i > 0 && b.seq === words[i - 1].seq))
  })
}

/** Which of `parts` the stored words are, and what these hold after them. */
function heardOf(parts: Bubble[], stored: string): {parts: Bubble[]; after: string} | null {
  const want = spaced(stored), said = parts.map((b) => spaced(b.text))
  for (let i = 0; i < parts.length; i++) {
    // Each goes on where the one before it ended, over the space between two of them.
    for (let j = i, at = 0; j < parts.length && at < want.length && want.startsWith(said[j], at); j++) {
      at += said[j].length
      if (at === want.length) return {parts: parts.slice(i, j + 1), after: ''}
      if (want[at] === ' ') at++
    }
  }
  if (!parts.length || !parts.every((b) => b.rowless)) return null
  const after = rest(parts.map((b) => b.text), stored, spaced)
  return after ? {parts, after} : null
}

/** Puts `missing` of what stood there back among the bubbles, over `foot` (none: last), each where it stood: above the answered
 *  card it stood above, and above the cards that were not there when the bot was left. A bot waits while it asks, so what it had
 *  said by then was said before those. Under it all stands a message sent since from here. */
function putBack(all: Bubble[], stood: Bubble[], missing: Bubble[], foot?: Bubble): Bubble[] {
  const now = [...all]
  const since = (x: Bubble) => x.seq === undefined || (!!x.answered && !stood.some((y) => y.key === x.key))
  for (const b of missing) {
    const card = stood.slice(stood.indexOf(b) + 1).find((x) => x.answered && now.some((y) => y.key === x.key))
    let at = card ? now.findIndex((x) => x.key === card.key) : foot ? now.indexOf(foot) : now.length
    while (!card && at > 0 && since(now[at - 1])) at--
    // A number between its neighbours' says where it stands. Its turn's number was the page's that heard it.
    now.splice(at, 0, {...b, turn: undefined, seq: (now[at - 1]?.seq ?? 0) + 0.0001})
  }
  return now
}

/** `b` as a part of the stored `row`: with its own key, words and time. */
const partOf = (row: Bubble, b: Bubble): Bubble => ({...row, key: b.key, text: b.text, ...(b.at && {at: b.at}), ...(b.heardAs && {heardAs: b.heardAs})})

/** A message got no turn of its own, for the turn that ran as the bot was left runs still: the next answer stored begins with these words. */
export function ranOn(all: Bubble[]): Bubble[] {
  return all.some((b) => b.rowless === 'open' && !b.ranOn) ? all.map((b) => (b.rowless === 'open' ? {...b, ranOn: true} : b)) : all
}

/** The row at `at` is what a turn had said as a message sent since got none (ranOn): its words stay over that message, and what is new
 *  in it comes right under them, as it was said before. Null: it is not that row. `above`: the message the row stands under. */
function saidBefore(all: Bubble[], at: number, above: number): Bubble[] | null {
  const row = all[at], on = all.filter((b, i) => b.rowless && b.ranOn && i < above)
  // Only the first answer stored after them.
  if (!on.length || all.some((x) => x !== row && says(x) && !x.rowless && x.seq !== undefined && x.seq > on[0].seq! && x.seq < row.seq!)) return null
  const got = heardOf(on, row.text)
  if (!got) return null
  const now = all.filter((x) => x !== row)
  let end = now.indexOf(got.parts.at(-1)!) + 1
  while (now[end]?.answered && (now[end].seq ?? 0) < row.seq!) end++
  if (got.after.trim()) now.splice(end, 0, {...row, text: got.after})
  return now.map((x) => (got.parts.includes(x) ? partOf(row, x) : x))
}

/** Row `seq` has just been put among the bubbles: where it is what was heard before the bot was left, the bubbles that
 *  stood there take its place, each with its own key and time. One that stands there already stays where it is, also over a card
 *  answered since, and only what is new comes where the row is. */
export function withLeft(all: Bubble[], seq: number, turns: LeftTurn[]): Bubble[] {
  if (!turns.length) return all
  const at = all.findIndex((x) => x.key === `seq-${seq}`)
  const row = all[at]
  if (!row || !says(row) || row.rowless || row.images || row.files) return all
  let above = at - 1
  while (above >= 0 && !person(all[above])) above--
  const before = saidBefore(all, at, above)
  if (before) return before
  const asked = above < 0 ? '' : flat(all[above].text), nth = times(all.slice(0, above + 1), asked)
  // Words with no row that stand over this row's own question are of an earlier turn, also where both questions and both answers say the
  // same: that turn was stopped, as far as is known here, and its words stay where they are.
  const free = (b: Bubble) => {
    const i = all.findIndex((x) => x.key === b.key)
    return i < 0 || all[i] === row || (!!all[i].rowless && i > above)
  }
  for (const t of turns) {
    if (t.asked !== asked || (t.seq === undefined ? t.nth !== nth : t.seq !== all[above]?.seq)) continue
    const got = heardOf(t.stands.filter((b) => says(b) && (b.rowless || b.seq === seq) && free(b)), row.text)
    if (!got) continue
    const missing = got.parts.filter((b) => !all.some((x) => x !== row && x.key === b.key))
    return putBack(all, t.stands, missing, row).flatMap((x): Bubble[] => {
      if (x === row) return got.after.trim() ? [{...row, text: got.after}] : []
      const b = got.parts.find((y) => y.key === x.key)
      return [b ? partOf(row, b) : x]
    })
  }
  // The answer to that message is another than what was heard: it says it all, so those words are not said twice.
  return all.some((x, i) => i > above && i < at && x.rowless) ? all.filter((x, i) => !(i > above && i < at && x.rowless)) : all
}

/** All rows are read, and a turn runs: what was heard of it before the bot was left, under its question. */
export function withOpen(all: Bubble[], left: Bubble[]): Bubble[] {
  const open = left.filter((b) => b.rowless === 'open')
  const missing = open.filter((b) => !all.some((x) => x.key === b.key))
  if (!missing.length) return all
  const asked = left.filter(person)
  const rows = all.filter((b) => b.seq !== undefined && !b.answered)
  const last = rows.at(-1)
  // Asked again, or answered, since: by another tab or another device.
  if (!last || !asked.length || rows.filter(person).length !== asked.length) return all
  if (person(last) ? flat(last.text) !== flat(asked.at(-1)!.text) : !open.some((b) => b.key === last.key)) return all
  return putBack(all, left, missing)
}
