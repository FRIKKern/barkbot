// Create new Bot's half-made bot: the name and looks typed or picked before Cancel, Close or Escape, and
// any words that go with it (`first`: a Bot template's opening words, or a First message kept from when the
// dialog had a box for one). The dialog does not show the words; after Create they lie unsent in the new
// bot's Prompt. The page keeps its own (so the next open carries on), and the live dialog also keeps it in
// this browser (localStorage barkbot.draft.:new-bot), so a reload or a restart finds it again. The key sits
// beside Prompt's unsent words (drafts.ts, barkbot.draft.<bot id>); a bot id never starts with a colon.
// - The page's own draft wins over the kept one, so a tab left open never loses what it holds to a
//   draft typed later in another tab. A Create that lands forgets the kept one only if it is the bot
//   just made, so another tab's newer draft stays.
// - Create removes the sent name before a reload can offer it again. The sent draft leaves only its words.
//   A different draft with that name keeps its own words and looks. Without words, the looks go too.
// - A template picked over a saved draft leaves it there through changes of looks and refusals. Typing a
//   name or words makes the template the person's own. The browser has room for just one draft.
// - What became of Create (`Sent`) is kept here too, above the dialog, for the page's life: closed while it creates and
//   opened again, the dialog still says Creating…, or why the bot was not made, and Create is not there to be pressed twice.
//   Before, all of that went with the dialog, and the next one offered the same name with Create on.
//   Opened again after "Barkpark did not say", it opens as a reload does (no name), under that same line.
//   A name typed since is another bot's: it stays, and Create is there for it.
// - Blocked storage keeps it for the page's life only, as before. A gate scene (no Create) reads and
//   writes the page's own draft only, so a capture never shows words typed on the live page.
// - A kept shape or colour the dialog does not offer (kept by another build, or edited by hand) is
//   read as BLANK's. Before, the dialog opened on it with no swatch picked and no preview, and Create
//   was refused for it ('that shape is not one of the shapes'); the name and the words stay.
import {colours, shapeRows} from '../components/overlays/data'
import {place} from './account'
import {putIn} from './sent-notes'

export type NewBotDraft = {name: string; shape: string; colour: string; first: string}

export const NEW_BOT_KEY = `barkbot${place}.draft.:new-bot`
export const BLANK: NewBotDraft = Object.freeze({name: '', shape: 'hex', colour: 'Blue', first: ''})

let mine: NewBotDraft = BLANK
// A template is picked without writing it. Remember what it opened over until a write or a change in another tab.
let over: NewBotDraft | null = null
// A pick stays a template through changes of looks. Retyping the same text counts as typing.
let template = false

/** What became of Create. `creating`: sent, no answer yet. `unsure`: Barkpark did not say whether the bot was made.
 *  `retry`: the id of a bot that may be saved, which the next Create finishes. `failed`: the line that says why there is no bot. */
export type Sent = {creating: boolean; unsure: boolean; retry?: string; failed: string | null}
export const UNSENT: Sent = Object.freeze({creating: false, unsure: false, failed: null})

let sent: Sent = UNSENT
/** The half-made bot as it was when Create was pressed. */
let asSent = BLANK
const told = new Set<() => void>()
const tell = (next: Sent) => {
  sent = next
  told.forEach((f) => f())
}
export const sentNow = (): Sent => sent
export function hearSent(f: () => void): () => void {
  told.add(f)
  return () => void told.delete(f)
}

const SHAPES = new Set(shapeRows.flat())
const COLOURS = new Set(colours.map(([c]) => c))

// Nothing worth a reload: no name and no words (looks alone are picked again in a moment).
const empty = (d: NewBotDraft) => !d.name.trim() && !d.first.trim()
const same = (a: NewBotDraft, b: NewBotDraft) => a.name === b.name && a.shape === b.shape && a.colour === b.colour && a.first === b.first

function stored(): NewBotDraft | null {
  try {
    const v: unknown = JSON.parse(window.localStorage.getItem(NEW_BOT_KEY) ?? 'null')
    if (!v || typeof v !== 'object') return null
    const {name, shape, colour, first} = v as Record<string, unknown>
    if (typeof name !== 'string' || typeof shape !== 'string' || typeof colour !== 'string' || typeof first !== 'string') return null
    const d = {name, shape: SHAPES.has(shape) ? shape : BLANK.shape, colour: COLOURS.has(colour) ? colour : BLANK.colour, first}
    return empty(d) ? null : d
  } catch {
    return null
  }
}

