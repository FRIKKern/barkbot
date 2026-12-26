// The conversation: a time row, the bubbles, and the working line, pinned to the bottom while
// anything lands (measured on the oracle: 0 pt from the bottom on every frame).
import {createElement, Fragment, memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactElement, type ReactNode} from 'react'
import {flushSync} from 'react-dom'
import type {MinMacsAdvisory} from '../chat/minmacsAdvisory'
import {picksKey} from '../chat/askPicks'
import type {Answers, Ask, Bubble, Working} from '../chat/useConversation'
import {filler} from '../chat/turn'
import {dayWord} from '../chat/when'
import {AnsweredCard, AskDiff, FileCard, PictureTiles, QuestionCard, scenePictureName} from './Cards'
import {numberSame} from './fileNumbers'
import {blocks, type List} from './blocks'
import {OwnText, web} from './OwnText'
import {CodeBlock} from './CodeBlock'
import {convoBar} from './convoBar'
import {dropPlace, holdPlace, placeHand, placeScrolled, takePlace} from './holdPlace'
import {linesRoom} from './linesRoom'
import {OwnPlace, ownPlace} from './ownPlace'
import {MessageActions, MessageMenu} from './MessageActions'
import {QuoteSelection} from './QuoteSelection'
import {newId} from '../chat/new-id'
import {followEnd, goesUp} from '../chat/scroll-end'
import {bubbleAt, keep, keptAt, namesOf, renamed, rowOf, topOf, type Kept} from '../chat/scroll-kept'
import {firstUnseen, heardLive, markSeen, markSeenAt, seenAt, seenSeq} from '../chat/seen'
import {once, remember, statusLine, type Memory} from '../chat/status-line'
import {cancelCentering, isCentering, onMatch, onReveal, showRow} from './reveal'
import {findIsOpen, firstRows, onAllRows, painted, PASSING_MS, QUIET_MS, rowsNow, STEP} from './rowsFirst'
import {toBox} from './toFind'
import {bringIn, bringInDrawn, markTillLeft, oneMessage, standOnNewest} from './oneMessage'
import {useLocalDay} from './useLocalDay'
import {WorkFace} from './parts'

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

// The reply's blocks are read in blocks.ts; Share's formatted copy reads them from here too (chat/share.ts).
export {blocks}

/** How long a turn has been going: '12s', '1m 05s'. */
export const elapsed = (ms: number) => {
  const s = Math.floor(ms / 1000)
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
}
/** The working line's running time, from 10 s on, ticking each second. Its own element, never in the
 *  label: Gate B's label moments read .work-label alone. */
