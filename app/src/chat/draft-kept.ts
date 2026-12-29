// What stands in each bot's box, kept in this browser as it changes: the words (drafts.ts), the pictures and files
// (waiting-kept.ts), and beside them the box's own id and its line (barkbot.draftid.<bot>), so a reload or another tab
// has the same message there, not one that reads the same (outbox.ts). The id holds only for just what it was written
// with. One place for all of the page, so what one bot's box writes late never meets another writer. Those are for all tabs, and
// the last that writes has them; what this page's box holds is kept in a place of its own as well (own-draft.ts), and comes back into its own tab (this-tab.ts).
import * as outbox from './outbox'
import type {Draft, Left, Lines, Out, Piece} from './outbox'
import {place} from './account'
import {keepWords, markWaiting, readWords, wordsKey} from './drafts'
import {baseOf, boxes, elsewhere, goesOn, holdsAll, inBoth, inLater, justOf, keep, lessWent, letIn, markCame, move, noCame, once, passed, readCame, remove, rowOf, rows, saidOf, sayCame, sayKept, sentOf, takenOver, tellOwed, thread, tidy, unlet, unsay, wordsOf, type Base, type By, type Own} from './own-draft'
import {before, hashOf, noted, notedAt, putIn, taken} from './sent-notes'
import {boxIs, thisToo, wasEmpty, wasThis} from './this-tab'
import {keepWaiting, letGoOf, readOut, readWaiting} from './waiting-kept'

const STUCK_MS = 2000
const KEPT = 8
const idKey = (botId: string) => `barkbot${place}.draftid.${botId}`
const now = new Map<string, Draft>()
const found = new Map<string, Draft>() // what `load` put in `now`: the store has it already
const read = new Set<string>() // the bots whose kept draft is in their box: before that, nothing may write over it
const wrote = new Map<string, string>() // the pictures and files the store has, by their ids
const mine = new Map<string, Set<string>>() // every picture and file this page's box has had
const ours = new Map<string, string>() // the draft this page wrote last, or read
const {bases, seen} = outbox // what the draft in a bot's box began from, the last of them; another open tab's draft, shown here too
const shares = new Map<string, string>() // the words this page wrote last in the draft all tabs share, or read there: there may have been no room for their id
const signed = new Set<string>() // the shared words had their id when written or read here. If not, another tab may name them for us.
type Written = {at?: number; cuts?: Own['cuts']}
const written = new Map<string, Written>() // when a person last wrote what is in a bot's box
const joined = new Map<string, Written & {text: string}>() // what a box in use becomes with what was found for it
const bare = (t: string) => t.replace(/\s+/g, '')
const oneOf = (all: Base[]) => [true, false].flatMap((words) => all.filter((b, i) => !!b.h === words && all.findIndex((x) => x.id === b.id) === i).slice(-KEPT))
/** The files in a bot's box that came from another tab with a message still on its way there (own-draft.ts `with`). `sole`: the box's doubt is of those messages only. */
const lent = new Map<string, {by: By[]; sole: boolean}>()
const alone = new Map<string, string>() // the draft whose doubt is only of messages its files are with (`stored`): it is `sole` if the box gets just that
/** The files `stored` did not show, as they stand in the box of another open tab: by the message they are with. */
const hidden = new Map<string, {of: string; items: Own['items']; line?: string; out?: boolean}[]>()
const nowhere = new Set<string>() // the messages of which nothing is left, the store has no file of them: their line says so, and nothing is left behind for the next tab to say it again
let hears = false
const mayBe = (o: Out) => outbox.mayHaveGone(o.line) || outbox.doubtful(o)
const parted = new Map<string, Set<string>>() // the files that are leaving a bot's box, as their message was taken (`wentWith`)
const alike = new Map<string, Own[]>() // what other tabs had that was just the same as a bot's box was here, as that was emptied: theirs still
const stoodIn = new Map<string, Out[]>() // the messages of other tabs that a bot's box here had, and that its person has changed since, till it is emptied or sent
const undrawn = new Set<string>() // the bots for whose empty box something was found, and is this page's own, and it is not drawn yet
/** `waits`: the box has not got them yet, so they are not let go of; what is to be done once it has (`drawn`). */
type Taken = {rows: Own[]; outs: Out[]; waits?: () => void}
let ofPage: Lines | undefined // what this page says of a message that may have gone, as `load` was told it
const taking = new Map<string, Taken>() // other pages' drafts that are in the box: let go of once this page has them
const idList = (h: Pick<Draft, 'pictures' | 'files'>) => [...h.pictures, ...h.files].map((x) => x.id ?? x.name)
const idsOf = (h: Pick<Draft, 'pictures' | 'files'>) => JSON.stringify(idList(h))
const just = (h: Pick<Draft, 'text' | 'pictures' | 'files'>) => hashOf(h.text + idsOf(h))
const has = (h: Draft) => !!(h.text || h.pictures.length || h.files.length)
boxes((botId) => { const d = now.get(botId); return d && {id: d.id, text: d.text, items: idList(d).map((id) => ({id}))} })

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
    else putIn(idKey(botId), was)
  } catch {}
}
const keptId = (botId: string): {id?: unknown; of?: unknown; line?: unknown; may?: unknown; page?: unknown; at?: unknown} | null => {
  try {
    return JSON.parse(idRow(botId) ?? 'null')
  } catch {
    return null
  }
}
const had = (botId: string, d: Pick<Draft, 'pictures' | 'files'>) => {
  const all = mine.get(botId) ?? new Set<string>()
  mine.set(botId, all)
  for (const x of [...d.pictures, ...d.files]) if (x.id) all.add(x.id)
  return all
}
/** `only`: nothing stands in it but messages on their way (`carries`). `lone`: its words are kept nowhere but in the draft all tabs share, and another tab's is named there. With no room
 *  for all of it, whose they are and that they may have gone (`may`) takes that one's place, and is never longer: else the next tab reads that tab's draft, and not these words. */
function keepId(botId: string, d: Draft & {only?: boolean}, lone = false): boolean {
  const id = {id: d.id, of: just(d)}, page = outbox.thisPage()
  try {
    if (!has(d)) window.localStorage.removeItem(idKey(botId))
    else try {
      putIn(idKey(botId), JSON.stringify({...id, line: d.line, page, at: written.get(botId)?.at}))
    } catch (e) {
      const may = outbox.mayHaveGone(d.line) ? 1 : undefined, there = idRow(botId)?.length ?? 0
      const less = lone && [{...id, may, page}, {...id, may}].map((x) => JSON.stringify(x)).find((x) => x.length <= there)
      if (!less) throw e
      putIn(idKey(botId), less)
    }
    ours.set(botId, d.id)
    if (d.only) carries.set(botId, {id: d.id, text: d.text})
    else carries.delete(botId)
    return true
  } catch {
    return false
  }
}
const filesOf = (all: Out[]) => new Set(all.flatMap((o) => o.items.map((i) => i.id)))
/** The files of the messages that were taken and whose row still stands: their page (`of`, or any) was closed before it was done with them. */
const went = (botId: string, of?: string) => filesOf(outbox.messages(botId).filter((o) => (!of || o.page === of) && !o.apart && taken(o.id)))
/** On its way from this page: it is that message's, and comes back to the box if it does not go. This page's box does not show it meanwhile, also when the store has not moved its files. */
const goes = (id: string) => outbox.find(id)?.out.state === 'going'
const going = (botId: string) => filesOf([...outbox.unkept(botId).map((m) => m.out), ...outbox.messages(botId)].filter((o) => goes(o.id)))
/** Whether this other tab's draft has a file of a message on its way from here: that brings the file back itself, so the draft waits till the bot is opened next. One of an open tab that has words is shown without it (`load`). */
const withGoing = (o: Pick<Own, 'botId' | 'items'>) => { const on = going(o.botId); return o.items.some((i) => on.has(i.id)) }
const carries = new Map<string, {id: string; text: string}>() // the draft this page wrote last, if nothing stood in it but its messages on their way
const onlyRow = new Map<string, string>() // the id of this page's row if it holds only messages on their way, even if the shared id did not fit
/** Whether the kept words are only such a message's: written for it (`carries`), or its own draft still, in a store with no room to say more. */
function theirWords(botId: string, id: unknown): boolean {
  const its = carries.get(botId), text = typeof id !== 'string' ? undefined : goes(id) ? outbox.find(id)!.held.text : its?.id === id ? its.text : undefined
  return !!text && text === readWords(botId)
}
/** Whether nothing stands in it. */
const blank = (o: Own) => !o.text && !o.items.length
let surelyOpen: Awaited<ReturnType<typeof outbox.pagesOpen>> = () => false // as this page last asked, by the locks (`ownLeft`)
/** The files that stand in this row only as they are with a message its own page sent, and that another tab has by now, in its box or with a message, and is surely open. */
function inOtherBox(o: Own): Set<string> {
  const sent = new Set((o.with ?? []).flatMap(([m, files]) => (o.sent?.includes(m) ? files : [])))
  if (!sent.size || outbox.noLocks()) return new Set()
  const at = (x: {page: string}) => x.page !== o.page && surelyOpen(x as Out), its = rows(o.botId)
  const there = new Set([...its.filter(at), ...outbox.messages(o.botId).filter((m) => at(m) && !m.apart && !its.some((x) => x.page === m.page))].flatMap((x) => x.items.map((i) => i.id)))
  return new Set([...sent].filter((id) => there.has(id)))
}
/** What a full or slow store had not moved with a message stood in its page's own row as well (`write`), and went with that; so did what the row says of it.
 *  The same once another open tab has it. And one that was surely refused gives the row no doubt. */
