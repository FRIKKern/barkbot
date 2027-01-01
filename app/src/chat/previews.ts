// Each bot's last message, for its tile's preview card on hover (oracle-hover-bot-tile-2: the
// bot's name over its conversation's last message, on one line). Its body runs on the server only.
import {createServerFn} from '@tanstack/react-start'
import {bp} from '../server/barkpark'
import {requireOwnSessionFn} from '../server/own-session'
import {dropClosingHashes, dropQuoteMarks, emphasis, hideEscapes, linkWords, showEscapes, unwrapMarks} from './link-address'

/** A message's words on one line: runs of white space are one space. */
export const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

/** A table's separator line: only | - : and spaces, with at least one | and one -. A \r\n line end
 *  leaves a \r on the line, so a closing \r is allowed: a Windows-ended table is a table too. */
const TABLE_RULE = /^(?=[^\n]*\|)(?=[^\n]*-)[ \t|:-]+\r?$/

// A fence's opening line: ``` or ~~~ (or more) at its start. A ``` with another backtick after it on
// its line opens none (CommonMark, as the transcript reads it: blocks.ts FENCE), so "```npm test``` runs
// the tests." is words with code in them. Before, the preview took it as a fence: the line was dropped
// (that reply previewed as nothing) and the rest of the reply read as code.
const FENCE_OPEN = /^\s{0,3}(`{3,}(?=[^`\n]*$)|~{3,})/

// Stands in for a fenced code line or literal marks in inline code while plainText removes formatting:
// U+F8F0, the line's place in `code`, U+F8F1. Private use, and outside hideEscapes' U+E000 range, so
// no step reads it as a mark or an escape. A U+F8F0 the message itself holds (an icon font's glyph)
// is stood in the same way and comes back as itself. Before, each U+F8F0 took the next code line:
// "icon \uF8F0 here" previewed "icon undefined here", and one before a fence took that fence's code.
const STAND_IN = /\uF8F0(\d+)\uF8F1/g
const OWN_STAND_IN = /\uF8F0/g
const standIn = (code: string[], line: string) => `\uF8F0${code.push(line) - 1}\uF8F1`

// A quote's > marks at a line's start, every level of them (as link-address.ts dropQuoteMarks reads them).
const QUOTE_MARKS = /^(?:[ \t]*>[ \t]?)+/
const QUOTE_MARK = /^[ \t]*>[ \t]?/

/** `line` without its first `depth` quote marks, or null when it has fewer: it is outside that quote. */
function unquote(line: string, depth: number): string | null {
  for (let n = 0; n < depth; n++) {
    const mark = QUOTE_MARK.exec(line)?.[0]
    if (mark === undefined) return null
    line = line.slice(mark.length)
  }
  return line
}

/** A message's tables as words: each table's separator line dropped and its rows' pipes turned
 *  into spaces (an escaped \| kept as |). A table is a row with a | over a separator line, and
 *  the rows with a | after it; lines inside a code fence are left alone. A fence closes as the
 *  transcript and voice chat close one: only on a line of its own with at least as many of the same
 *  mark (``` or ~~~), so a ``` line inside a ~~~ fence, or a ~~~ line inside a ~~~~ one, is code.
 *  A fence's own opening and closing lines are dropped here (each an empty line), and only they:
 *  before, plainText dropped every line that looked like a fence afterwards, so a ~~~ or ``` line
 *  inside a fence of the other mark, or of a longer run, was lost from the code it belongs to.
 *  Each code line is given back in `code` and stands as one stand-in (STAND_IN) in the text, so no later step
 *  of plainText reads its backticks, # or * as marks: before, a ``` line inside a ~~~ fence lost
 *  two backticks to the inline-code pass and its third paired with a backtick lines further down.
 *  The escaped marks of every line outside a fence are hidden (link-address.ts hideEscapes), so a
 *  \| is no cell's edge and a \* no emphasis; plainText shows them again at its end.
 *  A fence inside a quote is code too, as the transcript reads a quote's lines as a reply of their own
 *  (components/blocks.ts QUOTE) and Library's links leave it out (links.ts unfenced): its code lines lose
 *  the quote's > marks, and it ends with its closing line or with the quote. Before, only a fence at a
 *  line's start was one: "> ```js" previewed its language word ("js const a = 1") and a quoted ~~~ fence
 *  its marks ("~~~sh npm test ~~~"). */
