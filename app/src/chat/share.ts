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

export function shareText(bubbles: Bubble[], bot: string): string {
  return bubbles
    .map((b) => {
      const who = b.role === 'user' ? 'You' : bot || 'Bot'
      const t = when(b.at)
      const names = [...(b.images ?? []).map((_, i) => b.imageNames?.[i] || 'picture'), ...(b.files ?? []).map((f) => f.name)]
      const a = b.answered
      const lines = [...names.map((n) => `[${n}]`), ...asked(a), ...(b.text.trim() ? [b.text.trim()] : [])]
      const own = lines.length ? `${head(who, t)}\n${lines.join('\n')}` : ''
      return a ? [own, `${head('You', t)}\n${chose(a)}`].filter(Boolean).join('\n\n') : own
    })
    .filter(Boolean)
    .join('\n\n')
}

// Command+S's file (Shell.tsx): the same messages as Markdown, each opening with a '**<who>**, <time>'
// line, then its sent pictures and files as names in brackets, then its words: a reply's markdown as
// the bot wrote it, your words as typed. An answered question gives its question, then a '**You**'
// block with the chosen letter. An empty conversation gives '' (nothing is saved).
const mdHead = (who: string, t: string | null) => `**${who}**${t ? `, ${t}` : ''}`
export function shareMarkdown(bubbles: Bubble[], bot: string): string {
  return bubbles
    .flatMap((b) => {
      const who = b.role === 'user' ? 'You' : bot || 'Bot'
      const t = when(b.at)
      const names = [...(b.images ?? []).map((_, i) => b.imageNames?.[i] || 'picture'), ...(b.files ?? []).map((f) => f.name)]
      const a = b.answered
      const parts = [...names.map((n) => `[${n}]`), ...asked(a), ...(b.text.trim() ? [b.text.trim()] : [])]
      return [...(parts.length ? [[mdHead(who, t), ...parts].join('\n\n')] : []), ...(a ? [`${mdHead('You', t)}\n\n${chose(a)}`] : [])]
    })
    .join('\n\n')
}
// The saved file's name: '<bot> <YYYY-MM-DD>.md' on the local day, with / \ : made -.
export function saveName(bot: string, day = new Date()): string {
  const d = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
  return `${(bot || 'Bot').replace(/[/\\:]/g, '-')} ${d}.md`
}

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
  const items = l.items.map((t) => `<li>${t.done === undefined ? '' : t.done ? '\u2611 ' : '\u2610 '}${inline(t.text)}${t.lists.map(list).join('')}</li>`).join('')
  return l.kind === 'ul' ? `<ul>${items}</ul>` : `<ol start="${l.start}">${items}</ol>`
}
const block = (b: Block): string =>
  b.kind === 'p'
    ? `<p>${inline(b.text)}</p>`
    : b.kind === 'h'
      ? `<h${b.level}>${inline(b.text)}</h${b.level}>`
      : b.kind === 'hr'
        ? '<hr>'
        : b.kind === 'quote'
          ? `<blockquote>${inline(b.text)}</blockquote>`
          : b.kind === 'pre'
            ? `<pre><code>${esc(b.text)}</code></pre>`
            : b.kind === 'table'
              ? `<table><thead><tr>${b.head.map((t) => `<th>${inline(t)}</th>`).join('')}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((t) => `<td>${inline(t)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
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
