// A rename Barkpark did not keep. The field, the header and the tile already show the new name, but
// a reload may show the old one, and typing the same name again saves nothing: the Bot name field
// saves only a change (Details.tsx BotName). So the line says what a reload shows and offers
// Try again, which saves that same name once more, no retyping. WCAG 3.3.3: an error says how to put
// it right; the oracle has no such line (its renames are local), so this is ours, not a parity copy.
//
// Sure or not: the page gets only the error's words from renameBot (a server function passes no
// status), so the words decide. Only a refusal made before anything is written is sure: the name
// refused for its length (NAME_REFUSED), or a bot that is not the caller's own (NOT_KEPT). Those
// lines say the name was not saved and a reload shows the old one. Any other failure (no answer
// within 10 s, a network failure, a Barkpark error) may have come after Barkpark wrote the name,
// so its line says the name may not have been saved.
//
// Renames are numbered: only the newest one's answer sets or clears the line, so an older answer
// landing late never speaks for the name now shown. A newer rename takes an older one's line away at
// once: its Try again would save the older name over the newer one.
// A Try again that fails again says so in other words ("still … after 2 tries"), so the line's alert
// is heard again, not taken for the line already there (WCAG 4.1.3). While it runs, Try again is
// marked busy and a second press does nothing, so one press is one save.
// A name typed while a Try again for that bot is running waits for the Try again to answer before
// it is sent, so the older name's save can never land after the newer one's: the last name typed is
// the last one written.
// Two names typed close together do not wait for each other: a save that hangs would hold the newer
// one back. So the older can land last. When all are answered and an older one's answer came after a
// newer one was sent, the newest is sent once more, alone (`resend`): the last written again.
import {toBox} from '../components/toFind.ts'

export type RenameNote = {id: string; name: string; why: string; tries: number; trying: boolean}

/** renameBot's refusal of a name that is not 1 to 200 characters: checked before anything is written. */
export const NAME_REFUSED = 'A bot name is 1 to 200 characters'
/** renameBot's refusal for a bot that is not the caller's own, or not saved yet: its name is not written. */
export const NOT_KEPT = 'This bot is not saved yet, so its name is not kept'
/** renameBot's refusal when the mark a name came with (`noteTyped`) is not its server's own, or either is not known. A server just started
 *  may know its mark a moment later: then Try again saves the name. A page that did not know its own has to be reloaded. */
export const NOT_SAME = 'BarkBot could not tell whether this page is up to date. If Try again does not help, reload and type the name again.'

const NO_WHY = 'Barkpark gave no reason'

/** True when the failure says for sure that nothing was written: a refusal made before the write. */
export const surelyNotSaved = (why: string): boolean => why === NAME_REFUSED || why === NOT_KEPT || why === NOT_SAME

export function renameWords(note: RenameNote): string {
  const again = note.tries > 1
  if (surelyNotSaved(note.why)) {
    const was = again ? `was still not saved after ${note.tries} tries` : 'was not saved'
    return `“${note.name}” ${was}, so a reload will show the old name: ${note.why}`
  }
  const may = again ? `may still not be saved after ${note.tries} tries` : 'may not have been saved'
  return `“${note.name}” ${may}, so a reload may show the old name: ${note.why}`
}

/** When a saved Try again takes its line away, button and all, the focus goes to Prompt (as Send
 *  again's does; to Find while that is open), but only while the button still has it: focus the person moved elsewhere stays.
 *  `id`: only while it is that bot's button, as another bot's line can stand there. */
export function focusAfterSaved(doc: Pick<Document, 'activeElement' | 'querySelector'>, id?: string): void {
  if (!doc.activeElement?.matches('.chat-error .rename-again')) return
  if (id !== undefined && (doc.activeElement as HTMLElement).dataset.bot !== id) return
  toBox(doc.querySelector<HTMLElement>('.convo > .composer-wrap .prompt'))
}

// Every name typed in the Bot name field (Details.tsx BotName) goes with the mark of the page it was typed on (server/account.ts), at
// first and with every try: renameBot writes it only while its server has the same mark. '' is a page that did not know its mark: never written.
const typed = new Map<string, string>()
const both = (id: string, name: string) => `${id} ${name}`
export function noteTyped(id: string, name: string, account: string | null): void {
  typed.set(both(id, name), account ?? '')
}
export const typedOn = (id: string, name: string): string | undefined => typed.get(both(id, name))
/** The mark the page's bots were read with, if that load brought one (chat/api.ts loadChat). */
export const accountOf = (chat: object): string | undefined => ('account' in chat && typeof chat.account === 'string' && chat.account) || undefined

