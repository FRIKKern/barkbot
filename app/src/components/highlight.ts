// A reply's code block in colour (Transcript.tsx CodeBlock, styles/transcript.css .tok-*): a small tokenizer
// per language, no dependency. Comments and strings match first, so a keyword inside one stays plain;
// a word is taken whole, so a keyword inside a longer name stays plain too. Any other language, or a
// bare fence, is the text as it was. The spans hold the text as is, so the block reads and copies the same.
import {createElement, type ReactNode} from 'react'

type Lang = {comment?: string; string: string; number: string; keywords: string[]}

const JS: Lang = {
  comment: String.raw`\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)`,
  string: String.raw`"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|` + '`' + String.raw`(?:\\[\s\S]|[^` + '`' + String.raw`\\])*` + '`?',
  number: String.raw`\b(?:0[xX][\da-fA-F_]+|0[bBoO][\d_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)n?\b`,
  keywords: ('as async await break case catch class const continue debugger default delete do else enum export extends false finally for from ' +
    'function if implements import in instanceof interface let new null of private protected public readonly return static super switch this ' +
    'throw true try type typeof undefined var void while yield').split(' '),
}
const PY: Lang = {
  comment: '#[^\\n]*',
  string: String.raw`[rRbBuUfF]{0,2}(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)`,
  number: String.raw`\b(?:0[xX][\da-fA-F_]+|0[bBoO][\d_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?j?)\b`,
  keywords: ('False None True and as assert async await break class continue def del elif else except finally for from global if import in ' +
    'is lambda nonlocal not or pass raise return try while with yield match case').split(' '),
}
const SH: Lang = {
  // A # starts a comment only at a word's start: $# and a#b are not comments.
  comment: String.raw`(?<![^\s;|&(])#[^\n]*`,
  string: String.raw`"(?:\\[\s\S]|[^"\\])*"?|'[^']*'?`,
  number: String.raw`\b\d+\b`,
  keywords: 'if then else elif fi for while until do done case esac function in select return export local readonly unset'.split(' '),
}
const JSON_: Lang = {
  string: String.raw`"(?:\\.|[^"\\\n])*"?`,
  number: String.raw`-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b`,
  keywords: ['true', 'false', 'null'],
}

const LANGS: Record<string, Lang> = {ts: JS, tsx: JS, js: JS, jsx: JS, json: JSON_, py: PY, python: PY, sh: SH, bash: SH, zsh: SH, shell: SH}

const compiled = new Map<Lang, RegExp>()
function pattern(l: Lang): RegExp {
  let re = compiled.get(l)
  if (!re) {
    // Groups: 1 comment, 2 string, 3 number, 4 a whole word (a keyword or not).
    re = new RegExp(`(${l.comment ?? '(?!)'})|(${l.string})|(${l.number})|([A-Za-z_$][\\w$]*)`, 'g')
    compiled.set(l, re)
  }
  return re
}

/** The block's text as plain strings and coloured spans (tok-k keyword, tok-s string, tok-n number, tok-c comment). */
export function highlight(text: string, lang?: string): ReactNode {
  const l = lang ? LANGS[lang.toLowerCase()] : undefined
  if (!l) return text
  const keywords = new Set(l.keywords)
  const out: ReactNode[] = []
  let at = 0
  const span = (cls: string, s: string) => out.push(createElement('span', {key: out.length, className: cls}, s))
  for (const m of text.matchAll(pattern(l))) {
    const kind = m[1] !== undefined ? 'tok-c' : m[2] !== undefined ? 'tok-s' : m[3] !== undefined ? 'tok-n' : keywords.has(m[0]) ? 'tok-k' : null
    if (!kind || !m[0]) continue
    const i = m.index ?? 0
    if (i > at) out.push(text.slice(at, i))
    span(kind, m[0])
    at = i + m[0].length
  }
  if (at < text.length) out.push(text.slice(at))
  return out
}
