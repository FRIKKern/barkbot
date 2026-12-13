// The conversation: a time row, the bubbles, and the working line, pinned to the bottom while
// anything lands (measured on the oracle: 0 pt from the bottom on every frame).
import {createElement, Fragment, memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactElement, type ReactNode} from 'react'
import type {Answers, Ask, Bubble, Working} from '../chat/useConversation'
import {filler} from '../chat/turn'
import {dayWord} from '../chat/when'
import {AnsweredCard, AskDiff, FileCard, PictureTiles, QuestionCard, scenePictureName} from './Cards'
import {numberSame} from './fileNumbers'
import {OwnText, web} from './OwnText'
import {CodeBlock} from './CodeBlock'
import {MessageActions} from './MessageActions'
import {QuoteSelection} from './QuoteSelection'
import {keep, keptAt, keyOf, rowOf, topOf, type Kept} from '../chat/scroll-kept'
import {firstUnseen, heardLive, markSeen, markSeenAt, seenAt, seenSeq} from '../chat/seen'
import {statusLine} from '../chat/status-line'
import {cancelCentering, onReveal, showRow} from './reveal'

/** A message as lengths only (O2): what a gate scene holds (gate/transcripts.ts). */
export type SceneBubble = {role: 'user' | 'assistant'; paras: {len: number; height?: number; marks?: {tag: 'strong' | 'code'; len: number}[]}[]}
/** A card in a gate scene (scripts/lib/cards.mjs sceneCard): a question waiting (choices) or answered. */
export type SceneCard =
  | {card: 'question'; question: string | null; choices?: string[]; answered?: {letter: string; label: string}}
  | {card: 'file'; files: {name: string; size: number}[]}
  | {card: 'pictures'; count: number}
  /** The oracle's time row between messages, by the clock it reads ("11:31 PM", today): fromScene times the messages by it, and laterRow draws the row. */
  | {card: 'time'; time: string}
export type SceneRow = SceneBubble | SceneCard

/** A scene's conversation: its bubbles and answered cards, and the question still waiting (the last row), as the live page holds them. */
export function fromScene(rows: SceneRow[]): {bubbles: Bubble[]; ask: Ask | null} {
  const last = rows.at(-1)
  const waiting = last && 'card' in last && last.card === 'question' && last.choices ? last : null
  const ask: Ask | null = waiting ? {id: 'scene-ask', what: 'ask you something', detail: null, answering: null, questions: [{question: waiting.question ?? '', header: null, multi: false, options: (waiting.choices ?? []).map((label) => ({label, description: null}))}]} : null
  // A file or picture card belongs to the message under it, as the live page holds it.
  let carried: Pick<Bubble, 'files' | 'images' | 'imageNames'> = {}
  // The messages are timed as the live page's are (Bubble.at): from a time row on, at its clock;
  // before the scene's first one, a day earlier. laterRow then draws the row where the oracle has it.
  const clocks = rows.flatMap((r) => ('card' in r && r.card === 'time' ? [todayAt(r.time)] : []))
  let at = clocks.length ? new Date(Date.parse(clocks[0]) - DAY_MS).toISOString() : undefined
  const bubbles = (waiting ? rows.slice(0, -1) : rows).flatMap((r, i): Bubble[] => {
    if (!('card' in r)) {
      const b = {...fromLengths([r])[0], key: `scene-${i}`, ...carried, ...(at && {at})}
      carried = {}
      return [b]
    }
    if (r.card === 'time') at = todayAt(r.time)
    if (r.card === 'file') carried = {...carried, files: r.files.map((f) => ({name: f.name, size: filler(f.size)}))}
    if (r.card === 'pictures') carried = {...carried, images: Array.from({length: r.count}, (_, j) => `scene:${j}`), imageNames: Array.from({length: r.count}, (_, j) => scenePictureName(j))}
    // A question off screen above (a card cut off at the top) gets placeholder words, one line.
    return r.card === 'question' && r.answered ? [{key: `scene-${i}`, role: 'assistant', text: '', answered: {question: r.question ?? filler(25), ...r.answered}, ...(at && {at})}] : []
  })
  return {bubbles, ask}
}

const DAY_MS = 24 * 3600 * 1000
// "11:31 PM" today, as an ISO time: a scene's time row reads "Today" wherever and whenever the gate runs.
const todayAt = (clock: string) => {
  const [, h, m, pm] = /^(\d+):(\d+) (AM|PM)$/.exec(clock) ?? [, '12', '0', 'PM']
  const d = new Date()
  d.setHours((Number(h) % 12) + (pm === 'PM' ? 12 : 0), Number(m), 0, 0)
  return d.toISOString()
}

/** Placeholder words of the captured lengths, bold runs and code spans (one word, like a path) in their order. */
export function fromLengths(list: SceneBubble[]): Bubble[] {
  const para = ({len, marks = []}: SceneBubble['paras'][number]) => {
    let rest = len - marks.reduce((n, m) => n + m.len, 0)
    let out = ''
    marks.forEach((m, i) => {
      const seg = Math.floor(rest / (marks.length + 1 - i))
      rest -= seg
      out += words(seg, i > 0, true) + (m.tag === 'strong' ? `**${filler(m.len)}**` : `\`${filler(m.len).replaceAll(' ', '_')}\``)
    })
    return out + words(rest, marks.length > 0, false)
  }
  return list.map((b, i) => ({key: `scene-${i}`, role: b.role, text: b.paras.map(para).join('\n\n'), heights: b.paras.map((p) => p.height ?? 0)}))
}
// n characters of words, with a space where it meets a mark before or after it.
const words = (n: number, before: boolean, after: boolean) => {
  const pad = (before ? 1 : 0) + (after ? 1 : 0)
  if (n <= pad) return ' '.repeat(Math.max(0, n))
  return (before ? ' ' : '') + filler(n - pad) + (after ? ' ' : '')
}

