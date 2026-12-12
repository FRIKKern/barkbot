// A Voice chat pick Barkpark did not keep. Before, the card went on showing the pick, Play and
// voice chat went on using it, and the line said only that a reload would not keep it: the screen
// and a reload disagreed, and there was no next step but picking it all again. Now the card goes
// back to the last card that was kept (what a reload shows), and the line names both cards and
// offers Try again, which puts the pick back and saves it once more. The avatar editor's looks
// already go back so (Shell's pickLook); this is the same for the Voice chat card.
// WCAG 3.3.1 and 3.3.3: the error names what was not kept and how to put it right. The oracle has no
// such line (its picks are local), so this is ours, not a parity copy.
//
// Picks are numbered: only the newest one's answer puts a card back or sets or clears the line, so
// an older answer landing late never undoes a newer pick. One bot's saves go in order
// (chat/in-order.ts), so the card a save answered for last is the card Barkpark holds. A newer pick
// takes an older pick's line away at once: its Try again would save the older card over the newer.
// A Try again that fails again says so in other words ("still … after 2 tries"), so the line's alert
// is heard again (WCAG 4.1.3). While it runs Try again is marked busy and a second press does nothing.
import type {Voice} from './voice'

export type VoiceNote = {id: string; wanted: Voice; back: Voice; why: string; tries: number; trying: boolean}

const NO_WHY = 'Barkpark gave no reason'

/** A card as its row reads it, with its language: "Eve 1.5x, Auto-detect". */
export const cardWords = (v: Voice) => `${v.voice} ${v.speed.toFixed(1)}x, ${v.language}`

const same = (a: Voice, b: Voice) => a.voice === b.voice && a.speed === b.speed && a.language === b.language

export function voiceWords(note: VoiceNote): string {
  const still = note.tries > 1 ? ` still not saved after ${note.tries} tries` : ' not saved'
  const back = same(note.wanted, note.back) ? '' : `, so the card is back to ${cardWords(note.back)}`
  return `“${cardWords(note.wanted)}” was${still}${back}: ${note.why}`
}

/** `kept`: the card as the page read it. `save` answers whether a card was kept (it rejects when
 *  not), `put` shows a card for bot `id`, `show` the line (null: none). */
export function voiceSaver(kept: Voice, save: (id: string, card: Voice) => Promise<unknown>, put: (id: string, card: Voice) => void, show: (note: VoiceNote | null) => void) {
  let turn = 0
  let saved = kept
  let note: VoiceNote | null = null
  const set = (next: VoiceNote | null) => {
    note = next
    show(next)
  }
  // Answers whether the card was kept.
  const run = async (id: string, wanted: Voice, tries: number): Promise<boolean> => {
    const mine = ++turn
    put(id, wanted)
    try {
      await save(id, wanted)
      saved = wanted
      if (mine === turn) set(null)
      return true
    } catch (e) {
      if (mine !== turn) return false
      const why = e instanceof Error && e.message ? e.message : NO_WHY
      put(id, saved)
      set({id, wanted, back: saved, why, tries, trying: false})
      return false
    }
  }
  return {
    /** A pick on bot `id`'s card, `card` as it now reads: shown, saved, and an older line goes. */
    pick(id: string, card: Voice): Promise<boolean> {
      if (note) set(null)
      return run(id, card, 1)
    },
    /** Try again: the line's own pick, shown and saved once more. Nothing while no line shows or a try runs. */
    again(): Promise<boolean> {
      if (!note || note.trying) return Promise.resolve(false)
      const {id, wanted, tries} = note
      set({...note, trying: true})
      return run(id, wanted, tries + 1)
    },
  }
}
