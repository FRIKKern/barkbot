// Share's text: the open conversation as plain text, one block per message. Each block opens with
// '<who>, <time>:' (the time names its year only when that is not this year; only '<who>:' when the
// row has no readable time), then each sent picture or file as its name in brackets ('[picture]' for
// a picture with no name), then its words. An answered question's card gives its question under the
// bot, then a 'You, <time>:' block with one line per choice, lettered where known. An
// empty conversation gives '' (Share copies nothing). An Allow or Deny answered is a 'You, <time>:'
// block alone, 'Allowed: run a command'.
import type {Bubble} from './useConversation'
import {blocks, MARK, MD_LINK} from '../components/Transcript'
import {closes, filled} from '../components/blocks'
import {ownParts} from '../components/ownParts'
import {answerLines} from './answer-lines'
import {codeText, inlineSpans} from './inline-spans'
import {markdownHref} from './link-address'

type Answered = NonNullable<Bubble['answered']>
const chose = (a: Answered) => (a.decision ? `${a.decision === 'allow' ? 'Allowed' : 'Denied'}: ${a.question}` : answerLines(a))
const asked = (a: Answered | undefined) => (a && !a.decision ? [a.question] : [])

const head = (who: string, t: string | null) => `${who}${t ? `, ${t}` : ''}:`
const when = (iso?: string): string | null => {
  if (!iso) return null
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return null
  const year = d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined
  return d.toLocaleString('en-US', {year, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'})
}

// One block per message as shareText describes; `top` writes a block's '<who>, <time>' line and
// `gap` comes between that line, each bracketed name, the question and the words.
function plain(bubbles: Bubble[], bot: string, top: (who: string, t: string | null) => string, gap: string): string {
  return bubbles
    .map((b) => {
      const who = b.role === 'user' ? 'You' : bot || 'Bot'
      const t = when(b.at)
      const names = [...(b.images ?? []).map((_, i) => b.imageNames?.[i] || 'picture'), ...(b.files ?? []).map((f) => f.name)]
      const a = b.answered
      const lines = [...names.map((n) => `[${n}]`), ...asked(a), ...(b.text.trim() ? [b.text.trim()] : [])]
      const own = lines.length ? [top(who, t), ...lines].join(gap) : ''
      return a ? [own, [top('You', t), chose(a)].join(gap)].filter(Boolean).join('\n\n') : own
    })
    .filter(Boolean)
    .join('\n\n')
}

export const shareText = (bubbles: Bubble[], bot: string): string => plain(bubbles, bot, head, '\n')

// Command+S's file: the same blocks, each opening '**<who>**, <time>' on a line of its own, every
// part a paragraph of its own, a reply's markdown kept as the bot wrote it and your words as typed.
// An empty conversation gives '' (nothing is saved).
export const shareMarkdown = (bubbles: Bubble[], bot: string): string =>
  plain(bubbles.map((b) => {
    const mark = /^\s*[ \t](`{3,}(?=[^`\r\n]*(?:[\r\n]|$))|~{3,})/.exec(b.text)?.[1]
    if (b.role === 'user' || !mark) return b
    const parts = b.text.trim().split(/(\r\n?|\n)/)
    const end = parts.findIndex((line, i) => i > 0 && closes(mark, line))
    if (end >= 0) parts[end] = parts[end].trimStart()
    return {...b, text: parts.join('')}
  }), bot, (who, t) => `**${who}**${t ? `, ${t}` : ''}`, '\n\n')

