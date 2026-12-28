// A Voice chat pick Barkpark did not keep. Before, the line said only that a reload would not keep
// it, with no next step but picking it all again. Now the line says what a reload shows when that is
// sure, and offers Try again, which saves the same pick once more, no picking again.
// WCAG 3.3.1 and 3.3.3: the error names what was not kept and how to put it right. The oracle has no
// such line (its picks are local), so this is ours, not a parity copy.
//
// The card is not put back. The card, the Voice dialog and the slider keep the pick the person made:
// a card put back cannot be trusted to show what Barkpark holds. A save that timed out may have
// landed, and saveVoice writes voice, speed and language one PATCH after another (chat/voice.ts), so
// a later field that fails leaves the first ones written.
//
// Sure or not: the page gets only the error's words from saveVoice (a server function passes no
// status), so the words decide, as #1013's renames do (chat/rename-again.ts). Only a refusal made
// before anything is written is sure: the validator's (NOT_A_BOT, NOT_OFFERED), or Barkpark refusing
// the bot's first field (REFUSED, which saveVoice puts before Barkpark's words). That line says the
// pick was not saved and, when it is known, which card a reload shows. Any other failure (no answer
// within 10 s, a network failure, a later field refused) may have written some or all of the pick,
// so its line says the pick may not have been saved. So does a sure refusal after such a failure of
// the same bot, until a save of it answers kept: the earlier try may have landed.
//
// Picks are numbered: only the newest one's answer sets or clears the line, so an older answer
// landing late never speaks for the pick now shown. A newer pick takes an older pick's line away at
// once: its Try again would save the older card over the newer. A Try again that fails again says so
// in other words ("still … after 2 tries"), so the line's alert is heard again (WCAG 4.1.3). While it
// runs Try again is marked busy and a second press does nothing.
//
// Each bot has a saver of its own (`voiceSavers`), held above the part of the page that is made anew for
// each bot (Home), as the picks are: an answer that comes when another bot is open still has its line,
// said there with the bot's name, and the line stands with its Try again when its own bot is opened
// again. Before, both went with the bot's page while the pick went on being shown. What Barkpark is
// known to hold, per bot, lives in `kept`: one bot's saves go in order (chat/in-order.ts), so each
// answer tells what it holds now.
//
// A reload's card is named only for a bot known to hold a record of its own: one of its saves was
// kept on this page, or the page read all three fields from its own record (loadVoice's `own`). A
// bot with no record, or with part of one, reads the account default (chat/voice.ts), and every
// kept pick on another bot moves that default, so the card it showed before is no promise of what
// a reload shows. Its line still says for sure that the pick was not saved, and names no card.
import {toBox} from '../components/toFind.ts'
import type {Voice} from './voice'

/** `sure`: nothing of `wanted` was written. `back`: the card a reload shows, when that is sure too. */
export type VoiceNote = {id: string; wanted: Voice; sure: boolean; back: Voice | null; why: string; tries: number; trying: boolean}

/** saveVoice's refusals, made before anything is written. */
export const NOT_A_BOT = 'which bot is not said'
export const NOT_OFFERED = 'that is not a voice, speed or language the card offers'
/** saveVoice puts this before Barkpark's words when Barkpark refused the bot's first field. */
export const REFUSED = 'Barkpark refused it before anything was written'

const NO_WHY = 'Barkpark gave no reason'

/** saveVoice's write of one card (chat/voice.ts): one field after another, as `patch` writes it.
 *  Barkpark's own refusal of the first field (`refused`) comes as REFUSED (<its words>): nothing was
 *  written. Any other failure keeps its words: it may have come after a write landed. */
export async function keepFields<F>(fields: readonly F[], patch: (f: F) => Promise<unknown>, refused: (e: unknown) => boolean): Promise<void> {
  for (const [i, f] of fields.entries()) {
    try {
      await patch(f)
    } catch (e) {
      if (i === 0 && refused(e)) throw new Error(`${REFUSED} (${(e as Error).message || NO_WHY})`)
      throw e
    }
  }
}

/** True when the failure says for sure that nothing was written: a refusal made before the write. */
/** Barkpark's own answers that may come after the write landed (a timeout, a gateway or an overloaded
 *  runtime answering for it): the same set chat/api.ts `lost` treats as maybe written. A first field
 *  refused with one of these is not «refused before anything was written». */
export const MAYBE_WRITTEN = [408, 502, 503, 504] as const
export const refusedBeforeWrite = (status: number): boolean => !(MAYBE_WRITTEN as readonly number[]).includes(status)

export const surelyNotSaved = (why: string): boolean => why === NOT_A_BOT || why === NOT_OFFERED || why.startsWith(`${REFUSED} (`)

/** A card as its row reads it, with its language: "Eve 1.5x, Auto-detect". */
export const cardWords = (v: Voice) => `${v.voice} ${v.speed.toFixed(1)}x, ${v.language}`

const same = (a: Voice, b: Voice) => a.voice === b.voice && a.speed === b.speed && a.language === b.language