function store(d: NewBotDraft) {
  try {
    if (empty(d)) window.localStorage.removeItem(NEW_BOT_KEY)
    else putIn(NEW_BOT_KEY, JSON.stringify(d))
  } catch {
    // Kept for the page's life only.
  }
}

// The kept draft becomes `by` only while it is `d`. Return the draft left untouched, if any.
function replace(d: NewBotDraft, by: NewBotDraft) {
  const kept = stored()
  if (!kept || !same(kept, d)) return kept
  store(by)
  return null
}
const wordsOf = (d: NewBotDraft): NewBotDraft => ({...BLANK, first: d.first})
/** What a reload finds after a Create whose outcome it cannot know: words, and no name or looks. */
export const wordsOnly = (d: NewBotDraft) => !!d.first.trim() && same(d, wordsOf(d))

/** The half-made bot a dialog opens on: the page's own, else (live) the one kept in this browser, else BLANK.
 *  One that may be made already is not offered again: as after a reload only its words are left, and the line that says so stays.
 *  A name typed since the Create was sent is another bot's, and stays.
 *  `carried`: the dialog was open all along, and its page was made anew under it: nothing is taken from it, and Create stays off. */
export function openDraft(live: boolean, carried = false): NewBotDraft {
  if (live && sent.unsure && !carried) {
    template = false
    if (mine.name.trim() === asSent.name.trim()) mine = mine.first.trim() ? wordsOf(mine) : BLANK
    sent = {...UNSENT, failed: sent.failed} // no dialog is there to be told: this one is just opening
  }
  if (mine !== BLANK || !live) return mine
  const kept = stored()
  if (kept) mine = kept
  return mine
}

/** A change to the half-made bot. `live` keeps it in the browser too, unless a Create is `unsure`. */
export function keepDraft(change: Partial<NewBotDraft>, {live, unsure = false}: {live: boolean; unsure?: boolean}) {
  mine = {...mine, ...change}
  if ('name' in change || 'first' in change) template = false
  if (live && !unsure) {
    if (template && over && stored()) return
    over = null
    store(mine)
  }
}

/** Replaces the half-made bot (a Bot template's pick); the dialog it opens keeps it. What became of the one before is not said of it. */
export function setDraft(d: NewBotDraft) {
  over = stored()
  template = true
  mine = d
  tell(UNSENT)
}

/** Remove the sent name. Report whether another draft occupied the slot before its name came off. */
export function doubtDraft() {
  const left = replace(mine, wordsOf(mine))
  if (over && (!left || !same(left, over))) over = null
  // The same name can sit on different words or looks. Keep those if there are words to keep.
  if (left && left.name.trim() === mine.name.trim()) {
    const unnamed = {...left, name: ''}
    store(unnamed)
    if (over) over = empty(unnamed) ? null : unnamed
  }
  return !!left && !same(left, wordsOf(mine))
}

/** The bot was made: the half-made bot goes, here and (if it is this one) in the browser. */
export function madeDraft(otherDraft = false) {
  if (!otherDraft) {
    replace(mine, BLANK)
    replace(wordsOf(mine), BLANK)
  }
  over = null
  template = false
  mine = BLANK
}

/** Create is pressed. What it gives back takes the answer: null, the bot is made; else why it is not, or may be. An answer for a
 *  half-made bot that another has taken the place of meanwhile (setDraft) leaves that one alone. */
export function sendDraft(): (answer: Omit<Sent, 'creating'> | null) => void {
  const its: Sent = {...UNSENT, creating: true, retry: sent.retry}
  // Until Barkpark answers the bot may be made: a reload or a closed tab must not offer to make it again.
  const otherDraft = doubtDraft()
  asSent = mine
  tell(its)
  return (answer) => {
    if (sent !== its) return
    if (!answer) madeDraft(otherDraft)
    // A record may already hold this bot. Finish it as sent, even if another name was typed meanwhile.
    else if (answer.retry) mine = asSent
    // A different draft stripped of its name can look exactly like the sent words alone.
    else if (!answer.unsure) {
      const kept = stored()
      if (!kept || (!otherDraft && same(kept, wordsOf(asSent))) || (over && same(kept, over))) keepDraft({}, {live: true})
      else over = null
    }
    tell(answer ? {...answer, creating: false} : UNSENT)
  }
}
