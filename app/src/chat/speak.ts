// Voice chat reads the bot's replies aloud with the browser's speech synthesis, at the bot's kept
// speed and in its language, in the picked voice (the Voice chat card). No speechSynthesis: nothing is spoken.
import {closes, itemCode} from '../components/blocks'
import {voices} from '../components/overlays/data'
import {dropClosingHashes, dropQuoteMarks, emphasis, hideEscapes, linkWords, showEscapes, unwrapMarks} from './link-address'

// Read when called, not at load: the API may be missing (an older browser, a server render).
const api = () => (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined' ? null : window.speechSynthesis)

// A ``` or ~~~ fence at a line's start (as the transcript and the hover preview read one), up to its
// closing marks or the reply's end. Before, only ``` was a fence: a ~~~python block was read aloud
// mark by mark ("~python print(1) ~") where a ```python one says "Python code block". A fence closes
// only on a line of its own with at least as many of its own mark (blocks.ts closes), so a "```" or "~~~"
// inside the code, or a ``` line inside a ```` fence, is part of the code.
// A \r\n line end closes it as \n does. A ``` with another backtick after it on its line opens none
// (CommonMark, as the transcript reads it: blocks.ts FENCE): "```npm test``` runs the tests." is said as
// words, not "code block.", and the rest of the reply is not taken into it.
// Any number of spaces may stand before one, as in the transcript. Before, four or more made it none, so code
// under a bullet in a bullet, or four in under "1. Install:", was read aloud as words ("sh npm i").
// One may open on a list item's own line ("- ```sh": blocks.ts itemCode). Before, its closing line was taken for
// an opening one, so the code was read and all the words after it were left out.
const FENCE_OPEN = /^[ \t]*(`{3,}(?=[^`\n]*$)|~{3,})[ \t]*([\w+#-]*)/

// A fence inside a quote is a code block too: the transcript reads a quote's lines as a reply of their own
// (components/blocks.ts QUOTE), so "> ```python" opens one there. Before, a fence was taken only at a
// line's start, so a quoted ```python block was read aloud as its language word and code ("python print(1)")
// and a quoted ~~~sh one mark by mark ("~sh npm test ~"). Each quoted fence is said as an unquoted one is
// ("Python code block."); it closes on its own closing line inside the quote, or where the quote ends.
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

/** `markdown` with each fence said as "<language> code block." on a line of its own; one inside a quote keeps its quote marks. */
function sayFences(markdown: string) {
  const lines = markdown.split('\n')
  const out: string[] = []
  for (let i = 0; i < lines.length; ) {
    const marks = QUOTE_MARKS.exec(lines[i])?.[0] ?? ''
    const depth = marks.split('>').length - 1
    // A line as the fence's own quote holds it; none past the reply's end or outside the quote.
    const at = (j: number) => (j < lines.length ? unquote(lines[j], depth)?.replace(/\r$/, '') : undefined)
    const item = itemCode(at, i)
    const opening = item?.open ?? at(i) ?? ''
    const open = FENCE_OPEN.exec(opening)
    if (!open) {
      out.push(lines[i++])
      continue
    }
    const said = `${fenceLanguage(open[2])}code block.`
    out.push(marks ? `${marks}${said}` : `\n${said}\n`)
    if (item) {
      i = item.next
      continue
    }
    let l = at(++i)
    while (l !== undefined && !closes(open[1], l, opening)) l = at(++i)
    if (l !== undefined) i++
  }
  return out.join('\n')
}

// Words in angle brackets inside a `code` span are words, as the transcript shows them: `<button>`, `git checkout <branch>`,
// `Array<string>`. They are said without the brackets, a type in a type too (four deep). Before, each was dropped as an HTML
// tag once the ticks were off, so "Use a `<button>` instead of a `<div>`." was said "Use a instead of a .". Any other < in the
// span is hidden as an escaped one is (link-address.ts hideEscapes: U+E000 plus the mark's code), so `a<b && c>d` keeps its words.
const ANGLED = /<[/!]?([A-Za-z][^<>&|]*)>/g
function codeWords(code: string) {
  let said = code
  for (let n = 0; n < 4; n++) said = said.replace(ANGLED, ' $1 ')
  return (said === code ? code : said.trim()).replace(/</g, '\ue03c')
}

// Emphasis, as the transcript reads it (link-address.ts emphasis).
const MARKS = emphasis(String.raw`[\s\S]*`)

// A bare address, said as "a link to <site>". It keeps a balanced (...) inside it and may end on one, as the transcript links
// it (Transcript.tsx MARK): wiki/Foo_(bar) is one address. Before, its closing ) could not end it, so
// "https://en.wikipedia.org/wiki/Foo_(bar)." was said "a link to en.wikipedia.org)." with a stray ")". A ( or ) with no partner
// ends it, as there. So does a mark an address seldom holds, the same as there: a long dash, an ellipsis, “ ” „ « », the Arabic
// comma, semicolon, question mark and full stop, and the Chinese and Japanese marks and brackets. Before, the words behind one went
// with the address: "https://example.com/docs—read it" lost "read", and a Chinese sentence all its rest. One in <...> is taken whole.
// REST is all behind its start (\x60 is a backtick), with a (...) inside a (...) too. WWW starts one without a scheme, but not inside a
// site already said ("a link to dev.www.example.com"). In ADDRESS a www. behind an @ (also one hidden by askWords), a www. or a / in the same word (also one hidden by
// hideEscapes) starts none: it may be inside a longer address, so it is left to FINISHED. BARE: a start alone, with a hyphen, a dash, an
// arrow, a comma, a + or a bar right behind it, is words ("`http://`-lenker" is "http://-lenker").
const REST = String.raw`(?:[^\s<>\x60()\u2014\u2026\u201c-\u201e\u00ab\u00bb\u060c\u061b\u061f\u06d4\u3001\u3002\u3008-\u3011\uff01\uff08\uff09\uff0c\uff1a\uff1b\uff1f]|\((?:[^\s<>\x60()]|\([^\s<>\x60()]*\))*\))*(?:[^\s<>\x60().,;:!?\]'"\u2018\u2019\u2014\u2026\u201c-\u201e\u00ab\u00bb\u060c\u061b\u061f\u06d4\u3001\u3002\u3008-\u3011\uff01\uff08\uff09\uff0c\uff1a\uff1b\uff1f]|\((?:[^\s<>\x60()]|\([^\s<>\x60()]*\))*\))>?`
const WWW = String.raw`(?<!a link to [\w.-]{1,253}(?=www\.[\w.-]{0,253}(?![\w.-]|[/?#:]+\w)))www\.`
const BARE = String.raw`(?![-+,|\u2010-\u2015\u2190-\u21ff](?![^\s/?#@]{0,253}@))`
const ADDRESS = new RegExp(String.raw`<https?:\/\/[^\s<>]+>|<?\b(?:https?:\/\/|(?=www\.)(?<![@\ue040\ufdd0]|www\.|[/\ue02f][^\s/<>]{0,253})${WWW})${BARE}${REST}`, 'gi')
// Words are finished before they are spoken: marks around an address are off, and an escaped or parted one is whole again. This finds the
// addresses left in them, also right behind a letter or a _, and some written as in JSON (https:\/\/) or of another kind (ssh://). One of
// another kind ends at a Chinese, Japanese or Korean letter. ALONE: a start right before such a letter, or before a /, is words
// ("`https://`で始まる"), unless an @ or a site's dot comes behind the letter in the same word (例え.jp).
// A www. behind a _ that joins it to a word, or with no second dot, is in a file's name (test_www.py). An otpauth:// address has no site:
// its first word is said. OTPAUTH is its start, up to its last setting, with any mark in its name.
const ALONE = String.raw`(?!\/|[\u3040-\u9fff\uac00-\ud7a3](?!\S{0,253}@|[^\s/?#\u3001\u3002\uff01-\uff1f]{0,253}\.\w))`
const OTPAUTH = String.raw`otpauth[\w-]{0,20}(?::|%3A)(?:\\?\/|%2F){2}(?:(?:(?!otpauth)[^\s\x60])*(?:[?&]|%3F|%26)[\w-]{1,64}(?:=|%3D))?`
const FINISHED = new RegExp(String.raw`<?(?:(?:https?:(?:\/\/|\\\/\\\/(?=[^\s/?#[(]*@))|${OTPAUTH}|(?:\b|(?<=(?<!\w)_{1,3})(?=www\.[^\s/.]{1,63}\.\w))${WWW})${ALONE}${BARE}${REST}|(?:\b|(?<=_))[a-z][a-z\d+.-]{0,24}(?<!https?):\/\/(?=www\.|[^\s/?#]*@)${REST.replace(/\\uff1f/g, String.raw`\uff1f\u3040-\u9fff\uac00-\ud7a3`)})`, 'gi')
// An address with an @ later on its line is left out up to the last such @, and only the site behind it is said. This runs before any
// mark is read and asks only where the @ is, never which letters stand before it. OPENS is a start of any kind, also as in JSON (:\/\/),
// in % codes, or PARTED by marks that later steps take away; AT is an @, also in codes.
const PARTED = String.raw`[\\*_~\x60\u00ad\u200b-\u200d\u2060\ufe0f\u20e3\ufeff\ufdd1]{0,8}`
const OPENS = new RegExp(String.raw`([a-z\d+.-]{0,100})(${PARTED}(?::|%3a)(?:${PARTED}(?:\/|%2f)){2})`, 'i')
// A start that is all there is in its code ("use `https://` first") opens no address.
const ALONE_IN_CODE = /(?<=(?<!`)`)https?:\/\/(?=`(?:[\s.,;:!?)]|$))/gi
const AT = /@|%40|&#64;|&#x40;|&commat;/gi
/** The site of an address that cannot be told for sure: it is said as "a link". */
const NO_SITE = 'unread.invalid'
const REST_OF_WORD = new RegExp(`^${REST}`, 'i')
// An escaped mark, a `code span`, a backtick with no partner (1), or a mark of bold, italics or struck words (2). Such a mark opens before a
// word and closes behind one, a single * or _ only at the word's edge: in src/*, *.js and 2 * 3 it is a sign.
const MARK = /\\[!-\/:-@[-`{-~]|`[^`]*`|(`)|(\*\*|__|~~|[*_])/g
const OPENS_WORD = /^[*_~`]*[^\s\p{Pe}\p{Pf}.,;:!?\u2026\u3001\u3002\uff01\uff0c\uff1a\uff1b\uff1f/*_~`]/u
const CLOSES_WORD = /[^\s\p{Ps}\p{Pi}/*_~`][*_~`]*$/u
const WORD_STARTS = /(?:^|[\s\p{Ps}\p{Pi}"'|>\u2013\u2014-])[*_~`]*$/u
const WORD_ENDS = /^[*_~`]*(?:$|[^\p{L}\p{N}*_~`])/u
// A line that starts a new block: an empty one, a list item, a heading or a table row.
const STARTS_BLOCK = /^[\s>]*(?:$|(?:[-*+]|\d+[.)]|#{1,6})\s|\|)/

/** Where `line` has an address and an @ behind its ://: the address's start, that ://'s end and the LAST @ on the line. */
function addressAndAt(line: string) {
  const at = [...line.matchAll(AT)].at(-1)
  const m = at && line.replace(ALONE_IN_CODE, (start) => ' '.repeat(start.length)).match(OPENS)
  return m && m.index! + m[0].length <= at.index ? {m, at} : null
}

/** The marks `text` opens and does not close, and those it closes and did not open, each with its place; none in a `code span`. `tick`:
 *  the place of a backtick with no partner, which ends the code that `text` starts `inside`, or opens one; -1 is none. */
function looseMarks(text: string, inside = false) {
  const opens = new Map<string, number>(), closes = new Map<string, number>()
  const alone = (words: string) => [...words.matchAll(MARK)].find(([, tick]) => tick)?.index ?? -1
  const tick = !inside ? alone(text) : alone(`\`${text}`) < 0 ? text.indexOf('`') : -1
  const lead = inside && tick >= 0 ? '`' : ''
  for (const {2: mark, index} of (lead + text).matchAll(MARK)) {
    if (!mark) continue
    const at = index - lead.length, end = at + mark.length, edge = end - at > 1
    const before = text.slice(Math.max(0, at - 9), at), behind = text.slice(end, end + 9)
    const canOpen = OPENS_WORD.test(behind) && (edge || WORD_STARTS.test(before))
    if (CLOSES_WORD.test(before) && (edge || WORD_ENDS.test(behind)) && (opens.has(mark) || !canOpen)) {
      if (!opens.delete(mark) && !closes.has(mark)) closes.set(mark, at)
    } else if (canOpen) opens.set(mark, at)
  }
  return {opens, closes, tick}
}

/** `text` without the `mark` at `at`. U+FDD1, never a letter in a text, holds its place till plainWords takes it out. */
const without = (text: string, [mark, at]: [string, number]) => text.slice(0, at) + '\ufdd1'.repeat(mark.length) + text.slice(at + mark.length)

/** `line` with all from its address to the LAST @ on it cut to the site behind that @: nothing before the last one tells where an address
 *  ends, so words between it and a later mail address may be left out. With a mark, a space or a setting before the @ the site is not sure
 *  either: then it is "a link", and the rest of that word is left out too. A mark whose partner is left out goes. */
function cutLine(line: string, {m, at}: NonNullable<ReturnType<typeof addressAndAt>>) {
  const before = line.slice(m.index! + m[0].length, at.index), behind = line.slice(at.index + at[0].length)
  // With a setting before the @ (host;user=ada@..., area=wo@rd), what stands behind it may be the rest of a word that is left out.
  const sure = !/;[\w.-]{1,64}=/.test(before) && !(m[2].includes('%') ? /[/?#\s()[\]{}<>]|%2f/i : /[/?#\s()[\]{}<>]/).test(before) && /^(?:\[|[a-z\d]|[^\s/?#:]{1,253}\.[a-z\d])/i.test(behind)
  const glued = /^(.*[a-z\d])https?$/i.exec(m[1])?.[1]
  const first = `${line.slice(0, m.index)}${glued ? `${glued} ` : ''}`
  // An x stands for the address, so a mark right beside it has a word there.
  const open = looseMarks(`${first}x`)
  // The rest of the word the @ stands in: an escaped mark is part of it, a table cell's bar is not. With a sure site its last marks are not.
  const flat = behind.replace(/\\[!-\/:-@[-`{-~]/g, (x) => (x === '\\`' && open.tick >= 0 ? x : 'xx')).replace(/\|/g, (bar) => (/^[\s>]*\|/.test(line) ? ' ' : bar))
  const rest = behind.slice(0, REST_OF_WORD.exec(flat)?.[0].length ?? 0).replace(sure ? /[*_~]+$/ : '', '')
  const cut = `${before}@${sure ? '' : rest}`
  const tail = `x${behind.slice(rest.length)}`, shut = looseMarks(tail)
  // With a sure site and no mark left out, a pair around the address is still one.
  const alone = (marks: Map<string, number>, partners: Map<string, number>) => [...marks].filter(([mark]) => !sure || /[*_~`]/.test(before) || !partners.has(mark))
  const front = alone(open.opens, shut.closes).reduce(without, first), after = alone(shut.closes, open.opens).reduce(without, tail).slice(1)
  // A comment, a tag or a [link](address) that opens before the address and closes in what is cut closes behind it.
  const opens = (start: string, end: string) => first.lastIndexOf(start) > first.lastIndexOf(end) && cut.includes(end)
  const end = opens('<!--', '-->') ? ' -->' : opens('](', ')') && after[0] !== ')' ? ')' : opens('<', '>') && /^<[/!]?[a-z][^<]*\s/i.test(first.slice(first.lastIndexOf('<'))) ? '">' : ''
  return `${front}https://${sure ? rest : `${NO_SITE}/`}${end}${open.tick < 0 === shut.tick < 0 ? '' : '`'}${after}`
}

/** `text` with each line that has an address and an @ behind its :// read alone, into `said`, and its place in it (U+FDD2 on each side)
 *  put in the line's stead: no mark on it can pair with one on another line. A mark on another line whose partner stood on such a line
 *  goes with it, and code ends or begins beside it. Bold that such a line opens ends with its block, a mark in its address opens nothing,
 *  and a backtick left alone in a later block is a sign (U+FDD3). */
function cutLines(text: string, said: string[]) {
  const lines = text.split('\n'), found = lines.map(addressAndAt), parts: string[] = []
  if (!found.some(Boolean)) return text
  const open = new Map<string, {part: number; at: number; cut: boolean}>()
  for (let from = 0, to; from < lines.length; from = to) {
    const address = found[from], cut = !!address, starts = STARTS_BLOCK.test(lines[from]), part = parts.length
    for (to = from + 1; !cut && to < lines.length && !found[to] && !STARTS_BLOCK.test(lines[to]); ) to++
    const here = lines.slice(from, to).join('\n')
    // A comment or a tag that opens on the line before a cut one, and ends there outside an address, still ends there.
    if (address) {
      const last = parts[part - 1] ?? '', waits = /<!--[^>]*$/.test(last) ? '-->' : /<[/!]?[a-z][^<>`]*$/i.test(last) ? '>' : ''
      const ends = waits && (waits === '>' ? /^[^<>]*>/ : /-->/).test(dropQuoteMarks(here).replace(/:\/\/[^\s"'<>]*>?/g, ''))
      parts.push(`${ends ? `\ufdd1${waits}` : ''}\ufdd2${said.push(readMarks(cutLine(here, address))) - 1}\ufdd2`)
    } else parts.push(here)
    if (starts) for (const [mark, start] of open) if (start.cut && mark !== '`') open.delete(mark)
    const code = open.get('`'), loose = looseMarks(here, !!code && (cut || !starts))
    if (loose.tick >= 0 && !code) loose.opens.set('`', loose.tick)
    else if (loose.tick >= 0 && open.delete('`') && code!.cut !== cut) {
      if (!cut && starts) parts[part] = `${here.slice(0, loose.tick)}\ufdd3${here.slice(loose.tick + 1)}`
      else parts[cut ? code!.part : part - 1] += cut ? '`' : '`\ufdd1'
    }
    for (const [mark, at] of loose.closes) {
      const start = open.get(mark), goes = cut ? start : {part, at}
      if (start && goes && open.delete(mark) && start.cut !== cut) parts[goes.part] = without(parts[goes.part], [mark, goes.at])
    }
    for (const [mark, at] of loose.opens) if (!cut || !/:\/\/\S*$/.test(here.slice(0, at))) open.set(mark, {part, at, cut})
  }
  return parts.join('\n')
}
// A site with a list of settings behind it (sqlserver://host:1433;user=ada@host), also behind one path part when it is of another kind
// than http (postgresql://host/name?user=ada@host): the site alone is left.
const SETTINGS = /(:\\?\/\\?\/)([\w.\\-]{1,253}(?::\d{1,5})?)(?:;|(?<!https?:\\?\/\\?\/[^\s/]{1,259})\\?\/[\w.$%-]{0,64}[;?])(?=[\w.-]{1,64}=)(?=(?:(?!:\\?\/\\?\/)[^\s"|\x60\u3001-\uffef])*(?:@|(?:password|pwd)=))(?:(?!:\\?\/\\?\/)[^\s"|\x60\u3001-\uffef])*[^\s"|\x60\u3001-\uffef.,;:!?*_~'>)\]]/gi
// Bold or italic words that end in a bare address ("**Open http://localhost:3000**"): the transcript reads the emphasis first. Read
// after the address, its closing marks went with it and the opening ones were left to be read aloud: "**a link to localhost".
const STARRED = /(?<![\w*])(\*{1,3})(?=[^\s*])((?:[^*`\n]|`[^`\n]*`)*(?:https?:\/\/|www\.)[^\s<>`*]*)\1(?![\w*])/gi
const UNDERLINED = /(?<!\w)(_)(?=[^\s_])((?:[^_`\n]|`[^`\n]*`)*(?:https?:\/\/|www\.)[^\s<>`_]*)\1(?!\w)/gi

/** The words a reader hears in a markdown reply: marks dropped, a link as its words, a bare address as "a link to
 *  <site>", code blocks as "code block" (with its language when the fence names a known one: "Python code block"),
 *  a table row as its cells ("Name, Size."), task boxes left out, a quote's > marks left out at every level, emoji left out (a speech engine would read each one's long name),
 *  an escaped mark (\*) as the mark alone (link-address.ts hideEscapes), a heading without its closing run of #
 *  ("## Setup ##" says "Setup"), a fence inside a quote as the code block it is ("> ```python" says "Python code block"). */
export function plainWords(markdown: string) {
  const said: string[] = []
  const words = readMarks(cutLines(sayFences(markdown.replace(/[\ufdd2\ufdd3]/g, '')), said))
  return words.replace(/\ufdd2(\d+)\ufdd2/g, (_, n) => said[n]).replace(/\ufdd1/g, '').replace(/\ufdd3/g, '`').trim()
}

/** plainWords' steps behind the fences and the lines that are read alone. */
function readMarks(markdown: string) {
  const marked = dropQuoteMarks(hideEscapes(markdown.replace(SETTINGS, '$1@$2')))
    .replace(/^[ \t]*\|?[ \t:-]*-[ \t:-]*\|[ \t:|-]*$/gm, '')
    .replace(/^[ \t]*\|(.*)$/gm, (_, row: string) => tableRow(row))
    .replace(/^([ \t]*(?:[-*+]|\d+[.)])[ \t]+)\[[ xX]\][ \t]+/gm, '$1')
  const unmarked = linkWords(dropClosingHashes(marked))
    .replace(STARRED, '$2')
    .replace(UNDERLINED, '$2')
    .replace(ADDRESS, linkTo)
    // An address in code, or in __...__ right before Chinese, Japanese or Korean words, is said while its marks still part it from the words.
    .replace(/(?<=__)(?:(?!__)[^\s\x60])+(?=__[\u3040-\u9fff\uac00-\ud7a3])/g, (words) => sitesOnly(words))
    .replace(/`([^`]*)`/g, (_, code: string) => codeWords(sitesOnly(code)))
    .replace(/^\s*([-*_]\s*){3,}$/gm, '')
    .replace(/^\s{0,3}(#{1,6}\s+|[-*+]\s+|\d+[.)]\s+)/gm, '')
  const words = unwrapMarks(unmarked, MARKS)
    .replace(/(^|\W)_(?=\S)([^_]*?\S)_(?=\W|$)/g, '$1$2')
    // A <br> (a table cell's line break, as the transcript draws it) parts the words on each side; other
    // HTML tags and comments go. Only a tag's shape is taken: a < then a letter, / or !, so a comparison
    // keeps its words ("n <= 5 and m >= 10" is not one tag from < to >).
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<!--[\s\S]*?-->|<[/!]?[A-Za-z][^<>\ufdd2]*>/g, '')
  // The escaped marks come back after the tags go, so an escaped < stays words: \<b> is not a tag.
  return showEscapes(words)
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\ufe0f\u20e3]/gu, '')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

// A fence's language word as a reader says it; an unknown or missing one says just "code block".
const languages: Record<string, string> = {
  js: 'JavaScript', javascript: 'JavaScript', jsx: 'JavaScript', ts: 'TypeScript', typescript: 'TypeScript', tsx: 'TypeScript',
  py: 'Python', python: 'Python', go: 'Go', rust: 'Rust', rs: 'Rust', sh: 'Shell', shell: 'Shell', bash: 'Shell', zsh: 'Shell',
  json: 'JSON', yaml: 'YAML', yml: 'YAML', html: 'HTML', css: 'CSS', sql: 'SQL', ruby: 'Ruby', rb: 'Ruby', java: 'Java',
  swift: 'Swift', elixir: 'Elixir', ex: 'Elixir', diff: 'Diff', markdown: 'Markdown', md: 'Markdown',
}
function fenceLanguage(lang: string) {
  const key = lang.toLowerCase()
  const name = Object.prototype.hasOwnProperty.call(languages, key) ? languages[key] : ''
  return name ? `${name} ` : ''
}

/** A bare address's site, without its scheme, path or a leading www: "https://www.github.com/a/b" is "github.com".
 *  Its host only, as a browser reads the address: a sign-in before an @ is left out (https://bob:pw@example.com
 *  is "example.com", never "bob"), a backslash ends the host as / does, and an IPv6 host is its address without the
 *  brackets (http://[::1]:3000 is "::1", not "["). Its port is left out. An escaped mark is hidden here
 *  (link-address.ts hideEscapes: U+E000 plus its code) and ends the site as the mark itself does, but not before an @. So does a mark
 *  written as a % code, and a setting behind the site (";user=", "&user="). A backslash before a dot, as code may have it
 *  (example\.com), is left out. */
function site(url: string) {
  const authority = url.replace(/\\(?=\.)/g, '').replace(/^<?(?:[a-z][a-z\d+.-]*(?::|%3a)(?:\\?\/|%2f){2})?/i, '').split(/[/?#\\>]|;[\w.-]{1,64}=/)[0]
  const host = authority.replace(/^.*[@\ue040]/, '').split(/[\ue02f\ue03f\ue023\ue05c\ue03e]|%(?:2f|3f|23)|&[\w.-]{1,64}=/i)[0]
  const name = host.startsWith('[') ? host.slice(1).split(']')[0] : host.split(/[:\ue03a]|%3a/i)[0]
  return name.replace(/^(?:www[.\ue02e])+/i, '').toLowerCase()
}

/** An address as it is said: its site, or "a link" when that is not sure. */
function linkTo(url: string) {
  const name = site(url)
  return name && name !== NO_SITE ? `a link to ${name}` : 'a link'
}

/** `words` with each address FINISHED finds in them said as its site. */
const sitesOnly = (words: string) =>
  words.replace(SETTINGS, '$1@$2').replace(FINISHED, (url: string, at: number, all: string) => `${/\w/.test(all[at - 1] ?? '') ? ' ' : ''}${linkTo(url)}`)

/** What voice chat says for an ask the bot halts on: a question card as "<bot> asks: <question>. A, <choice>. B, <choice>.",
 *  an Allow/Deny ask as "<bot> asks to <what>." Each part is taken as plainWords, and its @ are hidden till speak has read the parts
 *  as one line, so an address in one part and an @ in another are not taken together (cutLines). */
export function askWords(bot: string, ask: {what: string; questions?: {question: string; options: {label: string}[]}[]}) {
  const part = (x: string) => plainWords(x).replace(AT, (at) => (at === '@' ? '\ufdd0' : `${at[0]}\ufdd1${at.slice(1)}`))
  const end = (x: string) => (!x || /[.!?…:]$/.test(x) ? x : `${x}.`)
  const name = part(bot)
  if (!ask.questions?.length) return end(`${name} asks to ${part(ask.what)}`)
  return ask.questions
    .map((q, i) => [end(`${i ? '' : `${name} asks: `}${part(q.question)}`), ...q.options.map((o, j) => end(`${String.fromCharCode(65 + j)}, ${part(o.label)}`))].join(' '))
    .join('\n')
}

/** A table row's cells joined with commas, ending in a full stop: "| note | 25B |" is "note, 25B.". */
function tableRow(row: string) {
  const cells = row.split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, '|').trim()).filter(Boolean)
  if (!cells.length) return ''
  const line = cells.join(', ')
  return /[.!?…:]$/.test(line) ? line : `${line}.`
}

/** Splits plain words into sentence-sized pieces: at . ! ? followed by a space, and at line ends. */
export function sentences(words: string) {
  return words.split(/(?<=[.!?…])\s+|\n+/).map((x) => x.trim()).filter(Boolean)
}

// A tag's language alone. Norwegian is nb on some computers and the older no on others: one language here.
const base = (tag: string) => tag.toLowerCase().split(/[-_]/)[0].replace(/^no$/, 'nb')
const voicesIn = (s: SpeechSynthesis, tag: string) => s.getVoices().filter((v) => base(v.lang) === base(tag))

// A voice name is spoken by the computer's own speech voice (N4): each name takes the system voice at
// its index among the voices in `tag`'s language (a BCP-47 tag; none, or none of that language on this
// computer, counts the page's), so a name always sounds the same on one computer for one language,
// in the Voice dialog's preview and in voice chat alike.
export function systemVoice(s: SpeechSynthesis, name: string, tag?: string) {
  const tagged = tag ? voicesIn(s, tag) : []
  const own = tagged.length ? tagged : voicesIn(s, document.documentElement.lang || navigator.language || 'en')
  return own.length ? own[voices.findIndex(([n]) => n === name) % own.length] : null
}

/** A Voice dialog card's third line: the system voice its name is spoken with here, and `like`, the
 *  earlier name on the same system voice (the card then reads 'sounds like <like>' and is dimmed). */
export type VoiceLine = {voice: string; like?: string}

/** Each voice name's line (systemVoice, the rule Play and voice chat use), in the dialog's order: a name
 *  with no system voice has none. Keyed by voiceURI: Chrome may hand out new voice objects on each getVoices. */
export function voiceLines(s: SpeechSynthesis, tag?: string) {
  const next: Record<string, VoiceLine> = {}
  const first = new Map<string, string>()
  try {
    for (const [name] of voices) {
      const v = systemVoice(s, name, tag)
      if (!v) continue
      const key = v.voiceURI || `${v.name} ${v.lang}`
      next[name] = {voice: v.lang ? `${v.name} · ${v.lang}` : v.name, like: first.get(key)}
      if (!first.has(key)) first.set(key, name)
    }
  } catch {}
  return next
}

// Auto-detect: words mostly (over half their letters) in one of these scripts take its language.
// Han with any kana is Japanese, Han alone Chinese.
const scripts: [RegExp, string][] = [
  [/\p{sc=Hangul}/u, 'ko-KR'],
  [/\p{sc=Cyrillic}/u, 'ru-RU'],
  [/\p{sc=Arabic}/u, 'ar-SA'],
  [/\p{sc=Thai}/u, 'th-TH'],
  [/\p{sc=Devanagari}/u, 'hi-IN'],
  [/\p{sc=Bengali}/u, 'bn-IN'],
  [/\p{sc=Greek}/u, 'el-GR'],
  [/\p{sc=Hebrew}/u, 'he-IL'],
]
export function scriptTag(words: string): string | undefined {
  const letters = words.match(/\p{L}/gu) ?? []
  const most = (re: RegExp) => letters.filter((c) => re.test(c)).length * 2 > letters.length
  if (most(/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}]/u)) return letters.some((c) => /[\p{sc=Hiragana}\p{sc=Katakana}]/u.test(c)) ? 'ja-JP' : 'zh-CN'
  return scripts.find(([re]) => most(re))?.[1]
}

// Auto-detect: Norwegian has no script of its own, so it is told by its everyday words. OWN (and any word with gj, kj,
// øy or sjon, or ending in -het) are words Danish and Swedish mostly write otherwise; SHARED (and any word with æ, ø or å) are Danish too, and few of
// them English (so not for, at, men); OTHER are Danish, Swedish or Icelandic.
const set = (words: string) => new Set(words.split(' '))
const OWN = set('hva meg deg seg noe noen mye nå mellom uten ble bli etter opp hei dere veldig takk spørsmål trenger nei enn bruke bruker tilbake fram frem å uke uken ta tar gi gir lenge siste neste annet annen ut mot ferdig bruk sier kva noko frå korleis')
const SHARED = set('jeg og ikke det er til som med har kan du vi av hvis eller vil skal var bare hvor hvordan hvorfor fordi')
const OTHER = set('af hvad igen bliv blive gør gøre kører efter mig dig sig noget nogle nogen meget mellem uden blev bliver hej op tak nej och att inte jag från vad hur till')
const ENGLISH = set('the and of you this that with are your')
/** Whether `words` are clearly Norwegian: a fifth of them everyday Norwegian ones, two at least and more than twice
 *  the English ones, one at least a word of the lists or one with the letters and a small first letter (a name has
 *  them too: Kjersti Sjøberg), and more of them only Norwegian than of the neighbours'. With none of either (a line that could
 *  be Danish) a browser set to Norwegian decides. In doubt: no. */
export function norwegian(words: string, browser: readonly string[] = navigator.languages ?? []) {
  const written = words.normalize('NFC').match(/\p{L}+/gu) ?? []
  const all = written.map((w) => w.toLowerCase())
  if (!all.some((w, i) => OWN.has(w) || SHARED.has(w) || (w === written[i] && /[æøå]|[gk]j|sjon/.test(w)))) return false
  const count = (of: (w: string) => boolean) => all.filter(of).length
  const other = count((w) => OTHER.has(w) || /[äöðþ]/.test(w))
  const mine = (w: string) => OWN.has(w) || /[gk]j|øy|sjon|..het(en)?$/.test(w)
  const own = count(mine)
  const known = count((w) => !OTHER.has(w) && (mine(w) || SHARED.has(w) || /[æøå]/.test(w)))
  if (known < 2 || known * 5 < all.length || known <= 2 * count((w) => ENGLISH.has(w))) return false
  return own > other || (!own && !other && browser.some((l) => /^(no|nb|nn)\b/i.test(l)))
}

// Chrome lists no voices until its first voiceschanged: wait for it (a second at most) so the first
// thing spoken after a load takes the same voice as every later one.
export function voicesReady(s: SpeechSynthesis) {
  return new Promise<void>((done) => {
    const end = () => {
      clearTimeout(t)
      s.removeEventListener('voiceschanged', end)
      done()
    }
    const t = setTimeout(end, 1000)
    s.addEventListener('voiceschanged', end)
  })
}

// Counts hush() calls: words still waiting for the voices when hushed are never spoken.
let hushes = 0

// How many listen now, and what waits for them to stop, in order.
let listening = 0
let waiting: (() => void)[] = []

/** Voice input listens, till what this answers is called: nothing is read aloud meanwhile, or the microphone would type the
 *  bot's words as the person's own. What comes then waits, and is read once nobody listens; hushed, it never is. */
export function listens() {
  let on = true
  listening++
  return () => {
    if (!on) return
    on = false
    if (--listening) return
    const due = waiting
    waiting = []
    for (const go of due) go()
  }
}

/** Queues `text` (markdown) to be read aloud, one utterance per sentence, at `rate` (0.5-2);
 *  `lang` a BCP-47 tag, none (Auto-detect) takes the words' script's language (scriptTag), Norwegian for words
 *  clearly Norwegian (norwegian) when this computer has a voice for it, or keeps the browser's;
 *  `voice` a voice name (Helix), spoken by its system voice in that language, none keeps the browser's. Chrome cuts one long utterance short. */
export function speak(text: string, rate: number, lang?: string, voice?: string) {
  const s = api()
  if (!s) return
  // The @ that askWords hid come back once the words are plain (U+FDD0 is never a letter in a text).
  const plain = sitesOnly(plainWords(text).replace(/\ufdd0/g, '@'))
  const told = lang || scriptTag(plain)
  const said: SpeechSynthesisUtterance[] = []
  for (const words of sentences(plain)) {
    try {
      const u = new SpeechSynthesisUtterance(words)
      u.rate = rate
      said.push(u)
    } catch {}
  }
  const at = hushes
  const go = () => {
    if (at !== hushes) return
    if (listening) return void waiting.push(go)
    // Asked here, not before: which voices the computer has is known only now.
    const tag = told || (voicesIn(s, 'nb').length && norwegian(plain) ? 'nb-NO' : undefined)
    const v = voice ? systemVoice(s, voice, tag) : null
    for (const u of said) {
      try {
        if (tag) u.lang = tag
        if (v) u.voice = v
        s.speak(u)
      } catch {}
    }
  }
  if (!voice || s.getVoices().length) go()
  else void voicesReady(s).then(go)
}

/** Whether anything is being read aloud now or waits to be. */
export function speaking() {
  try {
    const s = api()
    return !!s && (s.speaking || s.pending)
  } catch {
    return false
  }
}

/** Stops what is being read and drops what waits. */
export function hush() {
  hushes++
  try {
    api()?.cancel()
  } catch {}
}
