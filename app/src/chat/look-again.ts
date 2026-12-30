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
// one look go in order (LoadedPage, chat/in-order.ts), so the look a save answered for last is the look
// Barkpark holds. A Try again that fails again says so in other words ("still … after 2 tries"), so
// the line's alert is heard again (WCAG 4.1.3). While it runs, Try again is marked busy and a second
// press does nothing, so one press is one save of each missed look.
// LoadedPage keeps the picks and their lines across bot switches. Only leaving it drops the saver.
import {toBox} from '../components/toFind.ts'
import {colourName} from '../components/overlays/data.ts'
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

export function lookWords(note: LookNote): string {
  const again = note.tries > 1
  const name = note.only ? `The ${note.only} of ${lookName(note.wanted)}` : lookName(note.wanted)
  if (note.back) {
    const was = again ? `was still not saved after ${note.tries} tries` : 'was not saved'
    const reload = same(note.wanted, note.back) ? '' : `, so a reload will show ${lookName(note.back)}`
    return `${name} ${was}${reload}: ${note.why}`
  }
  const may = again ? `may still not be saved after ${note.tries} tries` : 'may not have been saved'
  return `${name} ${may}; reload to see what was kept: ${note.why}`
}

/** The editor and conversation each ask for their own bot. */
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

/** Follow only this bot's retiring button, staying in the editor or the conversation that had it. */
export function focusAfterSaved(doc: Pick<Document, 'activeElement' | 'querySelector'>, id: string, box: HTMLElement | null): void {
  const button = doc.activeElement as HTMLElement | null
  if (button?.dataset.bot !== id) return
  if (button.matches('.chat-error .look-again')) return toBox(doc.querySelector<HTMLElement>('.load-empty-check') ?? box)
  if (!button.matches('.avatar-failed .look-again')) return
  for (const sel of FOCUS_AFTER_SAVED) {
    const el = doc.querySelector<HTMLElement>(sel)
    if (el) return void el.focus()
  }
}

// One look of one bot that may not be kept: the value picked, why its last save failed, whether the
// step that failed was refused whole before anything was written, and how many saves it has had.
type Missed = {value: string; why: string; sure: boolean; tries: number}