function tableWords(markdown: string) {
  const lines = markdown.split('\n')
  let fence: string | null = null
  let depth = 0 // the open fence's quote level: how many > marks each of its lines starts with
  let inTable = false
  // A <br> in a cell is a line break in the transcript (Transcript.tsx BR): a space here, except inside a `code` span.
  const breaks = (l: string) => l.split(/(`[^`]*`)/).map((s, k) => (k % 2 ? s : s.replace(/<br\s*\/?>/gi, ' '))).join('')
  const cells = (l: string) => breaks(l).replace(/\\\|/g, '\u0000').replace(/\|/g, ' ').replace(/\u0000/g, '|')
  const out: string[] = []
  const code: string[] = []
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]
    const inner = fence && unquote(l, depth)
    // A line outside the quote a fence opened in ends that fence, and is read as any other line.
    if (fence && inner === null) fence = null
    if (fence && inner !== null) {
      const close = /^\s{0,3}(`{3,}|~{3,})\s*$/.exec(inner)?.[1]
      if (close && close[0] === fence[0] && close.length >= fence.length) {
        fence = null
        out.push('')
      } else {
        out.push(standIn(code, inner))
      }
      continue
    }
    const marks = QUOTE_MARKS.exec(l)?.[0] ?? ''
    const open = FENCE_OPEN.exec(l.slice(marks.length))?.[1]
    if (open) { fence = open; depth = marks.split('>').length - 1; inTable = false; out.push(''); continue }
    const words = hideEscapes(l).replace(OWN_STAND_IN, (own) => standIn(code, own))
    if (inTable && words.includes('|')) { out.push(cells(words)); continue }
    inTable = false
    if (words.includes('|') && !TABLE_RULE.test(l) && i + 1 < lines.length && TABLE_RULE.test(lines[i + 1])) {
      out.push(cells(words))
      i++
      inTable = true
      continue
    }
    out.push(words)
  }
  return {text: out.join('\n'), code}
}

// Emphasis, as the transcript reads it (link-address.ts emphasis).
const LINE_MARKS = emphasis(String.raw`[^\n]*`)

/** A markdown message's plain words, line by line, for a preview or a notification: marks dropped,
 *  a link as its words, a code fence's own ``` or ~~~ lines dropped but its code kept as written, a table as its cells'
 *  words, a task list's [ ] and [x] boxes dropped, a quote's > marks dropped at every level, an escaped mark (\*) as the mark alone, a heading
 *  without its closing run of # ("## Setup ##" reads "Setup"). */
