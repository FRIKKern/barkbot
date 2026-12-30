// Library's web links: the pages the bot's replies in this conversation linked, as a bare https URL,
// <https://...> or [words](url). Named by the link's words, else by host and path. The pull requests,
// issues and commits Open work lists (openWork.ts) are left out, so a link never shows twice.
import {isWork} from './openWork'
import {markdownHref} from './link-address'
import {codeText, inlineSpans} from './inline-spans'
import {tableAt} from '../components/blocks.ts'

export type WebLink = {key: string; name: string; href: string}

// [words](url) or [words](url "title"), as the transcript reads them (Transcript.tsx MD_LINK), then
// <url>, then a bare url. A bare one ends before a space or a bracket, and its trailing sentence
// marks and quotes are not part of it. A quote inside it stays, as the transcript links it
// (Transcript.tsx MARK): wiki/Murphy's_law is one address, not wiki/Murphy. Both a [words](url)
// address and a bare one keep a balanced (...) inside them, as in wiki/Foo_(bar); a ) with no ( of
// its own in the address closes the text around it, so (see https://example.com/a) leaves it out. A bare one
// also ends before a long dash, an ellipsis, “ ” „ « » and the Arabic, Chinese and Japanese marks, as in the transcript.
const ADDRESS = /https?:\/\/(?:[^\s<>()[\]`\u2014\u2026\u201c-\u201e\u00ab\u00bb\u060c\u061b\u061f\u06d4\u3001\u3002\u3008-\u3011\uff01\uff08\uff09\uff0c\uff1a\uff1b\uff1f]|\([^\s<>()[\]`]*\))+/
const LINK = new RegExp(
  /(?<!\\)\[((?:[^\[\]\\\r\n]|\\[^\r\n]|\[(?:[^\[\]\\\r\n]|\\[^\r\n])*\](?!\())*)\]\((https?:\/\/(?:[^\s()]|\([^\s()]*\))+)(?: +"[^"\n]*")?\)|<(https?:\/\/[^\s>]+)>|(?=http)(?<=([*_~]*['"]*))/.source + '(' + ADDRESS.source + ')', 'gi')

