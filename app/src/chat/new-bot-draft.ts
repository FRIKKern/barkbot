// Create new Bot's half-made bot: the name and looks typed or picked before Cancel, Close or Escape, and
// any words that go with it (`first`: a Bot template's opening words, or a First message kept from when the
// dialog had a box for one). The dialog does not show the words; after Create they lie unsent in the new
// bot's Prompt. The page keeps its own (so the next open carries on), and the live dialog also keeps it in
// this browser (localStorage barkbot.draft.:new-bot), so a reload or a restart finds it again. The key sits
// beside Prompt's unsent words (drafts.ts, barkbot.draft.<bot id>); a bot id never starts with a colon.
// - The page's own draft wins over the kept one, so a tab left open never loses what it holds to a
//   draft typed later in another tab. A Create that lands forgets the kept one only if it is the bot
//   just made, so another tab's newer draft stays.
// - While a Create's outcome is unknown (in flight, or no answer: the bot may be made), only its words are
//   kept in the browser: nothing shows them, so a reload would lose them unseen. A reload then opens with
//   no name, as before, and never offers to make that bot a second time; a Create that answers "not made"
//   keeps it all again.
// - Blocked storage keeps it for the page's life only, as before. A gate scene (no Create) reads and
//   writes the page's own draft only, so a capture never shows words typed on the live page.
// - A kept shape or colour the dialog does not offer (kept by another build, or edited by hand) is
//   read as BLANK's. Before, the dialog opened on it with no swatch picked and no preview, and Create
//   was refused for it ('that shape is not one of the shapes'); the name and the words stay.
import {colours, shapeRows} from '../components/overlays/data'
import {putIn} from './sent-notes'

export type NewBotDraft = {name: string; shape: string; colour: string; first: string}

export const NEW_BOT_KEY = 'barkbot.draft.:new-bot'
export const BLANK: NewBotDraft = Object.freeze({name: '', shape: 'hex', colour: 'Blue', first: ''})

let mine: NewBotDraft = BLANK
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

// The kept draft becomes `by` only while it is `d`: a newer one from another tab stays.
function replace(d: NewBotDraft, by: NewBotDraft) {
  const kept = stored()
  if (kept && same(kept, d)) store(by)
}
const wordsOf = (d: NewBotDraft): NewBotDraft => ({...BLANK, first: d.first})
/** What a reload finds after a Create whose outcome it cannot know: words, and no name or looks. */
export const wordsOnly = (d: NewBotDraft) => !!d.first.trim() && same(d, wordsOf(d))

/** The half-made bot a dialog opens on: the page's own, else (live) the one kept in this browser, else BLANK. */
export function openDraft(live: boolean): NewBotDraft {
  if (mine !== BLANK || !live) return mine
  const kept = stored()
  if (kept) mine = kept
  return mine
}

/** A change to the half-made bot. `live` keeps it in the browser too, unless a Create is `unsure`. */
export function keepDraft(change: Partial<NewBotDraft>, {live, unsure = false}: {live: boolean; unsure?: boolean}) {
  mine = {...mine, ...change}
  if (live && !unsure) store(mine)
}

/** Replaces the half-made bot (a Bot template's pick); the dialog it opens keeps it. */
export function setDraft(d: NewBotDraft) {
  mine = d
}

/** A Create is sent (or got no answer), so the bot may be made: the browser keeps its words, and no name a reload could make again. */
export function doubtDraft() {
  replace(mine, wordsOf(mine))
}

/** The bot was made: the half-made bot goes, here and (if it is this one) in the browser. */
export function madeDraft() {
  replace(mine, BLANK)
  replace(wordsOf(mine), BLANK)
  mine = BLANK
}