export function plainText(markdown: string) {
  const {text, code} = tableWords(markdown)
  const unmarked = linkWords(dropClosingHashes(dropQuoteMarks(text)))
    // Keep emphasis marks in code literal until after unwrapMarks, so `__init__.py` stays __init__.py.
    .replace(/`([^`]*)`/g, (_, span: string) => span.replace(/[*_~]+/g, (marks) => standIn(code, marks)))
    .replace(/^\s*([-*_]\s*){3,}$/gm, '')
    .replace(/^(\s{0,3}(?:[-*+]|\d+[.)])\s+)\[[ xX]\]\s+/gm, '$1')
    .replace(/^\s{0,3}(#{1,6}\s+|[-*+]\s+|\d+[.)]\s+)/gm, '')
  return showEscapes(unwrapMarks(unmarked, LINE_MARKS)
    .replace(/(^|\W)_(?=\S)([^_\n]*?\S)_(?=\W|$)/g, '$1$2'))
    .replace(STAND_IN, (_, at: string) => code[Number(at)])
}

/** A markdown message's plain words on one line. */
export const plainLine = (markdown: string) => oneLine(plainText(markdown))

/** The most characters a hover preview's line carries; the card shows one line, so more is never seen. */
const PREVIEW_MAX = 200

/** Splits a line into what a reader sees as one character each (a flag, a family emoji). */
const graphemes = new Intl.Segmenter(undefined, {granularity: 'grapheme'})

/** A preview's line cut at PREVIEW_MAX characters, at a whole grapheme (never part of an emoji,
 *  a flag or a family), ending in an ellipsis; a line of PREVIEW_MAX or fewer comes back whole. */
export function previewCut(line: string) {
  if (line.length <= PREVIEW_MAX) return line
  let count = 0
  for (const {index} of graphemes.segment(line)) {
    if (count === PREVIEW_MAX) return line.slice(0, index) + '\u2026'
    count++
  }
  return line
}

type Row = {seq?: unknown; role?: unknown; source_markdown?: unknown; inserted_at?: unknown}

/** A preview: the last line, and when its row was written (Barkpark's inserted_at; null when the
 *  row has none that reads as a time). `seq`: that row's number, so the same words said again are
 *  known for a new message. `yours`: it is the person's own message, no reply. */
export type Last = {line: string; at: string | null; seq?: number; yours?: true}

/** Rows before a conversation's newest a repeat preview read asks for again. */
const TAIL = 20
/** Conversations whose newest seq is remembered; past this the oldest is dropped. */
const KEPT = 500
/** Each conversation's newest seq as its last preview read saw it. */
const newest = new Map<string, number>()

/** One read of a conversation's rows after `since`: its last message with words ('' when none) and
 *  when that row was written, and its newest seq (null when it answered no row with a seq). */
async function readAfter(id: string, since: number): Promise<Last & {top: number | null}> {
  const s = await bp<{messages?: Row[]}>(`/v1/chat/sessions/${encodeURIComponent(id)}?since=${since}`)
  const rows = Array.isArray(s?.messages) ? s.messages : []
  let top: number | null = null
  for (const r of rows) if (typeof r?.seq === 'number' && Number.isFinite(r.seq) && (top === null || r.seq > top)) top = r.seq
  for (let i = rows.length - 1; i >= 0; i--) {
    const r = rows[i]
    if ((r.role === 'user' || r.role === 'assistant') && typeof r.source_markdown === 'string' && plainLine(r.source_markdown)) {
      const at = typeof r.inserted_at === 'string' && Number.isFinite(Date.parse(r.inserted_at)) ? r.inserted_at : null
      return {line: plainLine(r.source_markdown), at, ...(typeof r.seq === 'number' ? {seq: r.seq} : {}), ...(r.role === 'user' ? {yours: true as const} : {}), top}
    }
  }
  return {line: '', at: null, top}
}

/** The last message with words in one of BarkBot's own conversations (yours or the bot's), its
 *  plain words on one line, cut at PREVIEW_MAX characters (previewCut), '' when it has none, and
 *  when it was written (`at`, null when unknown). A
 *  repeat read asks only for the rows after its last newest seq minus TAIL; only when none of those has words, or none is remembered, from 0.
 *  A stranger's conversation, or a read that fails or does not answer within READ_MS, throws: the
 *  page then leaves the line empty. */
export const lastMessage = createServerFn({method: 'GET'})
  .validator((d: {id: string}) => ({id: typeof d?.id === 'string' ? d.id : ''}))
  .handler(async ({data}): Promise<Last> => {
    await requireOwnSessionFn(data.id)
    const had = newest.get(data.id)
    const from = had === undefined ? 0 : Math.max(0, had - TAIL)
    let got = await readAfter(data.id, from)
    if (!got.line && from > 0) got = await readAfter(data.id, 0)
    newest.delete(data.id)
    if (got.top !== null) {
      newest.set(data.id, got.top)
      if (newest.size > KEPT) newest.delete(newest.keys().next().value as string)
    }
    const {top: _, ...last} = got
    return {...last, line: previewCut(got.line)}
  })