// Code the bubble shows as code: a ``` or ~~~ fence up to its closing line (or the reply's end when it
// has none), then a `code span` closed by a run of as many backticks, on one paragraph.
const FENCE = /^([ \t]*)(`{3,}|~{3,})/

// The `code spans` of a text, in order: each from a whole run of backticks to the end of the next run just as
// long. A line of only spaces or tabs parts two paragraphs, and no span crosses it. A run with no partner is
// plain text. A backslash or a \r is a character as any other here.
const RUN = /`+|\n(?=[ \t]*\n)/g // a run, or the line break before such a line
function codeSpans(text: string): {start: number; end: number}[] {
  const runs: {start: number; end: number}[] = [] // end: where its partner ends, 0 with none
  const last = new Map<number, {start: number; end: number}>() // the latest run of each length
  let paragraph = 0
  for (const m of text.matchAll(RUN)) {
    if (m[0] === '\n') {
      paragraph = m.index
      continue
    }
    const before = last.get(m[0].length)
    if (before && before.start >= paragraph) before.end = m.index + m[0].length
    const run = {start: m.index, end: 0}
    last.set(m[0].length, run)
    runs.push(run)
  }
  let read = 0 // a run inside a span, or the one that closes it, opens none
  return runs.filter((run) => {
    if (!run.end || run.start < read) return false
    read = run.end
    return true
  })
}

// A quote (a run of > lines) is read as the transcript reads it (components/blocks.ts QUOTE): its
// lines lose one > and the space after it and are read again, so a fence quoted in a reply is code
// here too, a ~~~ one or one with no closing line (which ends with the quote) as well. Before, only
// a quoted ``` fence closed by as many backticks was left out, and only as a code span. Quotes in
// quotes are read to a depth of 32; deeper ones are read as written.
const QUOTED = /^([ \t]*>[^\n]*(?:\n[ \t]*>[^\n]*)*)/gm
const DEEPEST = 32
function unfenced(text: string, depth = 0): string[] {
  // After each quote prefix comes off, apply the same boundary as blocks.ts closes.
  // Walk lines once, keeping even a bare indented mark inside a flush-left example.
  let open: RegExpExecArray | null = null
  const out = text.split('\n').map((line) => {
    const mark = FENCE.exec(line)
    if (!open) {
      if (!mark) return line
      open = mark
    } else if (mark && (open[1] || /^ {0,3}$/.test(mark[1])) && mark[2].startsWith(open[2]) && !line.slice(mark[0].length).trim()) {
      open = null
    }
    return ''
  }).join('\n')
  // Read tables before stripping quote marks so a quoted row cannot complete an unquoted table.
  // Keep line endings on the lines: blocks reads CR too, but prose keeps every CR as written.
  // Keep the edges of quotes for emphasis. Joining the pieces gives LINK the same text as before.
  const quotes = (part: string) => depth < DEEPEST ? part.split(QUOTED).flatMap((run, i) =>
    i % 2 ? unfenced(run.replace(/^[ \t]*> ?/gm, ''), depth + 1) : run) : [part]
  const lines = out.split(/(?<=\n)|(?<=\r)(?!\n)/)
  const parts: string[][] = []
  let start = 0
  for (let i = 0; i < lines.length; i++) {
    const table = tableAt(lines, i)
    if (!table) continue
    // A cell is its own paragraph. Neither a bare address nor a code span can run into the next.
    parts.push(quotes(lines.slice(start, i).join('')), [table.head.join('\n\n')])
    for (const row of table.rows) parts.push([row.join('\n\n')])
    start = table.next
    i = table.next - 1
  }
  if (!parts.length) return quotes(out)
  parts.push(quotes(lines.slice(start).join('')))
  return parts.flatMap((part, i) => i ? ['\n\n', ...part] : part)
}

// As in Transcript.tsx Inline, read the inside of each paired mark again. inlineSpans pairs
// ** itself (including the outer ** of ***words***). Give it MARK's other emphasis, escapes
// and code, and skip over links so a star in a path cannot open a run. Only the length of
// a bare address inside a mark matters here. LINK still decides which links Library lists.
const INLINE = new RegExp('(' +
  /\\[!-\/:-@\[-`{-~]|(?<![\w*])\*[^*\s](?:[^*\n]*[^*\s])?\*(?![\w*])|(?<!\w)_[^_\s](?:[^_\n]*[^_\s])?_(?!\w)|(?<![\w~])~~[^~\s](?:[^~\n]*[^~\s])?~~(?![\w~])|`[^`]+`|(?:!\[|\[(?![ \t]*\]))(?:[^\[\]\\\r\n]|\\[^\r\n]|\[(?:[^\[\]\\\r\n]|\\[^\r\n])*\](?!\())*\]\((?:[^()\s]|\([^()\s]*\))+(?: +"[^"\n]*")?\)|<https?:\/\/[^\s<>]+>/.source +
  '|' + ADDRESS.source + ')')
function markedLengths(pieces: string[]) {
  const lengths = new Map<number, number>()
  function read(text: string, at: number, inside: boolean) {
    const parts = inlineSpans(text, INLINE)
    for (let i = 1; i < parts.length; i += 2) {
      at += parts[i - 1].length
      const part = parts[i]
      if (/^[*_~]/.test(part)) {
        const width = part.startsWith('**') || part.startsWith('~~') ? 2 : 1
        read(part.slice(width, -width), at + width, true)
      } else if (inside && part.startsWith('http')) lengths.set(at, part.length)
      at += part.length
    }
  }
  // Keep soft breaks inside paragraphs and indented continuations inside list items.
  // Split off headings and items as whole pieces, retaining every offset.
  const boundary = /(\r?\n[ \t]*\r?\n|^[ \t]*#{1,6}[ \t].*|^[ \t]*(?:[-+*]|\d+[.)])[ \t].*(?:\r?\n[ \t](?![ \t]*(?:[-+*]|\d+[.)]|#{1,6})[ \t]).*)*)/m
  let at = 0
  for (const piece of pieces) {
    for (const part of piece.split(boundary)) {
      if (part.includes('http') && /[*_~]/.test(part)) read(part, at, false)
      at += part.length
    }
  }
  return lengths
}

// A bare address loses its trailing sentence marks and quotes, and the emphasis marks that wrap it:
// the ** of **https://example.com/a**, the _ of _https://example.org/b_, also around quotes
// (**"https://example.com/a"**). A mark inside the path (snake_case) and a closing one with no
// opening run before the address stay.
const SENTENCE = /(?<![.,;:!?'"\u2018\u2019])[.,;:!?'"\u2018\u2019]+$/
function bare(url: string, before: string): string {
  const cut = url.replace(SENTENCE, '')
  const open = /[*_~]+(?=['"]*$)/.exec(before)?.[0]
  if (!open) return cut
  const close = [...open].reverse().join('')
  return cut.endsWith(close) ? cut.slice(0, -close.length).replace(SENTENCE, '') : cut
}

// A link with no words is named by its host and path as a reader writes them, not as the URL parser
// keeps them: wiki/Blåbær, not wiki/Bl%C3%A5b%C3%A6r, so Library's search finds "blåbær" in it.
// decodeURI keeps an escaped / ? # as written. A path that does not decode (a stray %), or that
// decodes into a control or format character (a line break, a bidi override), a line or paragraph
// separator (U+2028, U+2029) or a character that draws nothing (a variation selector, U+034F), keeps
// its escapes.
const HIDDEN_CHARS = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/u
function readable(path: string): string {
  try {
    const read = decodeURI(path)
    return HIDDEN_CHARS.test(read) ? path : read
  } catch {
    return path
  }
}

// A host written in letters outside ASCII (https://blåbær.no) is named as the reply wrote it, in lower
// case and composed (NFC), not as the URL parser keeps it (xn--blbr-roah.no), so Library's search finds
// "blåbær" in it too. Only when the written host parses back to the very same host, and holds no hidden
// character or % escape; else, and for a host written as xn--, the parser's. The written host ends at a
// / ? # or \, as the parser ends it (it reads \ as /). Its port stays as the parser keeps it.
function hostOf(raw: string, url: URL): string {
  if (!/(?:^|\.)xn--/i.test(url.hostname)) return url.host
  const authority = /^https?:\/\/(?:[^/?#\\]*@)?([^/?#\\]*)/i.exec(raw)?.[1] ?? ''
  const written = authority.replace(/:\d*$/, '').normalize('NFC').toLowerCase()
  if (!written || written.includes('%') || HIDDEN_CHARS.test(written)) return url.host
  try {
    if (new URL(`${url.protocol}//${written}`).hostname !== url.hostname) return url.host
  } catch {
    return url.host
  }
  return url.port ? `${written}:${url.port}` : written
}

// One message's links in the order written. A markdown link's words lose their emphasis marks. An
// address inside code (a curl line in a fence, a `code span`) is not a link the reader was given.
// Library (Details.tsx) takes them from the bot's replies only and keeps each link's newest place.
export function linksIn(text: string): WebLink[] {
  const out: WebLink[] = []
  // Exclude addresses in code but keep positions, so a code filename can name its link.
  const pieces = unfenced(text)
  const source = pieces.join('')
  let prose = ''
  let kept = 0
  for (const {start, end} of codeSpans(source)) {
    prose += source.slice(kept, start) + source.slice(start, end).replace(/[^\n]/g, ' ')
    kept = end
  }
  prose += source.slice(kept)
  let lengths: Map<number, number> | undefined
  for (const m of prose.replace(/<https?:\/\/[^\s>]+>?/gi, (run) => (run.endsWith('>') ? run : run.replaceAll('<', '>'))).matchAll(LINK)) { // a < with no > before the next space opens no link: read as >, none looks for it again
    let raw = m[2] ? markdownHref(prose.slice(m.index + m[1].length + 3, m.index + m[1].length + 3 + m[2].length)) : m[3] ?? bare(m[5], m[4]) // here and below, words and address as written
    if (m[5] && /[*_~]/.test(raw)) {
      lengths ??= markedLengths(pieces)
      const length = lengths.get(m.index)
      if (length !== undefined && length < raw.length) raw = raw.slice(0, length).replace(SENTENCE, '')
    }
    if (isWork(raw)) continue
    let url: URL
    try {
      url = new URL(raw)
    } catch {
      continue
    }
    const label = m[1] ? source.slice(m.index + 1, m.index + 1 + m[1].length) : ''
    const code = label.startsWith('`') ? codeSpans(label)[0] : undefined
    const words = code?.start === 0 && code.end === label.length
      ? codeText(label)
      : prose.slice(m.index + 1, m.index + 1 + (m[1] ?? '').length).replace(/\\([\[\]\\])/g, '$1').replace(/[*_`~]/g, '').trim()
    const place = `${hostOf(raw, url).replace(/^www\./i, '')}${readable(url.pathname.replace(/(?<!\/)\/+$/, ''))}`
    out.push({key: url.href, name: words || place, href: url.href})
  }
  return out
}
