// What stands in each bot's box, kept in this browser as it changes: the words (drafts.ts), the pictures and files
// (waiting-kept.ts), and beside them the box's own id and its line (barkbot.draftid.<bot>), so a reload or another tab
// has the same message there, not one that reads the same (outbox.ts). The id holds only for just what it was written
// with. One place for all of the page, so what one bot's box writes late never meets another writer.
import * as outbox from './outbox'
import type {Draft, Lines} from './outbox'
import {keepWords, markWaiting, readWords} from './drafts'
import {before, hashOf, noted, taken} from './sent-notes'
import {keepWaiting, readWaiting} from './waiting-kept'

const STUCK_MS = 2000
const idKey = (botId: string) => `barkbot.draftid.${botId}`
const now = new Map<string, Draft>()
const found = new Map<string, Draft>() // what `load` put in `now`: the store has it already
const read = new Set<string>() // the bots whose kept draft is in their box: before that, nothing may write over it
const wrote = new Map<string, string>() // the pictures and files the store has, by their ids
const mine = new Map<string, Set<string>>() // every picture and file this page's box has had
const ours = new Map<string, string>() // the draft this page wrote last, or read
const idsOf = (h: Pick<Draft, 'pictures' | 'files'>) => JSON.stringify([...h.pictures, ...h.files].map((x) => x.id ?? x.name))
const just = (h: Pick<Draft, 'text' | 'pictures' | 'files'>) => hashOf(h.text + idsOf(h))
const has = (h: Draft) => !!(h.text || h.pictures.length || h.files.length)

const keptId = (botId: string): {id?: unknown; of?: unknown; line?: unknown} | null => {
  try {
    return JSON.parse(window.localStorage.getItem(idKey(botId)) ?? 'null')
  } catch {
    return null
  }
}
const had = (botId: string, d: Draft) => {
  const all = mine.get(botId) ?? new Set<string>()
  mine.set(botId, all)
  for (const x of [...d.pictures, ...d.files]) if (x.id) all.add(x.id)
  return all
}
function keepId(botId: string, d: Draft) {
  try {
    if (has(d)) window.localStorage.setItem(idKey(botId), JSON.stringify({id: d.id, of: just(d), line: d.line}))
    else window.localStorage.removeItem(idKey(botId))
    ours.set(botId, d.id)
  } catch {}
}
/** The draft as the browser keeps it, with its own id while it is just what that was written with. */
async function stored(botId: string): Promise<Draft> {
  const w = await readWaiting(botId)
  const d: Draft = {id: '', text: readWords(botId) ?? '', pictures: w?.pictures ?? [], files: w?.files ?? []}
  const n = keptId(botId)
  if (!has(d)) return d
  had(botId, d)
  const line = typeof n?.line === 'string' ? n.line : undefined
  if (typeof n?.id === 'string' && n.id && n.of === just(d)) {
    ours.set(botId, n.id)
    return {...d, id: n.id, line}
  }
  const fresh = {...d, id: outbox.newId(), line: outbox.mayHaveGone(line) ? line : undefined}
  keepId(botId, fresh) // so the next tab reads the same one
  return fresh
}

/** Writes what this bot's box holds, and with it what of its messages on their way the browser could not keep apart. */
async function write(botId: string, lines: Lines): Promise<boolean> {
  const whole = (): Draft => {
    const d = now.get(botId) ?? outbox.EMPTY
    const more = outbox.unkept(botId)
    if (!more.length) return d
    return {
      id: outbox.newId(),
      text: [...more.filter((m) => !m.words).map((m) => m.held.text), d.text].filter(Boolean).join('\n'),
      pictures: [...more.filter((m) => !m.files).flatMap((m) => m.held.pictures), ...d.pictures],
      files: [...more.filter((m) => !m.files).flatMap((m) => m.held.files), ...d.files],
      line: lines.beside(lines.maybe),
    }
  }
  const words = whole()
  // A box with no words forgets its own, not what another tab has written for the bot since.
  const theirs = !words.text && !!keptId(botId)?.id && keptId(botId)!.id !== ours.get(botId)
  if (!theirs) keepId(botId, words)
  const ok = theirs || keepWords(botId, words.text)
  await outbox.moved(botId)
  const all = whole()
  if (!theirs && idsOf(all) !== idsOf(words)) keepId(botId, {...all, text: words.text})
  if (wrote.get(botId) === idsOf(all)) return ok
  if (!(await keepWaiting(botId, all.pictures, all.files, had(botId, all)))) return false
  // A message of it that waits to be opened is a draft too, though its box holds nothing.
  if (outbox.cameBack(botId)) markWaiting(botId, true)
  wrote.set(botId, idsOf(all))
  return ok
}

/** The box holds this now. Answers, later, whether the browser has it. */
export function hold(botId: string, d: Draft, lines: Lines): Promise<boolean> {
  now.set(botId, d)
  return read.has(botId) ? write(botId, lines) : Promise.resolve(false)
}
/** The same again, once a message on its way is done with. */
export const again = (botId: string, lines: Lines) => void (read.has(botId) && write(botId, lines))
/** This message is not this page's to keep any more: another tab has it, or it went. */
export function letGo(id: string) {
  for (const [botId, d] of now) if (d.id === id) now.set(botId, outbox.EMPTY)
}
/** The pictures and files of a message left the box for its own place: the store's are no longer what was written. */
export const moving = (botId: string) => void wrote.delete(botId)
/** A message of this bot came back unsent while its page is not open: its tile says Draft, till its box is written next. */
export function returned(botId: string) {
  wrote.delete(botId)
  markWaiting(botId, true)
}