function Elapsed({since}: {since: number}) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const ms = now - since
  if (ms < 10_000) return null
  return (
    <span className="work-time" aria-hidden="true">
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
  const message = useContext(OwnPlace)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    ownPlace(el, cells, message)
    const measure = () => setWide(el.scrollWidth > el.clientWidth)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [cells, message])
  const name = `Table: ${head.map((t) => t.replace(/[*`]/g, '').trim()).join(', ')}`
  return (
    <div ref={box} className="table-box" {...(wide ? {tabIndex: 0, role: 'region', 'aria-label': name} : {})}>
      {children}
    </div>
  )
}

// A list, with the lists indented under an item drawn inside that item. A task item draws its box
// (not an input: the bot's list is not the person's to tick).
// Each item stands one step of 22 further in than the one around it, on the side its own words begin. The step is its own
// (transcript.css), so where an English list lies in an Arabic item, or the other way round, the steps outside it were taken
// on the other side, and it takes those too. `left`, `right`: the steps an item takes that is read from there.
function ListView({list, left = 1, right = 1}: {list: List; left?: number; right?: number}) {
  const items = list.items.map((t, j) => {
    const rtl = fromRight(t.text)
    const steps = rtl ? right : left
    return (
      <li key={j} dir="auto" className={t.done === undefined ? undefined : 'task'} style={steps > 1 ? {marginInlineStart: 22 * steps} : undefined}>
        {t.done !== undefined && <span className="task-box" role="img" aria-label={t.done ? 'Done' : 'Not done'} data-done={t.done || undefined} />}
        <Inline text={t.text} />
        {t.lists.map((l, k) => (l.kind === 'pre' ? <CodeBlock key={k} text={l.text} lang={l.lang} /> : <ListView key={k} list={l} left={rtl ? left + 1 : 1} right={rtl ? 1 : right + 1} />))}
      </li>
    )
  })
  return list.kind === 'ul' ? <ul>{items}</ul> : <ol start={list.start}>{items}</ol>
}

// Whether words begin at the right: their first letter is Hebrew, Arabic or another of that side, as dir=auto reads them. A list asks
// here how far in its items stand (ListView). A quote asks here, not by dir=auto: that one passes over the paragraphs in it, which have a dir of their own, and finds no word. The x of a ticked
// task is no letter. The quote is marked and gets no direction, or code and tables in it would turn too.
const FROM_RIGHT = /^\P{L}*(?=\p{L})[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF\u{10800}-\u{10FFF}\u{1E800}-\u{1EFFF}]/u
const fromRight = (text: string) => FROM_RIGHT.test(text.replace(/^[ \t>]*[-*+][ \t]+\[[xX]\]/gm, ''))

// A reply's paragraphs, headings, rules, quotes, lists, tables and code blocks, with its marks. Your own message stays as typed.
// A quote's lines are read the same way, so a list, code block, heading or quote inside it shows formatted.
// A gate scene holds only paragraphs, so its heights still fall one to a paragraph.
// Each paragraph, heading, list item and table cell takes its direction from its own words (dir=auto), so an Arabic one reads right to left.
// A quote's bar stands on the side its words begin (data-rtl, transcript.css).
export function Rich({text, heights}: {text: string; heights?: number[]}) {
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
          <blockquote key={i} data-rtl={fromRight(b.text) || undefined}>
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
                    <th key={j} dir="auto" style={b.align[j] ? {textAlign: b.align[j]} : undefined}>
                      <Inline text={t} br />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((t, j) => (
                      <td key={j} dir="auto" style={b.align[j] ? {textAlign: b.align[j]} : undefined}>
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
// What a row with no bubble of its own is called: an answered card, and the files or pictures of a message.
const answeredWords = (a: NonNullable<Bubble['answered']>) => (a.decision ? `You ${a.decision === 'allow' ? 'allowed' : 'denied'}: ${a.question}` : `${a.question} You answered: ${a.label}`)
const sentWords = (b: Bubble, bot: string) => {
  const n = b.images?.length ?? 0
  return `${b.role === 'user' ? 'You' : bot}: ${[...(b.files ?? []).map((f) => f.name), ...(n ? [n === 1 ? '1 picture' : `${n} pictures`] : [])].join(', ')}`
}
const STANDS = {animation: 'none'}
/** `named`: what the router knows the message by, for what is scrolled in it (ownPlace.ts). */
type RowProps = {b: Bubble; named: string; prev?: Bubble; next?: Bubble; before?: Bubble; fresh: boolean; live: boolean; bot: string; picture?: (id: string) => string | null; day: string; far: boolean}
const Row = memo(function Row({b, named, prev, next, before, fresh, live, bot, picture, far}: RowProps) {
  // On the live page every message has its actions (MessageActions.tsx), shown on hover or keyboard focus;
  // tabIndex -1 lets a tap on a touch screen focus the row to show them.
  // On its way, till Barkpark has answered the send or has its row. The bot's words under it are no sign: they can be to the
  // message before. Its pictures may not be stored yet, so there is nothing to open, and nothing to do with it.
  const away = !!b.sending
  const actions = live && !away ? <MessageActions of={b.key} role={b.role} bot={bot} /> : null
  // oneMessage.ts puts one row at a time in Tab's way. A row is named by its words, so a screen reader says them once.
  const said = `said-${b.key.replace(/\s/g, '_')}`
  const reach = live ? {tabIndex: -1} : undefined
  if (b.answered)
    return (
      // An answered question: a card in a row of its own, no bubble (oracle-choice-answered, article 134).
      <div role="article" {...reach} aria-label={live ? answeredWords(b.answered) : undefined} className={`turn turn-card${live ? ' turn-assistant has-actions' : ''}`} data-key={b.key}>
        <AnsweredCard {...b.answered} />
        {actions}
      </div>
    )
  const later = laterRow(before, b)
  const time = later && timeOf(later) ? later : null
  // A time row parts the speakers itself: the row under it takes no extra space (oracle-file-sent article 79: 2 above).
  const change = prev && prev.role !== b.role && !time ? ' turn-change' : ''
  const attached = hasAttachments(b)
  // A message that comes slides in. One read from what is stored was there before: it stands, or a whole conversation slid
  // 12 up each time it was opened. A message heard here keeps its own key when its row comes (stored-row.ts).
  const stands = live && b.key.startsWith('seq-') ? STANDS : undefined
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
        <div role="article" {...reach} {...(live && {id: `${said}-files`, 'aria-label': sentWords(b, bot), 'aria-labelledby': b.text.trim() ? `${said}-files ${said}-words` : undefined})} className={`turn turn-${b.role} turn-attached${change}${live ? ' has-actions' : ''}${far ? ' far' : ''}`} data-role={b.role} data-key={b.key}>
          {b.files && b.files.length > 0 && (
            <div className="file-stack" style={stands}>
              {/* The card reads the numbered name; the download keeps the name as sent, so note.txt (2) still saves as note.txt. */}
              {numberSame(b.files).map((f, j) => (
                <FileCard key={j} name={f.name} size={f.size} href={f.id && picture && !away ? opened(picture(f.id), b.files![j].name) : null} />
              ))}
              {!b.images?.length && actions}
            </div>
          )}
          {b.images && b.images.length > 0 && <PictureTiles style={stands} ids={b.images} names={b.imageNames} kinds={b.imageKinds} picture={picture} srcs={b.srcs} still={away} actions={actions} own={live && !away ? (n) => <MessageActions of={b.key} role={b.role} bot={bot} picture={n} /> : undefined} />}
          {away && !b.text && <OnItsWay />}
        </div>
      )}
      {(b.text || !attached) && (
        <div role="article" data-key={attached ? undefined : b.key} {...(b.text.trim() ? reach : undefined)} aria-labelledby={live && !attached && b.text.trim() ? said : undefined} className={`turn turn-${b.role}${attached ? '' : change}${joins(prev, b) && !attached ? ' group-prev' : ''}${joins(next, b) && !hasAttachments(next) ? ' group-next' : ''}${live && b.text.trim() ? ' has-actions' : ''}${far ? ' far' : ''}`}>
          <div role="article" id={live ? said : undefined} className={`bubble bubble-${b.role}`} style={stands} data-role={b.role} data-sending={b.sending ? '' : undefined}>
            <span className="sr-only">{b.role === 'user' ? 'You' : bot}</span>
            <div className="bubble-text" id={live && attached ? `${said}-words` : undefined}>
              <OwnPlace.Provider value={named}>
                {b.role === 'assistant' ? <Reply text={b.text} heights={b.heights} /> : <OwnText text={b.text} style={heightStyle(b.heights?.[0])} />}
              </OwnPlace.Provider>
            </div>
          </div>
          {away ? <OnItsWay /> : b.text.trim() && actions}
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

// Your message shows from Enter. The real app's stands there before its send is answered too: its traces show it marked
// busy, and the mark gone 0.2 to 1 s later. (Until December 2026 ours was held back till the answer, read wrongly from them.)
// After SLOW_MS with no answer it has the real app's sign (transcript.css .on-its-way), said once to a screen reader.
const SLOW_MS = 2000
/** What the working line needs under the last message: 14 and its own 35 (transcript.css .working). The foot has 52. */
const WORKING = 49
const OnItsWay = () => <span className="on-its-way" aria-hidden="true" />

/** A button held down (words being marked can drag the conversation up): a hand until it is let go, wherever that is. The answer lets go
 *  of it, if nothing has: at the next press, and as the conversation goes. */
const heldDown = (end: ReturnType<typeof followEnd>, box: HTMLElement, drags: boolean) => {
  end.touched(Infinity)
  if (drags) placeHand(box, Infinity) // a right click may never say that it is let go
  const stop = new AbortController()
  const letGo = () => {
    if (stop.signal.aborted) return
    stop.abort()
    end.touched()
    if (drags) placeHand(box)
  }
  const up = (e: Event) => {
    // The window's own blur, not that of what had the focus: the press itself takes it from the message box.
    if (e.type !== 'blur' || e.target === window) letGo()
  }
  for (const what of ['pointerup', 'pointercancel', 'dragend', 'blur']) window.addEventListener(what, up, {signal: stop.signal, capture: true})
  return letGo
}
/** Something between here and the transcript takes the wheel up itself: a box of its own that is not at its top. */
const scrollsUpItself = (from: Element, box: Element) => {
  for (let e: Element | null = from; e && e !== box; e = e.parentElement) if (e.scrollTop > 0) return true
  return false
}

// The room between a line's words and its buttons. It stays on the line of the words when the buttons go down, so they begin at its left edge.
export const ROOM = '\u00a0 '

export function Transcript({bot, startedAt, bubbles, working, awaited, error, advisory, picture, ask, onAnswer, onChoose, onRetry, onDismiss, onListen, listening = false, relistened = 0, lift = 0, of, place, passing = false}: {bot: string; startedAt: string | null; bubbles: Bubble[]; working: Working; awaited?: boolean; error: ReactNode; advisory?: MinMacsAdvisory | null; picture?: (id: string) => string | null; ask?: Ask | null; onAnswer?: (decision: 'allow' | 'deny') => void; onChoose?: (answers: Answers) => void; onRetry?: () => void; onDismiss?: () => void; onListen?: () => void; listening?: boolean; relistened?: number; lift?: number; of?: {botId: string; hostId: string}; place?: string; passing?: boolean}) {
  const going = of && lift === 0 ? bubbles.filter((b) => b.sending).at(-1)?.key : undefined
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    setSlow(false)
    if (!going) return
    const t = setTimeout(() => setSlow(true), SLOW_MS)
    return () => clearTimeout(t)
  }, [going])
  // What the dot goes by: a message on its way may leave again, and then the answer above it is no new reply.
  const newest = bubbles.filter((b) => !b.sending).at(-1)
  const box = useRef<HTMLDivElement>(null)
  const below = Math.max(0, -lift)
  // Whether it follows its end, where that was, and a jump there under way: scroll-end.ts.
  const [end] = useState(followEnd)
  // Jump to latest: the live page only (a gate scene's captured state never changes), drawn while
  // the reader is scrolled up; a dot when a reply lands meanwhile. `end.jumping` holds it gone while a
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
    if (!now || now === document.body) toBox(box.current?.closest('.convo')?.querySelector<HTMLElement>(':scope > .composer-wrap .prompt'))
  }, [relistened])
  const [atEnd, setAtEnd] = useState(true)
  const [fresh, setFresh] = useState(false)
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
  const mark = useRef<Memory & {place?: string; seen: number | null; watched: number | null; own: number; key: string | null; placed: boolean} | null>(null)
  if (!mark.current || mark.current.place !== place) mark.current = {place, seen: live && place ? seenSeq(place) : null, watched: live && place ? seenAt(place) : null, at: Date.now(), own, key: null, placed: false, turned: false}
  const m = mark.current
  remember(m, {ask, working, bubbles})
  if (own > m.own) m.seen = null
  m.key = m.seen === null ? null : (m.key ?? firstUnseen(bubbles, m.seen, m.at, m.watched))
  const latest = useRef(bubbles)
  latest.current = bubbles
  const byKey = useMemo(() => new Map(bubbles.map((b) => [b.key, b] as const)), [bubbles])
  // Each bubble's name in a kept place by its key, so a scroll event names its top bubble without searching them all.
  const names = useMemo(() => namesOf(bubbles), [bubbles])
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
  // The rows of this drawing (rowsFirst.ts): null is all of them. All at once where a kept place is to be found again, and while
  // Find is open, which reads and counts them. With a New line: from a little over it, as the page opens there.
  const [step, setStep] = useState({more: 0})
  const bar = useRef<HTMLDivElement>(null) // the scroll bar (convoBar.ts)
  // `late`: the rows put off. Only a step builds them (`build` below), as only it keeps the reader's place. A scroll up draws too.
  const drawn = useRef<{place?: string; step: object; keys: ReadonlySet<string>; late: ReadonlySet<string>; part: boolean}>({place, step, keys: new Set(), late: new Set(), part: false})
  const building = !live || restore.current || findIsOpen() ? null : (() => {
    const line = m.key === null ? -1 : bubbles.findIndex((b) => b.key === m.key)
    const {keys, late} = drawn.current.place === place ? drawn.current : {keys: new Set<string>(), late: new Set<string>()}
    return rowsNow(bubbles, keys, firstRows(typeof innerHeight === 'number' ? innerHeight : 0), line < 0 ? undefined : line - 10, step === drawn.current.step ? 0 : step.more, late)
  })()
  const part = building !== null
  useLayoutEffect(() => {
    const late = new Set<string>()
    if (building) for (const b of bubbles) if (!building.has(b.key)) late.add(b.key)
    drawn.current = {place, step, keys: building ?? new Set(bubbles.map((b) => b.key)), late, part}
  }, [bubbles, step, building, place])
  // The conversation is a `log`, and what is put into one is read aloud. The late rows are old words: it is quiet till a little after
  // the last of them. A reply that comes meanwhile is told by the status line (status-line.ts). On the element, so nothing is drawn again.
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    if (part) return el.setAttribute('aria-live', 'off')
    if (!el.hasAttribute('aria-live')) return
    const t = setTimeout(() => el.removeAttribute('aria-live'), QUIET_MS)
    return () => clearTimeout(t)
  }, [part])
  // Builds `more` of the rows that are left, and nothing that is seen moves: the end is followed (the pin below, in the same
  // drawing), or the message at the top stays where it is. The browser sees to that itself where it can, and then a wheel under
  // way goes on; not at the very top, and not before somebody measures in this same turn (`more` Infinity).
  const build = useCallback((more: number) => {
    const el = box.current
    if (!el || !drawn.current.part) return
    const byBrowser = more !== Infinity && el.scrollTop > 0 && getComputedStyle(el).getPropertyValue('overflow-anchor') === 'auto'
    const top = end.following || byBrowser ? null : topOf(el)
    const row = top && rowOf(el, top.key)
    const stood = row?.getBoundingClientRect().top ?? 0
    flushSync(() => setStep({more}))
    if (!row) return
    const by = row.getBoundingClientRect().top - stood
    if (Math.abs(by) >= 0.5) el.scrollTop += by
  }, [])
  const buildAll = useCallback(() => build(Infinity), [])
  useEffect(() => onAllRows(buildAll), [])
  // The rest, a step at a time, each when the one before has been painted. Rows that come meanwhile start it anew: theirs is the end.
  // It waits while the page is on its way somewhere, and while the scroll bar is held.
  useLayoutEffect(() => {
    if (!part) return
    let stop = () => {}
    const next = () => {
      stop = painted(() => {
        const el = box.current
        if (el && (end.jumping || isCentering(el) || bar.current?.hasAttribute('data-held'))) next()
        else build(STEP)
      })
    }
    if (!passing) next()
    else {
      const t = setTimeout(next, PASSING_MS)
      stop = () => clearTimeout(t)
    }
    return () => stop()
  }, [bubbles, step, part, passing])
  // Opening pinned to the end, but never past the New line: when the new replies are taller than
  // the window, the line sits at the top (where the first row sits scrolled to the top) instead.
  const keepLine = (el: HTMLDivElement) => {
    const now = mark.current! // the ResizeObserver's callback is the first render's: read the mark now
    if (!now.key || now.placed || restore.current || !end.following) return
    const line = el.querySelector<HTMLElement>('.new-line')
    if (!line) return
    const room = line.getBoundingClientRect().top - el.getBoundingClientRect().top - (parseFloat(getComputedStyle(el).paddingTop) || 0)
    if (room >= 0) return
    now.placed = true
    el.scrollTop += room
    end.letGo()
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
  // computer's timer fires late. The state is the local day, so a same-day return draws nothing (useLocalDay).
  const day = useLocalDay()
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
  // A message of the person's own brings them to the end, wherever they had scrolled: they see it as it goes.
  const wrote = useRef({place, own})
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const sent = live && wrote.current.place === place && own > wrote.current.own
    wrote.current = {place, own}
    if (sent) {
      cancelCentering(el)
      restore.current = null
      end.follow()
      setAtEnd(true)
      setFresh(false)
    }
    const left = place ? keptAt(place) : null // `restore` too, while there is one
    if (left) renamed(left, bubbles, names)
    const at = restore.current
    const hit = at && bubbleAt(bubbles, names, at.key)
    const row = hit ? rowOf(el, hit.key) : null
    if (at && row) {
      const shift = () => row.getBoundingClientRect().top - el.getBoundingClientRect().top - at.offset
      end.letGo()
      el.scrollTop += shift()
      // Bringing the row into view can replace estimated heights above it with actual heights.
      // Align again after that frame, and keep the saved place through updates during replay.
      let frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          if (restore.current !== at) return
          el.scrollTop += shift()
          const remaining = shift()
          const atIt = end.settle(el, below)
          // After replay, an offset beyond either scroll bound has gone as far as it can.
          if (Math.abs(remaining) < 1 || (!replaying.current && (atIt && remaining > 0 || el.scrollTop <= 0 && remaining < 0))) restore.current = null
          if (restore.current) end.letGo()
          else if (!atIt) takePlace(el) // no word of a scroll need come after this
          setAtEnd(atIt)
        })
      })
      return () => cancelAnimationFrame(frame)
    } else if (end.following) end.pin(el, below)
    keepLine(el)
  }, [bubbles, step, working, error, ask, advisory])
  useEffect(() => {
    const last = newest
    // The replay has landed once the newest bubble seen when it was left is back (kept by its name).
    if (replaying.current) {
      const back = bubbleAt(bubbles, names, seen.current)
      if (!back) return
      replaying.current = false
      seen.current = back.key
      // A kept row that did not come back with it never will: the place is let go, so scrolls are kept again.
      const at = restore.current
      if (at && !bubbleAt(bubbles, names, at.key)) restore.current = null
    }
    if (end.following) seen.current = last?.key
    else if (last?.role === 'assistant' && last.key !== seen.current) setFresh(true)
  }, [bubbles])
  // At the end the button goes, so a jump from the keyboard (the button had the focus) would drop the
  // focus to the page: it goes to Prompt instead, as Send again does. With Find open it goes back there (toFind.ts), but for
  // somebody who came to the button from the message box.
  const fromBox = useRef(false)
  const jump = (e: MouseEvent<HTMLButtonElement>) => {
    const el = box.current
    if (!el) return
    cancelCentering(el)
    const prompt = e.currentTarget.closest('.convo')?.querySelector<HTMLElement>(':scope > .composer-wrap .prompt')
    if (document.activeElement === e.currentTarget) fromBox.current ? prompt?.focus() : toBox(prompt)
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    restore.current = null
    end.follow(true)
    setAtEnd(true)
    setFresh(false)
    seen.current = newest?.key
    standOnNewest(el)
    el.scrollTo({top: el.scrollHeight - el.clientHeight, behavior: still ? 'auto' : 'smooth'})
    end.arrive(el, below, setAtEnd)
  }
  // Somebody goes up in the middle of a jump: the browser would carry its smooth scroll on to the end, so it is stopped
  // where it is, as Show in conversation's is (reveal.ts), and they are let go there.
  const halt = (el: HTMLDivElement) => {
    if (!end.jumping) return
    el.scrollTo({top: el.scrollTop, behavior: 'instant'})
    const atIt = end.settle(el, below)
    if (!atIt) takePlace(el)
    setAtEnd(atIt)
  }
  // Show in conversation (a Library item, reveal.ts): the message's row, let go of the end.
  useEffect(
    () =>
      onReveal((key) => {
        const el = box.current
        if (el && !rowOf(el, key)) buildAll()
        const row = el && rowOf(el, key)
        if (!el || !row) return
        end.letGo()
        restore.current = null
        if (mark.current) mark.current.placed = true
        showRow(el, row)
        takePlace(el) // a row in the middle already moves nothing, so no word of a scroll comes
      }),
    [],
  )
  // Find shows a match: a jump under way stops there, also when the match was in sight already. Scrolled to one, the end is let
  // go of at once, unless the match stands at it: a reply that grows meanwhile takes nobody back. Answers whether a jump was
  // stopped short of the end, where Find looks for the match once more (reveal.ts).
  useEffect(
    () =>
      onMatch((moved) => {
        const el = box.current
        if (!el || restore.current) return false
        const jumping = end.jumping
        if (jumping) halt(el)
        else if (moved) setAtEnd(end.settle(el, below))
        return jumping && !end.following
      }),
    [],
  )
  // Pinned also when the words reflow (a font arrives, a panel opens or closes, the window resizes). One who reads further up keeps the line
  // they read where it is (holdPlace.ts).
  useLayoutEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => {
      if (end.following) end.pin(el, below)
      else if (!restore.current) holdPlace(el)
      keepLine(el)
    })
    el.dataset.hydrated = '' // the server's HTML is not scrolled; Gate A measures after this
    ro.observe(el)
    if (el.firstElementChild) ro.observe(el.firstElementChild)
    return () => ro.disconnect()
  }, [])
  // Room at the end for the lines over the message box, which lie over the conversation's foot (linesRoom.ts).
  const [lines, setLines] = useState<Element | null>(null)
  // Looked for at each drawing: the message box may be another one by now. The same one again draws nothing.
  useLayoutEffect(() => setLines((live && box.current?.closest('.convo')?.querySelector(':scope > .composer-wrap > .composer-lines')) || null))
  // The working line stands in the room at the conversation's foot and takes none of its own, so nothing moves as it comes or goes: the
  // real app's recorded turns (traces/2026-11-10-say-hi-2, 2026-11-09-long-answer) grow by the message and by the answer, and by nothing
  // for the line. With something under it, it is a row like any other.
  const atFoot = !!working && !working.held && !advisory && !ask && !error
  useLayoutEffect(() => {
    const el = box.current
    if (!el || !lines) return
    return linesRoom(el, lines, () => {
      if (end.following) end.pin(el, below)
      keepLine(el) // the end has moved up: the New line may have gone under the header with it
    }, atFoot ? WORKING : 0)
  }, [lines, atFoot])
  // The scroll bar (convoBar.ts). Taken hold of, the kept place is let go and a jump ends where it is, as at a wheel; that a button
  // is held (heldDown) says the rest.
  useLayoutEffect(() => {
    const el = box.current
    if (!el || !bar.current) return
    return convoBar(el, bar.current, () => {
      cancelCentering(el)
      restore.current = null
      if (mark.current) mark.current.placed = true
      if (end.jumping) setAtEnd(end.settle(el, below))
    })
  }, [])
  // The router (scrollRestoration, router.tsx) gives a page it goes to the scroll places of the page it left, each to what stands in the
  // same spot there: a bot opened where the one before it had stood, over its end where it holds more. A name of its own for each
  // conversation drawn, and the router finds none to give that place to. Where one opens is said here alone (`restore`, `keepLine`, `end`).
  useLayoutEffect(() => void (box.current && (box.current.dataset.scrollRestorationId = newId())), [])
  const press = useRef<(() => void) | null>(null)
  useEffect(() => () => press.current?.(), [])
  // One message at a time is in Tab's way (oneMessage.ts); the live page only, as the messages' actions.
  useLayoutEffect(() => (live && box.current ? oneMessage(box.current) : undefined), [live])
  // Alt+Down and Alt+Up step the focus from message to message ([data-key] rows), Alt+Home and Alt+End
  // go to the first and last; plain arrows still scroll. scripts/lib/message-keys.mjs holds it.
  const stepRows = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.nativeEvent.isComposing || e.defaultPrevented) return
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
    const t = e.target as HTMLElement
    if (t.closest('input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=textbox]')) return
    const el = e.currentTarget
    buildAll()
    const rows = [...el.querySelectorAll<HTMLElement>('[data-key]')]
    if (!rows.length) return
    // The row holding the focus, or the one just above it (a message's words sit under its files' row).
    let at = -1
    if (t !== el) for (const [i, r] of rows.entries()) if (r.contains(t) || r.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING) at = i
    const to =
      e.key === 'Home' ? 0 : e.key === 'End' ? rows.length - 1 : e.key === 'ArrowDown' ? Math.min(at + 1, rows.length - 1) : at < 0 ? rows.length - 1 : Math.max(at - 1, 0)
    e.preventDefault()
    halt(el)
    restore.current = null
    const row = rows[to]
    if (!row.hasAttribute('tabindex')) row.tabIndex = -1
    row.focus({preventScroll: true})
    // Chrome does not take a key held with Alt as the keyboard's (:focus-visible stays off after a press of the
    // mouse), so the row says itself that a key reached it, until the focus leaves it (transcript.css).
    markTillLeft(row, 'reached')
    bringIn(el, row)
    bringInDrawn(el, row)
  }
  // Each row's element, kept by its bubble while its props hold, and given back as it was: React
  // passes an unchanged element by without a look (each new element costs a stack capture in a dev
  // build). A send updates only the rows whose contents, grouping or distance from the end changed.
  const made = useRef(new WeakMap<Bubble, {props: RowProps; el: ReactElement}>())
  const rows = bubbles.map((b, i) => {
    if (building && !building.has(b.key)) return null
    const prev = bubbles[i - 1]
    const next = bubbles[i + 1]
    const before = timedBefore[i]
    const fresh = b.key === m.key
    const far = i < bubbles.length - NEAR
    const named = b.heardAs ?? names.get(b.key)!
    const had = made.current.get(b)
    const prior = had?.props
    if (prior && prior.prev === prev && prior.next === next && prior.before === before && prior.fresh === fresh &&
        prior.live === live && prior.named === named && prior.bot === bot && prior.picture === picture && prior.day === day && prior.far === far) return had.el
    const props: RowProps = {b, named, prev, next, before, fresh, live, bot, picture, day, far}
    const el = <Row key={b.key} {...props} />
    made.current.set(b, {props, el})
    return el
  })
  const status = statusLine(bot, {ask, working, bubbles, live, openedAt: m.at, turned: m.turned, awaited, old: m.old})
  const spoken = live ? once(m, status) : status
  return (
    <>
    <div className="transcript" role="log" aria-label="Conversation transcript" aria-description={live ? 'Tab goes to one message. Alt with Up or Down, Option on a Mac, goes to the others.' : undefined} tabIndex={0} data-transcript="" data-bot-id={of?.botId} data-host-id={of?.hostId} ref={box} onKeyDown={(e) => {
      // Only a key that can scroll: Escape and the panel's own key move the panel, and then the line read stays.
      if (/^(Arrow|Page|Home$|End$|Tab$| $)/.test(e.key)) placeHand(e.currentTarget)
      // Tab can go to something above: a hand, but not one that stops a jump.
      if (goesUp(e) || e.key === 'Tab') end.touched()
      if (goesUp(e)) halt(e.currentTarget), buildAll()
      stepRows(e)
      // Only on the conversation or a message: in a control or a box of its own the key has work of its own.
      if (end.goesOn(e) && (e.target === e.currentTarget || (e.target as Element).matches('[data-key], .turn'))) e.preventDefault()
    }} onPointerDown={(e) => {
      if (e.pointerType === 'touch') return
      press.current?.()
      press.current = heldDown(end, e.currentTarget, e.button === 0 && !e.ctrlKey)
    }} onWheel={(e) => {
      placeHand(e.currentTarget)
      if (e.deltaY >= 0 || !scrollsUpItself(e.target as Element, e.currentTarget)) {
        if (e.deltaY < 0) end.touched()
        if (end.wheel(e.deltaY)) halt(e.currentTarget)
      }
      restore.current = null
      m.placed = true
    }} onTouchMove={(e) => {
      placeHand(e.currentTarget)
      end.touched()
      if (end.fingerMoved(e.targetTouches[0].clientY)) halt(e.currentTarget)
    }} onTouchStart={(e) => {
      placeHand(e.currentTarget)
      end.touched()
      end.fingerDown(e.targetTouches[0].clientY)
      restore.current = null
      m.placed = true
    }} onScroll={(e) => {
      if (restore.current) return
      const el = e.currentTarget
      const atIt = end.heard(el, below)
      if (atIt || end.jumping) dropPlace(el)
      else placeScrolled(el)
      if (live && place) {
        const t = atIt ? null : topOf(el)
        const named = (key: string) => names.get(key) ?? key
        keep(place, t && {...t, key: named(t.key), last: seen.current && named(seen.current)})
      }
      if (end.jumping) return
      setAtEnd(atIt)
      if (atIt) setFresh(false)
      // Close to the first of the rows that stand: the ones over it are built before anybody gets there.
      else if (el.scrollTop < el.clientHeight && !isCentering(el)) build(bubbles.length)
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
          <div className={`working${working.leaving ? ' leaving' : ''}`} style={atFoot ? {marginBottom: -WORKING} : undefined} aria-hidden="true">
            <span className="work-mark">
              <span className="work-squash">
                <WorkFace />
              </span>
            </span>
            <span className={`work-label${working.first ? ' first' : ''}`} key={working.label}>
              {working.label}
            </span>
            <Elapsed key={working.since} since={working.since} />
          </div>
        )}
        {advisory && (
          <p className="chat-note" role="status">
            {advisory.line}
            {advisory.dismiss && (
              <>
                {ROOM}
                <span className="chat-acts">
                  <button type="button" className="chat-retry" onClick={advisory.dismiss}>No thanks</button>
                </span>
              </>
            )}
          </p>
        )}
        {ask?.questions && (
          <div role="article" className="turn turn-card turn-ask">
            <QuestionCard key={picksKey(ask.id, place)} id={ask.id} sessionId={place} bot={bot} questions={ask.questions} locked={!!ask.answering} onChoose={onChoose} />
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
            {(onRetry || onDismiss) && (
              <>
                {ROOM}
                <span className="chat-acts">
                  {onRetry && (
                    <button
                      type="button"
                      className="chat-retry"
                      onClick={(e) => {
                        toBox(e.currentTarget.closest('.convo')?.querySelector<HTMLElement>(':scope > .composer-wrap .prompt'))
                        onRetry()
                      }}
                    >
                      Send again
                    </button>
                  )}
                  {/* A line that may be wrong, and stays: its person can take it away. The focus goes as Send again's does. */}
                  {onDismiss && (
                    <button
                      type="button"
                      className="chat-retry chat-dismiss"
                      onClick={(e) => {
                        toBox(e.currentTarget.closest('.convo')?.querySelector<HTMLElement>(':scope > .composer-wrap .prompt'))
                        onDismiss()
                      }}
                    >
                      Dismiss
                    </button>
                  )}
                </span>
              </>
            )}
            {/* The stream gave up: Listen again tries it once more, no reload. Pressed, it stays where it is,
                focused and marked busy, until the try is answered (the line says which). */}
            {onListen && (
              <>
                {ROOM}
                <span className="chat-acts">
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
                </span>
              </>
            )}
          </p>
        )}
        {/* Said aloud, out of sight; a question is said as the oracle says it (oracle-ask-choice: span 291); a reply only when it
            lands while the conversation is open, not one replayed as it opens (status-line.ts). */}
        <div className="sr-status" role="status" aria-live="polite">
          <span key={spoken.reply}>{spoken.words}</span>
        </div>
        {live && <span className="sr-only slow-said" role="status" aria-live="polite">{slow && 'Sending…'}</span>}
        {/* Listen again's opening, said once out of sight: its line goes with it, so the alert cannot say it. */}
        {live && (
          <span className="sr-only chat-listen-said" role="status" aria-live="polite">
            {listenSaid}
          </span>
        )}
      </div>
    </div>
    {/* Drawn before the message box, so it lies behind it. */}
    <div className="convo-bar" aria-hidden="true" ref={bar} />
    {/* Words selected in one reply: a Quote button just above them (live page only, as Jump to latest).
        Drawn before the dock, so the dock still sits right before the composer (composer.css). */}
    {live && <QuoteSelection within={box} />}
    {live && <MessageMenu within={box} bubbles={byKey} />}
    {/* A dock of no height between the transcript and the composer: the button floats above the composer. */}
    {live && !atEnd && (
      <div className="jump-dock">
        {/* The dot is drawn only; a screen reader hears it as the button's description, the name kept. */}
        <button type="button" className="jump-latest" aria-label="Jump to latest" aria-description={fresh ? 'New reply below' : undefined} title="Jump to latest" data-fresh={fresh ? '' : undefined} onFocus={(e) => (fromBox.current = e.relatedTarget instanceof Element && !!e.relatedTarget.closest('.composer-wrap'))} onClick={jump}>
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            {/* 14 tall and 13 wide, a line of 1.45 with square ends (measured, 1.11.1). */}
            <path d="M8 0.83V14.65M2.15 8.8 8 14.65l5.85-5.85" fill="none" stroke="currentColor" strokeWidth="1.45" />
          </svg>
          {fresh && <span className="jump-dot" aria-hidden="true" />}
        </button>
      </div>
    )}
    </>
  )
}
