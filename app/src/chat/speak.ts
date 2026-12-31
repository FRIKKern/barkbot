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
// site already said ("a link to dev.www.example.com"). In ADDRESS a www. behind an @, a www. or a / in the same word (also one hidden by
// hideEscapes) starts none: it may be inside a longer address, so it is left to FINISHED. BARE: a start alone, with a hyphen, a dash, an
// arrow, a comma, a + or a bar right behind it, is words ("`http://`-lenker" is "http://-lenker").
const REST = String.raw`(?:[^\s<>\x60()\u2014\u2026\u201c-\u201e\u00ab\u00bb\u060c\u061b\u061f\u06d4\u3001\u3002\u3008-\u3011\uff01\uff08\uff09\uff0c\uff1a\uff1b\uff1f]|\((?:[^\s<>\x60()]|\([^\s<>\x60()]*\))*\))*(?:[^\s<>\x60().,;:!?\]'"\u2018\u2019\u2014\u2026\u201c-\u201e\u00ab\u00bb\u060c\u061b\u061f\u06d4\u3001\u3002\u3008-\u3011\uff01\uff08\uff09\uff0c\uff1a\uff1b\uff1f]|\((?:[^\s<>\x60()]|\([^\s<>\x60()]*\))*\))>?`
const WWW = String.raw`(?<!a link to [\w.-]{1,253}(?=www\.[\w.-]{0,253}(?![\w.-]|[/?#:]+\w)))www\.`
const BARE = String.raw`(?![-+,|\u2010-\u2015\u2190-\u21ff](?![^\s/?#@]{0,253}@))`
const ADDRESS = new RegExp(String.raw`<https?:\/\/[^\s<>]+>|<?\b(?:https?:\/\/|(?=www\.)(?<![@\ue040]|www\.|[/\ue02f][^\s/<>]{0,253})${WWW})${BARE}${REST}`, 'gi')
// Words are finished before they are spoken: marks around an address are off, and an escaped or parted one is whole again. This finds the
// addresses left in them, also right behind a letter or a _, and some written as in JSON (https:\/\/) or of another kind (ssh://). One of
// another kind ends at a Chinese, Japanese or Korean letter. ALONE: a start right before such a letter, or before a /, is words
// ("`https://`で始まる"), unless an @ or a site's dot comes behind the letter in the same word (例え.jp).
// A www. behind a _ that joins it to a word, or with no second dot, is in a file's name (test_www.py). An otpauth:// address has no site:
// its first word is said. OTPAUTH is its start, up to its last setting, with any mark in its name.
const ALONE = String.raw`(?!\/|[\u3040-\u9fff\uac00-\ud7a3](?!\S{0,253}@|[^\s/?#\u3001\u3002\uff01-\uff1f]{0,253}\.\w))`
const OTPAUTH = String.raw`otpauth[\w-]{0,20}(?::|%3A)(?:\\?\/|%2F){2}(?:(?:(?!otpauth)[^\s\x60])*(?:[?&]|%3F|%26)[\w-]{1,64}(?:=|%3D))?`
const FINISHED = new RegExp(String.raw`<?(?:(?:https?:(?:\/\/|\\\/\\\/(?=[^\s/?#[(]*@))|${OTPAUTH}|(?:\b|(?<=(?<!\w)_{1,3})(?=www\.[^\s/.]{1,63}\.\w))${WWW})${ALONE}${BARE}${REST}|(?:\b|(?<=_))[a-z][a-z\d+.-]{0,24}(?<!https?):\/\/(?=www\.|[^\s/?#]*@)${REST.replace(/\\uff1f/g, String.raw`\uff1f\u3040-\u9fff\uac00-\ud7a3`)})`, 'gi')
// A bracket, quote, dash or table bar between the : and the @ of an address does not end it, so this runs before any mark is read. It goes
// to the last @, as site() does, but not past a ], a backtick or a table bar behind the first. A number behind the : is a port, and
// Chinese or Japanese words are words: those stay. A name in <...> may stand before the :.
const BEFORE_SITE = /([a-z][a-z\d+.-]{0,24}:\\?\/\\?\/)(?:<[^\n<>@/]{1,64}>(?=:[^\s/<>"|\x60]*@))?[\w.%+~\\@-]*:(?!\d{1,5}\b(?!@))[^\s/?#\u3001-\uffef]*?@(?:[^\s/?#|\]\x60\u3001-\uffef]*@)?/gi
// The same in an address of another kind with a /, ? or # there. It ends at the next ://. A file:// address is a path, and stays.
const LATE_SITE = /([a-z][a-z\d+.-]{0,24}(?<!https?|\bfile):\\?\/\\?\/)(?:<[^\n<>@/]{1,64}>|[\w.%+~\\-]*):(?!\d{1,5}\b(?!@))(?:(?!:\\?\/\\?\/)[^\s<>"|\x60\u3001-\uffef])*?@(?:[^\s/?#|\]\x60\u3001-\uffef]*@)?/gi
// The same in an address written with % codes, all of them (https%3A%2F%2F) or some (https%3A//), up to its last %40 before a path.
const CODED_SITE = /([a-z][a-z\d+.-]{0,24})(?:%3A(?:%2F|\\?\/){2}|:%2F%2F)(?:(?!%(?:2F|3F|23))[^\s/?#<>"|\x60\u3001-\uffef])*(?:%40|@)/gi
// A site with a list of settings behind it (sqlserver://host:1433;user=ada@host), also behind one path part when it is of another kind
// than http (postgresql://host/name?user=ada@host): the site alone is left.
const SETTINGS = /(:\\?\/\\?\/)([\w.\\-]{1,253}(?::\d{1,5})?)(?:;|(?<!https?:\\?\/\\?\/[^\s/]{1,259})\\?\/[\w.$%-]{0,64}[;?])(?=[\w.-]{1,64}=)(?=(?:(?!:\\?\/\\?\/)[^\s"|\x60\u3001-\uffef])*(?:@|(?:password|pwd)=))(?:(?!:\\?\/\\?\/)[^\s"|\x60\u3001-\uffef])*[^\s"|\x60\u3001-\uffef.,;:!?*_~'>)\]]/gi
/** `words` with each address cut to its site. */
const siteFirst = (words: string) =>
  words.replace(CODED_SITE, '$1://@').replace(SETTINGS, '$1@$2').replace(BEFORE_SITE, '$1@').replace(LATE_SITE, '$1@')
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
  const marked = dropQuoteMarks(hideEscapes(sayFences(siteFirst(markdown))))
    .replace(/^[ \t]*\|?[ \t:-]*-[ \t:-]*\|[ \t:|-]*$/gm, '')
    .replace(/^[ \t]*\|(.*)$/gm, (_, row: string) => tableRow(row))
    .replace(/^([ \t]*(?:[-*+]|\d+[.)])[ \t]+)\[[ xX]\][ \t]+/gm, '$1')
  const unmarked = linkWords(dropClosingHashes(marked))
    .replace(STARRED, '$2')
    .replace(UNDERLINED, '$2')
    .replace(ADDRESS, (url) => `a link to ${site(url)}`)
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
    .replace(/<!--[\s\S]*?-->|<[/!]?[A-Za-z][^<>]*>/g, '')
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

/** `words` with each address FINISHED finds in them said as its site. */
const sitesOnly = (words: string) =>
  siteFirst(words).replace(FINISHED, (url: string, at: number, all: string) => `${/\w/.test(all[at - 1] ?? '') ? ' ' : ''}a link to ${site(url)}`)

/** What voice chat says for an ask the bot halts on: a question card as "<bot> asks: <question>. A, <choice>. B, <choice>.",
 *  an Allow/Deny ask as "<bot> asks to <what>." Each part is taken as plainWords. */
export function askWords(bot: string, ask: {what: string; questions?: {question: string; options: {label: string}[]}[]}) {
  const end = (x: string) => (!x || /[.!?…:]$/.test(x) ? x : `${x}.`)
  const name = plainWords(bot)
  if (!ask.questions?.length) return end(`${name} asks to ${plainWords(ask.what)}`)
  return ask.questions
    .map((q, i) => [end(`${i ? '' : `${name} asks: `}${plainWords(q.question)}`), ...q.options.map((o, j) => end(`${String.fromCharCode(65 + j)}, ${plainWords(o.label)}`))].join(' '))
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
  const plain = sitesOnly(plainWords(text))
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