/** The reads under way: a page that opens twice in one moment (React's trial run of an effect) waits for one, the later
 *  opening's, and not first for the other's. Not if a message came back in between (`back`): it may have been read already. */
/** What a bot's box holds that `load` made of several: its messages, and the draft beside them (`own`, a message too if
 *  `out`). For this page's life: once the conversation's rows are here, those that went leave the box (`without`). */
const made = new Map<string, {id: string; pieces: outbox.Left[]; own: Draft; out?: outbox.Out}>()
/** The box holds just what `load` put there, and `went` is sure of some of its messages: what is left without them. */
export function without(botId: string, id: string, went: (o: outbox.Out) => boolean, beside: (line: string) => string): {rest: Draft; gone: outbox.Out[]} | null {
  const m = made.get(botId)
  if (!m || !id || m.id !== id) return null
  const gone = [...m.pieces.map((p) => p.out), ...(m.out ? [m.out] : [])].filter(went)
  if (!gone.length) return null
  const pieces = m.pieces.filter((p) => !gone.includes(p.out)), own = m.out && gone.includes(m.out) ? outbox.EMPTY : m.own
  const {merged: _, ...rest} = outbox.join(pieces, own, beside)
  // Their records went into the draft, so what is left is a draft of its own.
  if (pieces.length || m.out) Object.assign(rest, {id: has(rest) ? outbox.newId() : '', line: rest.line && beside(rest.line)})
  made.set(botId, {id: rest.id, pieces, own, out: own === m.own ? m.out : undefined})
  return {rest, gone}
}

type Reading = {start?: string; back: number; open: () => boolean; found: Promise<Draft | null>}
const loading = new Map<string, Reading>()

/** What to put in this bot's box as its page opens: its kept draft and the messages of it that came back unsent, or null.
 *  `start`: what the box has already from this page, itself this bot's draft; then only the messages are missing.
 *  In one tab at a time, so two opened at once have the same message in their boxes. */
export const load = (botId: string, session: string | null, start: Draft | undefined, lines: Lines, open: () => boolean): Promise<Draft | null> => {
  const under = loading.get(botId)
  if (under && under.start === start?.id && under.back === outbox.cameBack(botId)) {
    under.open = open
    return under.found
  }
  const known = !!start && read.has(botId)
  if (start) now.set(botId, start)
  else now.delete(botId)
  found.delete(botId)
  if (known) found.set(botId, start)
  else read.delete(botId), wrote.delete(botId)
  // Answered as soon as it is read: a store that is slow to write keeps nobody from their words.
  const me: Reading = {start: start?.id, back: outbox.cameBack(botId), open, found: Promise.resolve(null)}
  loading.set(botId, me)
  me.found = new Promise<Draft | null>((show, no) => outbox.alone(`draft.${botId}`, async () => {
    let draft: Draft = known ? outbox.EMPTY : await stored(botId)
    const went = !!draft.id && taken(draft.id), said = draft.line
    if (went) draft = outbox.EMPTY
    // It may have gone, and what was known of it is lost (a full store), or an earlier BarkBot sent it.
    else if (draft.id && !draft.line && (noted(draft.id) || before(session, draft.text))) draft = {...draft, line: lines.beside(lines.maybe)}
    const away = outbox.elsewhere(draft.pictures, session)
    if (away.length) draft = {...draft, id: outbox.newId(), pictures: draft.pictures.filter((p) => !away.includes(p)), line: ((draft.line && lines.beside(draft.line)) ?? '') + outbox.missing(away.map((p) => p.name))}
    const left = await outbox.left(botId, session, lines, draft.id, start?.id)
    const {merged, ...all} = outbox.join(left, draft, lines.beside)
    if (!me.open()) return show(null)
    const any = has(all)
    if (known) {
      // Beside what the box has: the box tells what it all became, and only then are the messages let go.
      for (const l of left) outbox.box(l.out, l.line)
      return show(any ? all : null)
    }
    const typed = now.get(botId)
    if (any) now.set(botId, all), found.set(botId, all)
    const itself = left.find((l) => l.out.id === draft.id)
    if (merged.length) made.set(botId, {id: all.id, pieces: left.filter((l) => l !== itself), own: itself ? {...itself.held, line: itself.line} : draft, out: itself?.out})
    else made.delete(botId)
    const same = left.find((l) => l.out.id === all.id)
    if (same && outbox.isMine(same.out)) outbox.box(same.out, all.line ?? same.line)
    for (const o of merged) if (outbox.isMine(o)) outbox.box(o, o.line ?? '')
    // Read as it was kept: there is nothing to write.
    if (!went && all.id === draft.id && all.line === said) {
      show(any ? all : null)
      // Nothing is there, so its tile says no more than the store has.
      if (!any) void keepWaiting(botId, [], [], new Set())
      return
    }
    if (!any) now.set(botId, typed ?? outbox.EMPTY)
    const kept = write(botId, lines)
    // One that came back to the box while this was read is not in it: the box itself tells of that.
    outbox.changed(botId, all.id, kept, merged)
    show(any ? all : null)
    // The next tab reads it whole, but does not wait for a store that is stuck.
    await Promise.race([kept, new Promise((r) => setTimeout(r, STUCK_MS))])
  }).catch(no)).finally(() => loading.get(botId) === me && loading.delete(botId))
  return me.found
}
/** The box has what `load` found: from here what it holds is what is kept, also what was typed before that. */
export function placed(botId: string, lines: Lines) {
  read.add(botId)
  const d = now.get(botId)
  if (d && d !== found.get(botId)) void write(botId, lines)
}
