// A markdown link's or picture's words, for the plain words of a reply (hover preview and notification,
// previews.ts plainText; voice chat, speak.ts plainWords). Its (address) reads as the transcript reads one
// (Transcript.tsx MD_LINK): no white space in it, a balanced (...) inside it is part of it, and a
// "title" may follow it after a space. So [words](https://en.wikipedia.org/wiki/Foo_(bar)) leaves no ")"
// behind. An address with an unbalanced ( reads to its first ) as before, but never across white space,
// so [a](https://x.com/a(b) important) keeps " important)". As in the transcript (its MARK), an address is
// never empty and the words stay on one line: [the docs]() and [read\nmore](page) are no links there, so
// here too they keep their brackets and address as written, not their words alone.
//
// Keep the two most recent open brackets on this line, enough for one level inside a label.
// Pictures go first, so [![a cat](cat.png)](page) reads "a cat".
// unwrapMarks, at the end, takes nested emphasis off for both plain words.

const SPACE = /\s/

/** Only after the web check on a Markdown link. A literal slash must start the path
 *  before any backslash, query or fragment. Only two single escapes in the same
 *  balanced pair come off: otherwise the browser gets the address as written. */
export function markdownHref(href: string) {
  if (!href.includes('\\(')) return href
  const prefix = /^https?:\/\/[^/?#\\]+\//i.exec(href)?.[0]
  if (!prefix) return href
  const suffix = href.search(/[?#]/)
  const end = suffix < 0 ? href.length : suffix
  const path = href.slice(prefix.length, end)
  return prefix + path.replace(/(?<!\\)\\\(([^()]*)(?<!\\)\\\)/g, '($1)') + href.slice(end)
}

/** The words of each ![words](address) and then each [words](address) in `text`, in place of the whole mark. */
export function linkWords(text: string) {
  return marks(marks(text, true), false)
}

function marks(text: string, pictures: boolean) {
  let out = ''
  let kept = 0
  // An unbalanced address scanned from before here met white space or the end first, with no ): so does any
  // address that starts before here. Kept so no stretch is scanned once per "[a](" in it.
  let noClose = 0
  let label = -1
  let outer = -1
  for (let end = 0; end < text.length; end++) {
    const c = text[end]
    if (c === '\\' && (text[end + 1] === '\\' || text[end + 1] === '[' || text[end + 1] === ']')) {
      end++
      continue
    }
    if (c === '\n' || c === '\r') label = outer = -1
    if (c === '[') {
      outer = label
      label = end
      continue
    }
    if (c !== ']' || label < 0) continue
    const i = label
    // A bracket pair without an address is part of the outer words. A link
    // takes precedence over any outer attempt, including a malformed one.
    label = text[end + 1] === '(' ? -1 : outer
    outer = -1
    if (text[end + 1] !== '(' || text[end + 2] === ')') continue
    const start = pictures ? i - 1 : i
    if (pictures ? text[start] !== '!' : !text.slice(i + 1, end).trim()) continue
    const open = end + 1
    let after = balanced(text, open)
    if (after === -1 && open + 1 >= noClose) {
      let j = open + 1
      while (j < text.length && text[j] !== ')' && !SPACE.test(text[j])) j++
      if (text[j] === ')') after = j + 1
      else noClose = j
    }
    if (after === -1) continue
    out += text.slice(kept, start) + text.slice(i + 1, end)
    kept = after
    end = after - 1
  }
  return out + text.slice(kept)
}

/** The end (just past its ")") of the address opening at text[open] with balanced (...) and maybe a "title"; -1 if it is not one. */
function balanced(text: string, open: number) {
  let j = open + 1
  while (j < text.length) {
    const c = text[j]
    if (c === ')') return j + 1
    if (c === '(') {
      j++
      while (j < text.length && text[j] !== '(' && text[j] !== ')' && !SPACE.test(text[j])) j++
      if (text[j] !== ')') return -1
      j++
    } else if (SPACE.test(c)) {
      if (j === open + 1) return -1
      while (text[j] === ' ') j++
      if (text[j] !== '"') return -1
      j++
      while (j < text.length && text[j] !== '"' && text[j] !== '\n') j++
      return text[j] === '"' && text[j + 1] === ')' ? j + 2 : -1
    } else j++
  }
  return -1
}

// A backslash before an ASCII punctuation mark shows the mark alone, as the transcript reads it (Transcript.tsx
// MARK, Inline): \*not italic\* is "*not italic*", \_\_init\_\_ is "__init__", \\ is one \. Before, the plain
// words took the escaped stars as emphasis, dropped them and kept the backslashes: "\not italic\".
// hideEscapes puts each escaped mark as a private-use character (U+E000 plus the mark's code), which no
// later step reads as a mark; showEscapes, last, turns it back into the mark without its backslash. As in
// the transcript, a `code span` keeps its backslashes: it is read first where it starts first.
// A reply may hold one of those private-use characters itself (an icon font's glyph, as a terminal prompt
// carries), in its words or in a `code span`. hideEscapes puts U+E000 before each such character, and before a
// U+E000 of its own, and showEscapes gives the pair back as the character alone, so only a hidden mark turns
// back into a mark. Before, a reply's own U+E02A previewed and was spoken as "*", and its own U+E05F as "_".
const ESCAPE = /\\([!-\/:-@\[-`{-~])|`[^`]+`/g
const OWN = /[\ue000\ue021-\ue02f\ue03a-\ue040\ue05b-\ue060\ue07b-\ue07e]/g
const HIDDEN = /\ue000([\ue000\ue021-\ue02f\ue03a-\ue040\ue05b-\ue060\ue07b-\ue07e])|[\ue021-\ue02f\ue03a-\ue040\ue05b-\ue060\ue07b-\ue07e]/g

/** `text` with each escaped mark outside a `code span` hidden from the steps that read marks. */
export const hideEscapes = (text: string) =>
  text.replace(OWN, (c) => `\ue000${c}`).replace(ESCAPE, (span, mark?: string) => (mark ? String.fromCharCode(0xe000 + mark.charCodeAt(0)) : span))

/** The marks hideEscapes hid, back as themselves, without their backslash; a character the text held itself, as itself. */
export const showEscapes = (text: string) =>
  text.replace(HIDDEN, (c, own?: string) => own ?? String.fromCharCode(c.charCodeAt(0) - 0xe000))

/** How many layers of emphasis unwrapMarks takes off: ~~***words***~~ is three. A cap, so a long run of
 *  "*" costs a few passes, not one per mark. */
const LAYERS = 4

/** The emphasis marks unwrapMarks takes off, read as the transcript reads them (Transcript.tsx MARK): a
 *  ** or __ wherever it closes, but a single * or a ~~ only with no letter, digit or _ (nor another of
 *  its own mark) against its outer side. So 2*3 = 6 and 4*5 = 20, a*b or a~~b~~c keep their marks, as
 *  the transcript shows them; before, they read "23 = 6 and 45 = 20". `words`: what the words between
 *  may be, before their last character (one line, or any). The words are $2. */
export const emphasis = (words: string) =>
  new RegExp(String.raw`(\*\*|__|(?<![\w*])\*|(?<![\w~])~~)(?=\S)(${words}?\S)\1(?!(?<=[^*]\*)[\w*]|(?<=~~)[\w~])`, 'g')

/** `text` with each emphasis mark `marks` finds replaced by its words ($2), layer by layer. One replace
 *  takes off only the outer layer: ***bold italic*** read "*bold italic*", ~~**gone**~~ "**gone**". */
export function unwrapMarks(text: string, marks: RegExp) {
  for (let i = 0; i < LAYERS; i++) {
    const next = text.replace(marks, '$2')
    if (next === text) break
    text = next
  }
  return text
}

// A heading's closing run of # is not its words (CommonMark, as the transcript reads it: blocks.ts CLOSING):
// "## Setup ##" reads "Setup", and "### ###" is an empty heading. It closes only after a space or tab, so
// "# C#", "# foo#" and an escaped "\###" (hidden by hideEscapes first) keep theirs. Before, the plain words
// kept the run: the hover preview showed, and voice chat said, "Setup ##". A \r\n line end keeps its \r.
// It runs before linkWords, on the line as written, as the transcript does: "## See [#](page)" ends in ")",
// so it keeps its link's "#" and reads "See #", not "See".
const HEADING = /^([ \t]{0,3}#{1,6}[ \t]+)([^\n]*?)[ \t]*(\r?)$/gm
const CLOSING = /(?<![^ \t])#+$/

/** `text` with each heading line's closing run of # (and the space before it) taken off; its opening marks stay. */
export const dropClosingHashes = (text: string) =>
  text.replace(HEADING, (_, mark: string, words: string, cr: string) => mark + words.replace(CLOSING, '').trimEnd() + cr)

// A quote's ">" marks at a line's start, every level of them, as the transcript reads a quote (blocks.ts QUOTE):
// each level loses its ">" and the space after it, and its lines are read again as a reply of their own, so a
// list, task, heading or quote inside a quote draws formatted. Before, the plain words took only the first ">"
// off: "> - high tide" read "- high tide", "> ## Setup ##" read "## Setup ##" and "> > nested" read "> nested".
// It runs before the steps that read a line's own marks (task boxes, headings, list marks), so they find them.
// A ">" mid-line stays, and so does an escaped "\>" (hidden by hideEscapes first).
const QUOTED = /^(?:[ \t]*>[ \t]?)+/gm

/** `text` with each line's opening run of quote marks taken off. */
export const dropQuoteMarks = (text: string) => text.replace(QUOTED, '')
