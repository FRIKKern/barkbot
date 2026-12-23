// What stands in each bot's box, kept in this browser as it changes: the words (drafts.ts), the pictures and files
// (waiting-kept.ts), and beside them the box's own id and its line (barkbot.draftid.<bot>), so a reload or another tab
// has the same message there, not one that reads the same (outbox.ts). The id holds only for just what it was written
// with. One place for all of the page, so what one bot's box writes late never meets another writer. Those are for all tabs, and
// the last that writes has them; what this page's box holds is kept in a place of its own as well (own-draft.ts).
import * as outbox from './outbox'
import type {Draft, Left, Lines, Out} from './outbox'
import {keepWords, markWaiting, readWords} from './drafts'
import {baseOf, elsewhere, keep, once, remove, rows, type Base, type Own} from './own-draft'
import {before, hashOf, noted, notedAt, taken} from './sent-notes'
import {keepWaiting, readOut, readWaiting} from './waiting-kept'

const STUCK_MS = 2000
const KEPT = 8
const idKey = (botId: string) => `barkbot.draftid.${botId}`
const now = new Map<string, Draft>()
const found = new Map<string, Draft>() // what `load` put in `now`: the store has it already
const read = new Set<string>() // the bots whose kept draft is in their box: before that, nothing may write over it
const wrote = new Map<string, string>() // the pictures and files the store has, by their ids
const mine = new Map<string, Set<string>>() // every picture and file this page's box has had
const ours = new Map<string, string>() // the draft this page wrote last, or read
const bases = new Map<string, Base[]>() // what the draft in a bot's box began from, the last of them
const oneOf = (all: Base[]) => all.filter((b, i) => all.findIndex((x) => x.id === b.id) === i).slice(-KEPT)
const seen = new Map<string, string>() // another open tab's draft, shown here too: it is this page's own once it is changed
type Taken = {rows: Own[]; outs: Out[]}
const taking = new Map<string, Taken>() // other pages' drafts that are in the box: let go of once this page has them
const idsOf = (h: Pick<Draft, 'pictures' | 'files'>) => JSON.stringify([...h.pictures, ...h.files].map((x) => x.id ?? x.name))
const just = (h: Pick<Draft, 'text' | 'pictures' | 'files'>) => hashOf(h.text + idsOf(h))
const has = (h: Draft) => !!(h.text || h.pictures.length || h.files.length)