/** `put` holds a pick until a read begun after its own save. Only a successful retry retires a focused button. */
export function lookSaver(save: (id: string, field: LookField, value: string) => Promise<LookChange>, put: (id: string, looks: Look, savedAt: number | null) => void, show: (note: LookNote | null, id: string) => void, saved: (id: string) => void = () => {}) {
  let live = true
  const turns = new Map<string, number>()
  const fields = ['shape', 'colour'] as const
  const answered = new Map<string, {turn: number; kept: boolean; unknown: boolean}>()
  // Per bot: the look shown, the look Barkpark answered as kept (from the page's read until a save
  // answers), and the looks a failure left unknown (it may have come after the write).
  const shown = new Map<string, Look>()
  const kept = new Map<string, Look>()
  // Per bot: its missed looks, the line they make and whether its Try again runs.
  const missed = new Map<string, Map<LookField, Missed>>()
  const lines = new Map<string, LookNote>()
  const trying = new Set<string>()
  const line = (id: string): LookNote | null => {
    const all = [...(missed.get(id) ?? new Map<LookField, Missed>())]
    if (!all.length) return null
    // Sure only when every missed look's step was refused whole and nothing left a look unknown.
    const sure = !trying.has(id) && all.every(([, m]) => m.sure) && fields.every((field) => {
      const key = `${id} ${field}`, last = answered.get(key)
      return last?.turn === turns.get(key) && !last?.unknown
    })
    const why = [...all].reverse().find(([, m]) => !surelyNotSaved(m.why))?.[1].why ?? all.at(-1)![1].why
    const tries = Math.min(...all.map(([, m]) => m.tries))
    // One look missed while the other was saved by this page: the line says which one it means.
    const field = all[0][0]
    const other: LookField = field === 'shape' ? 'colour' : 'shape'
    const only = all.length === 1 && turns.has(`${id} ${other}`) ? field : undefined
    return {id, changes: all.map(([f, m]) => ({field: f, value: m.value})), wanted: {...shown.get(id)}, back: sure ? {...kept.get(id)} : null, why, tries, trying: trying.has(id), ...(only ? {only} : {})}
  }
  // Shows bot `id`'s line as its missed looks now make it. Answers whether it had one and now has none.
  const refresh = (id: string): boolean => {
    const had = lines.has(id)
    const next = line(id)
    if (had && next && JSON.stringify(lines.get(id)) === JSON.stringify(next)) return false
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
      return n
    })
    const before = changes.map(({field}) => missed.get(id)?.get(field)?.tries ?? 0)
    const looks: Look = Object.fromEntries(changes.map(({field, value}) => [field, value]))
    shown.set(id, {...shown.get(id), ...looks})
    put(id, looks, null)
    refresh(id)
    // Record each answer before waiting for its sibling. inOrder can give several waiting picks
    // the same answer. Only what actually landed is a baseline, and only its own turn gets a clock.
    let pending = changes.length
    const whys = await Promise.all(changes.map(async ({field, value}, i) => {
      const key = `${id} ${field}`, turn = marks[i]
      let wrote: LookChange | undefined, why: string | null = null
      try {
        wrote = await save(id, field, value)
        if (wrote?.field !== field || typeof wrote.value !== 'string' || (turns.get(key) === turn && wrote.value !== value)) why = NO_WHY
      } catch (e) { why = e instanceof Error && e.message ? e.message : NO_WHY }
      if (--pending && live && !again && why !== null) queueMicrotask(() => {
        if (!live || !pending || turns.get(key) !== turn) return
        missed.set(id, (missed.get(id) ?? new Map<LookField, Missed>()).set(field, {value, why, sure: false, tries: 1}))
        refresh(id)
      })
      const last = answered.get(key)
      if (!live || (last && last.turn > turn)) return why
      answered.set(key, {turn, kept: why === null, unknown: why !== null && (!surelyNotSaved(why) || !!last?.unknown)})
      if (wrote && why === null) {
        kept.set(id, {...kept.get(id), [field]: wrote.value})
        if (turns.get(key) === turn) {
          put(id, {[field]: wrote.value}, performance.now())
          if (again && missed.get(id)?.delete(field) && refresh(id)) saved(id)
        }
      }
      return why
    }))
    if (!live) return false
    if (again) trying.delete(id)
    // Sure only when nothing of the step was written: a Reset with one look kept is not.
    const sure = whys.every((why) => why !== null && surelyNotSaved(why))
    const own = missed.get(id) ?? new Map<LookField, Missed>()
    missed.set(id, own)
    whys.forEach((why, i) => {
      const {field, value} = changes[i]
      // Only the newest save of a look speaks for it: a look picked since has its own.
      if (turns.get(`${id} ${field}`) !== marks[i]) return
      if (!again) own.delete(field) // Restore step order even when the second field failed first.
      if (why !== null) own.set(field, {value, why, sure, tries: before[i] + 1})
    })
    refresh(id)
    return whys.every((why) => why === null)
  }
  return {
    /** The face in the merged list. Only settled fields can follow a read, including a cleared field. */
    read(id: string, face: Look): void {
      const current = shown.get(id)
      if (!live || !current) return
      for (const field of fields) {
        const key = `${id} ${field}`, last = answered.get(key)
        if (turns.has(key) && (!last?.kept || last.turn !== turns.get(key))) continue
        if (current[field] === face[field]) continue
        current[field] = kept.get(id)![field] = face[field]
        refresh(id)
      }
    },
    /** A step of the editor on bot `id`: `page` is that bot's look as the page read it (used until a
     *  save of it answers), `changes` the looks the step sets. Shown and saved; the line forgets a
     *  missed look the step sets anew (its Try again would save the older look over the newer one)
     *  and keeps the other. */
    pick(id: string, page: Look, changes: LookChange[]): Promise<boolean> {
      if (!live || !changes.length) return Promise.resolve(!changes.length)
      if (!kept.has(id)) kept.set(id, {shape: page.shape, colour: page.colour})
      if (!shown.has(id)) shown.set(id, {...kept.get(id)})
      for (const {field} of changes) missed.get(id)?.delete(field)
      return run(id, changes, false)
    },
    /** Try again on bot `id`'s line: every look it names, saved once more. The line goes only when
     *  all are kept. Nothing while no line shows or a try runs. */
    again(id: string): Promise<boolean> {
      const own = missed.get(id)
      if (!live || !own?.size || trying.has(id)) return Promise.resolve(false)
      trying.add(id)
      return run(id, [...own].map(([field, m]) => ({field, value: m.value})), true)
    },
    /** The page is gone (or back under StrictMode's second run). */
    drop(): void {
      live = false
    },
    revive(): void {
      live = true
    },
  }
}
