// A look (shape or colour) picked in the avatar editor that Barkpark may not have kept. Before, the
// face went back to the look it showed before the pick and the line said "The new look was not
// saved, so the old one is back". That was false twice over: after no answer within 10 s, a network
// failure or a Barkpark error the save may have landed, so a reload could show the new look the
// screen had just taken away; and after two quick picks the "old" look was the first pick, never
// saved. And the line offered no next step but picking again. Now the pick stays on the screen
// (the person's own choice, and maybe what Barkpark holds), the line says what a reload shows, and
// Try again saves the same look once more. As a rename's (rename-again.ts).
// WCAG 3.3.1 and 3.3.3: the error names what may not be kept and how to put it right. The oracle has
// no such line (its looks are local), so this is ours, not a parity copy.
//
// Sure or not: the page gets only the error's words from saveLook (a server function passes no
// status), so the words decide, as rename-again.ts's surelyNotSaved does. Only a refusal made before
// anything is written is sure: a bot that is not the caller's own (LOOK_NOT_KEPT) or a look that is
// not one of the editor's (saveLook's validator). A step whose every look was refused so says the
// look was not saved and names the look a reload shows. Anything else (a failure that may have come
// after the write, or a step of two looks where one was kept: Reset, an Undo) says the look may not
// have been saved and to reload to see what was kept.
//
// Each look of each bot is numbered: only the newest save of that look speaks for it, so an older
// answer landing late never sets or clears the line for a look picked since. A bot has one line,
// made of all its looks that may not be kept (shape, colour or both), so a failed shape stays on it
// when the colour is picked and saved after, and two failures make one line, not the later one
// alone. A pick takes only the same look off the line at once (its Try again would save the older
// look over the newer); the other look stays. Try again saves every look the line names, and the
// line goes only when all of them are kept; a look that fails again stays on it. When one look is
// missed and the other was saved, the line says which ("The shape of “Red star” …"). The saves of
// one look go in order (useLooks.ts: chat/in-order.ts), so the look a save answered for last is the look
// Barkpark holds. A Try again that fails again says so in other words ("still … after 2 tries"), so
// the line's alert is heard again (WCAG 4.1.3). While it runs, Try again is marked busy and a second
// press does nothing, so one press is one save of each missed look.
// The saver, the looks and the lines are held above the part of the page that is made anew for each bot
// (useLooks.ts), as a name's and a voice's are: an answer that comes when another bot is open still has
// its line, said there with the bot's name, and the line stands with its Try again when its own bot is
// opened again. Before, all three went with the bot's page: nobody was told, and its face went back to
// the old look. The line stands in the editor while that is open, else over the conversation.
import {colourName} from '../components/overlays/data.ts'
import {toBox} from '../components/toFind.ts'
import type {LookField} from './looks'

export type Look = {shape?: string; colour?: string}
export type LookChange = {field: LookField; value: string}
/** `wanted`: the look shown. `back`: the look a reload shows, when the line can be sure of it.
 *  `changes`: every look of the bot still missed (Try again saves them all). `only`: the one look
 *  missed when the other was saved by this page, so the line says which. */
export type LookNote = {id: string; changes: LookChange[]; wanted: Look; back: Look | null; why: string; tries: number; trying: boolean; only?: LookField}

/** saveLook's refusal for a bot that is not the caller's own, or not saved yet: its look is not written. */
export const LOOK_NOT_KEPT = 'This bot is not saved yet, so its look is not kept'
/** saveLook's validator, before anything is written. */
export const NO_BOT = 'which bot is not said'
export const SHAPE_REFUSED = 'that shape is not one of the shapes'
export const COLOUR_REFUSED = 'that colour is not one of the colours'
export const NOT_A_LOOK = 'a look is a shape or a colour'
/** saveLook after its write, when the bot's record was gone by then: something was written (and
 *  taken away again), so this is not a refusal made before the write and the line is not sure. */
export const LOOK_GONE = 'This bot was removed while its look was saved, so its look is not kept'

const NO_WHY = 'Barkpark gave no reason'
const SURE = new Set([LOOK_NOT_KEPT, NO_BOT, SHAPE_REFUSED, COLOUR_REFUSED, NOT_A_LOOK])

/** True when the failure says for sure that nothing was written: a refusal made before the write. */
export const surelyNotSaved = (why: string): boolean => SURE.has(why)

/** A look as the line names it, by the colour's shown name: “Red star”, or the original picture for a bot with no look (or a cleared one). */
export const lookName = (l: Look): string => {
  const words = [l.colour && colourName(l.colour), l.shape].filter(Boolean).join(' ')
  return words ? `“${words}”` : 'the original picture'
}

