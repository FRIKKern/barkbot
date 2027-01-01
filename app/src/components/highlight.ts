// A reply's code block, coloured by its fence's language word (Transcript.tsx CodeBlock): keywords,
// strings, numbers and comments each in a span (.tok-kw, .tok-str, .tok-num, .tok-com; styles/transcript.css).
// One pattern per language, strings and comments first, so a keyword inside them stays plain.
// Any other language, or a bare fence, is the plain text. The spans hold the text as is, so its words never change.
import {createElement, type ReactNode} from 'react'

type Lang = {re: RegExp; kw: Set<string>}
const words = (s: string) => new Set(s.split(' '))
// Groups: 1 comment, 2 string, 3 number, 4 word.
// The end of the whole text, not of a line: the patterns run with 'm' (a shell comment's ^), where $
// is any line's end, so an unclosed block comment or docstring took only its first line.
const END = String.raw`(?![\s\S])`
const lang = (com: string, str: string, num: string, word: string, kw: string): Lang => ({re: new RegExp(`(${com})|(${str})|(${num})|(${word})`, 'gm'), kw: words(kw)})

const JS = lang(
  // In a URL pattern an escaped slash can sit just before the closing slash or a * without starting a comment.
  String.raw`(?<!\\)\/(?:\/[^\n]*|\*[\s\S]*?(?:\*\/|${END}))`,
  String.raw`"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|` + '`' + String.raw`(?:\\[\s\S]|[^\\` + '`' + String.raw`])*` + '`?',
  // A BigInt's n follows any base: 0xFFn, 0b1010n and 0o17n as well as 255n.
  String.raw`\b(?:0[xXbBoO][\da-fA-F_]+n?|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?n?)\b`,
  String.raw`[A-Za-z_$][\w$]*`,
  'abstract as async await break case catch class const continue debugger declare default delete do else enum export extends false finally for from function get if implements import in instanceof interface keyof let new null of private protected public readonly return satisfies set static super switch this throw true try type typeof undefined var void while with yield',
)
const PY = lang(
  '#[^\\n]*',
  String.raw`[rRbBuUfF]{0,2}(?:"""[\s\S]*?(?:"""|${END})|'''[\s\S]*?(?:'''|${END})|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)`,
  String.raw`\b(?:0[xXbBoO][\da-fA-F_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?j?)\b`,
  String.raw`[A-Za-z_]\w*`,
  'False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda match case nonlocal not or pass raise return try while with yield self',
)
const SH = lang(
  // A # starts a comment only at a line's start or after a space ($# and ${#x} are not).
  String.raw`(?:^|(?<=[\s;]))#[^\n]*`,
  String.raw`"(?:\\[\s\S]|[^"\\])*"?|'[^']*'?`,
  String.raw`\b\d+\b`,
  String.raw`[A-Za-z_][\w-]*`,
  'if then else elif fi for while until do done case esac in function select return exit export local readonly unset source alias cd echo set shift break continue true false',
)
const JSON_ = lang(
  String.raw`\/\/[^\n]*`,
  String.raw`"(?:\\.|[^"\\\n])*"?`,
  String.raw`-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b`,
  String.raw`[A-Za-z_]\w*`,
  'true false null',
)

const LANGS: Record<string, Lang> = {
  ts: JS, tsx: JS, js: JS, jsx: JS, typescript: JS, javascript: JS,
  py: PY, python: PY,
  sh: SH, bash: SH, zsh: SH, shell: SH,
  json: JSON_,
}
const CLASS = ['', 'tok-com', 'tok-str', 'tok-num'] as const

/** The block's text as plain words and coloured spans; the text alone when its language is not one we colour. */
export function highlight(text: string, langWord?: string): ReactNode {
  // Own keys only: a fence word from a reply like `constructor` or `__proto__` must not read a built-in property.
  const key = langWord?.toLowerCase()
  const l = key && Object.prototype.hasOwnProperty.call(LANGS, key) ? LANGS[key] : undefined
  if (!l) return text
  const out: ReactNode[] = []
  let plain = ''
  let last = 0
  const re = new RegExp(l.re.source, l.re.flags)
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m[0] === '') {
      re.lastIndex++
      continue
    }
    plain += text.slice(last, m.index)
    last = m.index + m[0].length
    const g = m[1] !== undefined ? 1 : m[2] !== undefined ? 2 : m[3] !== undefined ? 3 : 4
    const cls = g === 4 ? (l.kw.has(m[0]) ? 'tok-kw' : '') : CLASS[g]
    if (!cls) {
      plain += m[0]
      continue
    }
    if (plain) out.push(plain)
    plain = ''
    out.push(createElement('span', {key: out.length, className: cls}, m[0]))
  }
  plain += text.slice(last)
  if (plain) out.push(plain)
  return out
}