// A gate scene's paragraph is as tall as the oracle's, whatever its placeholder words do.
const heightStyle = (h?: number) => (h ? {height: h, overflow: 'hidden' as const} : undefined)

// A reply's marks: **bold**, *italic* or _italic_, ~~struck~~, `code`, and links ([words](url), <url> or a bare http(s) address) that
// open in a new tab; a picture ![alt](url) is a link of its alt words ('image' when empty), never an
// img. Any other scheme (javascript:, data:) stays text. A backslash before a
// punctuation mark (\*, \_) shows the mark alone. A bare address keeps a (...) pair inside it
// (wiki/Bash_(Unix_shell)) but ends before a ) it did not open, as in "(see https://example.com/a)".
// A [words](url) address keeps a (...) pair too, so [Foo](https://en.wikipedia.org/wiki/Foo_(bar)) opens Foo_(bar).
// An italic or struck mark needs a word edge outside it and no space just inside, so snake_case_name,
// a_b_c and the lone * in "2 * 3" stay text.
// A [words](url "title") link may carry a quoted title after its address, shown as the link's tooltip.
// A [words](url) or ![alt](url) part: its words, its address, then its title if any.
export const MD_LINK = /^!?\[([^\]]*)\]\(((?:[^()\s]|\([^()\s]*\))+)(?: +"([^"\n]*)")?\)$/
export const MARK = /(\\[!-\/:-@\[-`{-~]|\*\*[^*]+\*\*|(?<![\w*])\*[^*\s](?:[^*\n]*[^*\s])?\*(?![\w*])|(?<!\w)_[^_\s](?:[^_\n]*[^_\s])?_(?!\w)|(?<![\w~])~~[^~\s](?:[^~\n]*[^~\s])?~~(?![\w~])|`[^`]+`|!\[[^\]\n]*\]\((?:[^()\s]|\([^()\s]*\))+(?: +"[^"\n]*")?\)|\[[^\]\n]+\]\((?:[^()\s]|\([^()\s]*\))+(?: +"[^"\n]*")?\)|<https?:\/\/[^\s<>]+>|https?:\/\/(?:[^\s<>()]|\([^\s<>()]*\))*(?:[^\s<>().,;:!?'"]|\([^\s<>()]*\)))/
const link = (href: string, words: ReactNode, key: number, title?: string) => (
  <a key={key} href={href} title={title || undefined} target="_blank" rel="noopener noreferrer">
    {words}
  </a>
)
// The words of a bold run or a link show their own marks (**`npm test`**, [`api.ts`](url));
// inside a link's words a link stays text, so links never nest.
// In a table cell (br), which cannot hold a newline, <br>, <br/> or <br /> breaks the line; inside a `code`
// span it stays text, and no other tag becomes HTML.
const BR = /<br\s*\/?>/i
const plain = (part: string, br: boolean, key: number) => (
  <Fragment key={key}>{br ? part.split(BR).flatMap((s, k) => (k ? [<br key={k} />, s] : [s])) : part}</Fragment>
)
export function Inline({text, inLink = false, br = false}: {text: string; inLink?: boolean; br?: boolean}) {
  return (
    <>
      {text.split(MARK).map((part, j): ReactNode => {
        if (/^\\[!-\/:-@\[-`{-~]$/.test(part)) return <Fragment key={j}>{part.slice(1)}</Fragment>
        const auto = /^<(https?:\/\/[^\s<>]+)>$/i.exec(part)
        if (auto && !inLink) return link(auto[1], auto[1], j)
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={j}><Inline text={part.slice(2, -2)} inLink={inLink} br={br} /></strong>
        if (part.startsWith('`') && part.endsWith('`') && part.length > 2) return <code key={j}>{part.slice(1, -1)}</code>
        if (j % 2 && /^~~.+~~$/.test(part)) return <del key={j}><Inline text={part.slice(2, -2)} inLink={inLink} br={br} /></del>
        if (j % 2 && /^([*_]).+\1$/.test(part)) return <em key={j}><Inline text={part.slice(1, -1)} inLink={inLink} br={br} /></em>
        if (inLink) return plain(part, br, j)
        const md = MD_LINK.exec(part)
        if (md && web(md[2])) return link(md[2], md[1] ? <Inline text={md[1]} inLink br={br} /> : 'image', j, md[3])
        if (!md && web(part)) return link(part, part, j)
        return plain(part, br, j)
      })}
    </>
  )
}

type Pre = {kind: 'pre'; text: string; lang?: string}
type Block = {kind: 'p'; text: string} | Pre | {kind: 'h'; level: 1 | 2 | 3 | 4 | 5 | 6; text: string} | {kind: 'hr'} | {kind: 'quote'; text: string} | List | {kind: 'table'; head: string[]; rows: string[][]; align: Align[]}
// A list item holds its words and the lists indented under it ("1. step" then "   - detail");
// a "- [ ] " or "- [x] " item is a task, open or done ("[ ]" anywhere else stays text). A ``` fence
// indented under an item ("1. Install:" then "   ```sh") is that item's code block, kept in order with its lists.
type List = {kind: 'ul' | 'ol'; start: number; items: {text: string; lists: (List | Pre)[]; done?: boolean}[]}
const ITEM = {ul: /^\s*[-*+] (.*)$/, ol: /^\s*(\d+)[.)] (.*)$/}
const TASK = /^\[([ xX])\] (.*)$/
// A table: "| a | b |" lines, the first with a "|---|---|" line under it; without that line they stay text.
// A rule cell ":---:" centres its column and "---:" puts it right; "---" and ":---" leave it left.
type Align = 'center' | 'right' | undefined
const align = (cell: string): Align => (/-:$/.test(cell) ? (cell.startsWith(':') ? 'center' : 'right') : undefined)
const ROW = /^\s*\|.*\|\s*$/
const RULE = /^\s*\|(\s*:?-+:?\s*\|)+\s*$/
// A "# " to "###### " line is a heading (seven marks stay text); a line of only --- or *** is a rule.
const HEAD = /^\s*(#{1,6}) +(.*?)\s*$/
const HR = /^\s*(-{3,}|\*{3,})\s*$/
// A run of ">" lines is one quote, each line losing one ">" and the space after it (">text" too);
// ">> inner" keeps "> inner", a quote in the quote. A ">" mid-line stays text.
const QUOTE = /^\s*> ?(.*)$/
// A row parts at its pipes, but not at one inside a `code` span or after a backslash; "\|" shows as "|".
const PIECE = /(`+).+?\1(?!`)|\\.|[^|]|\|/g
const cells = (line: string) => {
  const out = ['']
  for (const [piece] of line.trim().slice(1, -1).matchAll(PIECE)) {
    if (piece === '|') out.push('')
    else out[out.length - 1] += piece
  }
  return out.map((c) => c.replace(/\\\|/g, '|').trim())
}
// Paragraphs part at a blank line; a run of "- " or "1. " lines is a list; a ``` fence keeps its lines.
export function blocks(text: string): Block[] {
  const out: Block[] = []
  const lines = text.split('\n')
  let para: {kind: 'p'; text: string} | null = null
  // The open lists, outermost first, with each one's indent; any line but a list item, a blank one or an item's indented line closes them.
  let open: {indent: number; list: List; add: (l: List) => void}[] = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const kind = /^\s*```/.test(line) ? 'pre' : HEAD.test(line) ? 'h' : HR.test(line) ? 'hr' : QUOTE.test(line) ? 'quote' : ROW.test(line) && RULE.test(lines[i + 1] ?? '') ? 'table' : ITEM.ul.test(line) ? 'ul' : ITEM.ol.test(line) ? 'ol' : line === '' ? 'gap' : 'p'
    if (kind === 'p') {
      // An indented line under a list item goes on with that item's words, on a line of its own, in the
      // deepest open item it sits further in than; after a blank line it is a paragraph of that item, a blank
      // line before it and its indent gone. Any other line closes the lists.
      const indent = /^\s*/.exec(line)![0].length
      const gap = lines[i - 1] === ''
      const host = indent > 0 && (!gap || line.trim()) ? [...open].reverse().find((o) => o.indent < indent) : undefined
      if (host) {
        host.list.items.at(-1)!.text += `${gap ? '\n\n' : '\n'}${line.trim()}`
        continue
      }
      open = []
      if (para) para.text += `\n${line}`
      else out.push((para = {kind: 'p', text: line}))
      continue
    }
    para = null
    // An indented fence belongs to the deepest open item it sits further in than; the lists under that item close.
    const fence = kind === 'pre' ? /^\s*/.exec(line)![0].length : 0
    const nest = fence > 0 ? [...open].reverse().find((o) => o.indent < fence) : undefined
    if (nest) open = open.slice(0, open.indexOf(nest) + 1)
    else if (kind !== 'ul' && kind !== 'ol' && kind !== 'gap') open = []
    if (kind === 'h') {
      const m = HEAD.exec(line)!
      out.push({kind: 'h', level: m[1].length as 1 | 2 | 3 | 4 | 5 | 6, text: m[2]})
    } else if (kind === 'hr') {
      out.push({kind: 'hr'})
    } else if (kind === 'quote') {
      const quoted: string[] = []
      for (; i < lines.length && QUOTE.test(lines[i]); i++) quoted.push(QUOTE.exec(lines[i])![1])
      out.push({kind: 'quote', text: quoted.join('\n')})
      i--
    } else if (kind === 'pre') {
      const end = lines.findIndex((l, j) => j > i && /^\s*```\s*$/.test(l))
      const stop = end < 0 ? lines.length : end
      // The fence's first word names the snippet's language ("```ts"); a bare fence names none.
      const lang = /^\s*```\s*([^\s`]+)/.exec(line)?.[1]
      // Under an item, its lines lose the fence's indent, so Copy gives "npm i", not "   npm i".
      const lead = new RegExp(`^[ \\t]{0,${fence}}`)
      const pre: Pre = {kind: 'pre', text: lines.slice(i + 1, stop).map((l) => (nest ? l.replace(lead, '') : l)).join('\n'), ...(lang ? {lang} : {})}
      if (nest) nest.list.items.at(-1)!.lists.push(pre)
      else out.push(pre)
      i = stop
    } else if (kind === 'table') {
      const head = cells(line)
      const rule = cells(lines[i + 1]).map(align)
      const rows: string[][] = []
      for (i += 2; i < lines.length && ROW.test(lines[i]); i++) {
        const row = cells(lines[i])
        rows.push(head.map((_, j) => row[j] ?? ''))
      }
      out.push({kind: 'table', head, rows, align: head.map((_, j) => rule[j])})
      i--
    } else if (kind === 'ul' || kind === 'ol') {
      const m = ITEM[kind].exec(line)!
      const task = kind === 'ul' ? TASK.exec(m[1]) : null
      const item: List['items'][number] = task ? {text: task[2], lists: [], done: task[1] !== ' '} : {text: kind === 'ul' ? m[1] : m[2], lists: []}
      const list: List = {kind, start: kind === 'ol' ? Number(m[1]) : 1, items: [item]}
      const indent = /^\s*/.exec(line)![0].length
      while (open.length > 1 && open.at(-1)!.indent > indent) open.pop()
      const top = open.at(-1)
      if (top && top.indent > indent) top.indent = indent
      if (!top) {
        out.push(list)
        open = [{indent, list, add: (l) => out.push(l)}]
      } else if (top.indent < indent) {
        const parent = top.list.items.at(-1)!
        parent.lists.push(list)
        open.push({indent, list, add: (l) => parent.lists.push(l)})
      } else if (top.list.kind === kind) top.list.items.push(item)
      else {
        top.add(list)
        top.list = list
      }
    }
  }
  // An empty reply is one empty paragraph, as it always was (a gate scene may hold one).
  return out.length ? out : [{kind: 'p', text: ''}]
}

/** How long a turn has been going: '12s', '1m 05s'. */
export const elapsed = (ms: number) => {
  const s = Math.floor(ms / 1000)
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
}
/** The working line's running time, from 10 s on, ticking each second. Its own element, never in the
 *  label: Gate B's label moments read .work-label alone. It sits after the label's words by a hidden
 *  copy of them (::before), as the label is placed absolutely. */
function Elapsed({since, after}: {since: number; after: string}) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const ms = now - since
  if (ms < 10_000) return null
  return (
    <span className="work-time" data-after={after} aria-hidden="true">
      {elapsed(ms)}
    </span>
  )
}

// A reply's table box: one wider than the bubble takes the keyboard focus (arrow keys scroll it), named
// by its header cells; one that fits stays out of the tab order, as CodeBlock does.
function TableBox({head, rows, children}: {head: string[]; rows: string[][]; children: ReactNode}) {
  // Measured again when a cell changes (a streaming reply): the box's own size may not.
  const cells = JSON.stringify([head, rows])
  const [wide, setWide] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setWide(el.scrollWidth > el.clientWidth)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [cells])
  const name = `Table: ${head.map((t) => t.replace(/[*`]/g, '').trim()).join(', ')}`
  return (
    <div ref={box} className="table-box" {...(wide ? {tabIndex: 0, role: 'region', 'aria-label': name} : {})}>
      {children}
    </div>
  )
}

// A list, with the lists indented under an item drawn inside that item. A task item draws its box
// (not an input: the bot's list is not the person's to tick).
function ListView({list}: {list: List}) {
  const items = list.items.map((t, j) => (
    <li key={j} dir="auto" className={t.done === undefined ? undefined : 'task'}>
      {t.done !== undefined && <span className="task-box" role="img" aria-label={t.done ? 'Done' : 'Not done'} data-done={t.done || undefined} />}
      <Inline text={t.text} />
      {t.lists.map((l, k) => (l.kind === 'pre' ? <CodeBlock key={k} text={l.text} lang={l.lang} /> : <ListView key={k} list={l} />))}
    </li>
  ))
  return list.kind === 'ul' ? <ul>{items}</ul> : <ol start={list.start}>{items}</ol>
}

// A reply's paragraphs, headings, rules, quotes, lists, tables and code blocks, with its marks. Your own message stays as typed.
// A quote's lines are read the same way, so a list, code block, heading or quote inside it shows formatted.
// A gate scene holds only paragraphs, so its heights still fall one to a paragraph.
// Each paragraph, heading and list item takes its direction from its own words (dir=auto), so an Arabic one reads right to left.
function Rich({text, heights}: {text: string; heights?: number[]}) {
  return (
    <>
      {blocks(text).map((b, i) =>
        b.kind === 'p' ? (
          <p key={i} dir="auto" style={heightStyle(heights?.[i])}>
            <Inline text={b.text} />
          </p>
        ) : b.kind === 'h' ? (
          createElement(`h${b.level}`, {key: i, dir: 'auto'}, <Inline text={b.text} />)
        ) : b.kind === 'hr' ? (
          <hr key={i} />
        ) : b.kind === 'quote' ? (
          <blockquote key={i}>
            <Rich text={b.text} />
          </blockquote>
        ) : b.kind === 'pre' ? (
          <CodeBlock key={i} text={b.text} lang={b.lang} />
        ) : b.kind === 'table' ? (
          <TableBox key={i} head={b.head} rows={b.rows}>
            <table>
              <thead>
                <tr>
                  {b.head.map((t, j) => (
                    <th key={j} style={b.align[j] ? {textAlign: b.align[j]} : undefined}>
                      <Inline text={t} br />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((t, j) => (
                      <td key={j} style={b.align[j] ? {textAlign: b.align[j]} : undefined}>
                        <Inline text={t} br />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </TableBox>
        ) : (
          <ListView key={i} list={b} />
        ),
      )}
    </>
  )
}
// A bubble's reply kept by its words (and heights): blocks() and the code colours run once for it, not on each change.
const Reply = memo(Rich)

// Two bubbles of one speaker in a row close their corners where they meet; a card between them
// parts them (oracle-choice-answered), and so do a message's tiles or file (its bubble is round: -pictures-sent 152).
const joins = (a: Bubble | undefined, b: Bubble) => !!a && !a.answered && a.role === b.role
const hasAttachments = (b?: Bubble) => !!b && ((b.images?.length ?? 0) > 0 || (b.files?.length ?? 0) > 0)

// One row of the conversation: a bubble (its files' row, time row and New line above it), or an
// answered card. Kept while its props hold: a new message in a 2,000-row conversation draws its own
// row and updates its neighbor's corner (scripts/lib/long-transcript.mjs).
// `before`: the nearest earlier bubble with a time; `fresh`: the New line goes above it; `day`: the
// local day, so the time rows' day words are drawn again when it turns (timeOf reads the clock).
// `far`: a row outside the last NEAR messages can skip layout while off screen (transcript.css .far).
const NEAR = 100
type RowProps = {b: Bubble; prev?: Bubble; next?: Bubble; before?: Bubble; fresh: boolean; live: boolean; bot: string; picture?: (id: string) => string | null; day: string; far: boolean}
const Row = memo(function Row({b, prev, next, before, fresh, live, bot, picture, far}: RowProps) {
  if (b.answered)
    return (
      // An answered question: a card in a row of its own, no bubble (oracle-choice-answered, article 134).
      <div role="article" className="turn turn-card" data-key={b.key}>
        <AnsweredCard {...b.answered} />
      </div>
    )
  const later = laterRow(before, b)
  const time = later && timeOf(later) ? later : null
  // A time row parts the speakers itself: the row under it takes no extra space (oracle-file-sent article 79: 2 above).
  const change = prev && prev.role !== b.role && !time ? ' turn-change' : ''
  const attached = hasAttachments(b)
  return (
    <>
      {fresh && (
        <div className="new-line" role="separator" aria-label="New messages">
          <span>New</span>
        </div>
      )}
      {time && (
        <div className="time-row time-later">
          <time dateTime={time}>{timeOf(time)}</time>
        </div>
      )}
      {/* What the message carries, in a row of its own above its bubble (oracle-file-sent 131, -pictures-sent 128). */}
      {attached && (
        <div role="article" className={`turn turn-${b.role} turn-attached${change}${far ? ' far' : ''}`} data-role={b.role} data-key={b.key}>
          {b.files && b.files.length > 0 && (
            <div className="file-stack">
              {/* The card reads the numbered name; the download keeps the name as sent, so note.txt (2) still saves as note.txt. */}
              {numberSame(b.files).map((f, j) => (
                <FileCard key={j} name={f.name} size={f.size} href={f.id && picture ? opened(picture(f.id), b.files![j].name) : null} />
              ))}
            </div>
          )}
          {b.images && b.images.length > 0 && <PictureTiles ids={b.images} names={b.imageNames} kinds={b.imageKinds} picture={picture} />}
        </div>
      )}
      {(b.text || !attached) && (
        // On the live page a written message has Copy (a reply also Quote), shown on hover or focus;
        // tabIndex -1 lets a tap on a touch screen focus the row to show them (MessageActions.tsx).
        <div role="article" data-key={attached ? undefined : b.key} tabIndex={live && b.text.trim() ? -1 : undefined} className={`turn turn-${b.role}${attached ? '' : change}${joins(prev, b) && !attached ? ' group-prev' : ''}${joins(next, b) && !hasAttachments(next) ? ' group-next' : ''}${live && b.text.trim() ? ' has-actions' : ''}${far ? ' far' : ''}`}>
          <div role="article" className={`bubble bubble-${b.role}`} data-role={b.role} data-sending={b.sending ? '' : undefined}>
            <span className="sr-only">{b.role === 'user' ? 'You' : bot}</span>
            <div className="bubble-text">
              {b.role === 'assistant' ? <Reply text={b.text} heights={b.heights} /> : <OwnText text={b.text} style={heightStyle(b.heights?.[0])} />}
            </div>
          </div>
          {live && b.text.trim() && <MessageActions text={b.text} reply={b.role === 'assistant'} />}
        </div>
      )}
    </>
  )
})

// Grok 1.2.3 parts a conversation with a time row where a message comes a while after the one
// before it, and reads that message's time (oracle-file-sent and -pictures-sent: "Today 11:31 PM"
// over the file sent at 23:31:53 local, 3 h 8 min after the last answer at 20:23; -pictures-waiting:
// "Today 8:21 PM" over the day's first send, 5 days after the one before). Sends under a minute
// apart get none (the four sends of each 2026-11-19 take). So the gap is more than a minute and at
// most 3 h 8 min; GAP_MS takes an hour, and a new day parts too.
export const GAP_MS = 3600 * 1000 // a bound, not a measure: the captures say only more than ~1 min and at most 3 h 8 min
export const laterRow = (before: Bubble | undefined, b: Bubble): string | null => {
  if (!before?.at || !b.at) return null
  const [t0, t1] = [Date.parse(before.at), Date.parse(b.at)]
  return t1 - t0 >= GAP_MS || new Date(t0).toDateString() !== new Date(t1).toDateString() ? b.at : null
}

// Null for a time that cannot be read (a stored inserted_at that is not a time): no row, never "Invalid Date".
const timeOf = (iso: string): string | null => {
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return null
  // "Today", "Yesterday", the weekday this week, else "Nov 30" ("Dec 30, 2025" outside this year).
  return `${dayWord(d, new Date())} ${d.toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'})}`
}

// `lift` (gate scenes): where the captured oracle state left its scroll: below 0, the transcript is
// scrolled up that far from its end (gate/transcripts.ts lifts). Only a lift below 0 is drawn: a
// list pinned to its end never leaves its last row above it, so a spacer for a lift above would be
// a look only the gate draws (scripts/check.mjs refuses one). The live page leaves it out: pinned.
// `of`: the live page's bot and the computer its next new conversation is made on (index.tsx's
// chat.host.id, which startChat sends), as data-bot-id / data-host-id. scripts/turn-live.mjs reads
// them before a first message, which no stream can check yet (V1).
// A sent file opens at the route its id names, with its shown name for the download's header
// (routes/api/chat.$id.attachments.$aid.ts takes a name only when it is plainly safe).
export const opened = (url: string | null, name: string) => (url ? `${url}?name=${encodeURIComponent(name)}` : null)

// The oracle draws your bubble when Barkpark takes the send (Gate B times it there, ±150 ms), so a
// bubble still marked sending at the end of the conversation is held back. It keeps its place
// (useConversation.ts), so a reply heard before the take shows it at once, above the reply.
export function landed(all: Bubble[]): Bubble[] {
  let i = all.length
  while (i > 0 && all[i - 1].sending) i--
  return i === all.length ? all : all.slice(0, i)
}

export function Transcript({bot, startedAt, bubbles: all, working, error, picture, ask, onAnswer, onChoose, onRetry, onListen, listening = false, relistened = 0, lift = 0, of, place}: {bot: string; startedAt: string | null; bubbles: Bubble[]; working: Working; error: ReactNode; picture?: (id: string) => string | null; ask?: Ask | null; onAnswer?: (decision: 'allow' | 'deny') => void; onChoose?: (answers: Answers) => void; onRetry?: () => void; onListen?: () => void; listening?: boolean; relistened?: number; lift?: number; of?: {botId: string; hostId: string}; place?: string}) {
  const bubbles = useMemo(() => landed(all), [all])
  const box = useRef<HTMLDivElement>(null)
  const pinned = useRef(true)
  const below = Math.max(0, -lift)
  const pin = (el: HTMLDivElement) => (el.scrollTop = el.scrollHeight - el.clientHeight - below)
  // Jump to latest: the live page only (a gate scene's captured state never changes), drawn while
  // the reader is scrolled up; a dot when a reply lands meanwhile. `jumping` holds it gone while a
  // smooth scroll is on its way down.
  const live = !!of && lift === 0
  // Listen again (useConversation's `listen`): the button keeps the focus while its try is under way. Once
  // the stream opens (`relistened` counts up) the line and its button go: the page says so once, and the
  // focus, if it was on the button and is now nowhere, goes to Prompt, where a reply can be answered.
  const listenButton = useRef<HTMLButtonElement>(null)
  const listenHeld = useRef(false)
  const [listenSaid, setListenSaid] = useState('')
  const relistenedAt = useRef(relistened)
  useEffect(() => {
    if (relistened === relistenedAt.current) return
    relistenedAt.current = relistened
    setListenSaid('Listening for replies again')
    if (!listenHeld.current) return
    listenHeld.current = false
    const now = document.activeElement
    if (!now || now === document.body) box.current?.closest('.convo')?.querySelector<HTMLElement>(':scope > .composer-wrap .prompt')?.focus()
  }, [relistened])
  const [atEnd, setAtEnd] = useState(true)
  const [fresh, setFresh] = useState(false)
  const jumping = useRef(false)
  // `place`: the conversation (scroll-kept.ts). Left scrolled up, it opens at the same bubble and
  // offset once that bubble has replayed and its neighbors have laid out. Left at its end, it pins as before.
  const restore = useRef<Kept | null>(place ? keptAt(place) : null)
  // Restored, the dot waits for the newest bubble seen when it was left, so the replay is not news.
  const seen = useRef<string | undefined>(restore.current?.last)
  const replaying = useRef(!!restore.current?.last)
  // The New line (seen.ts): what was seen of this conversation, read once as it opens; the line goes
  // over the first reply stored after that and stays there, until you send (a user bubble of this
  // page's own) or another conversation opens. `placed`: the opening scroll is settled.
  const own = bubbles.filter((b) => b.role === 'user' && b.key.startsWith('local-')).length
  // `turned`: this page saw a turn of this conversation (Working or a question): the status line's reply is then news (status-line.ts).
  const mark = useRef<{place?: string; seen: number | null; watched: number | null; at: number; own: number; key: string | null; placed: boolean; turned: boolean} | null>(null)
  if (!mark.current || mark.current.place !== place) mark.current = {place, seen: live && place ? seenSeq(place) : null, watched: live && place ? seenAt(place) : null, at: Date.now(), own, key: null, placed: false, turned: false}
  const m = mark.current
  if (ask || (working && !working.leaving && !working.ended)) m.turned = true
  if (own > m.own) m.seen = null
  m.key = m.seen === null ? null : (m.key ?? firstUnseen(bubbles, m.seen, m.at, m.watched))
  const latest = useRef(bubbles)
  latest.current = bubbles
  // Each bubble by its key, so a scroll event names its top bubble without searching them all.
  const byKey = useMemo(() => new Map(bubbles.map((b) => [b.key, b] as const)), [bubbles])
  // Each bubble's nearest earlier bubble with a time (its time row reads it), in one pass: each row
  // sliced every row before it, n squared over 2 for a long conversation.
  const timedBefore = useMemo(() => {
    let last: Bubble | undefined
    return bubbles.map((b) => {
      const before = last
      if (b.at) last = b
      return before
    })
  }, [bubbles])
  // Opening pinned to the end, but never past the New line: when the new replies are taller than
  // the window, the line sits at the top (where the first row sits scrolled to the top) instead.
  const keepLine = (el: HTMLDivElement) => {
    const now = mark.current! // the ResizeObserver's callback is the first render's: read the mark now
    if (!now.key || now.placed || restore.current || !pinned.current) return
    const line = el.querySelector<HTMLElement>('.new-line')
    if (!line) return
    const room = line.getBoundingClientRect().top - el.getBoundingClientRect().top - (parseFloat(getComputedStyle(el).paddingTop) || 0)
    if (room >= 0) return
    now.placed = true
    el.scrollTop += room
    pinned.current = false
    setAtEnd(false)
  }
  // `heard`: a reply heard live is on this conversation's page; it is kept as seen by time (seen.ts)
  // while the tab is visible, as the tab hides, and as you leave. The first render on another
  // conversation still holds the last one's bubbles, so nothing is kept from it.
  const heard = useRef(false)
  const was = useRef(place)
  useEffect(() => {
    const moved = was.current !== place
    was.current = place
    if (moved) heard.current = false
    if (!live || !place || moved) return
    markSeen(place, bubbles)
    heard.current = heardLive(bubbles)
    if (heard.current && document.visibilityState === 'visible') markSeenAt(place)
  }, [bubbles, live, place])
  // The day words of the time rows (timeOf) read the clock at render: a page left open past midnight
  // draws them again then ("Today" turns "Yesterday"), and when its tab comes back, since a sleeping
  // computer's timer fires late. The state is the local day, so a same-day return draws nothing.
  const [day, setDay] = useState(() => new Date().toDateString())
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const redraw = () => {
      const now = new Date()
      setDay(now.toDateString())
      clearTimeout(timer)
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
      timer = setTimeout(redraw, next.getTime() - now.getTime() + 1000)
    }
    const back = () => document.visibilityState === 'visible' && redraw()
    redraw()
    document.addEventListener('visibilitychange', back)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', back)
    }
  }, [])
  useEffect(() => {
    if (!live || !place) return
    const shown = () => {
      markSeen(place, latest.current)
      if (heard.current) markSeenAt(place) // shown: watched now; hidden: watched until now
    }
    document.addEventListener('visibilitychange', shown)
    return () => {
      document.removeEventListener('visibilitychange', shown)
      if (heard.current && document.visibilityState === 'visible') markSeenAt(place)
    }
  }, [live, place])
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const at = restore.current
    const hit = at && bubbles.find((b) => keyOf(b) === at.key)
    const row = hit ? rowOf(el, hit.key) : null
    if (at && row) {
      const shift = () => row.getBoundingClientRect().top - el.getBoundingClientRect().top - at.offset
      pinned.current = false
      el.scrollTop += shift()
      // Bringing the row into view can replace estimated heights above it with actual heights.
      // Align again after that frame, and keep the saved place through updates during replay.
      let frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          if (restore.current !== at) return
          el.scrollTop += shift()
          const remaining = shift()
          const end = Math.abs(el.scrollHeight - el.scrollTop - el.clientHeight - below) < 2
          // After replay, an offset beyond either scroll bound has gone as far as it can.
          if (Math.abs(remaining) < 1 || (!replaying.current && (end && remaining > 0 || el.scrollTop <= 0 && remaining < 0))) restore.current = null
          pinned.current = end && !restore.current
          setAtEnd(end)
        })
      })
      return () => cancelAnimationFrame(frame)
    } else if (pinned.current) pin(el)
    keepLine(el)
  }, [bubbles, working, error, ask])
  useEffect(() => {
    const last = bubbles.at(-1)
    // The replay has landed once the newest bubble seen when it was left is back (kept by keyOf).
    if (replaying.current) {
      const back = bubbles.find((b) => keyOf(b) === seen.current)
      if (!back) return
      replaying.current = false
      seen.current = back.key
      // A kept row that did not come back with it never will: the place is let go, so scrolls are kept again.
      const at = restore.current
      if (at && !bubbles.some((b) => keyOf(b) === at.key)) restore.current = null
    }
    if (pinned.current) seen.current = last?.key
    else if (last?.role === 'assistant' && last.key !== seen.current) setFresh(true)
  }, [bubbles])
  // At the end the button goes, so a jump from the keyboard (the button had the focus) would drop the
  // focus to the page: it goes to Prompt instead, as Send again does.
  const jump = (e: MouseEvent<HTMLButtonElement>) => {
    const el = box.current
    if (!el) return
    cancelCentering(el)
    if (document.activeElement === e.currentTarget) e.currentTarget.closest('.convo')?.querySelector<HTMLElement>(':scope > .composer-wrap .prompt')?.focus()
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    restore.current = null
    jumping.current = true
    pinned.current = true
    setAtEnd(true)
    setFresh(false)
    seen.current = bubbles.at(-1)?.key
    el.scrollTo({top: el.scrollHeight - el.clientHeight, behavior: still ? 'auto' : 'smooth'})
  }
  // Show in conversation (a Library item, reveal.ts): the message's row, let go of the end.
  useEffect(
    () =>
      onReveal((key) => {
        const el = box.current
        const row = el && rowOf(el, key)
        if (!el || !row) return
        pinned.current = false
        jumping.current = false
        restore.current = null
        if (mark.current) mark.current.placed = true
        showRow(el, row)
      }),
    [],
  )
  // Pinned also when the words reflow (a font arrives, a panel opens or closes, the window resizes).
  useLayoutEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => {
      if (pinned.current) pin(el)
      keepLine(el)
    })
    el.dataset.hydrated = '' // the server's HTML is not scrolled; Gate A measures after this
    ro.observe(el)
    if (el.firstElementChild) ro.observe(el.firstElementChild)
    return () => ro.disconnect()
  }, [])
  // Alt+Down and Alt+Up step the focus from message to message ([data-key] rows), Alt+Home and Alt+End
  // go to the first and last; plain arrows still scroll. scripts/lib/message-keys.mjs holds it.
  const stepRows = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.nativeEvent.isComposing || e.defaultPrevented) return
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
    const t = e.target as HTMLElement
    if (t.closest('input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=textbox]')) return
    const el = e.currentTarget
    const rows = [...el.querySelectorAll<HTMLElement>('[data-key]')]
    if (!rows.length) return
    // The row holding the focus, or the one just above it (a message's words sit under its files' row).
    let at = -1
    if (t !== el) for (const [i, r] of rows.entries()) if (r.contains(t) || r.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING) at = i
    const to =
      e.key === 'Home' ? 0 : e.key === 'End' ? rows.length - 1 : e.key === 'ArrowDown' ? Math.min(at + 1, rows.length - 1) : at < 0 ? rows.length - 1 : Math.max(at - 1, 0)
    e.preventDefault()
    restore.current = null
    const row = rows[to]
    if (!row.hasAttribute('tabindex')) row.tabIndex = -1
    row.focus({preventScroll: true})
    row.scrollIntoView({block: 'nearest'})
  }
  // Each row's element, kept by its bubble while its props hold, and given back as it was: React
  // passes an unchanged element by without a look (each new element costs a stack capture in a dev
  // build). A send updates only the rows whose contents, grouping or distance from the end changed.
  const made = useRef(new WeakMap<Bubble, {props: RowProps; el: ReactElement}>())
  const rows = bubbles.map((b, i) => {
    const prev = bubbles[i - 1]
    const next = bubbles[i + 1]
    const before = timedBefore[i]
    const fresh = b.key === m.key
    const far = i < bubbles.length - NEAR
    const had = made.current.get(b)
    const prior = had?.props
    if (prior && prior.prev === prev && prior.next === next && prior.before === before && prior.fresh === fresh &&
        prior.live === live && prior.bot === bot && prior.picture === picture && prior.day === day && prior.far === far) return had.el
    const props: RowProps = {b, prev, next, before, fresh, live, bot, picture, day, far}
    const el = <Row key={b.key} {...props} />
    made.current.set(b, {props, el})
    return el
  })
  return (
    <>
    <div className="transcript" role="log" aria-label="Conversation transcript" tabIndex={0} data-transcript="" data-bot-id={of?.botId} data-host-id={of?.hostId} ref={box} onKeyDown={stepRows} onWheel={() => {
      jumping.current = false
      restore.current = null
      m.placed = true
    }} onTouchStart={() => {
      jumping.current = false
      restore.current = null
      m.placed = true
    }} onScroll={(e) => {
      if (restore.current) return
      const el = e.currentTarget
      const end = Math.abs(el.scrollHeight - el.scrollTop - el.clientHeight - below) < 2
      if (live && place) {
        const t = end ? null : topOf(el)
        const named = (key: string) => {
          const b = byKey.get(key)
          return b ? keyOf(b) : key
        }
        keep(place, t && {...t, key: named(t.key), last: seen.current && named(seen.current)})
      }
      if (jumping.current && !end) return
      jumping.current = false
      pinned.current = end
      setAtEnd(end)
      if (end) setFresh(false)
    }}>
      <div className="column">
        {startedAt && timeOf(startedAt) && (
          <div className="time-row">
            <time dateTime={startedAt}>{timeOf(startedAt)}</time>
          </div>
        )}
        {rows}
        {/* The row waits for the bot's Working state (held); the status line below does not. */}
        {working && !working.held && (
          <div className={`working${working.leaving ? ' leaving' : ''}`} aria-hidden="true">
            <span className="work-mark">
              <span className="work-squash">
                <span className="work-tilt" />
              </span>
            </span>
            <span className={`work-label${working.first ? ' first' : ''}`} key={working.label}>
              {working.label}
            </span>
            <Elapsed key={working.since} since={working.since} after={working.label} />
          </div>
        )}
        {ask?.questions && (
          <div role="article" className="turn turn-card turn-ask">
            <QuestionCard key={ask.id} id={ask.id} bot={bot} questions={ask.questions} locked={!!ask.answering} onChoose={onChoose} />
          </div>
        )}
        {ask && !ask.questions && (
          // The oracle's own approval card is not read yet (Q1): this one is plain on purpose.
          <div className="ask ask-leave" role="group" aria-label={`${bot} asks to ${ask.what}`}>
            <p className="ask-what">
              {bot} asks to {ask.what}
            </p>
            {/* A change to a file shows its lines out and in; a plan reads as a reply does (headings, lists, marks); a command or file's text stays as sent. */}
            {ask.diff ? (
              <AskDiff diff={ask.diff} />
            ) : (
              ask.detail &&
              (ask.markdown ? (
                <div className="ask-detail ask-plan bubble-text">
                  <Rich text={ask.detail} />
                </div>
              ) : (
                <pre className="ask-detail">{ask.detail}</pre>
              ))
            )}
            <div className="ask-buttons">
              <button className="ask-deny" disabled={!!ask.answering} onClick={() => onAnswer?.('deny')}>
                Deny
              </button>
              <button className="ask-allow" disabled={!!ask.answering} onClick={() => onAnswer?.('allow')}>
                Allow
              </button>
            </div>
          </div>
        )}
        {error && (
          <p className="chat-error" role="alert">
            {error}
            {/* A failed run's line: Send again sends the last message once more (useConversation's retry).
                The send clears the line, so the button goes: the focus moves to Prompt first, not to the page. */}
            {onRetry && (
              <button
                type="button"
                className="chat-retry"
                onClick={(e) => {
                  e.currentTarget.closest('.convo')?.querySelector<HTMLElement>(':scope > .composer-wrap .prompt')?.focus()
                  onRetry()
                }}
              >
                Send again
              </button>
            )}
            {/* The stream gave up: Listen again tries it once more, no reload. Pressed, it stays where it is,
                focused and marked busy, until the try is answered (the line says which). */}
            {onListen && (
              <button
                type="button"
                ref={listenButton}
                className="chat-retry chat-listen"
                aria-disabled={listening || undefined}
                onClick={() => {
                  if (listening) return
                  listenHeld.current = document.activeElement === listenButton.current
                  setListenSaid('')
                  onListen()
                }}
              >
                Listen again
              </button>
            )}
          </p>
        )}
        {/* Said aloud, out of sight; a question is said as the oracle says it (oracle-ask-choice: span 291); a reply only when it
            lands while the conversation is open, not one replayed as it opens (status-line.ts). */}
        <div className="sr-status" role="status" aria-live="polite">
          <span>{statusLine(bot, {ask, working, bubbles, live, openedAt: m.at, turned: m.turned})}</span>
        </div>
        {/* Listen again's opening, said once out of sight: its line goes with it, so the alert cannot say it. */}
        {live && (
          <span className="sr-only chat-listen-said" role="status" aria-live="polite">
            {listenSaid}
          </span>
        )}
      </div>
    </div>
    {/* Words selected in one reply: a Quote button just above them (live page only, as Jump to latest).
        Drawn before the dock, so the dock still sits right before the composer (composer.css). */}
    {live && <QuoteSelection within={box} />}
    {/* A dock of no height between the transcript and the composer: the button floats above the composer. */}
    {live && !atEnd && (
      <div className="jump-dock">
        {/* The dot is drawn only; a screen reader hears it as the button's description, the name kept. */}
        <button type="button" className="jump-latest" aria-label="Jump to latest" aria-description={fresh ? 'New reply below' : undefined} title="Jump to latest" data-fresh={fresh ? '' : undefined} onClick={jump}>
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M8 3v10M3.5 8.5 8 13l4.5-4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {fresh && <span className="jump-dot" aria-hidden="true" />}
        </button>
      </div>
    )}
    </>
  )
}