/** `of`: the bot's name, when the line is said in another bot's conversation. */
export function voiceWords(note: VoiceNote, of?: string): string {
  const again = note.tries > 1
  const pick = `“${cardWords(note.wanted)}”${of ? ` for ${of}` : ''}`
  if (note.sure) {
    const was = again ? `was still not saved after ${note.tries} tries` : 'was not saved'
    const reload = note.back && !same(note.back, note.wanted) ? `, so a reload will show ${cardWords(note.back)}` : ''
    return `${pick} ${was}${reload}: ${note.why}`
  }
  const may = again ? `may still not be saved after ${note.tries} tries` : 'may not have been saved'
  return `${pick} ${may}, so a reload may show other values: ${note.why}`
}

/** When a saved Try again takes its line away, button and all, the focus goes to Prompt (as Send
 *  again's does; to Find while that is open), but only while the button still has it: focus the person moved elsewhere stays.
 *  `id`: only while it is that bot's button, as another bot's line can stand there. */
export function focusAfterVoiceSaved(doc: Pick<Document, 'activeElement' | 'querySelector'>, id: string): void {
  if (!doc.activeElement?.matches('.chat-error .voice-again') || (doc.activeElement as HTMLElement).dataset.bot !== id) return
  toBox(doc.querySelector<HTMLElement>('.convo > .composer-wrap .prompt'))
}

/** What Barkpark is known to hold, per bot, for the page's life: a card of the bot's own record;
 *  null when that is not known (the page could not read it, or the card read the account default,
 *  which another bot's pick moves); UNSURE after a save that may have written part of a pick (until
 *  one is kept). A bot with no entry has had no pick on this page. */
export const UNSURE = 'unsure'
export type Kept = Map<string, Voice | null | typeof UNSURE>
const PAGE_KEPT: Kept = new Map()

type Save = (id: string, card: Voice) => Promise<unknown>
type Put = (id: string, card: Voice) => void

/** A saver for each bot, asked for by its id: another bot's pick neither silences one bot's answer nor
 *  takes its line. `show` hears whose line it is; the rest as voiceSaver's. */
export function voiceSavers(save: Save, put: Put, show: (id: string, note: VoiceNote | null) => void, kept: Kept = PAGE_KEPT) {
  const all = new Map<string, ReturnType<typeof voiceSaver>>()
  return (id: string): ReturnType<typeof voiceSaver> => {
    const has = all.get(id)
    if (has) return has
    const made = voiceSaver(save, put, (note) => show(id, note), kept)
    all.set(id, made)
    return made
  }
}

/** `save` answers whether a card was kept (it rejects with why when not). `put` shows bot `id`'s card:
 *  only at a pick, never from an answer, so no answer changes the card. `show` sets the line (null:
 *  none). `kept` is the page-wide store (a test passes its own). */
export function voiceSaver(save: Save, put: Put, show: (note: VoiceNote | null) => void, kept: Kept = PAGE_KEPT) {
  let turn = 0
  let note: VoiceNote | null = null
  const set = (next: VoiceNote | null) => {
    note = next
    show(next)
  }
  // Answers whether the card was kept. Every answer tells what Barkpark holds (saves go in order);
  // only the newest pick's sets or clears the line.
  const run = async (id: string, wanted: Voice, tries: number): Promise<boolean> => {
    const mine = ++turn
    try {
      await save(id, wanted)
      kept.set(id, wanted)
      if (mine === turn) set(null)
      return true
    } catch (e) {
      const why = e instanceof Error && e.message ? e.message : NO_WHY
      const was = kept.get(id)
      const sure = surelyNotSaved(why) && was !== UNSURE
      if (!surelyNotSaved(why)) kept.set(id, UNSURE)
      if (mine === turn) set({id, wanted, sure, back: sure && was ? (was as Voice) : null, why, tries, trying: false})
      return false
    }
  }
  return {
    /** A pick on bot `id`'s card, `card` as it now reads, `before` as it read before the pick (null:
     *  not read): shown, saved, and an older line goes. `before` counts as what Barkpark holds only
     *  for the bot's first pick on this page, and only when it is all the bot's own record (`own`,
     *  from loadVoice): one that read the account default may already have moved. After that the
     *  answers tell. */
    pick(id: string, card: Voice, before: (Voice & {own?: boolean}) | null): Promise<boolean> {
      if (!kept.has(id)) kept.set(id, before?.own ? {voice: before.voice, speed: before.speed, language: before.language} : null)
      put(id, card)
      if (note) set(null)
      return run(id, card, 1)
    },
    /** Try again: the line's own pick, saved once more (the card still shows it: a newer pick would
     *  have taken the line away). Nothing while no line shows or a try runs. */
    again(): Promise<boolean> {
      if (!note || note.trying) return Promise.resolve(false)
      const {id, wanted, tries} = note
      set({...note, trying: true})
      return run(id, wanted, tries + 1)
    },
  }
}