function rest(o: Own): Own {
  const away = inOtherBox(o), all = outbox.messages(o.botId)
  const over = (o.with ?? []).filter(([m, files]) => taken(m) || goes(m) || (files.length > 0 && files.every((id) => away.has(id)))), by = (o.with ?? []).filter((b) => !over.includes(b))
  const its = new Set([...went(o.botId, o.page), ...away, ...over.flatMap(([, files]) => files)]), items = o.items.filter((i) => !its.has(i.id))
  const sure = by.length > 0 && by.every(([id]) => all.some((m) => m.id === id && m.state !== 'going' && !mayBe(m) && !noted(id)))
  if (items.length === o.items.length && !over.length && !(sure && outbox.mayHaveGone(o.line))) return o
  return {...o, items, line: o.doubt || (by.length && !sure) ? o.line : over.length || by.length ? outbox.noDoubt(o.line) : undefined, doubt: by.length ? o.doubt : undefined, with: by.length ? by : undefined}
}
/** These are not shown here, as they stand in another open tab: not this page's to let go of, and it is known whose they are, for when no list names them any more (`leaveIt`). */
function hide(botId: string, its: {of: string; items: Own['items']; line?: string; out?: boolean}[]) {
  for (const x of its) for (const i of x.items) mine.get(botId)?.delete(i.id)
  // Asked at once as that tab lets go of a message: nothing may be written here before this page is closed.
  if (its.length && !hears) (hears = true), window.addEventListener?.('storage', (e) => { if (e.newValue === null && e.key?.startsWith(`barkbot${place}.out.`)) for (const id of [...hidden.keys()]) leaveIt(id) })
  hidden.set(botId, [...(hidden.get(botId) ?? []).filter((x) => !its.some((y) => y.of === x.of)), ...its])
}
/** A file that was let go of (`left`) and is found all the same, as its tab had no room to list it, says so while it stands in a box (outbox.ts `TOOK_OUT`). */
const cameBack = (botId: string, d: {pictures: Loosely[]; files: Loosely[]}, left: Set<string>) => markCame(botId, [...d.pictures, ...d.files].flatMap((x) => (x.loose && x.id && left.has(x.id) ? [x.id] : [])))
type Loosely = {id?: string; loose?: true}
/** The draft as the browser keeps it, with its own id while it is just what that was written with. */
async function stored(botId: string, lines: Lines): Promise<Draft> {
  const w = await readWaiting(botId)
  const n = keptId(botId)
  // The store has those of every tab: what is in another draft's box is not this one's.
  const others = new Set(rows(botId).filter((o) => o.id !== n?.id).flatMap((o) => o.items.map((i) => i.id)))
  // Nor one that left its box, or went, as its tab closed before the store had let go of it. One with no list of its own (`loose`) stays, in doubt.
  const left = new Set([...letIn(botId), ...went(botId)]), row = rowOf(botId, outbox.thisPage())
  // Nor one that went with a message of this page, or that another open tab has with it by now.
  const on = new Set([...going(botId), ...(row && row.id === n?.id ? inOtherBox(row) : [])])
  const own = <T extends {id?: string; loose?: true}>(all: T[] = []) => all.filter((x) => !others.has(x.id ?? '') && !on.has(x.id ?? '') && (x.loose || !left.has(x.id ?? '')))
  const d: Draft = {id: '', text: theirWords(botId, n?.id) ? '' : (readWords(botId) ?? ''), pictures: own(w?.pictures), files: own(w?.files)}
  if (!has(d)) return d
  if (d.text) shares.set(botId, d.text), signed.delete(botId) // read, they are this page's to let go of, also with no id
  had(botId, d)
  // Written by this page itself, its row says whether the doubt was only of a message on its way.
  const its = rowOf(botId, outbox.thisPage()), said = its && its.id === n?.id ? rest(its).line : (n?.line ?? (n?.may ? lines.beside(lines.maybe) : undefined))
  const line = typeof said === 'string' ? said : undefined, at = typeof n?.at === 'number' ? n.at : undefined
  if (typeof n?.id === 'string' && n.id && n.of === just(d)) {
    ours.set(botId, n.id), signed.add(botId)
    return {...d, id: n.id, line, at}
  }
  // Its words are still here, and its files have just left with it from another tab: it is that message.
  const out = typeof n?.id === 'string' && n.id ? await readOut(n.id) : null
  if (out && n?.of === just({...d, ...out})) return had(botId, {...d, ...out}), ours.set(botId, n.id as string), {...d, ...out, id: n.id as string, line, at}
  // Words, id and files are three writes, so another tab's may stand between them. A message that says just this and may have
  // gone gives its doubt, never its id: two messages can say the same.
  const id = outbox.newId()
  let says = outbox.mayHaveGone(line) ? line : outbox.inDoubt(botId, d.text) ? lines.beside(lines.maybe) : undefined
  if (!says) {
    // With nothing said, a file that a message still has is that message's. In the box of a tab that is surely open it stands there, with its line. Else, or if
    // that tab's own row says what its box has, and not this, it is shown here too, with the line if the message may have gone.
    const names = (o: Out) => o.items.some((i) => idList(d).includes(i.id)), all = outbox.messages(botId).filter((o) => !o.apart && names(o)), open = await outbox.pagesOpen()
    const there = filesOf(all.filter((o) => !outbox.isMine(o) && !outbox.noLocks() && open(o) && !rows(botId).some((r) => r.page === o.page)))
    const not = <T extends {id?: string}>(some: T[]) => some.filter((x) => !there.has(x.id ?? ''))
    const away = [...d.pictures, ...d.files].map((x) => ({id: x.id ?? x.name, name: x.name})).filter((x) => there.has(x.id))
    hide(botId, all.flatMap((o) => { const items = away.filter((x) => o.items.some((i) => i.id === x.id)); return items.length ? [{of: o.id, items, line: mayBe(o) ? lines.beside(lines.maybe) : undefined}] : [] }))
    d.pictures = not(d.pictures), d.files = not(d.files)
    if (!has(d)) return d
    const by = all.filter(names)
    if (by.some(mayBe)) says = lines.beside(lines.maybe)
    // Once that message is taken, the file and the line leave (`wentWith`).
    if (by.length) lent.set(botId, {by: by.map((o): By => [o.id, o.items.map((i) => i.id)]), sole: false}), alone.set(botId, id)
  }
  const fresh = {...d, id, line: says}
  cameBack(botId, d, left)
  keepId(botId, fresh) // so the next tab reads the same one
  return fresh
}

/** `id`: what the box holds. A message that came back to it since goes on in its box if it stands there alone. */
const beganFrom = (botId: string, back: Out[], id?: string) => {
  const its = bases.get(botId) ?? [], fresh = back.filter((o) => !its.some((b) => b.id === o.id)), all = oneOf([...back.flatMap((o) => [...wordsOf(o.bases ?? []), baseOf(o.id, o.text)]), ...fresh.flatMap((o) => o.bases ?? []), ...its])
  return fresh.some((o) => o.id !== id) ? wordsOf(all) : all
}
const LEFT = 'gone' // as outbox.ts says it of a message whose page went: a row no tab has, that comes into the next box
/** A file this page did not show, that its tab has let go of with no word of it (no room, or the store did not give it the file): what this page writes hides it from every
 *  later tab, as no list names it. So it is left in a row of its own, with its line, for the next box.
 *  Not one this page's box has had since: what became of it there is its person's own word. */
function leaveIt(botId: string) {
  const its = hidden.get(botId)?.filter((x) => !nowhere.has(x.of))
  if (!its?.length) return
  const named = new Set([...rows(botId), ...outbox.messages(botId).filter((o) => !o.apart)].flatMap((o) => o.items.map((i) => i.id))), out = new Set(letIn(botId))
  const still = its.map((x) => ({...x, items: x.items.filter((i) => !out.has(i.id) && !mine.get(botId)?.has(i.id))})), lone = still.flatMap((x) => { const items = x.out ? [] : x.items.filter((i) => !named.has(i.id)); return items.length ? [{...x, items}] : [] })
  hidden.set(botId, still.map((x) => ({...x, items: x.items.filter((i) => named.has(i.id))})).filter((x) => x.items.length))
  if (!lone.length) return
  const was = rowOf(botId, LEFT), row: Own = {botId, page: LEFT, id: outbox.newId(), text: '', items: [...(was?.items ?? []), ...lone.flatMap((x) => x.items)], line: was?.line ?? lone.find((x) => x.line)?.line ?? (ofPage && lone.some((x) => noted(x.of) && !taken(x.of)) ? ofPage.beside(ofPage.maybe) : undefined), with: [...(was?.with ?? []), ...lone.map((x): By => [x.of, x.items.map((i) => i.id)])], at: outbox.next(), left: true}
  if (!keep(row)) return was && keep(was), void hidden.set(botId, [...(hidden.get(botId) ?? []), ...lone]) // no room: asked again with the next write
  // One its person took out there is in the store no more, or soon: nothing is said of it.
  const look = () => void readWaiting(botId).then((w) => {
    if (w === undefined || rowOf(botId, LEFT)?.id !== row.id) return
    const items = row.items.filter((i) => [...(w?.pictures ?? []), ...(w?.files ?? [])].some((x) => x.id === i.id))
    if (!items.length) remove(row)
    else if (items.length < row.items.length) lessWent({...row, items})
  })
  look(), setTimeout(look, STUCK_MS)
}
/** Keeps what this bot's box holds as this page's own, or that it holds nothing. Answers whether the browser has it.
 *  `back`: the messages that came back to that box and stand in it. */
