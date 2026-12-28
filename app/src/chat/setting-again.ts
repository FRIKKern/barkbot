// A Settings switch Barkpark did not keep. Each switch has its own saver (rename-again.ts renamers, with 'on' or 'off' where a
// bot has its name) and its own line, so another switch that is saved takes nothing away, and one that is flipped before the
// answer silences nothing. The line stands under the switch in Settings and, when Settings is closed, in the conversation.
// The page gets only the error's words, and a write with no answer may have landed: the line says no more than that.
import {toBox} from '../components/toFind.ts'
import type {RenameNote} from './rename-again'
import type {Prefs} from './settings'

/** What each is called where it is flipped, in the order the conversation tells of them. */
export const SETTING_NAMES: Record<keyof Prefs, string> = {
  notify: 'Desktop notifications',
  sendWithCmdEnter: 'Send with ⌘↵',
  spellCheck: 'Check spelling while typing',
  autoUpdates: 'Automatic updates',
  suggestedHidden: 'Suggested card',
}

export type SettingNotes = {notes: Record<string, RenameNote>; shown: string | null}

/** A switch's note has come, changed or gone (null). `shown`: the one the conversation tells of. It stays for as long as it has a
 *  note, so the Try again somebody pressed is not taken from under the focus by another switch; then the first in the order above. */
export function settingNoted(had: SettingNotes, field: string, note: RenameNote | null): SettingNotes {
  const {[field]: _, ...rest} = had.notes
  const notes = note ? {...rest, [field]: note} : rest
  const first = Object.keys(SETTING_NAMES).find((f) => notes[f]) ?? null
  const shown = had.shown
  return {notes, shown: shown && notes[shown] ? shown : first}
}

export function settingWords(note: RenameNote): string {
  const may = note.tries > 1 ? `may still not be saved after ${note.tries} tries` : 'may not have been saved'
  return `The “${SETTING_NAMES[note.id as keyof Prefs]}” setting ${may}, so a reload may not keep it: ${note.why}`
}

/** Try again's button goes with its line once the switch is saved: the focus goes to the switch over the line, or, from the
 *  conversation, to Prompt, but only while that switch's button still has it. */
export function focusAfterSetting(doc: Pick<Document, 'activeElement' | 'querySelector'>, field: string): void {
  const button = doc.activeElement as HTMLElement | null
  if (!button?.matches('.setting-again') || button.dataset.field !== field) return
  const line = button.closest('.set-note')
  if (!line) return void toBox(doc.querySelector<HTMLElement>('.convo > .composer-wrap .prompt'))
  // Notifications blocked in the browser meanwhile: its row has no switch, and the page's own tab takes the focus.
  const its = line.previousElementSibling?.querySelector<HTMLElement>('[role=switch]') ?? doc.querySelector<HTMLElement>('.overlay .set-tab[tabindex="0"]')
  its?.focus()
}