const idRow = (botId: string) => {
  try {
    return window.localStorage.getItem(idKey(botId))
  } catch {
    return null
  }
}
const backTo = (botId: string, was: string | null) => {
  try {
    if (was === null) window.localStorage.removeItem(idKey(botId))
    else window.localStorage.setItem(idKey(botId), was)
  } catch {}
}
const keptId = (botId: string): {id?: unknown; of?: unknown; line?: unknown; page?: unknown} | null => {
  try {
    return JSON.parse(idRow(botId) ?? 'null')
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
function keepId(botId: string, d: Draft): boolean {
  try {
    if (has(d)) window.localStorage.setItem(idKey(botId), JSON.stringify({id: d.id, of: just(d), line: d.line, page: outbox.thisPage()}))
    else window.localStorage.removeItem(idKey(botId))
    ours.set(botId, d.id)
    return true
  } catch {
    return false
  }
}
/** The draft as the browser keeps it, with its own id while it is just what that was written with. */
async function stored(botId: string, lines: Lines): Promise<Draft> {
  const w = await readWaiting(botId)
  const n = keptId(botId)
  // The store has those of every tab: what is in another draft's box is not this one's.
  const others = new Set(rows(botId).filter((o) => o.id !== n?.id).flatMap((o) => o.items.map((i) => i.id)))
  const own = <T extends {id?: string}>(all: T[] = []) => all.filter((x) => !others.has(x.id ?? ''))
  const d: Draft = {id: '', text: readWords(botId) ?? '', pictures: own(w?.pictures), files: own(w?.files)}
  if (!has(d)) return d
  had(botId, d)
  const line = typeof n?.line === 'string' ? n.line : undefined
  if (typeof n?.id === 'string' && n.id && n.of === just(d)) {
    ours.set(botId, n.id)
    return {...d, id: n.id, line}
  }
  // Its words are still here, and its files have just left with it from another tab: it is that message.
  const out = typeof n?.id === 'string' && n.id ? await readOut(n.id) : null
  if (out && n?.of === just({...d, ...out})) return had(botId, {...d, ...out}), ours.set(botId, n.id as string), {...d, ...out, id: n.id as string, line}
  // Words, id and files are three writes, so another tab's may stand between them. A message that says just this and may have
  // gone gives its doubt, never its id: two messages can say the same.
  const fresh = {...d, id: outbox.newId(), line: outbox.mayHaveGone(line) ? line : outbox.inDoubt(botId, d.text) ? lines.beside(lines.maybe) : undefined}
  keepId(botId, fresh) // so the next tab reads the same one
  return fresh
}

/** Keeps what this bot's box holds as this page's own, or that it holds nothing. Answers whether the browser has it.
 *  `back`: the messages that came back to that box and stand in it. */
function own(botId: string, d: Draft, back: Out[] = outbox.inBox(botId)): boolean {
  const page = outbox.thisPage(), from = oneOf([...back.flatMap((o) => [...(o.bases ?? []), baseOf(o.id, o.text)]), ...(bases.get(botId) ?? [])]).filter((b) => b.id !== d.id), t = taking.get(botId)
  if (outbox.isKept(d)) remove({botId, page}) // its row as a message says it
  else if (has(d)) {
    if (seen.get(botId) === d.id) return false
    const row = {botId, page, id: d.id, text: d.text, items: [...d.pictures, ...d.files].map((x) => ({id: x.id ?? x.name, name: x.name})), line: d.line, at: outbox.next(), ...(from.length && {bases: from}), ...(back.length && {over: back.map((o) => o.id)})}
    // Those it holds the words of may have the last room there is.
    if (!keep(row) && !(t?.rows.length && (t.rows.forEach(remove), keep(row) || (t.rows.forEach(keep), false)))) return false
  } else remove({botId, page})
  if (has(d)) bases.set(botId, from)
  else bases.delete(botId)
  seen.delete(botId)
  taking.delete(botId)
  t?.rows.forEach(remove)
  t?.outs.forEach(outbox.drop)
  // What it began from may be the draft of a tab that has gone since: it is this one now.
  for (const o of from.length ? rows(botId) : []) if (from.some((b) => b.id === o.id)) void outbox.isGone(o).then((gone) => gone && rows(botId).some((x) => x.page === o.page && x.id === o.id) && remove(o))
  for (const o of from.length && !has(d) ? outbox.messages(botId) : []) if (o.state === 'box' && !o.apart && from.some((b) => b.id === o.id)) void outbox.isGone(o).then((gone) => gone && outbox.storedOne(o)?.page === o.page && outbox.drop(o))
  return true
}
/** The drafts of pages that are gone, and those of their messages (`outs`) that stand in them. */
async function ownLeft(botId: string, session: string | null, lines: Lines, open: (o: Own) => boolean, inBox: Own[]): Promise<{left: Left[]; bases: Map<string, Base[]>; over: (o: Out) => boolean; read: (o: Own) => Promise<Left>; store: () => ReturnType<typeof readWaiting>} & Taken> {
  const all = rows(botId).filter((o) => o.page !== outbox.thisPage())
  const of = new Map(all.flatMap((o): [string, Base[]][] => (o.bases ? [[o.id, o.bases]] : [])))
  // Its page had that message in its box, and it stands in this.
  const over = (m: Out) => m.state === 'box' && !m.apart && all.some((o) => o.page === m.page && !!o.over?.includes(m.id) && !(o.id === m.id && o.text === m.text && String(o.items.map((i) => i.id)) === String(m.items.map((i) => i.id))))
  const outs = outbox.messages(botId).filter((m) => over(m) && !open(m))
  const gone = all.filter((o) => !open(o) && !inBox.some((x) => x.page === o.page && x.id === o.id))
  let once: ReturnType<typeof readWaiting> | undefined
  const store = () => (once ??= readWaiting(botId))
  const read = async (o: Own, other = false): Promise<Left> => {
    const stores = o.items.length ? await Promise.all([store(), readOut(o.id), ...outs.filter((m) => m.page === o.page).map((m) => readOut(m.id))]) : []
    const of = <T extends {id?: string}>(what: (w: NonNullable<(typeof stores)[number]>) => T[]) => o.items.flatMap(({id}) => stores.flatMap((w) => (w ? what(w) : [])).find((x) => x.id === id) ?? [])
    const pictures = of((w) => w.pictures), files = of((w) => w.files), away = outbox.elsewhere(pictures, session)
    const here = [...pictures.filter((p) => !away.includes(p)), ...files], lost = outbox.missing(o.items.filter((i) => !here.some((x) => (x.id ?? x.name) === i.id)).map((i) => i.name))
    const line = o.line ?? (noted(o.id) || before(session, o.text) ? lines.beside(lines.maybe) : '')
    const {id, page, text, items, at} = o
    return {out: {id, key: id, botId, text, items, since: 0, at, page, state: 'back', draft: true}, held: {id, text, pictures: pictures.filter((p) => !away.includes(p)), files}, line: `${lost || other ? lines.beside(line) : line}${lost}`.trim(), whole: !lost && !other, from: page}
  }
  const left = await Promise.all(gone.map((o): Promise<Left> | null => {
    // Kept as a message, that says more of it. Taken, it is no draft.
    const as = outbox.storedOne(o), other = !!as && over(as)
    return taken(o.id) || (as && !other) ? null : read(o, other)
  }))
  return {left: left.flatMap((l) => l ?? []), bases: of, over, rows: gone, outs, read, store}
}

/** Writes what this bot's box holds, and with it what of its messages on their way the browser could not keep apart. */
async function write(botId: string, lines: Lines, first = false, back?: Out[]): Promise<boolean> {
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
  const words = whole(), mine = !first && own(botId, words, back)
  // A box with no words forgets its own, not what another tab has written for the bot since.
  const theirs = !words.text && !!keptId(botId)?.id && keptId(botId)!.id !== ours.get(botId)
  // Emptied, the words go first: words with no id would be another message to a tab that reads them in between.
  const gone = !theirs && !words.text && keepWords(botId, '')
  const idWas = idRow(botId)
  const named = theirs || keepId(botId, words)
  // With no room for its id they would be another message, beside the one that is kept.
  const shared = theirs || gone || (named || !(mine || outbox.storedOne({botId, id: words.id})?.text === words.text) ? keepWords(botId, words.text) : keepWords(botId, '') && false)
  if (!shared) backTo(botId, idWas) // no room for the words: the older ones there keep their id
  const ok = shared || mine
  await outbox.moved(botId)
  const all = whole()
  if (!theirs && idsOf(all) !== idsOf(words)) keepId(botId, {...all, text: words.text}), !first && own(botId, all, back)
  if (wrote.get(botId) === idsOf(all)) return ok
  const others = elsewhere(botId, outbox.thisPage())
  if (!(await keepWaiting(botId, all.pictures, all.files, new Set([...had(botId, all)].filter((id) => !others.has(id) || idsOf(all).includes(id))), mine || theirs ? undefined : true))) return false
  // A message of it that waits to be opened is a draft too, though its box holds nothing.
  if (outbox.cameBack(botId)) markWaiting(botId, true)
  wrote.set(botId, idsOf(all))
  return ok
}

/** The box holds this now. Answers, later, whether the browser has it. */
export function hold(botId: string, d: Draft, lines: Lines): Promise<boolean> {
  now.set(botId, d)
  if (read.has(botId)) return write(botId, lines)
  own(botId, d) // what is typed before the kept draft is read
  return Promise.resolve(false)
}
/** The same again, once a message on its way is done with. */
export const again = (botId: string, lines: Lines) => void (read.has(botId) && write(botId, lines))
/** This message is not this page's to keep any more: another tab has it, or it went. */
export function letGo(id: string) {
  for (const [botId, d] of now) if (d.id === id) {
    now.set(botId, outbox.EMPTY)
    // What is written next began from nothing: that message is another tab's, and stays.
    bases.delete(botId), seen.delete(botId)
    if (rows(botId).some((o) => o.page === outbox.thisPage() && o.id === id)) own(botId, outbox.EMPTY)
  }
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
  else read.delete(botId), wrote.delete(botId), seen.delete(botId)
  // Answered as soon as it is read: a store that is slow to write keeps nobody from their words.
  const me: Reading = {start: start?.id, back: outbox.cameBack(botId), open, found: Promise.resolve(null)}
  loading.set(botId, me)
  me.found = new Promise<Draft | null>((show, no) => outbox.alone(`draft.${botId}`, async () => {
    // In the box already, of a browser that had no room to keep them as this page's own.
    const inBox = (known && taking.get(botId)?.rows) || []
    const open = await outbox.pagesOpen(), was = await ownLeft(botId, session, lines, open, inBox)
    // The draft the tabs share is some tab's own as a rule. One that is open has it still: shown here too if nothing else is.
    const hadWas = new Set(mine.get(botId)), whose = () => {
      const n = keptId(botId)
      return rows(botId).find((o) => o.page !== outbox.thisPage() && (o.id === n?.id || o.page === n?.page)) ?? outbox.messages(botId).find((o) => o.id === n?.id && o.state === 'box')
    }
    const first = whose()
    const other = first && !('state' in first) && open(first) ? await was.read(first) : null
    let draft: Draft = known || (first && !open(first)) ? outbox.EMPTY : other ? {...other.held, id: other.whole ? other.out.id : outbox.newId(), line: first!.line} : await stored(botId, lines)
    const last = first ?? whose(), its = last && open(last) ? last : undefined // written while the store was read
    const went = !!draft.id && taken(draft.id), said = draft.line
    if (went) draft = outbox.EMPTY
    // It may have gone, and what was known of it is lost (a full store), or an earlier BarkBot sent it.
    else if (draft.id && !draft.line && (noted(draft.id) || before(session, draft.text))) draft = {...draft, line: lines.beside(lines.maybe)}, outbox.toldOf(draft.id)
    // Its line says so already, of the try that was noted.
    else if (draft.id && noted(draft.id) && outbox.mayHaveGone(draft.line) && lines.beside(draft.line!) === draft.line) outbox.toldOf(draft.id, notedAt(draft.id))
    let left = await outbox.left(botId, session, lines, draft.id, start?.id, was.over)
    if (its && (was.left.length || left.some((l) => l.out.id !== draft.id))) outbox.letGo(draft.id), (left = left.filter((l) => l.out.id !== draft.id)), (draft = outbox.EMPTY), mine.set(botId, hadWas)
    else if (other) ours.set(botId, other.out.id), had(botId, draft)
    // Pictures and files of a tab that had no room to keep what stood in its box.
    if (!known && !draft.id && was.rows.length && (await outbox.onlyPage())) {
      const w = await was.store(), listed = new Set(rows(botId).flatMap((o) => o.items.map((i) => i.id)))
      const loose = <T extends {id?: string; loose?: true}>(all: T[] = []) => all.filter((x) => x.loose && !listed.has(x.id ?? ''))
      const more = {...outbox.EMPTY, id: outbox.newId(), pictures: loose(w?.pictures), files: loose(w?.files)}
      if (has(more)) draft = more
    }
    // Pictures only another conversation has. A message the draft is of has let go of its own (`left`), and is found by its id.
    const away = left.some((l) => l.out.id === draft.id) ? [] : outbox.elsewhere(draft.pictures, session)
    if (away.length) draft = {...draft, id: outbox.newId(), pictures: draft.pictures.filter((p) => !away.includes(p)), line: `${draft.line ? lines.beside(draft.line) : ''}${outbox.missing(away.map((p) => p.name))}`.trim()}
    const came = [...left, ...was.left].filter((l) => l.out.id !== start?.id).sort((a, b) => a.out.at - b.out.at).map((l) => ({l, id: l.out.id, text: l.held.text, items: l.out.items.map((i) => i.id), bases: l.out.bases ?? was.bases.get(l.out.id), draft: !!l.out.draft}))
    // What the box has already stands as it is, and the rest beside it.
    const inIt = known && has(start) ? [{l: null, id: start.id, text: start.text, items: [...start.pictures, ...start.files].map((x) => x.id ?? x.name), bases: [...(bases.get(botId) ?? []), baseOf(start.id, start.text)], draft: false}] : []
    const both = once([...inIt, ...came]).flatMap((b) => (b.l ? [{...b, l: b.l}] : []))
    const only = <T extends {id?: string; name: string}>(all: T[], items: string[]) => all.filter((x) => items.includes(x.id ?? x.name))
    const come = both.map(({l, text, items, cut}) => (cut ? {...l, held: {...l.held, text, pictures: only(l.held.pictures, items), files: only(l.held.files, items)}, whole: false} : l))
    const {merged: made, ...all} = outbox.join(come, draft, lines.beside), merged = made.filter((o) => !o.draft)
    if (come.some((l) => l.out.draft) && (new Set(come.map((l) => l.from)).size > 1 || (known && has(start)))) all.line = [all.line, outbox.OTHER_TABS].filter(Boolean).join(' ')
    if (!me.open()) return show(null)
    if (has(all)) bases.set(botId, oneOf([...(known ? bases.get(botId) ?? [] : []), ...both.flatMap((b) => [...(b.bases ?? []), baseOf(b.id, b.l.held.text)]), ...(its?.bases ?? []), baseOf(all.id, all.text)]))
    if (was.rows.length || was.outs.length) taking.set(botId, {rows: [...inBox, ...was.rows], outs: was.outs})
    else if (!known) taking.delete(botId)
    const any = has(all)
    if (known) {
      // Beside what the box has: the box tells what it all became, and only then are the messages let go.
      for (const l of left) outbox.box(l.out, l.line)
      // Of what was found, the box has it all: it is this page's own from here.
      if (!any && has(start) && was.rows.length) seen.delete(botId), own(botId, start)
      return show(any ? all : null)
    }
    const typed = now.get(botId)
    if (any) outbox.wasKept(all.id)
    if (any) now.set(botId, all), found.set(botId, all), had(botId, all)
    if (its && all.id === draft.id) seen.set(botId, all.id)
    // Words typed meanwhile are this page's own till the box has both.
    const early = !!typed && has(typed)
    const same = left.find((l) => l.out.id === all.id)
    if (same && outbox.isMine(same.out)) outbox.box(same.out, all.line ?? same.line)
    for (const o of merged) if (outbox.isMine(o)) outbox.box(o, o.line ?? '')
    const back = outbox.inBox(botId).filter((o) => merged.includes(o) || o.id === all.id)
    if (!early) own(botId, all, back)
    // Read as it was kept: there is nothing to write.
    if (keptId(botId)?.id === all.id) ours.set(botId, all.id)
    if (!went && ((all.id === draft.id && all.line === said && !was.left.length) || (come.length === 1 && was.left.length === 1 && all.id === was.left[0].out.id && keptId(botId)?.id === all.id))) {
      show(any ? all : null)
      // Nothing is there, so its tile says no more than the store has.
      if (!any) void keepWaiting(botId, [], [], new Set())
      return
    }
    if (!any) now.set(botId, typed ?? outbox.EMPTY)
    const kept = write(botId, lines, early, back)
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
