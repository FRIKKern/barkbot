// A bot's one-line description: the one rule for what may be kept, asked by the server before anything is written
// (server/bots.ts) and by the field on the bot's page, so the two cannot drift apart. Only the owner sees the line;
// it is never sent to the bot.
// No imports but blankName, so Node runs it as it is (scripts/bot-line.test.mjs).
import {blankName} from './blankName'

/** The most a line holds, in characters as a person counts them: an emoji, a flag or a letter with its accent is one. */
export const LINE_MAX = 160
// One such character can be long (a family emoji is 11 units, a letter can carry marks without end), so the units are
// bounded too, and before anything is counted.
const UNITS_MAX = LINE_MAX * 16
// Line breaks and control characters, the marks that turn text around for what comes after it, and half an emoji.
const NOT_IN_A_LINE = /[\p{Cc}\p{Zl}\p{Zp}\p{Cs}\u202A-\u202E\u2066-\u2069]/u
const graphemes = new Intl.Segmenter(undefined, {granularity: 'grapheme'})

/** How many characters a person counts in `text`. */
export const countOf = (text: string): number => [...graphemes.segment(text)].length

/** The line as it is kept: trimmed, '' for none (nothing to see is none). Null when it is no such line. Never cut. */
export function lineOf(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const line = value.trim()
  if (line.length > UNITS_MAX || NOT_IN_A_LINE.test(line)) return null
  if (blankName(line)) return ''
  return countOf(line) <= LINE_MAX ? line : null
}