function own(botId: string, d: Draft & Pick<Own, 'doubt' | 'with'> & {only?: boolean}, back: Out[] = outbox.inBox(botId)): boolean {
  if (alone.get(botId) === d.id && lent.has(botId)) lent.get(botId)!.sole = true
  alone.delete(botId)
  const page = outbox.thisPage(), known = beganFrom(botId, back, d.id), began = known.some((b) => goesOn(b, page)) ? known : [...known, thread(outbox.newId(), page)], from = began.filter((b) => b.id !== d.id), its = taking.get(botId), t = its?.waits ? undefined : its, theirs = lent.get(botId), by = [...(d.with ?? []), ...(theirs?.by ?? [])]
  if (outbox.isKept(d)) remove({botId, page}) // its row as a message says it
  else if (has(d)) {
    if (seen.get(botId)?.id === d.id) return false
    const last = rowOf(botId, page), when = written.get(botId) ?? {at: outbox.next()}
    if (last?.id !== d.id) {
      // What was sent from another tab as this row said it is written on here: its files are to be kept again.
      if (last && saidOf(botId, page, last.id) === 'gone') moving(botId)
      if (!last || saidOf(botId, page, last.id)) unsay(botId, page)
    }
    // Not with a message's words beside them (`write`): cut so, some of all this would be left out as it is read.
    const cuts = when.cuts?.reduce((sum, [, n]) => sum + n + 1, -1) === d.text.length ? when.cuts : undefined
    const row: Own = {botId, page, id: d.id, text: d.text, items: [...d.pictures, ...d.files].map((x) => ({id: x.id ?? x.name, name: x.name})), line: d.line, ...((d.doubt || (theirs && !theirs.sole)) && {doubt: true as const}), ...(by.length && {with: by}), ...(d.with?.length && {sent: d.with.map(([m]) => m)}), at: when.at ?? outbox.next(), ...(outbox.noLocks() && {beat: Date.now()}), ...(cuts && {cuts}), ...(from.length && {bases: from}), ...(back.length && {over: back.map((o) => o.id)})}
    // Those it holds the words of may have the last room there is.
    const old = t?.rows.filter(outbox.surelyGone) ?? []
    if (!keep(row) && !(old.length && (old.forEach(remove), keep(row) || (old.forEach(keep), false)))) return false
  } else remove({botId, page})
  if (d.only) onlyRow.set(botId, d.id)
  else onlyRow.delete(botId)
  if (has(d)) bases.set(botId, began)
  else bases.delete(botId)
  seen.delete(botId)
  if (t) taking.delete(botId)
  t?.rows.forEach((o) => takenOver(o, outbox.surelyGone(o)))
  t?.outs.forEach(outbox.drop)
  leaveIt(botId)
  return true
}
/** The drafts of pages that are gone, and those of their messages (`outs`) that stand in them. */
async function ownLeft(botId: string, session: string | null, lines: Lines, open: (o: Own) => boolean, inBox: Own[]): Promise<{left: Left[]; bases: Map<string, Base[]>; over: (o: Out) => boolean; read: (o: Own) => Promise<Left>; store: () => ReturnType<typeof readWaiting>} & Taken> {
  surelyOpen = await outbox.pagesOpen()
  const all = rows(botId).filter((o) => o.page !== outbox.thisPage()).flatMap((o) => {
    const away = inOtherBox(o), shows = idList(now.get(botId) ?? outbox.EMPTY) // what the box has already is its own
    if (away.size) hide(botId, (o.with ?? []).flatMap(([of, files]) => { const items = o.items.filter((i) => away.has(i.id) && files.includes(i.id) && !shows.includes(i.id)), m = outbox.storedOne({botId, id: of}); return items.length ? [{of, items, line: !m || m.state === 'going' || mayBe(m) ? lines.beside(lines.maybe) : undefined}] : [] }))
    const its = rest(o), sure = outbox.surelyGone(o)
    if (its === o || open(o)) return [its]
    // Written so at once: the message's row goes as this page reads it (outbox.ts left), and no later page could tell.
    if (blank(its)) return takenOver({...o, older: 'sent'}, sure), []
    if (sure) lessWent(its)
    return [its]
  })
  const of = new Map(all.flatMap((o): [string, Base[]][] => (o.bases ? [[o.id, passed(o, outbox.surelyGone(o) ? outbox.thisPage() : undefined)]] : [])))
  // Its page had that message in its box, and it stands in this.
  const over = (m: Out) => m.state === 'box' && !m.apart && all.some((o) => o.page === m.page && !!o.over?.includes(m.id) && !(o.id === m.id && o.text === m.text && String(o.items.map((i) => i.id)) === String(m.items.map((i) => i.id))))
  const outs = outbox.messages(botId).filter((m) => over(m) && !open(m))
  // Loaded again and not changed, a draft is the same one, also if its page before may not be gone.
  const gone = all.filter((o, i) => !open(o) && !inBox.some((x) => x.page === o.page && x.id === o.id) && !all.some((x, j) => j > i && !open(x) && x.id === o.id) && !withGoing(o))
  let once: ReturnType<typeof readWaiting> | undefined
  const store = () => (once ??= readWaiting(botId))
  const read = async (o: Own, other = false): Promise<Left> => {
    const stores = o.items.length ? await Promise.all([store(), readOut(o.id), ...outs.filter((m) => m.page === o.page).map((m) => readOut(m.id))]) : []
    const of = <T extends {id?: string}>(what: (w: NonNullable<(typeof stores)[number]>) => T[]) => o.items.flatMap(({id}) => stores.flatMap((w) => (w ? what(w) : [])).find((x) => x.id === id) ?? [])
    const pictures = of((w) => w.pictures), files = of((w) => w.files), away = outbox.elsewhere(pictures, session)
    const here = [...pictures.filter((p) => !away.includes(p)), ...files], not = o.items.filter((i) => !here.some((x) => (x.id ?? x.name) === i.id))
    // What a message of its page has is not this row's to miss: that brings it itself, or says that it is lost. Not one that stands in this.
    const theirs = filesOf(outbox.messages(botId).filter((m) => m.page === o.page && (m.apart || m.state !== 'box' || taken(m.id)))), others = away.map((p) => p.id ?? p.name), lost = not.filter((i) => !theirs.has(i.id) && !others.includes(i.id)), there = not.filter((i) => !theirs.has(i.id) && others.includes(i.id))
    const own = o.line ?? (noted(o.id) || before(session, o.text) ? lines.beside(lines.maybe) : ''), line = outbox.olderLine(not.length || other ? outbox.withTabs(lines.beside(own), [own]) : own, o.older) ?? ''
    const gone = outbox.surelyGone(o) && stores.every((w) => w !== undefined) && lost.length > 0
    const {id, page, text, items, at} = o
    let from = 0
    const parts = o.cuts?.map(([at, n], i, all): Piece => ({at, text: text.slice(from, (from += n + 1) - 1), items: i === all.length - 1 ? items.map((x) => x.id) : []}))
    return {out: {id, key: id, botId, text, items, since: 0, at, page, state: 'back', draft: true}, held: {id, text, pictures: pictures.filter((p) => !away.includes(p)), files}, line: outbox.notKept(line, lost.map((i) => i.name), there.map((i) => i.name)), whole: !not.length && !other, from: page, parts, gone}
  }
  const left = await Promise.all(gone.map((o): Promise<Left> | null => {
    // Kept as a message, that says more of it. Taken, it is no draft.
    const as = outbox.storedOne(o), other = !!as && over(as)
    return taken(o.id) || (as && !other) ? null : read(o, other)
  }))
  return {left: left.flatMap((l) => (l && (l.gone || has(l.held)) ? l : [])), bases: of, over, rows: gone, outs, read, store}
}

/** What the line of a draft that is left out says of its words in the box that holds them all: why they did not go, or that they may have. Nothing if the message
 *  was surely taken since, and nothing of files that the box has (`there`), or asks for itself. */
function handed({out, held, line}: Left, bases: Base[] | undefined, there: {id?: string; name: string}[]): string {
  const from = wordsOf(bases ?? []).map((b) => b.id), its = new Set(idList(held))
  if (from.some(taken) && !(outbox.mayHaveGone(line) && from.some((id) => noted(id) && !taken(id)))) return ''
  const names = [...out.items.filter((i) => !its.has(i.id)), ...there.filter((x) => !out.items.some((i) => i.id === (x.id ?? x.name)))].map((x) => x.name)
  // That some of it was written in another tab was so of that draft, till it was written on.
  return names.reduce((l, name) => outbox.addedAgain(l, name) ?? '', line.includes(outbox.LATER) ? line : outbox.asWritten(line))
}
const ASKS = outbox.missing(['|']).trim().split('|')[0]
/** The names of the files that a line asks its person to add again. */
const asked = (line = '') => outbox.asWritten(outbox.noDoubt(line) ?? '').split(ASKS).slice(1).join(ASKS).replace(/\.$/, '').split(', ').filter(Boolean)
/** What a draft, or a message, asks for: `line`, and of that what it lost itself (`lost`). The rest it had from what it began from, line and all. */
type Asks = {id: string; bases?: Base[]; line: string; lost: string[]; draft?: boolean}
const asksOf = (b: {id: string; bases?: Base[]; draft: boolean}, {out, held, line}: Left): Asks => { const its = new Set(idList(held)); return {id: b.id, bases: b.bases, draft: b.draft, line, lost: asked(outbox.missing(out.items.filter((i) => !its.has(i.id)).map((i) => i.name.replaceAll(', ', ',\u00a0'))))} }
/** The line of `x`, without the files that one of `said` asks for already: one of the two was written on from the other and took its line with it, so they are the same files. In doubt it is
 *  another file of that name, and asked for as well: one the later of the two lost itself, or may have lost on the way: it began from something since that is not `here` any more. Not in a browser without locks, where each opening
 *  is such a step, and leaves the row it read. */
function askedOnce(x: Asks, said: Asks[], here: string[]): string {
  const n = (names: string[], name: string) => names.filter((y) => y === name).length, from = (y: Asks, b: Asks) => y.id !== b.id && !!y.bases?.some((o) => o.id === b.id)
  const same = (y: Asks, b: Asks, name: string) => !from(y, b) || !(outbox.noLocks() || wordsOf(y.bases!).every((o) => o.id === b.id || here.includes(o.id) || b.bases?.some((z) => z.id === o.id)))
    ? 0 : Math.min(n(asked(y.line), name) - n(y.lost, name), n(asked(b.line), name))
  return [...new Set(asked(x.line))].reduce((line, name) => Array.from({length: Math.max(0, ...said.map((y) => Math.max(same(x, y, name), same(y, x, name))))}).reduce<string>((l) => outbox.addedAgain(l, name) ?? '', line), x.line)
}
/** The same for all of which a line is said here (`at`), those that stand and then those left out, and `box`: what the open box asks for already. A message says its own as it is. What is left of a draft is
 *  asked for by the first of them: two lines that ask for just the same would be said once (outbox.ts `asOne`). With none, and the box asking for the same, it stays as it was. */
function eachOnce(some: {of: Asks; at: {line: string}}[], here: string[], box?: Asks) {
  for (const [i, {of, at}] of some.entries()) if (of.draft) {
    const left = askedOnce(of, [...(box ? [box] : []), ...some.slice(0, i).map((y) => y.of)], here), names = asked(left), first = some.slice(0, i).find((y) => y.of.draft)
    if (left === of.line) continue
    if (names.length && first) first.at.line = outbox.notKept(first.at.line, names), at.line = names.reduce((line, name) => outbox.addedAgain(line, name) ?? '', left)
    else if (!names.length || String(names) !== String(asked(box?.line))) at.line = left
  }
}

