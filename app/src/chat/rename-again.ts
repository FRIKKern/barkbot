// A rename Barkpark did not keep. The field, the header and the tile already show the new name, but
// a reload would show the old one, and typing the same name again saves nothing: the Bot name field
// saves only a change (Details.tsx BotName). So the line says what a reload will show and offers
// Try again, which saves that same name once more, no retyping. WCAG 3.3.3: an error says how to put
// it right; the oracle has no such line (its renames are local), so this is ours, not a parity copy.
//
// Renames are numbered: only the newest one's answer sets or clears the line, so an older answer
// landing late never speaks for the name now shown. A newer rename takes an older one's line away at
// once: its Try again would save the older name over the newer one.
// A Try again that fails again says so in other words ("still … after 2 tries"), so the line's alert
// is heard again, not taken for the line already there (WCAG 4.1.3). While it runs, Try again is
// marked busy and a second press does nothing, so one press is one save.
export type RenameNote = {id: string; name: string; why: string; tries: number; trying: boolean}

const NO_WHY = 'Barkpark gave no reason'

export function renameWords(note: RenameNote): string {
  const still = note.tries > 1 ? ` still not saved after ${note.tries} tries` : ' not saved'
  return `“${note.name}” was${still}, so a reload will show the old name: ${note.why}`
}

export function renamer(save: (id: string, name: string) => Promise<unknown>, show: (note: RenameNote | null) => void) {
  let turn = 0
  let note: RenameNote | null = null
  const set = (next: RenameNote | null) => {
    note = next
    show(next)
  }
  // Answers whether the name was kept.
  const run = async (id: string, name: string, tries: number): Promise<boolean> => {
    const mine = ++turn
    try {
      await save(id, name)
      if (mine === turn) set(null)
      return true
    } catch (e) {
      const why = e instanceof Error && e.message ? e.message : NO_WHY
      if (mine === turn) set({id, name, why, tries, trying: false})
      return false
    }
  }
  return {
    /** A new name typed for bot `id`: saved, and an older rename's line goes. */
    rename(id: string, name: string): Promise<boolean> {
      if (note) set(null)
      return run(id, name, 1)
    },
    /** Try again: the line's own name, once more. Nothing while no line shows or a try is running. */
    again(): Promise<boolean> {
      if (!note || note.trying) return Promise.resolve(false)
      const {id, name, tries} = note
      set({...note, trying: true})
      return run(id, name, tries + 1)
    },
  }
}