const same = (a: Look, b: Look) => (a.shape || '') === (b.shape || '') && (a.colour || '') === (b.colour || '')

/** `of`: the bot's name, when the line is said over a conversation and not in the bot's own editor. */
export function lookWords(note: LookNote, of?: string): string {
  const again = note.tries > 1
  const look = lookName(note.wanted)
  const what = note.only ? `The ${note.only} of ${look}` : of ? `The ${look.startsWith('“') ? `look ${look}` : look.slice(4)}` : look
  const name = of ? `${what} for ${of}` : what
  if (note.back) {
    const was = again ? `was still not saved after ${note.tries} tries` : 'was not saved'
    const reload = same(note.wanted, note.back) ? '' : `, so a reload will show ${lookName(note.back)}`
    return `${name} ${was}${reload}: ${note.why}`
  }
  const may = again ? `may still not be saved after ${note.tries} tries` : 'may not have been saved'
  return `${name} ${may}; reload to see what was kept: ${note.why}`
}

/** The line the open bot's editor shows: only that bot's own, never another bot's. */
export function lineFor(notes: Record<string, LookNote>, active: string): LookNote | null {
  const note = notes[active]
  return note && note.id === active ? note : null
}

/** Where a saved Try again puts the focus, in this order: the editor's pressed shape (where opening
 *  the editor puts it), else its open tab (the Generate or Upload tab has no shapes), else the
 *  editor's first control that is not the Try again going away. Never the page's body. */
export const FOCUS_AFTER_SAVED = [
  '.avatar-editor .shape-btn[aria-pressed=true]',
  '.avatar-editor [role=tab][aria-selected=true]',
  '.avatar-editor :is(button, [href], input, select, textarea, [tabindex]):not([tabindex="-1"]):not([disabled]):not(.look-again)',
]

/** When a saved Try again takes its line away, button and all, the focus goes into the editor
 *  (FOCUS_AFTER_SAVED), but only while the button still has it: focus the person moved elsewhere
 *  stays. WCAG 2.4.3: not Prompt, as Send again's does, because this line sits in the avatar editor,
 *  which stays open; Prompt would leave the person behind it. Over the conversation it does go to Prompt,
 *  and only from bot `id`'s own button, as another bot's line can stand there. */
export function focusAfterSaved(doc: Pick<Document, 'activeElement' | 'querySelector'>, id: string): void {
  const at = doc.activeElement as HTMLElement | null
  if (at?.matches('.chat-error .look-again') && at.dataset.bot === id) return toBox(doc.querySelector<HTMLElement>('.convo > .composer-wrap .prompt'))
  if (!at?.matches('.avatar-failed .look-again') || at.dataset.bot !== id) return
  for (const sel of FOCUS_AFTER_SAVED) {
    const el = doc.querySelector<HTMLElement>(sel)
    if (el) return void el.focus()
  }
}

// One look of one bot that may not be kept: the value picked, why its last save failed, whether the
// step that failed was refused whole before anything was written, and how many saves it has had.
type Missed = {value: string; why: string; sure: boolean; tries: number}

/** `save` answers whether one look of bot `id` was kept (it rejects when not), `put` shows looks on
 *  bot `id`, `show` bot `id`'s line (null: none), `saved` runs when a Try again took bot `id`'s line away. */
