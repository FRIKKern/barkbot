// Share's text: the open conversation as plain text, one block per message. Each block opens with
// '<who>, <time>:' (the time names its year only when that is not this year; only '<who>:' when the
// row has no readable time), then each sent picture or file as its name in brackets ('[picture]' for
// a picture with no name), then its words. An answered question's card gives its question under the
// bot, then a 'You, <time>:' block with the chosen letter and label, so a paste shows who chose. An
// empty conversation gives '' (Share copies nothing). An Allow or Deny answered is a 'You, <time>:'
// block alone, 'Allowed: run a command'.
import type {Bubble} from './useConversation'
import {blocks, MARK} from '../components/Transcript'

type Answered = NonNullable<Bubble['answered']>
const chose = (a: Answered) => (a.decision ? `${a.decision === 'allow' ? 'Allowed' : 'Denied'}: ${a.question}` : `${a.letter}. ${a.label}`)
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
  plain(bubbles, bot, (who, t) => `**${who}**${t ? `, ${t}` : ''}`, '\n\n')

// Share's formatted form: the same blocks as shareText, each '<who>, <time>:' line in bold, and each
// reply's markdown drawn as the transcript draws it (components/Transcript.tsx blocks and MARK):
// headings, lists, tables, quotes, bold, italic, struck words, code spans and blocks, web links. Your
// own message stays as typed. Every word is escaped, so a reply holding '<script>' pastes as words.
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const lines = (s: string) => esc(s).replace(/\n/g, '<br>')
const web = (url: string) => /^https?:\/\//i.test(url)
const a = (href: string, words: string) => `<a href="${esc(href)}">${esc(words)}</a>`
function inline(text: string): string {
  return text
    .split(MARK)
    .map((part, j) => {
      if (/^\\[!-\/:-@\[-`{-~]$/.test(part)) return esc(part.slice(1))
      const auto = /^<(https?:\/\/[^\s<>]+)>$/i.exec(part)
      if (auto) return a(auto[1], auto[1])
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return `<strong>${esc(part.slice(2, -2))}</strong>`
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) return `<code>${esc(part.slice(1, -1))}</code>`
      if (j % 2 && /^~~.+~~$/.test(part)) return `<del>${inline(part.slice(2, -2))}</del>`
      if (j % 2 && /^([*_]).+\1$/.test(part)) return `<em>${inline(part.slice(1, -1))}</em>`
      const md = /^!?\[([^\]]*)\]\(([^)\s]+)\)$/.exec(part)
      if (md && web(md[2])) return a(md[2], md[1] || 'image')
      if (!md && web(part)) return a(part, part)
      return lines(part)
    })
    .join('')
}
type Block = ReturnType<typeof blocks>[number]
type List = Extract<Block, {kind: 'ul' | 'ol'}>
const list = (l: List): string => {
  const items = l.items.map((t) => `<li>${t.done === undefined ? '' : t.done ? '\u2611 ' : '\u2610 '}${inline(t.text)}${t.lists.map((c) => (c.kind === 'pre' ? `<pre><code>${esc(c.text)}</code></pre>` : list(c))).join('')}</li>`).join('')
  return l.kind === 'ul' ? `<ul>${items}</ul>` : `<ol start="${l.start}">${items}</ol>`
}
// A centred or right column keeps its side in the pasted table.
const at = (a: string | undefined) => (a ? ` align="${a}"` : '')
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
              ? `<table><thead><tr>${b.head.map((t, j) => `<th${at(b.align[j])}>${inline(t)}</th>`).join('')}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((t, j) => `<td${at(b.align[j])}>${inline(t)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
              : list(b)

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
      const words = !text ? '' : b.role === 'user' ? `<p>${lines(text)}</p>` : blocks(text).map(block).join('')
      return `<p><strong>${esc(head(who, t))}</strong></p>${top.length ? `<p>${lines(top.join('\n'))}</p>` : ''}${words}${you}`
    })
    .join('')
}

// Puts text on the clipboard and answers whether it got there. Given an HTML form too, and where the
// browser has ClipboardItem, both go as one item (a rich editor pastes the HTML, a plain field the text). Where the page has no clipboard API
// (BarkBot over plain http from another computer) or it refuses, a hidden textarea and the old copy
// command, as a code block's Copy does (components/Transcript.tsx).
export async function copyText(text: string, html?: string): Promise<boolean> {
  try {
    if (html && typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard?.write === 'function')
      await navigator.clipboard.write([new ClipboardItem({'text/plain': new Blob([text], {type: 'text/plain'}), 'text/html': new Blob([html], {type: 'text/html'})})])
    else await navigator.clipboard.writeText(text)
    return true
  } catch {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none'
    document.body.append(area)
    area.select()
    try {
      return document.execCommand('copy')
    } catch {
      return false
    } finally {
      area.remove()
    }
  }
}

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