/** The files that another tab's box, or a message that did not go, still needs. */
const needed = (botId: string) => new Set([...elsewhere(botId, outbox.thisPage()), ...outbox.messages(botId).filter((o) => !taken(o.id)).flatMap((o) => o.items.map((i) => i.id))])
/** This page's own row has this. In the shared draft the same words with no id, or an older one's, would be another message beside it: they are named now, or with no room for that let go of there. */
function onlyOwn(botId: string, d: Draft) {
  if (under.has(botId) && canYield(botId, d) && putBack(botId)) return
  const its = keptId(botId)
  if (d.text && its?.id !== d.id && (!its || its.page === outbox.thisPage()) && readWords(botId) === d.text && !keepId(botId, d) && keepWords(botId, '')) shares.set(botId, ''), backTo(botId, null)
}
const turns = new Map<string, {asked: string; kept: Promise<boolean>}>() // the last write of each bot's files, till the store answers
/** Whether the words of a message on its way from here stand in this page's row only. One that has a row of its own, also as it was before the last word of it, names its files there too: this page's row is let go of, as others need the room. */
const onlyHere = (botId: string) => outbox.unkept(botId).some((m) => !m.words && outbox.storedOne(m.out)?.text !== m.out.text)
/** Whether these words stand in those, whole or in the parts they came in. */
function standIn(text: string, places: string[], how = inLines): boolean {
  const all = places.map(how).filter((t) => t.trim()).sort((a, b) => b.length - a.length)
  let left = how(text)
  if (all.some((t) => t.includes(left))) return true
  for (const t of all) left = left.replace(t, () => '\n')
  return how === inLines ? !left.trim() : left === '\n'
}
const inLines = (t: string) => `\n${t.split('\n').map((x) => x.trim()).filter(Boolean).join('\n')}\n`
const asIs = (t: string) => `\n${t.trim().replace(/[^\S\n]+$/gm, '')}\n` // each blank line and each space before a line counts, and none that nobody can see
/** Whether the words in this bot's box are in the storage, whole or in the parts they came in: this page's row and those it was filled from, the draft all tabs share, and
 *  the messages that stand in it. Or in no place any more, as just this was sent from another tab, and taken: they are in the conversation. Not if they only went from
 *  this page's row with no word that they were sent. Another's draft there does not count, also if it says the same: that goes as its own person wants. It only reads. */
function stands(botId: string): boolean {
  const d = now.get(botId)
  if (!d?.text || seen.get(botId)?.id === d.id) return true
  const from = [outbox.thisPage(), ...(taking.get(botId)?.rows.map((o) => o.page) ?? [])]
  const all = [...rows(botId).filter((o) => from.includes(o.page)).map((o) => o.text), notOurs(botId) ? '' : (readWords(botId) ?? ''), ...outbox.inBox(botId).map((o) => outbox.storedOne(o)?.text ?? '')]
  return standIn(d.text, all, d === found.get(botId) ? inLines : asIs) || [outbox.thisPage(), d.id].some((of) => sentOf(botId, of, d.id) === 'it')
}
/** Whether what stands in the draft all tabs share is another tab's, or a closed one's: this page neither wrote it nor read it. It may stand there only, so it is not
 *  this page's to empty. Its words tell, as there may have been no room for its id; with no words, that. The same words by the name of another draft, that says just them, are that draft, if they
 *  stood there by this page's name before. Not once its box had a file: as that leaves, each tab that shows the draft gives it a new name. */
function notOurs(botId: string): boolean {
  const its = readWords(botId), n = keptId(botId), last = ours.get(botId)
  if (its) return its !== shares.get(botId) || (signed.has(botId) && !mine.get(botId)?.size && !!last && !!n?.id && n.id !== last && n.of === hashOf(its + '[]'))
  return !!n?.id && n.id !== last
}
/** Another tab's draft that stands in the one all tabs share and nowhere else, as it was there: its words, and its name with all that says. */
type Older = {text: string; name: string | null; page: string; at: number; needsReply?: boolean}
const under = new Map<string, Older>() // temporarily displaced by a message on its way or a file with no row to list it
const asking = new Map<string, {before: Draft; name: string; text: string; lines: Lines}>()
let inView = '' // the bot whose box is in sight, or was last: a line over another one is seen by nobody
/** Only a row for that draft or its page counts. With no room even for its id there is no page we can ask. */
function older(botId: string): Older | undefined {
  const text = readWords(botId)
  if (!text || !notOurs(botId)) return
  const name = idRow(botId), n = keptId(botId)
  if (typeof n?.id !== 'string') return {text, name, page: '', at: 0}
  if (rows(botId).some((o) => o.id === n.id || o.page === n.page) || outbox.storedOne({botId, id: n.id})) return
  // A file also changes the hash. A lock alone cannot tell that from an older id left behind when the new one did not fit.
  const needsReply = n.of !== hashOf(text + '[]')
  if (n.page === outbox.thisPage() || taken(n.id)) return needsReply ? {text, name, page: '', at: 0} : undefined
  return {text, name, page: typeof n.page === 'string' ? n.page : '', at: typeof n.at === 'number' ? n.at : 0, needsReply}
}
function released(botId: string) {
  under.delete(botId)
  outbox.draftAtRisk(botId)
}
/** No message needs this place for its words, and any files have a row of their own. */
const canYield = (botId: string, d: Draft) => !outbox.unkept(botId).some((m) => !m.words) && (!idList(d).length || rowOf(botId, outbox.thisPage())?.id === d.id)
/** Put the earlier draft back only over this page's own write. Restore the name as well if the words no longer fit. */
function putBack(botId: string): boolean {
  const o = under.get(botId)
  if (!o || notOurs(botId) || (readWords(botId) ?? '') !== shares.get(botId)) return false
  const was = idRow(botId)
  try {
    if (o.name === null) window.localStorage.removeItem(idKey(botId))
    else putIn(idKey(botId), o.name)
  } catch {
    return false
  }
  if (!keepWords(botId, o.text)) return backTo(botId, was), false
  released(botId), shares.delete(botId), ours.delete(botId), signed.delete(botId)
  return true
}
let minds = false
/** Another tab may write over the only place that has them. */
function mind() {
  if (minds) return
  minds = true
  window.addEventListener?.('storage', (e) => { for (const id of read) {
    if (e.key === idKey(id) && e.newValue && e.newValue === idRow(id)) {
      const n = keptId(id), asked = asking.get(id), box = now.get(id)
      // While its file is moving, the name we wrote covers the box and that file together (whole).
      if (typeof n?.page === 'string' && n.page.startsWith('?') && box && signed.has(id) && n.id === ours.get(id) && !notOurs(id) &&
          (n.id === box.id || (box.text === shares.get(id) && outbox.unkept(id).some((m) => !m.files && n.of === just({...m.held, text: box.text})))))
        backTo(id, JSON.stringify({...n, page: outbox.thisPage()}))
      if (asked && e.newValue === asked.name && asked.before === now.get(id) && readWords(id) === asked.text) void write(id, asked.lines, false, undefined, asked.name)
    }
    if (now.get(id)?.text && (e.key === null || e.key === wordsKey(id) || e.key === idKey(id) || ['own', 'out'].some((x) => e.key!.startsWith(`barkbot${place}.${x}.${id}.`)))) sayKept(id, stands(id))
  } })
}
/** Writes what this bot's box holds, and with it what of its messages on their way the browser could not keep apart. */
async function write(botId: string, lines: Lines, first = false, back?: Out[], confirmed?: string): Promise<boolean> {
  const pending = asking.get(botId)
  asking.delete(botId)
  // What stands in it is another open tab's, only shown here (`seen`): that tab writes it, and this one only what its own messages have.
  const shown = () => { const its = seen.get(botId); return its && its.id === now.get(botId)?.id ? its : undefined }
  const ownNow = (d: Draft) => {
    const its = shown(), began = bases.get(botId), kept = own(botId, d, back)
    if (its) seen.set(botId, its), began && bases.set(botId, began)
    return kept
  }
  const whole = (): Draft & Pick<Own, 'doubt' | 'with'> & {only?: boolean} => {
    const d: Draft = (!shown() && now.get(botId)) || outbox.EMPTY
    const more = outbox.unkept(botId)
    if (!more.length) return d
    // The draft may have the same file as the message: written on from it in another tab, and shown here.
    const each = <T extends {id?: string}>(all: T[]) => all.filter((x, i) => !x.id || all.findIndex((y) => y.id === x.id) === i)
    return {
      only: !has(d),
      id: outbox.newId(),
      text: [...more.filter((m) => !m.words).map((m) => m.held.text), d.text].filter(Boolean).join('\n'),
      pictures: each([...more.filter((m) => !m.files).flatMap((m) => m.held.pictures), ...d.pictures]),
      files: each([...more.filter((m) => !m.files).flatMap((m) => m.held.files), ...d.files]),
      line: lines.beside(lines.maybe),
      // Words the browser had no room for with their message stay in doubt: nothing takes them out as it is taken.
      ...(((outbox.mayHaveGone(d.line) && !lent.get(botId)?.sole) || more.some((m) => !m.words)) && {doubt: true as const}),
      with: more.filter((m) => m.words && !m.files).map((m): By => [m.out.id, m.out.items.map((i) => i.id)]),
    }
  }
  const words = whole()
  unlet(botId, idList(words))
  const before = now.get(botId)
  const ask = (other: Older) => {
    if (!other.name || !before) return
    const request = JSON.stringify({...keptId(botId), page: '?' + before.id.slice(1)})
    backTo(botId, request)
    if (idRow(botId) === request) asking.set(botId, {before, name: pending && other.page === '?' + pending.before.id.slice(1) ? pending.name : other.name, text: other.text, lines})
  }
  // Ask before our row takes the last room for the sender's answer. Its temporary name must still be the one it wrote.
  const same = !confirmed && botId === inView && words === before && words.text && !idList(words).length && readWords(botId) === words.text && older(botId)
  if (same && same.needsReply && outbox.messages(botId).some((o) => o.page === same.page && o.state === 'going' && o.items.length)) ask(same)
  const mine = !first && ownNow(words)
  // A box with no words forgets its own, not what another tab has written for the bot since. Nor does a message on its way go over that, if this page's row has it.
  // Nor do words that stand in a box in sight go over what a closed tab has there and nowhere else: with no row here either, that is said at once. A message on its way has no box to
  // say it over, and files with no row to list them would be taken for the other's: those go over it, and it is put back after them.
  const lost = shown() || !words.text ? undefined : same || older(botId)
  // Out of sight, newer words must have a place of their own before we give this one back.
  const yields = (botId === inView || mine) && canYield(botId, words)
  let stays = !shown() && (yields || !has(words)) && putBack(botId)
  if (lost && yields && lost.name !== confirmed) {
    // Leave its only copy in place until we know someone can hear the warning there. Even this page may close before the answer.
    mind()
    if (!mine) sayKept(botId, stands(botId))
    // Take the lock snapshot after any close in this same turn.
    await Promise.resolve()
    const open = await outbox.pagesOpen()
    if (now.get(botId) !== before || !read.has(botId)) return false
    stays = !lost.page || !open(lost) || idRow(botId) !== lost.name || readWords(botId) !== lost.text
    if (!stays && (lost.needsReply || !open({...lost, at: 0}))) ask(lost), stays = true
  }
  const hers = stays || (!shown() && (!words.text || (!!words.only && mine)) && notOurs(botId)), theirs = !!shown() || hers
  // Emptied, the words go first: words with no id would be another message to a tab that reads them in between.
  const gone = !theirs && !words.text && keepWords(botId, '')
  const idWas = idRow(botId), oursWas = ours.get(botId), n = keptId(botId), inOwn = mine || outbox.storedOne({botId, id: words.id})?.text === words.text, from = (taking.get(botId)?.rows ?? []).map((o) => o.text)
  // Just as it was found, with no room for all of it in one place: each part stays where it is, or the next tab would have it twice.
  const lies = !inOwn && !!words.text && !!from.length && now.get(botId) === found.get(botId) && standIn(words.text, [...from, readWords(botId) ?? ''])
  // A name with no time is one that was cut short here (`keepId`).
  const lone = !inOwn && !!n && (n.page !== outbox.thisPage() || n.at === undefined) && !standIn(words.text, from)
  const named = theirs || (!lies && keepId(botId, words, lone))
  // With no room for its id they would be another message, beside the one that is kept.
  // Rewriting identical text without its new id would give both tabs permission to erase the one surviving draft.
  const unnamedCopy = !named && lost?.text === words.text
  const shared = theirs || gone || (!lies && !unnamedCopy && (named || !inOwn ? keepWords(botId, words.text) : !notOurs(botId) && keepWords(botId, '') && false))
  if (shared && !theirs) shares.set(botId, words.text), named ? signed.add(botId) : signed.delete(botId)
  if (!shared) backTo(botId, idWas), oursWas === undefined ? ours.delete(botId) : ours.set(botId, oursWas) // no room for the words: the older ones there keep their id
  const ok = stays ? !words.text || inOwn || stands(botId) : shared || mine, stood = idRow(botId)
  if (lost && !yields && shared && !theirs) {
    under.set(botId, lost)
    outbox.draftAtRisk(botId, () => again(botId, lines))
    void outbox.pagesOpen().then((open) => {
      if (under.get(botId) === lost && !lost.needsReply && lost.page && open({...lost, at: 0})) released(botId)
    })
  }
  mind()
  sayCame(botId, idList(words)) // after the words: they come first where there is little room
  tellOwed()
  sayKept(botId, ok || stands(botId))
  await outbox.moved(botId)
  const all = whole()
  // Written since, from another tab or this one, the id is that draft's: without it those words would be a second draft, beside the tab's own.
  if (idsOf(all) !== idsOf(words)) theirs || idRow(botId) !== stood || keepId(botId, {...all, text: words.text, only: words.only}), !first && ownNow(all) && !theirs && onlyOwn(botId, all), sayKept(botId, stands(botId))
  if (wrote.get(botId) === idsOf(all)) return ok
  // In another tab's box, also as a message that came back to it, a file is that tab's.
  // One that waits to be drawn may not have been moved to its own place yet; that it waits is known here also if the browser did not take that word.
  const others = new Set([...elsewhere(botId, outbox.thisPage()), ...outbox.messages(botId).filter((o) => (outbox.find(o.id)?.out ?? o).state === 'back' || !outbox.isMine(o)).flatMap((o) => o.items.map((i) => i.id))])
  const its = idList(all), can = [...had(botId, all)].filter((id) => !others.has(id) || its.includes(id)), loose = mine || (theirs && !(hers && !idRow(botId))) ? undefined : true
  // One this box had once and another tab has now is that tab's from here, also when no list names it any more (`leaveIt`).
  hide(botId, outbox.messages(botId).flatMap((o) => { const items = o.items.filter((i) => others.has(i.id) && !its.includes(i.id) && had(botId, all).has(i.id)); return items.length ? [{of: o.id, items, out: true}] : [] }))
  const asked = JSON.stringify([its, can, loose]), last = turns.get(botId), turn = last?.asked === asked ? last : {asked, kept: keepWaiting(botId, all.pictures, all.files, new Set(can), loose)}
  turns.set(botId, turn), wrote.delete(botId) // not known till the store answers: one taken out and put back meanwhile is written again
  const answer = await turn.kept
  // A later one says what is there, and what was let go of.
  if (turns.get(botId) !== turn) return answer && ok
  turns.delete(botId)
  if (!answer) return false
  const away = can.filter((id) => !its.includes(id))
  unlet(botId, away), noCame(botId, away)
  // A message of it that waits to be opened is a draft too, though its box holds nothing.
  if (outbox.cameBack(botId)) markWaiting(botId, true)
  wrote.set(botId, idsOf(all))
  return ok
}