export function lookSaver(save: (id: string, field: LookField, value: string) => Promise<unknown>, put: (id: string, looks: Look) => void, show: (note: LookNote | null, id: string) => void, saved: (id: string) => void = () => {}) {
  const turns = new Map<string, number>()
  // Per bot: the look shown, the look Barkpark answered as kept (from the page's read until a save
  // answers), and the looks a failure left unknown (it may have come after the write).
  const shown = new Map<string, Look>()
  const kept = new Map<string, Look>()
  const unknown = new Set<string>()
  // Per bot: its missed looks (shape, colour), the line they make, whether its Try again runs, and
  // the looks this page has sent a save for.
  const missed = new Map<string, Map<LookField, Missed>>()
  const lines = new Map<string, LookNote>()
  const trying = new Set<string>()
  const sent = new Set<string>()
  const line = (id: string): LookNote | null => {
    const all = [...(missed.get(id) ?? new Map<LookField, Missed>())]
    if (!all.length) return null
    // Sure only when every missed look's step was refused whole and nothing left a look unknown.
    const sure = all.every(([, m]) => m.sure) && !unknown.has(`${id} shape`) && !unknown.has(`${id} colour`)
    const why = [...all].reverse().find(([, m]) => !surelyNotSaved(m.why))?.[1].why ?? all.at(-1)![1].why
    const tries = Math.min(...all.map(([, m]) => m.tries))
    // One look missed while the other was saved by this page: the line says which one it means.
    const field = all[0][0]
    const other: LookField = field === 'shape' ? 'colour' : 'shape'
    const only = all.length === 1 && sent.has(`${id} ${other}`) ? field : undefined
    return {id, changes: all.map(([f, m]) => ({field: f, value: m.value})), wanted: {...shown.get(id)}, back: sure ? {...kept.get(id)} : null, why, tries, trying: trying.has(id), ...(only ? {only} : {})}
  }
  // Shows bot `id`'s line as its missed looks now make it. Answers whether it had one and now has none.
  const refresh = (id: string): boolean => {
    const had = lines.has(id)
    const next = line(id)
    if (next) lines.set(id, next)
    else lines.delete(id)
    if (had || next) show(next, id)
    return had && !next
  }
  // Answers whether every look of the step was kept. `again`: a Try again of the bot's missed looks.
  const run = async (id: string, changes: LookChange[], again: boolean): Promise<boolean> => {
    const marks = changes.map(({field}) => {
      const n = (turns.get(`${id} ${field}`) ?? 0) + 1
      turns.set(`${id} ${field}`, n)
      sent.add(`${id} ${field}`)
      return n
    })
    const before = changes.map(({field}) => missed.get(id)?.get(field)?.tries ?? 0)
    const looks: Look = Object.fromEntries(changes.map(({field, value}) => [field, value]))
    shown.set(id, {...shown.get(id), ...looks})
    put(id, looks)
    refresh(id)
    const answers = await Promise.allSettled(changes.map(({field, value}) => save(id, field, value)))
    const whys = answers.map((a) => (a.status === 'fulfilled' ? null : a.reason instanceof Error && a.reason.message ? a.reason.message : NO_WHY))
    whys.forEach((why, i) => {
      const {field, value} = changes[i]
      if (why === null) {
        kept.set(id, {...kept.get(id), [field]: value})
        unknown.delete(`${id} ${field}`)
      } else if (!surelyNotSaved(why)) unknown.add(`${id} ${field}`)
    })
    if (again) trying.delete(id)
    // Sure only when nothing of the step was written: a Reset with one look kept is not.
    const sure = whys.every((why) => why !== null && surelyNotSaved(why))
    const own = missed.get(id) ?? new Map<LookField, Missed>()
    missed.set(id, own)
    whys.forEach((why, i) => {
      const {field, value} = changes[i]
      // Only the newest save of a look speaks for it: a look picked since has its own.
      if (turns.get(`${id} ${field}`) !== marks[i]) return
      if (why === null) own.delete(field)
      else own.set(field, {value, why, sure, tries: before[i] + 1})
    })
    if (refresh(id) && again) saved(id)
    return whys.every((why) => why === null)
  }
  return {
    /** A step of the editor on bot `id`: `page` is that bot's look as the page read it (used until a
     *  save of it answers), `changes` the looks the step sets. Shown and saved; the line forgets a
     *  missed look the step sets anew (its Try again would save the older look over the newer one)
     *  and keeps the other. */
    pick(id: string, page: Look, changes: LookChange[]): Promise<boolean> {
      if (!changes.length) return Promise.resolve(true)
      if (!kept.has(id)) kept.set(id, {shape: page.shape, colour: page.colour})
      if (!shown.has(id)) shown.set(id, {...kept.get(id)})
      for (const {field} of changes) missed.get(id)?.delete(field)
      return run(id, changes, false)
    },
    /** Try again on bot `id`'s line: every look it names, saved once more. The line goes only when
     *  all are kept. Nothing while no line shows or a try runs. */
    again(id: string): Promise<boolean> {
      const own = missed.get(id)
      if (!own?.size || trying.has(id)) return Promise.resolve(false)
      trying.add(id)
      return run(id, [...own].map(([field, m]) => ({field, value: m.value})), true)
    },
    /** Looks of bot `id` that the page has read again since they were saved: another window may have changed them, so these,
     *  and not what was saved here, are what it shows and what a reload shows. */
    reread(id: string, looks: Look): void {
      if (!kept.has(id)) return
      kept.set(id, {...kept.get(id), ...looks})
      shown.set(id, {...shown.get(id), ...looks})
    },
  }
}
