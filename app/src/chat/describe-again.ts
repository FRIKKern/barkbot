// What the page says when a bot's one-line description was not saved. The words stay in the field either way, and Try
// again saves them once more (rename-again.ts renamer, as a name's). The oracle has no such line, so this is ours.
// The page gets only the error's words from describeBot, so the words decide what is sure: a refusal made before
// anything is written is; any other failure may have come after the write.
import {countOf, LINE_MAX, lineOf} from '../components/oneLine'

/** describeBot's refusals, before anything is written. */
export const LINE_REFUSED = `A description is one line of at most ${LINE_MAX} characters`
export const LINE_NOT_KEPT = 'This bot is not saved yet, so its description is not kept'
/** The record was removed meanwhile, in another window or on another machine: there is nothing left to save it on. */
export const LINE_GONE = 'This bot was removed while its description was saved, so it is not kept'

export type LineNote = {name: string; why: string; tries: number; trying: boolean}

/** Why these words cannot be kept, or null when they can. Said before anything is sent. */
export function lineRefused(text: string): string | null {
  if (lineOf(text) !== null) return null
  const n = countOf(text.trim())
  return n > LINE_MAX ? `it has ${n} characters, and the most is ${LINE_MAX}` : 'it holds characters that do not belong in one line'
}

/** Whether these words would be lost if the page went now. Not once the bot is gone: no try can save them. */
export const holds = (note: LineNote): boolean => note.why !== LINE_GONE

/** `of`: the bot's name, when the line is said in another bot's conversation. */
export function lineWords(note: LineNote, of?: string): string {
  if (!holds(note)) return of ? note.why.replace('This bot', () => of) : note.why
  const its = `The description${of ? ` of ${of}` : ''}`
  const again = note.tries > 1 ? ` after ${note.tries} tries` : ''
  // No try was made: nothing was sent.
  if (!note.tries) return `${its} is not saved: ${note.why}`
  if (note.why === LINE_REFUSED || note.why === LINE_NOT_KEPT) return `${its} was ${again ? 'still ' : ''}not saved${again}, so a reload will show the old one: ${note.why}`
  return `${its} may ${again ? 'still ' : ''}not ${again ? 'be' : 'have been'} saved${again}, so a reload may show the old one: ${note.why}`
}