/** What was found for an empty box and is not drawn there is nobody's again, as if its page was gone: what is written now takes no place of it, and it
 *  comes the next time. Drawn after all, it is the box's. */
function aside(botId: string) {
  const row = rows(botId).find((o) => o.page === outbox.thisPage()), gone = outbox.newId(), its = row && {...row, page: gone, left: true as const, bases: passed(row, gone)}, began = bases.get(botId) ?? [], theirs = lent.get(botId)
  if (row) thisToo(gone), move(row, its!) // it comes the next time in this tab too, if that is loaded again
  const back = outbox.inBox(botId).filter(outbox.isMine).map((o) => [o, o.line ?? ''] as const)
  for (const [o, line] of back) outbox.back(o, line)
  for (const o of outbox.inBox(botId)) outbox.letGo(o.id) // another open tab's, which nothing here is written from
  bases.delete(botId), undrawn.delete(botId), lent.delete(botId)
  taking.set(botId, {rows: its ? [its] : [], outs: [], waits: () => { for (const [o, line] of back) outbox.box(o, line); if (theirs) lent.set(botId, theirs); bases.set(botId, wordsOf(oneOf([...(bases.get(botId) ?? []), ...began]))) }})
}
/** The files in this bot's box that came with another tab's message, now that it was taken: they leave it (`files`), and so does the line that they may have
 *  gone, if nothing else is in doubt there (`line`). Not while what was found is still to be drawn: it is asked again then. Null: there are none. */
export function wentWith(botId: string): {files: string[]; line: boolean} | null {
  const its = lent.get(botId), over = its?.by.filter(([m]) => taken(m)) ?? []
  if (!its || !over.length || undrawn.has(botId) || taking.get(botId)?.waits) return null
  const by = its.by.filter((b) => !over.includes(b)), files = over.flatMap(([, f]) => f)
  if (by.length) lent.set(botId, {...its, by})
  else lent.delete(botId)
  parted.set(botId, new Set(files))
  return {files, line: its.sole && !by.length}
}
/** The same of the bots that are not open, whose boxes this page holds: what they hold now. */
export function wentAway(open: string, lines: Lines): [botId: string, d: Draft][] {
  return [...lent.keys()].flatMap((botId): [string, Draft][] => {
    const its = botId === open ? null : wentWith(botId), was = now.get(botId)
    if (!its || !was) return []
    const not = <T extends {id?: string}>(all: T[]) => all.filter((x) => !its.files.includes(x.id ?? ''))
    const d: Draft = {...was, pictures: not(was.pictures), files: not(was.files), line: its.line ? outbox.noDoubt(was.line) : was.line}
    d.id = !has(d) ? '' : idsOf(d) === idsOf(was) ? was.id : outbox.newId()
    void hold(botId, d, lines)
    return [[botId, d]]
  })
}
/** The box holds this now. Answers, later, whether the browser has it. */
export function hold(botId: string, d: Draft, lines: Lines): Promise<boolean> {
  const was = undrawn.has(botId) ? void aside(botId) : now.get(botId), its = joined.get(botId), left = parted.get(botId), shows = seen.get(botId)
  parted.delete(botId)
  // Only its files went with another tab's message, and no word was written: what is left is still that tab's, only shown here.
  const over = !!was && !!left && was.text === d.text && String(idList(d)) === String(idList(was).filter((id) => !left.has(id))) && was.id !== d.id
  if (over && shows?.id === was.id) {
    now.set(botId, d), boxIs(botId, !has(d))
    if (has(d)) seen.set(botId, {...shows, id: d.id, just: justOf({text: d.text, items: idList(d).map((id) => ({id}))})})
    else bases.delete(botId), seen.delete(botId)
    return Promise.resolve(true)
  }
  if (!has(d) || (was && was.id !== d.id && outbox.sentHere(was.id))) lent.delete(botId) // sent on from here, they are this tab's own
  // A message of this tab that may have gone came to stand there too: the doubt is not only theirs any more.
  else if (lent.get(botId)?.sole && outbox.inBox(botId).some(outbox.doubtful)) lent.get(botId)!.sole = false
  // Sent, its place is empty, and what is written there next began from nothing.
  if (was && was.id !== d.id && outbox.sentHere(was.id)) bases.delete(botId)
  // Put back as it was (Undo), it is the draft again that another tab has too: it is to stand once in the next one, and to go from there if it is sent.
  const back = d.text && !(was && has(was)) ? (alike.get(botId) ?? []).filter((o) => o.text === d.text && rows(botId).some((x) => x.id === o.id)) : []
  if (back.length) bases.set(botId, oneOf([...(bases.get(botId) ?? []), ...back.map((o) => baseOf(o.id, o.text))]))
  // Emptied, it goes from tabs that are closed as well (own-draft.ts settle).
  const emptied = was && has(was) && !has(d) && !outbox.sentHere(was.id) ? beganFrom(botId, outbox.inBox(botId)) : null
  // Joined with what was found, it is as old as it was. Anything else its person has written.
  if (was?.id !== d.id) written.set(botId, its && bare(its.text) === bare(d.text) ? {at: its.at, ...(its.text === d.text && {cuts: its.cuts})} : {at: outbox.find(d.id)?.out.at ?? outbox.next()}), joined.delete(botId)
  now.set(botId, d), boxIs(botId, !has(d))
  const early = !read.has(botId)
  if (early) own(botId, d) // what is typed before the kept draft is read
  const kept = early ? Promise.resolve(false) : write(botId, lines)
  // Now that its own place is empty, a full store has room to say it.
  const same = emptied && outbox.copies(botId, {...was!, items: [...was!.pictures, ...was!.files].map((x) => ({id: x.id ?? x.name, name: x.name}))}, emptied, 'emptied')
  if (same?.length) alike.set(botId, same)
  // It held a message of another tab, and is emptied: it goes from here as if the bot had been opened after that tab went. Only with no other tab open at all: one may show the
  // message too, with no word of that, and is to have it after a load. Changed or sent and not emptied, it stays: that tab may be on its way through a load.
  const other = was && was.id !== d.id ? outbox.inBox(botId).find((o) => o.id === was.id && !outbox.isMine(o)) : undefined, held = [...(stoodIn.get(botId) ?? []), ...(other ? [other] : [])]
  if (has(d) && !(was && outbox.sentHere(was.id))) stoodIn.set(botId, held)
  else stoodIn.delete(botId)
  if (emptied && held.length) void outbox.onlyPage().then((only) => {
    const its = now.get(botId) ?? outbox.EMPTY, here = idList(its)
    for (const o of only ? held : []) {
      // That tab has written what all tabs share since (it sent the message again, and that failed): its words stand there, and are not to come without their file.
      if (keptId(botId)?.page === o.page) continue
      const m = outbox.storedOne(o), items = o.items.map((i) => i.id)
      // Put back at once (Undo), or another page's by now.
      if (items.some((id) => here.includes(id)) || (m && (m.page !== o.page || m.state !== 'box' || m.id === its.id))) continue
      if (m) outbox.drop(m)
      outbox.letGoing(botId, items)
      // The store lets go of them too, else the bot's tile says Draft with nothing there. Not of one whose tab had no room to list it: it is not known whose it is, and its note stays for the line (`cameBack`).
      const away = letIn(botId).filter((id) => items.includes(id))
      if (away.length) void letGoOf(botId, away)
    }
  })
  // Taken into the box again, the note goes (`write`).
  if (was) outbox.letGoing(botId, idList(was).filter((id) => !idList(d).includes(id)))
  return kept
}
/** The same again, once a message on its way is done with. */
export function again(botId: string, lines: Lines) {
  if (read.has(botId)) return void write(botId, lines)
  // Still opening, or left before it opened. We cannot write the box yet, and placed may never run.
  // Let go of just the copies made by whole, each by its own id. The next draft can say the same.
  if (outbox.unkept(botId).length) return
  const page = outbox.thisPage(), row = rowOf(botId, page), only = carries.get(botId)
  if (row && row.id === onlyRow.get(botId)) remove(row)
  onlyRow.delete(botId)
  const name = keptId(botId)
  if (only && name?.id === only.id && name.page === page && readWords(botId) === only.text) {
    if (under.has(botId)) {
      if (canYield(botId, now.get(botId) ?? outbox.EMPTY) && putBack(botId)) carries.delete(botId)
    } else if (keepWords(botId, '')) {
      shares.set(botId, '')
      if (!keepId(botId, outbox.EMPTY)) signed.delete(botId)
    }
  } else if (name?.id !== only?.id) {
    carries.delete(botId)
  }
  tellOwed()
}
/** This message is not this page's to keep any more: another tab has it, or it went. */
export function letGo(id: string) {
  for (const [botId, d] of now) if (d.id === id) {
    // Its files went with it, so what is written here next lets go of none of them.
    hide(botId, [{of: id, items: [...d.pictures, ...d.files].map((x) => ({id: x.id ?? x.name, name: x.name}))}])
    now.set(botId, outbox.EMPTY), boxIs(botId, true), sayKept(botId, true)
    // What is written next began from nothing: that message is another tab's, and stays.
    bases.delete(botId), seen.delete(botId), stoodIn.delete(botId)
    if (rows(botId).some((o) => o.page === outbox.thisPage() && o.id === id)) own(botId, outbox.EMPTY)
    if (under.has(botId) && !outbox.unkept(botId).length) {
      // The tab that took just this draft may already have emptied its place before we heard.
      if (ours.get(botId) === id && !readWords(botId)) shares.set(botId, '')
      putBack(botId)
    }
  }
}
/** The pictures and files of a message left the box for its own place: the store's are no longer what was written. */
export const moving = (botId: string) => void (wrote.delete(botId), turns.delete(botId))
/** A message of this bot came back unsent while its page is not open: its tile says Draft, till its box is written next. */
export function returned(botId: string) {
  wrote.delete(botId)
  markWaiting(botId, true)
  if (ofPage && under.has(botId) && !outbox.unkept(botId).length) again(botId, ofPage)
}