// Share's formatted form: the same blocks as shareText, each '<who>, <time>:' line in bold, and each
// reply's markdown drawn as the transcript draws it (components/Transcript.tsx blocks and MARK):
// headings, lists, tables, quotes, bold, italic, struck words, code spans and blocks, web links. Your
// own message stays as typed. Every word is escaped, so a reply holding '<script>' pastes as words.
// As in the transcript (Inline), the words of a bold run or a link keep their own marks (**`npm test`**,
// [`api.ts`](url), **[docs](url)**), and inside a link's words a link stays text, so links never nest.
// In a table cell (`br`), <br>, <br/> or <br /> breaks the line as in the transcript (Inline's br); inside
// a `code` span, or outside a table, it stays words.
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const BR = /<br\s*\/?>/i
const lines = (s: string, br = false) => (br ? s.split(BR) : [s]).map((x) => esc(x).replace(/\n/g, '<br>')).join('<br>')
const ANGLE_URL = /^<(https?:\/\/[^\s<>]+)>$/i
const web = (url: string) => /^https?:\/\//i.test(url)
const a = (href: string, words: string) => `<a href="${esc(href)}">${esc(words)}</a>`
function inline(text: string, inLink = false, br = false): string {
  return inlineSpans(text, MARK)
    .map((part, j) => {
      if (/^\\[!-\/:-@\[-`{-~]$/.test(part)) return esc(part.slice(1))
      const auto = ANGLE_URL.exec(part)
      if (auto && !inLink) return a(auto[1], auto[1])
      if (j % 2 && part.startsWith('**')) return `<strong>${inline(part.slice(2, -2), inLink, br)}</strong>`
      if (j % 2 && part.startsWith('`')) {
        const code = codeText(part)
        // A pasted code span has no bubble to preserve repeated spaces, edge spaces or tabs.
        const style = /^ | $| {2}|\t/.test(code) ? ' style="white-space: pre-wrap"' : ''
        return `<code${style}>${esc(code)}</code>`
      }
      if (j % 2 && /^~~.+~~$/.test(part)) return `<del>${inline(part.slice(2, -2), inLink, br)}</del>`
      if (j % 2 && /^([*_]).+\1$/.test(part)) return `<em>${inline(part.slice(1, -1), inLink, br)}</em>`
      if (inLink) return lines(part, br)
      const md = j % 2 ? MD_LINK.exec(part) : null
      if (md) {
        const href = ANGLE_URL.exec(md[2])?.[1] ?? md[2]
        if (web(href)) return `<a href="${esc(markdownHref(href))}">${md[1] ? inline(md[1], true, br) : 'image'}</a>`
      }
      if (j % 2 && !md && web(part)) return a(part, part)
      return lines(part, br)
    })
    .join('')
}
type Block = ReturnType<typeof blocks>[number]
type List = Extract<Block, {kind: 'ul' | 'ol'}>
const list = (l: List): string => {
  const items = l.items.map((t) => {
    // The task box replaces the bullet. A paste has no transcript.css to hide it.
    const start = t.done === undefined ? '<li>' : `<li style="list-style-type: none">${t.done ? '\u2611' : '\u2610'} `
    return `${start}${inline(t.text)}${t.lists.map((c) => (c.kind === 'pre' ? `<pre><code>${esc(c.text)}</code></pre>` : c.kind === 'p' ? `<p>${inline(c.text)}</p>` : list(c))).join('')}</li>`
  }).join('')
  return l.kind === 'ul' ? `<ul>${items}</ul>` : `<ol start="${l.start}">${items}</ol>`
}
// A centred or right column keeps its side in the pasted table.
const at = (a: string | undefined) => (a ? ` align="${a}"` : '')
// A row with fewer cells than the header is filled as the transcript fills it (blocks.ts filled).
const tableRow = (b: Extract<Block, {kind: 'table'}>) => (row: string[]) => {
  const {cells, across} = filled(row, b.head.length)
  return `<tr>${cells.map((t, j) => `<td${across && j === row.length ? ` colspan="${across}"` : ''}${at(b.align[j])}>${inline(t, false, true)}</td>`).join('')}</tr>`
}
const block = (b: Block): string =>
  b.kind === 'p'
    ? `<p>${inline(b.text)}</p>`
    : b.kind === 'h'
      ? `<h${b.level}>${inline(b.text)}</h${b.level}>`
      : b.kind === 'hr'
        ? '<hr>'
        : b.kind === 'quote'
          ? `<blockquote>${blocks(b.text).map(block).join('')}</blockquote>`
          : b.kind === 'pre'
            ? `<pre><code>${esc(b.text)}</code></pre>`
            : b.kind === 'table'
              ? `<table><thead><tr>${b.head.map((t, j) => `<th${at(b.align[j])}>${inline(t, false, true)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(tableRow(b)).join('')}</tbody></table>`
              : list(b)

// As on screen, only a closed fence makes code in your own message. Keep the original
// indentation and line breaks in the words around it, without reading them as markdown.
const ownHtml = (text: string) =>
  ownParts(text).map((p) => p.kind === 'pre' ? block(p) : `<p style="white-space: pre-wrap">${lines(p.text)}</p>`).join('')

// One reply's words alone, drawn as above: what Share puts under the bot's name, and what Copy on that reply
// puts beside its markdown (components/MessageActions.tsx).
export const replyHtml = (text: string): string => blocks(text).map(block).join('')

export function shareHtml(bubbles: Bubble[], bot: string): string {
  return bubbles
    .map((b) => {
      const who = b.role === 'user' ? 'You' : bot || 'Bot'
      const t = when(b.at)
      const names = [...(b.images ?? []).map((_, i) => b.imageNames?.[i] || 'picture'), ...(b.files ?? []).map((f) => f.name)]
      const q = b.answered
      const top = [...names.map((n) => `[${n}]`), ...asked(q)]
      const text = b.text.trim()
      const you = q ? `<p><strong>${esc(head('You', t))}</strong></p><p>${lines(chose(q))}</p>` : ''
      if (!top.length && !text) return you
      const words = !text ? '' : b.role === 'user' ? ownHtml(b.text) : replyHtml(b.text)
      return `<p><strong>${esc(head(who, t))}</strong></p>${top.length ? `<p>${lines(top.join('\n'))}</p>` : ''}${words}${you}`
    })
    .join('')
}

// Copy to the clipboard, with the copy command's fallback (it hands the focus back itself): chat/copy-text.ts.
export {copyText} from './copy-text'

// The system share sheet (Messages, Mail, Notes), where a phone or tablet offers one: the browser has
// navigator.share and the main pointer is coarse. Answers 'shared', 'cancelled' (the person closed the
// sheet; Share then says nothing) or 'none' (a computer, no sheet here, or the sheet failed), when
// Share copies instead.
export async function shareSheet(text: string, title: string): Promise<'shared' | 'cancelled' | 'none'> {
  if (typeof navigator.share !== 'function' || !window.matchMedia('(pointer: coarse)').matches) return 'none'
  try {
    await navigator.share({title, text})
    return 'shared'
  } catch (e) {
    return e instanceof DOMException && e.name === 'AbortError' ? 'cancelled' : 'none'
  }
}