// A switch checks still() when its save reaches the front of the queue. Names go at once.
type Save = (id: string, name: string, still: () => boolean) => Promise<unknown>

/** A renamer for each bot, asked for by its id. They are held above the part of the page that is made anew for each bot, so an
 *  answer that comes when another bot is open still has its line: `show` hears whose it is. `resend`: as renamer's. */
export function renamers(save: Save, show: (id: string, note: RenameNote | null) => void, resend = false) {
  const all = new Map<string, ReturnType<typeof renamer>>()
  const of = (id: string): ReturnType<typeof renamer> => {
    const has = all.get(id)
    if (has) return has
    const made = renamer(save, (note) => show(id, note), resend)
    all.set(id, made)
    return made
  }
  /** Whether a name would be lost if the page went now (useNamesLeave.ts): on its way, or not saved and told so. `ids`: the bots
   *  in the page's list. A bot that is not there has no place for its line, and leaving would ask for ever with no word of why. */
  const unsaved = (ids: string[]): boolean => [...all].some(([id, r]) => r.busy() || (r.told() && ids.includes(id)))
  return Object.assign(of, {unsaved})
}

/** `resend`: `save` sends at once, in no order, so the newest name is sent once more when an older one may have landed after it.
 *  Not for saves that go in order (in-order.ts), and one bot to each. */
export function renamer(save: Save, show: (note: RenameNote | null) => void, resend = false) {
  let turn = 0
  // The newest name sent, how many have no answer yet, and whether an older one may have landed after it.
  let last = {mine: 0, id: '', name: ''}
  let flying = 0
  let crossed = false
  let note: RenameNote | null = null
  // The Try again in flight, if any: a rename of that bot is sent only once it has answered.
  let trying: {id: string; done: Promise<unknown>} | null = null
  const set = (next: RenameNote | null) => {
    note = next
    show(next)
  }
  // Answers whether the name was kept. `mine` is taken when the name is asked for, before any wait,
  // so a Try again answering while a newer name waits does not speak for the name shown.
  const run = async (mine: number, id: string, name: string, tries: number, after?: Promise<unknown>): Promise<boolean> => {
    if (after) await after.catch(() => {})
    last = {mine, id, name}
    flying++
    try {
      await save(id, name, () => mine === turn)
      if (mine === turn) set(null)
      answered(mine < last.mine)
      return true
    } catch (e) {
      const why = e instanceof Error && e.message ? e.message : NO_WHY
      if (mine === turn) set({id, name, why, tries, trying: false})
      answered(mine < last.mine && !surelyNotSaved(why))
      return false
    }
  }
  // `over`: this was an older name, and it may have been written after the newest one. The newest is sent again only once no
  // other is on its way, and only if it was kept: one that was not has its line, and Try again.
  const answered = (over: boolean) => {
    flying--
    if (over) crossed = true
    if (flying) return
    const again = resend && crossed && last.mine === turn && !note
    crossed = false
    if (again) void run(turn, last.id, last.name, 1)
  }
  return {
    /** A new name typed for bot `id`: saved, and an older rename's line goes. A Try again for that
     *  bot still running is waited for first, so the newer name is the one written last. */
    rename(id: string, name: string): Promise<boolean> {
      if (note) set(null)
      return run(++turn, id, name, 1, trying?.id === id ? trying.done : undefined)
    },
    /** Try again: the line's own name, once more. Nothing while no line shows or a try is running. */
    again(): Promise<boolean> {
      if (!note || note.trying) return Promise.resolve(false)
      const {id, name, tries} = note
      set({...note, trying: true})
      const done = run(++turn, id, name, tries + 1)
      const mine = {id, done}
      trying = mine
      void done.then(() => {
        if (trying === mine) trying = null
      })
      return done
    },
    /** It was changed in another window, which tells of its own save: the line here goes, and an answer still to come says nothing. */
    forget(): void {
      turn++
      if (note) set(null)
    },
    /** A name has been sent and has no answer yet. */
    busy: (): boolean => flying > 0,
    /** The newest name was not saved, and its line stands. */
    told: (): boolean => note !== null,
  }
}