/** The reads under way: a page that opens twice in one moment (React's trial run of an effect) waits for one, the later
 *  opening's, and not first for the other's. Not if a message came back in between (`back`): it may have been read already. */
type Reading = {start?: string; back: number; open: () => boolean; found: Promise<Draft | null>}
const loading = new Map<string, Reading>()

/** What to put in this bot's box as its page opens: its kept draft and the messages of it that came back unsent, or null.
 *  `given`: what the box has already from this page, itself this bot's draft; then only the messages are missing.
 *  In one tab at a time, so two opened at once have the same message in their boxes. */
export const load = (botId: string, session: string | null, given: Draft | undefined, lines: Lines, open: () => boolean): Promise<Draft | null> => {
  inView = botId
  const under = loading.get(botId)
  if (under && under.start === given?.id && under.back === outbox.cameBack(botId)) {
    under.open = open
    return under.found
  }
  const filled = !!given && read.has(botId), wasOf = bases.get(botId)
  ofPage = lines
  if (undrawn.has(botId)) aside(botId)
  if (given) now.set(botId, given)
  else now.delete(botId)
  found.delete(botId), joined.delete(botId), parted.delete(botId)
  if (filled) found.set(botId, given)
  else read.delete(botId), wrote.delete(botId), seen.delete(botId), bases.has(botId) && bases.set(botId, wordsOf(bases.get(botId)!)) // it is of no box that was
  // Answered as soon as it is read: a store that is slow to write keeps nobody from their words.
  const me: Reading = {start: given?.id, back: outbox.cameBack(botId), open, found: Promise.resolve(null)}
  loading.set(botId, me)
  me.found = new Promise<Draft | null>((show, no) => outbox.alone(`draft.${botId}`, async () => {
    // In the box already, of a browser that had no room to keep them as this page's own.
    // A file this box had once, and that another tab's message has now, is that tab's from before anything is read: it may lose its row meanwhile (as in `write`).
    const holds = new Set(filled ? idList(given) : [])
    hide(botId, outbox.messages(botId).filter((o) => !outbox.isMine(o)).flatMap((o) => { const items = o.items.filter((i) => !holds.has(i.id) && mine.get(botId)?.has(i.id)); return items.length ? [{of: o.id, items, out: true}] : [] }))
    const earlier = taking.get(botId), inBox = (filled && !earlier?.waits && earlier?.rows) || []
    const open = await outbox.pagesKept(), stays = !filled && wasEmpty(botId) // loaded again: an empty box shows no other open tab's draft
    tidy(botId, (o) => !open(o) && outbox.surelyGone(o))
    const was = await ownLeft(botId, session, lines, open, inBox), marks = readCame(botId)
    // One that is in no box and no message any more is marked no longer.
    if (marks.length) void was.store().then((w) => {
      const all = new Set([...(w === undefined ? marks : w ? idList(w) : []), ...idList(now.get(botId) ?? outbox.EMPTY), ...[...rows(botId), ...outbox.messages(botId)].flatMap((o) => o.items.map((i) => i.id))])
      noCame(botId, marks.filter((id) => !all.has(id)))
    })
    // The draft the tabs share is some tab's own as a rule. One that is open has it still: shown here too if nothing else is.
    had(botId, {pictures: [], files: letIn(botId).map((id) => ({id, name: '', size: ''}))}) // let go of with the next write, if they are in no box
    const hadWas = new Set(mine.get(botId)), whose = () => {
      const n = keptId(botId)
      return rows(botId).map(rest).find((o) => o.page !== outbox.thisPage() && !blank(o) && (o.id === n?.id || o.page === n?.page)) ?? outbox.messages(botId).find((o) => o.id === n?.id && o.state === 'box')
    }
    const first = whose(), waits = stays || (!!first && !first.text && withGoing(first))
    if (first && !open(first)) {
      // Its words are read from there, also if others come beside them. There may have been no room for the last of them there: the older ones are its too, as their id says.
      const n = keptId(botId), its = readWords(botId)
      const same = !!its && [[], first.items.map((i) => i.id)].some((ids) => n?.of === hashOf(its + JSON.stringify(ids)))
      // Two writes can leave the name of a file-only row beside the words of another row we are taking over.
      const readTogether = !first.text && first.id === n?.id && was.left.some((l) => l.held.text === its)
      shares.set(botId, its && (same || readTogether) ? its : first.text), same && typeof n?.id === 'string' && (ours.set(botId, n.id), signed.add(botId))
    }
    const other = first && !('state' in first) && open(first) && !waits ? await was.read(first) : null
    let draft: Draft = filled || (first && (waits || !open(first))) ? outbox.EMPTY : other ? {...other.held, id: other.whole ? other.out.id : outbox.newId(), line: outbox.olderLine(first!.line, (first as Own).older), at: first!.at, pieces: other.parts} : await stored(botId, lines)
    // Its words are shown, and not the file of a message on its way from here: that is not in this box till it comes back.
    if (other) { const on = going(botId), not = <T extends {id?: string}>(all: T[]) => all.filter((x) => !on.has(x.id ?? '')); draft = {...draft, pictures: not(draft.pictures), files: not(draft.files)} }
    const last = first ?? whose(), its = last && open(last) && !waits ? last : undefined // written while the store was read
    const went = !!draft.id && taken(draft.id), said = draft.line
    if (went) draft = outbox.EMPTY
    // It may have gone, and what was known of it is lost (a full store), or an earlier BarkBot sent it.
    else if (draft.id && !draft.line && (noted(draft.id) || before(session, draft.text))) draft = {...draft, line: lines.beside(lines.maybe)}, outbox.toldOf(draft.id)
    // Its line says so already, of the try that was noted.
    else if (draft.id && noted(draft.id) && outbox.mayHaveGone(draft.line) && lines.beside(draft.line!) === draft.line) outbox.toldOf(draft.id, notedAt(draft.id))
    let left = await outbox.left(botId, session, lines, draft.id, given?.id, was.over)
    if (its && (was.left.length || left.some((l) => l.out.id !== draft.id))) outbox.letGo(draft.id), (left = left.filter((l) => l.out.id !== draft.id)), (draft = outbox.EMPTY), mine.set(botId, hadWas), hidden.get(botId)?.forEach((x) => x.items.forEach((i) => hadWas.delete(i.id))) // hidden, it is not this page's again
    else if (other) ours.set(botId, other.out.id), had(botId, draft)
    // Pictures and files of a tab that had no room to keep what stood in its box.
    if (!filled && !draft.id && was.rows.length && (await outbox.onlyPage())) {
      const w = await was.store(), listed = new Set(rows(botId).flatMap((o) => o.items.map((i) => i.id)))
      const loose = <T extends {id?: string; loose?: true}>(all: T[] = []) => all.filter((x) => x.loose && !listed.has(x.id ?? ''))
      const more = {...outbox.EMPTY, id: outbox.newId(), pictures: loose(w?.pictures), files: loose(w?.files)}
      if (has(more)) draft = more, cameBack(botId, more, new Set(letIn(botId)))
    }
    readCame(botId) // also what another tab marked while this was read
    // Pictures only another conversation has. A message the draft is of has let go of its own (`left`), and is found by its id.
    const away = left.some((l) => l.out.id === draft.id) ? [] : outbox.elsewhere(draft.pictures, session)
    if (away.length) draft = {...draft, id: outbox.newId(), pictures: draft.pictures.filter((p) => !away.includes(p)), line: outbox.withTabs(outbox.asOne([draft.line && lines.beside(draft.line), outbox.leftThere(away.map((p) => p.name))]), [draft.line])}
    for (const {out, from} of left) if (out.bases) {
      const o = {...out, page: from}, me = outbox.thisPage()
      out.bases = passed(o, from === me || (!open(o) && outbox.surelyGone(o)) ? me : undefined)
    }
    // A file that a draft lists and has not got, as the store took no more from its tab: it stands with another of these. Which of them had it is as it was found (`has`): in doubt both stay.
    const got = [...left, ...was.left].map((l) => l.held), itsOwn = new Map([...left, ...was.left].map((l) => [l, idList(l.held)]))
    for (const l of was.left) {
      const its = new Set(itsOwn.get(l)), of = <T extends {id?: string}>(some: (h: Draft) => T[]) => l.out.items.flatMap(({id}) => got.flatMap(some).find((x) => x.id === id) ?? [])
      const held = {...l.held, pictures: of((h) => h.pictures), files: of((h) => h.files)}, more = [...held.pictures, ...held.files].filter((x) => !its.has(x.id ?? x.name))
      if (more.length) Object.assign(l, {held, gone: l.gone && idList(held).length < l.out.items.length, line: more.reduce((line, x) => outbox.addedAgain(line, x.name) ?? '', l.line)})
    }
    // What the box has by now: with nothing in it any more, or sent, it is an empty one.
    const box = filled ? now.get(botId) : undefined, start = box && has(box) && !goes(box.id) ? box : undefined, known = !!start
    let came = [...left, ...was.left].filter((l) => l.out.id !== given?.id).sort((a, b) => a.out.at - b.out.at).map((l) => ({l, id: l.out.id, text: l.held.text, items: l.out.items.map((i) => i.id), has: itsOwn.get(l)!, bases: wordsOf(l.out.bases ?? []).length ? l.out.bases : (was.bases.get(l.out.id) ?? l.out.bases), draft: !!l.out.draft}))
    // What the box has already stands as it is, and the rest beside it.
    // It takes a message in only as a draft of this page's own: one that another tab has, and is only shown here, has no row to say the line in, and a message says its own.
    const takes = (d: Draft) => seen.get(botId)?.id !== d.id && !outbox.find(d.id)
    const asIt = (d: Draft, its = bases.get(botId)): Omit<(typeof came)[number], 'l'> & {l: Left | null; takes: boolean} => ({l: null, takes: true, id: d.id, text: d.text, items: idList(d), has: idList(d), bases: [...(its ?? []), baseOf(d.id, d.text)], draft: false})
    const inIt = known && has(start) ? [asIt(start)] : []
    // A message that stood in the box with all it has as this began, and not now, as its person wrote there, or sent or emptied it: whole, it waits till the bot is opened next.
    // Not one that was let go of with the box in this very moment: it comes now, as nothing else has it.
    if (filled && start?.id !== given.id) {
      const still = inLater([...inIt, ...came]), waits = inLater([asIt(given, wasOf), ...came]).flatMap((b): Left[] => (b.l && !still.includes(b) && outbox.storedOne(b.l.out) ? [b.l] : []))
      for (const l of waits) if (outbox.isMine(l.out)) outbox.back(l.out, l.line)
      left = left.filter((l) => !waits.includes(l)), came = came.filter((b) => !waits.includes(b.l))
    }
    // What the tabs share is of a tab that had no room for its row, and all of it, files too, stands in one of these that has its line as well, and is kept so: it is said there, once.
    // With a line that none of these has, both stand: there may be no room to keep it there, and twice is better than a lost doubt.
    const shared = {id: draft.id, text: draft.text, items: idList(draft)}
    if (has(draft) && !came.some((b) => b.id === draft.id) && came.some((b) => holdsAll(b, shared) && shared.items.every((i) => b.has.includes(i)) && outbox.asOne([b.l.line, draft.line]) === outbox.asOne([b.l.line]))) draft = outbox.EMPTY
    const stood = known && has(start) ? written.get(botId)?.at : undefined // when what the box has was written
    // Sent with no answer, or refused, and written on with in another tab: it stands in what was written there, with its line.
    // Beside words that stand there already a line is said without what it tells of other tabs (`beside`).
    const ofTabs = (line: string) => outbox.withTabs(lines.beside(line), [line]) !== outbox.withTabs(lines.beside(line), [])
    const inAny = inLater([...inIt, ...came]), inOwn = inIt.length && !takes(start!) ? inLater([...inIt.map((b) => ({...b, takes: false})), ...came]) : inAny
    const within = inOwn.flatMap(({l}) => (l && !(known && ofTabs(l.line)) ? [l] : []))
    // Where its line can't be kept with them, its words stand once more, also those that would else be said once.
    const both = once([...inIt, ...came.filter((b) => !within.includes(b.l))]).flatMap((b) => (b.l ? [{...b, l: b.l, text: inAny.some((x) => x.l === b.l) ? b.l.held.text : b.text}] : []))
    const only = <T extends {id?: string; name: string}>(all: T[], items: string[]) => all.filter((x) => items.includes(x.id ?? x.name))
    const come = both.map(({l, text, items, cut}) => (cut ? {...l, parts: undefined, held: {...l.held, text, pictures: only(l.held.pictures, items), files: only(l.held.files, items)}, whole: false} : l))
    // A draft that is left out, as all of it stands in another: what its line says is so of those words there too (`handed`).
    const holding = [...(known ? [start!] : []), ...come.map((l) => l.held)].flatMap((h) => [...h.pictures, ...h.files])
    // A row whose doubt is only of messages that are here themselves: they say what is known of each.
    const ofThese = (id: string) => was.rows.some((o) => o.id === id && !o.doubt && !!o.with?.length && o.with.every(([m]) => left.some((l) => l.out.id === m)))
    const told = came.filter((b) => b.draft && !both.some((x) => x.id === b.id)).map((b) => ({b, id: b.id, line: ofThese(b.id) ? '' : handed(b.l, b.bases, holding)})).filter((t) => t.line)
    const boxAsks: Asks | undefined = known ? {id: start!.id, bases: bases.get(botId), line: start!.line ?? '', lost: []} : undefined
    eachOnce([...come.map((l, i) => ({of: asksOf(both[i], l), at: l})), ...told.map((t) => ({of: {...asksOf(t.b, t.b.l), line: t.line, lost: []}, at: t}))], came.map((b) => b.id), boxAsks)
    // Only of those that are shown or said here: one that is left out would take another's names with it.
    outbox.eachNamed(come.flatMap((l, i) => (l.out.draft && (l.gone || has(l.held)) ? [{l, of: [l.out.id, ...l.out.items.map((x) => x.id), ...(both[i].bases ?? []).map((b) => b.id)]}] : [])))
    // A message from another tab, and words of it stand beside it as well: its line may ask for it to be sent again, and they would go twice. So it says where it is from, also if it is not drawn yet.
    const tabOf = (page: string) => (wasThis(page) ? outbox.thisPage() : page), stand = [...inIt.map((b) => ({...b, tab: outbox.thisPage()})), ...both.map((b) => ({...b, tab: tabOf(b.l.from)}))]
    for (const [i, l] of come.entries()) {
      const tab = tabOf(l.from)
      if (!l.out.draft && tab !== outbox.thisPage() && stand.some((b) => b.tab !== tab && inBoth(b, both[i]))) l.line = outbox.withTabs(l.line, [l.line], true) ?? ''
    }
    const {merged: made, ...all} = outbox.join(come, draft, lines.beside), merged = [...made.filter((o) => !o.draft), ...within.map((l) => l.out)]
    // The box's line is said as it stands here, till its person writes (index.tsx `beside`).
    all.line = outbox.withTabs(all.line && known && has(start) ? lines.beside(all.line) : all.line, [all.line, ...come.map((l) => l.line), draft.line], come.some((l) => l.out.draft) && (new Set(come.map((l) => l.from)).size > 1 || (known && has(start))))
    // Drafts and messages of which nothing is left: their pages went before the store had their files. Only their lines are left to say.
    const none = come.filter((l) => l.gone && !has(l.held)), lost = outbox.asOne([...none, ...within, ...told].map((l) => l.line)), empty = none.filter((l) => !l.out.draft && outbox.isMine(l.out))
    for (const l of empty) nowhere.add(l.out.id)
    if (lost && has(all)) all.line = outbox.withTabs(outbox.asOne([all.line, lines.beside(lost)]), [all.line, lost])
    if (stood) all.pieces = all.pieces?.map((p) => (p.at && p.at > stood ? {...p, after: true} : p))
    const pieces = all.pieces?.filter((p) => p.text) ?? [], at = Math.max(0, all.at ?? 0, ...(all.pieces ?? []).map((p) => p.at ?? 0)) || undefined
    const when = (all: Piece[], at?: number): Written => ({at, ...(all.length > 1 && all.every((p) => p.at) && {cuts: all.map((p) => [p.at!, p.text.length])})})
    if (!me.open()) return show(null)
    const typed = now.get(botId), early = !!typed && has(typed) // what the box has, also typed meanwhile, is this page's own till it has both
    const any = has(all), inUse = any && (known || early), finds = any ? all : lost || within.length ? {...outbox.EMPTY, id: typed?.id ?? '', line: lost} : null
    // Whose message the files it gets are with. The doubt is theirs only if every line that says it is of such a row.
    const lender = draft.id && last && !('state' in last) && (other || last.id === draft.id || (its && idsOf(draft) === JSON.stringify(last.items.map((i) => i.id)))) ? last : null
    const lends = [...was.rows.filter((o) => [...come.map((l) => l.out), ...told].some((l) => l.id === o.id)), ...(lender ? [{...lender, id: draft.id}] : [])], by = lends.flatMap((o) => o.with ?? []), held = lent.get(botId)
    const theirs = [[draft.id, draft.line], ...[...come, ...within].map((l) => [l.out.id, l.line]), ...told.map((t) => [t.id, t.line])].every(([id, line]) => !outbox.mayHaveGone(line) || lends.some((o) => o.id === id && o.with && !o.doubt))
    if (has(all) && (by.length || held)) lent.set(botId, {by: [...(held?.by ?? []).filter(([m]) => !by.some(([x]) => x === m)), ...by], sole: theirs && (held ? held.sole : !(known && outbox.mayHaveGone(start.line)))})
    const began = () => {
      const from = oneOf([...(inUse ? bases.get(botId) ?? [] : []), ...both.flatMap((b) => [...(b.bases ?? []), baseOf(b.id, b.l.held.text)]), ...(its ? (all.id === draft.id ? passed(its) : wordsOf(its.bases ?? [])) : []), baseOf(all.id, all.text)])
      bases.set(botId, !inUse && (all.id === draft.id || both.some((b) => b.id === all.id)) ? from : wordsOf(from)) // just one, as it was: its box
    }
    if (any && !inUse) began()
    // An older version that comes beside a later one is said once, also if its page may not be gone (own-draft.ts takenOver).
    const asOlder = (o: Own): Own => (both.some((b) => b.id === o.id) && [...inIt, ...came].some((y) => y.bases?.some((b) => b.id === o.id)) ? {...o, older: o.older ?? 'emptied'} : o)
    // Beside what the box has: the messages wait till it has them. Then it tells what it all became, and they are let go.
    // So does one the box holds all of already (`within`), as its line is not there yet.
    const beside = inUse ? left.filter((l) => outbox.isMine(l.out)) : any ? [] : within
    // `within` only for this page: the storage has it as it was till then, and with no room for a word more it would be one the draft must keep (outbox.ts unkept).
    for (const l of beside) any ? outbox.back(l.out, l.line) : Object.assign(l.out, {state: 'back', apart: undefined})
    // Only a line: once it is drawn it is said, and not again. Till then its message waits, and its tile says Draft.
    // Words may have been taken out since the box was read: a message that neither it nor what comes to it holds all of any more waits on.
    // It stands in this box: what all tabs share of it is this page's to empty.
    const inBoxNow = (l: Left) => { outbox.box(l.out, l.line), keptId(botId)?.id === l.out.id && ours.set(botId, l.out.id) }
    const boxOf = (d: Draft) => ({l: null, takes: takes(d), id: d.id, text: d.text, items: idList(d), has: idList(d), bases: bases.get(botId), draft: false})
    const ready = (d: Draft) => {
      const stand = within.length ? inLater([boxOf(d), ...came.filter((b) => within.includes(b.l) || come.some((l) => l.out.id === b.id))]) : []
      return beside.filter((l) => !within.includes(l) || stand.some((b) => b.l === l))
    }
    // The same of a draft that was left out: its row waits on.
    const heldIn = (d: Draft) => {
      const stand = told.length ? once([boxOf(d), ...both.filter((b) => b.l), ...told.map((t) => t.b)]) : [], t = taking.get(botId)!, on = told.filter((x) => !stand.some((b) => b.id === x.id))
      t.rows = t.rows.filter((o) => on.some((x) => x.id === o.id) || !told.some((x) => x.id === o.id))
      return on
    }
    const shown = () => {
      const d: Draft = now.get(botId) ?? outbox.EMPTY, its = ready(d), on = heldIn(d), line = its.length || on.length ? lines.beside(outbox.asOne([d.line, ...its.map((l) => l.line), ...on.map((t) => t.line)]) ?? '') || undefined : d.line
      delete taking.get(botId)!.waits
      // The doubt is not only of messages whose files are lent any more (wentWith).
      const theirs = (id: string) => was.rows.some((o) => o.id === id && o.with?.length && !o.doubt && o.with.every(([m]) => lent.get(botId)!.by.some(([x]) => x === m)))
      if (lent.has(botId) && (its.some((l) => outbox.mayHaveGone(l.line)) || on.some((t) => outbox.mayHaveGone(t.line) && !theirs(t.id)))) lent.get(botId)!.sole = false
      // Is it a message that stands there, that keeps the line itself: no row beside it is read for it.
      const itself = on.length ? outbox.inBox(botId).find((o) => o.id === d.id && outbox.isMine(o)) : undefined
      if (itself) outbox.box(itself, line ?? '')
      // Later than the same draft without it, that another tab has: the row that says it is the one that is read.
      const when = written.get(botId)
      if (on.length && when?.at) written.set(botId, {...when, at: when.at + 1})
      const isOwn = own(botId, {...d, line})
      if (empty.length) void keepWaiting(botId, [], [], new Set())
      // Only once the row has their line: with no room for it they wait on.
      if (isOwn) its.forEach(inBoxNow)
      // The box tells what it holds only if its line is new: what all tabs share, and a message on its way with no other place, are written here then.
      if (line === d.line && (on.length || onlyHere(botId))) void write(botId, lines)
    }
    if (!any) for (const l of empty) outbox.back(l.out, l.line)
    const outs = [...was.outs, ...empty.map((l) => l.out)]
    if (was.rows.length || outs.length || inUse || beside.length) taking.set(botId, {rows: [...inBox, ...was.rows.map(asOlder)], outs, ...(inUse ? {waits: () => { const d = now.get(botId) ?? outbox.EMPTY; ready(d).forEach(inBoxNow), heldIn(d), began() }} : finds && !any && {waits: shown})})
    else if (!known || earlier?.waits) taking.delete(botId) // what waited is another tab's now
    if (known) {
      const stands = [...pieces.filter((p) => !p.after), ...(has(start) && start.text ? [{at: stood, text: start.text, items: []}] : []), ...pieces.filter((p) => p.after)]
      if (any) joined.set(botId, {...when(stands, Math.max(stood ?? 0, at ?? 0) || undefined), text: stands.map((p) => p.text).join('\n')})
      // Of what was found, the box has it all: it is this page's own from here. Is one of those what all tabs share, that is written anew: with no row it would be a second draft.
      if (!any && has(start) && was.rows.length) seen.delete(botId), own(botId, start), (onlyHere(botId) || was.rows.some((o) => o.id === keptId(botId)?.id)) && void write(botId, lines)
      return show(finds)
    }
    if (any) outbox.wasKept(all.id), had(botId, all)
    if (any && !inUse) undrawn.add(botId), now.set(botId, all), found.set(botId, all)
    // With a message's line it is later than the same draft without: the row of a page that may not be gone stays, and is not to be read for this one.
    if (any && !inUse) written.set(botId, at ? when(pieces, at + (within.length || told.length ? 1 : 0)) : {at: outbox.next()})
    else if (!typed) written.delete(botId)
    if (its && all.id === draft.id) seen.set(botId, {id: all.id, at: its.at, in: all.id === its.id ? (its.bases ?? []).filter((b) => goesOn(b, its.page)).map((b) => b.id) : [], from: wordsOf(its.bases ?? []).map((b) => b.id), just: justOf(all.id === its.id ? its : {text: all.text, items: [...all.pictures, ...all.files].map((x) => ({id: x.id ?? x.name}))})})
    const same = left.find((l) => l.out.id === all.id)
    if (!inUse && same && outbox.isMine(same.out)) outbox.box(same.out, all.line ?? same.line)
    if (!inUse) for (const o of merged) if (outbox.isMine(o)) outbox.box(o, o.line ?? '')
    const back = outbox.inBox(botId).filter((o) => merged.includes(o) || o.id === all.id)
    // Nothing was found, and this page's row has the words of a message on its way: it stays till that is done with.
    const rowStays = !any && onlyHere(botId)
    const isOwn = early || rowStays || own(botId, all, back)
    // Read as it was kept: there is nothing to write.
    const name = keptId(botId)
    if (name && name.id === all.id) {
      ours.set(botId, all.id), shares.set(botId, all.text)
      // With no row here it stands there only, and by the name of a closed tab: now it is an open one's, and others are to know that (`older`).
      if (any && !isOwn && typeof name.page === 'string' && (name.page.startsWith('?') || !open({page: name.page, at: Number(name.at)}))) {
        try {
          putIn(idKey(botId), JSON.stringify({...name, page: outbox.thisPage()}))
        } catch {}
        mind() // another tab may write over it before anything is written here
      }
    }
    // What was found stands in this page's row now, and a message on its way that has no other place is to be written beside it.
    const alsoOn = any && onlyHere(botId) && seen.get(botId)?.id !== all.id
    if (!went && !within.length && !alsoOn && ((all.id === draft.id && all.line === said && !was.left.length && !lost) || (come.length === 1 && was.left.length === 1 && all.id === was.left[0].out.id && keptId(botId)?.id === all.id))) {
      show(any ? all : null)
      // Nothing is there, so its tile says no more than the store has.
      if (!any) {
        const others = needed(botId), its = letIn(botId).filter((id) => !others.has(id))
        void keepWaiting(botId, [], [], new Set(its)).then((ok) => ok && unlet(botId, its))
      }
      return
    }
    // No room to say in the draft what the message says: both stay as they are kept, and stand so the next time.
    if (within.length && !isOwn) return show(finds)
    if (!any) now.set(botId, typed ?? outbox.EMPTY)
    const kept = write(botId, lines, early, back)
    // One that came back to the box while this was read is not in it: the box itself tells of that.
    outbox.changed(botId, all.id, kept, merged)
    show(finds)
    // The next tab reads it whole, but does not wait for a store that is stuck.
    await Promise.race([kept, new Promise((r) => setTimeout(r, STUCK_MS))])
  }).catch(no)).finally(() => loading.get(botId) === me && loading.delete(botId))
  return me.found
}
/** What was found for a box in use has been drawn in it: from here it counts as shown. */
export function drawn(botId: string) {
  const t = taking.get(botId)
  undrawn.delete(botId)
  t?.waits?.()
  if (t) delete t.waits
}
/** The box has what `load` found: from here what it holds is what is kept, also what was typed before that. */
export function placed(botId: string, lines: Lines) {
  read.add(botId)
  const d = now.get(botId)
  boxIs(botId, !d || !has(d), true)
  if (d && d !== found.get(botId)) void write(botId, lines)
}
