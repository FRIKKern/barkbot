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
// Each look of each bot is numbered: only the newest pick of that look speaks for it, so an older
// answer landing late never sets a line for a look picked since. A pick takes an older pick's line
// away at once: its Try again would save the older look over the newer. The saves of one look go in
// order (Shell: chat/in-order.ts), so the look a save answered for last is the look Barkpark holds.
// A Try again that fails again says so in other words ("still … after 2 tries"), so the line's alert
// is heard again (WCAG 4.1.3). While it runs, Try again is marked busy and a second press does
// nothing, so one press is one save.
// Shell is made anew for each bot (Home key={botId}): `drop` ends a saver whose Shell is gone, so
// its answers write nothing and move no focus. Its saves still go in order with the new Shell's.
import type {LookField} from './looks'

export type Look = {shape?: string; colour?: string}
export type LookChange = {field: LookField; value: string}
/** `wanted`: the look shown. `back`: the look a reload shows, when the line can be sure of it. */
export type LookNote = {id: string; changes: LookChange[]; wanted: Look; back: Look | null; why: string; tries: number; trying: boolean}

/** saveLook's refusal for a bot that is not the caller's own, or not saved yet: its look is not written. */
export const LOOK_NOT_KEPT = 'This bot is not saved yet, so its look is not kept'
/** saveLook's validator, before anything is written. */
export const NO_BOT = 'which bot is not said'
export const SHAPE_REFUSED = 'that shape is not one of the shapes'
export const COLOUR_REFUSED = 'that colour is not one of the colours'
export const NOT_A_LOOK = 'a look is a shape or a colour'

const NO_WHY = 'Barkpark gave no reason'
const SURE = new Set([LOOK_NOT_KEPT, NO_BOT, SHAPE_REFUSED, COLOUR_REFUSED, NOT_A_LOOK])

/** True when the failure says for sure that nothing was written: a refusal made before the write. */
export const surelyNotSaved = (why: string): boolean => SURE.has(why)

/** A look as the line names it: “Red star”, or the plain face for a bot with no look. */
export const lookName = (l: Look): string => {
  const words = [l.colour, l.shape].filter(Boolean).join(' ')
  return words ? `“${words}”` : 'the plain face'
}

const same = (a: Look, b: Look) => a.shape === b.shape && a.colour === b.colour

export function lookWords(note: LookNote): string {
  const again = note.tries > 1
  if (note.back) {
    const was = again ? `was still not saved after ${note.tries} tries` : 'was not saved'
    const reload = same(note.wanted, note.back) ? '' : `, so a reload will show ${lookName(note.back)}`
    return `${lookName(note.wanted)} ${was}${reload}: ${note.why}`
  }
  const may = again ? `may still not be saved after ${note.tries} tries` : 'may not have been saved'
  return `${lookName(note.wanted)} ${may}; reload to see what was kept: ${note.why}`
}

/** When a saved Try again takes its line away, button and all, the focus goes to the editor's
 *  pressed shape (where opening the editor puts it), but only while the button still has it: focus
 *  the person moved elsewhere stays. WCAG 2.4.3: not Prompt, as Send again's does, because this line
 *  sits in the avatar editor, which stays open; Prompt would leave the person behind it. */
export function focusAfterSaved(doc: Pick<Document, 'activeElement' | 'querySelector'>): void {
  if (doc.activeElement?.matches('.avatar-failed .look-again')) doc.querySelector<HTMLElement>('.avatar-editor .shape-btn[aria-pressed=true]')?.focus()
}

/** `save` answers whether one look of bot `id` was kept (it rejects when not), `put` shows looks on
 *  bot `id`, `show` the line (null: none), `saved` runs when a Try again took its line away. */
export function lookSaver(save: (id: string, field: LookField, value: string) => Promise<unknown>, put: (id: string, looks: Look) => void, show: (note: LookNote | null) => void, saved: () => void = () => {}) {
  let live = true
  const turns = new Map<string, number>()
  // Per bot: the look shown, the look Barkpark answered as kept (from the page's read until a save
  // answers), and the looks a failure left unknown (it may have come after the write).
  const shown = new Map<string, Look>()
  const kept = new Map<string, Look>()
  const unknown = new Set<string>()
  let note: LookNote | null = null
  const set = (next: LookNote | null) => {
    note = next
    show(next)
  }
  // Answers whether every look of the step was kept. `from`: the line whose Try again this is.
  const run = async (id: string, changes: LookChange[], tries: number, from?: LookNote): Promise<boolean> => {
    const marks = changes.map(({field}) => {
      const n = (turns.get(`${id} ${field}`) ?? 0) + 1
      turns.set(`${id} ${field}`, n)
      return n
    })
    const looks: Look = Object.fromEntries(changes.map(({field, value}) => [field, value]))
    shown.set(id, {...shown.get(id), ...looks})
    put(id, looks)
    const answers = await Promise.allSettled(changes.map(({field, value}) => save(id, field, value)))
    const whys = answers.map((a) => (a.status === 'fulfilled' ? null : a.reason instanceof Error && a.reason.message ? a.reason.message : NO_WHY))
    whys.forEach((why, i) => {
      const {field, value} = changes[i]
      if (why === null) {
        kept.set(id, {...kept.get(id), [field]: value})
        unknown.delete(`${id} ${field}`)
      } else if (!surelyNotSaved(why)) unknown.add(`${id} ${field}`)
    })
    if (!live) return false
    const missed = changes.map((change, i) => ({change, why: whys[i]})).filter((m, i) => m.why !== null && turns.get(`${id} ${m.change.field}`) === marks[i])
    if (!missed.length) {
      if (from && note === from) {
        set(null)
        saved()
      }
      return whys.every((why) => why === null)
    }
    // Sure only when nothing of the step was written and nothing before it left a look unknown.
    const sure = whys.every((why) => why !== null && surelyNotSaved(why)) && !unknown.has(`${id} shape`) && !unknown.has(`${id} colour`)
    const why = missed.find((m) => !surelyNotSaved(m.why!))?.why ?? missed[0].why!
    set({id, changes: missed.map((m) => m.change), wanted: {...shown.get(id)}, back: sure ? {...kept.get(id)} : null, why, tries, trying: false})
    return false
  }
  return {
    /** A step of the editor on bot `id`: `page` is that bot's look as the page read it (used until a
     *  save of it answers), `changes` the looks the step sets. Shown, saved, and an older line goes. */
    pick(id: string, page: Look, changes: LookChange[]): Promise<boolean> {
      if (!live || !changes.length) return Promise.resolve(!changes.length)
      if (!kept.has(id)) kept.set(id, {shape: page.shape, colour: page.colour})
      if (!shown.has(id)) shown.set(id, {...kept.get(id)})
      if (note) set(null)
      return run(id, changes, 1)
    },
    /** Try again: the line's own looks, saved once more. Nothing while no line shows or a try runs. */
    again(): Promise<boolean> {
      if (!live || !note || note.trying) return Promise.resolve(false)
      const {id, changes, tries} = note
      const trying = {...note, trying: true}
      set(trying)
      return run(id, changes, tries + 1, trying)
    },
    /** The Shell that shows this saver is gone (or back, under StrictMode's second run). */
    drop(): void {
      live = false
    },
    revive(): void {
      live = true
    },
  }
}
