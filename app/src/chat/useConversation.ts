// One conversation, live: history from Barkpark's stream, then the running turn.
// Timing follows the oracle (QUALITY.md, feel budgets; Gate B replays its recorded turns): the
// own bubble shows at Enter (routes/index.tsx standing), marked sending until Barkpark accepts it; a working
// line (the mark alone, then what it is doing) shows while the run goes; a reply bubble lands whole
// when its text ends ("Typing…" while it is written); the line leaves once the turn ends.
import type {How} from './tries'
import {useCallback, useEffect, useRef, useState} from 'react'
import {answerApproval, answerQuestion, sendMessage, uploadAttachment, type AttachmentRef} from './api'
import {sendableName, uploadFailure} from './composer-refusal'
import {keepPicks, picksKey} from './askPicks'
import {firstGraphemes} from './cut'
import {minmacsAdvisories, type MinMacsAdvisory} from './minmacsAdvisory'
import {NOT_OWN} from './notOwn'
import {heldBy, owedOf, saysNotGot, rest, type Turn} from './bot-busy'
import {gotNoTurn, runFailure} from './run-failure'
import {newId} from './new-id'
import {note, took, unnote} from './sent-notes'
import {storedRows, type StoredWord} from './stored-known'
import {streamRoom} from './stream-room'
import {lastReply} from './status-line'
import {begun, closed, flat, withCards, withHeard, withRow} from './stored-row'
import type {ToolUse} from './turns'

export type Bubble = {
  key: string
  role: 'user' | 'assistant'
  text: string
  seq?: number
  /** Which replay on the main stream brought this bubble. Absent for live replies and separate row lookups. */
  replay?: 'opening' | 'reconnect'
  /** Picture ids sent with the message (Barkpark's attachments); shown above its words. */
  images?: string[]
  /** Each picture's name as it was sent, in the order of `images` (the viewer's bar and line). */
  imageNames?: string[]
  /** Each picture's media type, in the order of `images`, where known (a stored row): Download names a nameless one by it. */
  imageKinds?: string[]
  /** Gate scenes only: each paragraph's height on the oracle, kept whatever the placeholder words do. */
  heights?: number[]
  /** Text files and PDFs sent with the message, by name and size: shown as a file card above its words.
   *  `id`: Barkpark's attachment id, so the card opens the file (a gate scene's cards have none). */
  files?: {id?: string; name: string; size: string}[]
  /** A question the person answered, shown as its card in place of a bubble. `decision`: an Allow or
   *  Deny answered instead (`question` is what was asked, as "run a command"; `detail` its first line).
   *  `picks`: the rows of a question where several can be picked, in its order; one with no letter is words, shown as
   *  written. `letter` and `label` then name them all, for what copies or reads out the card. */
  answered?: {question: string; header?: string | null; letter: string; label: string; picks?: PickedRow[]; decision?: 'allow' | 'deny'; detail?: string | null}
  /** When the message was written (ISO): Barkpark's inserted_at for a stored row, the page's clock for
   *  one it shows before its row comes. The transcript draws a time row by it (Transcript.tsx laterRow). */
  at?: string
  /** An answer heard live, and its row: the turn it was heard in. A person's message: the turn that answers it (0: over,
   *  or not heard here). Numbered by this page, from 1 (stored-row.ts). */
  turn?: number
  /** An answer heard live, of a turn heard from its start to its end. */
  whole?: true
  /** Last words of an answer cut short by a stop or a run failure. */
  interrupted?: true
  /** The page's own message, shown from Enter and before Barkpark has answered the send. */
  sending?: true
  /** The page's own pictures, in the order of `images`: the box's own copies, drawn for as long as this page is open. */
  srcs?: (string | undefined)[]
}
type FailedRun = {line: string; key: string | undefined; turn: number | undefined; lastQuestion: number}
const userMessage = (b: Bubble) => b.role === 'user' && !b.answered
const lastUser = (all: Bubble[]) => [...all].reverse().find(userMessage)
// A row can give a local bubble a sequence number without changing its key (stored-row.ts).
// Never fall back to a different bubble, even one with the very same words.
function retryTarget(all: Bubble[], run: FailedRun) {
  if (!run.key) return
  const last = lastUser(all)
  if (!last || last.key !== run.key || all.filter((b) => b.key === run.key).length !== 1) return
  return last
}

/** The working line. `held`: the turn has started but the bot's state is not Working yet, so the
 *  row waits (the oracle's row comes with its rail's Working, not with the turn's start).
 *  `ended`: the turn is over and the line is about to leave; the status says "replied" from then,
 *  with the reply bubble (0.79.3: the same ms in all four turn traces), not when the line goes.
 *  `since`: when this line was made (ms); the row shows the turn's running time from 10 s on. */
export type Working = {label: string; toolId?: string; leaving: boolean; first: boolean; held: boolean; ended?: boolean; since: number} | null
/** The line of a turn nothing is heard of yet: the mark alone, as every line begins. */
const AT_WORK: Working = {label: '', leaving: false, first: true, held: false, since: Infinity}
/** The bot's state from Barkpark's fleet stream (agent_state); null until the stream has said. */
export type BotState = 'working' | 'blocked' | 'idle' | 'unknown' | null
/** The conversation's line when a message may have got no turn of its own (index.tsx says it with the bot's name). */
export const MAYBE_NOT_GOT = 'The bot was busy and may not have got this one'
/** What is heard of the bot's turn (bot-busy.ts). `turnAt`: when one was last heard to start or end, and
 *  `workedAt`: when its state last said that one runs. `asked`: the last message Barkpark took from here, while no turn has
 *  been heard of since. `like`: how many before it have the same words and no row yet. `back`: the stream has opened since, so its
 *  row is among those that come. `row`: that row (0: not yet). `local`: this page's send or the one question recovered on opening, for one turn. */
type Heard = {local?: {key: string; turn?: number}; asked: {words: string; like: number; back: boolean; row: number} | null; workedAt: number; sentAt: number; heardAt: number; endedAt: number; turnAt: number; going: number}
const nothingHeard = (going = 0): Heard => ({asked: null, workedAt: 0, sentAt: 0, heardAt: Date.now(), endedAt: 0, turnAt: 0, going})
const busy = (s: BotState) => s === null || s === 'working' || s === 'blocked'
/** No turn runs, as far as is known: `idle` after one that ended well; `unknown` after one that failed or died. A living turn
 *  can be called unknown too. Its next words, or `working` again, say so. */
const over = (s: BotState) => s === 'idle' || s === 'unknown'
/** Said when a turn seems to have stopped while the stream was away (its own error was said to no stream), and the stream has
 *  then been silent for this long; never over another line, nor beside a card that waits. The next sign of life takes it
 *  away. No Send again beside it: the turn may live, and the
 *  question would go twice. */
export const STOPPED_AWAY = 'The bot may have stopped while the connection was away, so its answer may not be whole'
const SILENT_MS = 10_000
/** No more stored rows come, as far as is known, and the bot's state is back too, when this long has passed since the last. */
const QUIET_MS = 3000
/** Said when an answer could not be read, or not all of it, after five more tries. */
export const NOT_READ = 'The whole answer could not be read. Reload the page to see it.'

type Frame = Record<string, any>

// A tool call, said the way the working line says it. Bash carries its own description. One line
// of plain words, 60 at most, as the turn's summary (status) is: the label never wraps. Cut by
// graphemes, so an emoji across the 60th is never left as half a pair or a lone letter box.
export function toolLabel(name: string, input: Frame | undefined): string {
  const limit = 60
  const tool = toolWords(name, input)
  const words = (typeof tool === 'string' ? tool : `${tool.action} ${tool.file}`).replace(/\s+/g, ' ').trim()
  const label = firstGraphemes(words, limit)
  if (typeof tool === 'string' || !label.cut) return label.text

  // Give the tail half the room so a version before .pdf.bak stays visible.
  // Keep a longer extension whole if it leaves room for the first character.
  const chars = Array.from(new Intl.Segmenter(undefined, {granularity: 'grapheme'}).segment(words), (g) => g.segment)
  const room = limit - tool.action.length - 2 // space and ellipsis
  const ending = chars.length - chars.lastIndexOf('.')
  const tail = Math.max(Math.floor(room / 2), ending < room ? ending : 0)
  return chars.slice(0, limit - 1 - tail).join('') + '…' + chars.slice(-tail).join('')
}
// The name a tool's path ends in: its last part, a trailing / left out, so app/src/ names "src". Null
// when there is none: not a string (a tool's input is the model's, any JSON), empty, or only slashes.
// Before, a file_path that was not a string threw in toolLabel, and an empty one read "write " in an ask.
const lastPart = (p: unknown): string | null => (typeof p === 'string' ? p.replace(/\/+$/, '').split('/').pop() || null : null)
// The whole path of the file a call reads or edits, so Turns counts each file once (chat/turns.ts); none for any other tool.
const fileOf = (name: string, input: Frame | undefined): string | undefined => {
  const path = name === 'NotebookEdit' ? input?.notebook_path : ['Read', 'Write', 'Edit', 'MultiEdit'].includes(name) ? input?.file_path : undefined
  return lastPart(path) ? path : undefined
}
function toolWords(name: string, input: Frame | undefined) {
  const file = (action: string, p: unknown) => ({action, file: lastPart(p) ?? 'a file'})
  if (typeof input?.description === 'string' && input.description.trim()) return input.description
  switch (name) {
    case 'Read': return file('Reading', input?.file_path)
    case 'Write': case 'Edit': case 'MultiEdit': return file('Editing', input?.file_path)
    case 'NotebookEdit': return file('Editing', input?.notebook_path)
    case 'Grep': case 'Glob': return 'Searching files'
    case 'WebSearch': return 'Searching the web'
    case 'WebFetch': return 'Reading the web'
    case 'Bash': return 'Running a command'
    case 'LS': return 'Listing files'
    case 'TodoWrite': return 'Updating its to-do list'
    case 'Task': case 'Agent': return 'Handing work to a helper'
    default: return mcpLabel(name) ?? `Using ${name}`
  }
}
// A connected app's tool comes as mcp__<server>__<tool>: said as the app's name and the tool's
// words, underscores as spaces (mcp__github__create_issue reads "Using GitHub: create issue").
const APP_NAMES: Record<string, string> = {github: 'GitHub', gitlab: 'GitLab'}
const mcpWords = (v: string) => v.replace(/[_-]+/g, ' ').trim()
/** The connected app a tool belongs to, as the working line names it (mcp__github__x -> "GitHub"); null for any other tool. */
export function appOf(name: string): string | null {
  const m = /^mcp__(.+?)__(.+)$/.exec(name)
  if (!m) return null
  // Own keys only: a server named `constructor` must not read Object's built-in as its app name.
  const key = m[1].toLowerCase()
  return Object.prototype.hasOwnProperty.call(APP_NAMES, key) ? APP_NAMES[key] : mcpWords(m[1]).replace(/^./, (c) => c.toUpperCase())
}
function mcpLabel(name: string): string | null {
  const app = appOf(name)
  return app ? `Using ${app}: ${mcpWords(name.replace(/^mcp__.+?__/, ''))}` : null
}

/** One row of an answered question where several can be picked; no letter: words, shown as written. */
export type PickedRow = {letter: string | null; label: string}
/** What the bot asks leave for before it goes on (Barkpark's approval_requested): nothing happens
 *  until the person answers. `detail` is the plan, the command or the file's new text. */
export type Question = {question: string; header: string | null; multi: boolean; options: {label: string; description: string | null}[]; reasked?: true}
/** `questions`: the bot asks the person to choose (claude's AskUserQuestion), not for leave.
 *  `stored`: read back from Barkpark's stored rows on a fresh page, not heard live. Such a row
 *  says whether it waits still (it is canceled as its turn ends), so it is shown while the bot is said to wait on the
 *  person (blocked), and while it is called unknown, as it is too when another message gets no turn of its own.
 *  `seq`: that row's number: the answered card's own, which Barkpark does not say again.
 *  `markdown`: the detail is the bot's own writing (a plan), drawn as a reply is; else it is a
 *  command, a file's text or a URL, shown as sent.
 *  `diff`: a change to a file (Edit, MultiEdit, NotebookEdit with its old source), each edit's old
 *  text and new text, drawn as lines taken out and put in; `detail` stays the new text. */
export type Ask = {id: string; what: string; detail: string | null; markdown?: boolean; diff?: {old: string; new: string}[]; answering: 'allow' | 'deny' | 'choice' | null; questions?: Question[]; stored?: boolean; seq?: number; recovered?: boolean}
export type Answers = Record<string, string | string[]>
// The bot's questions as it sent them; a choice given as a bare word is a label with no note.
function questionsOf(input: Frame | undefined): Question[] {
  const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v : null)
  return (Array.isArray(input?.questions) ? (input!.questions as Frame[]) : [])
    .map((q) => ({
      question: String(q?.question ?? ''),
      header: text(q?.header),
      multi: q?.multiSelect === true,
      options: (Array.isArray(q?.options) ? (q.options as unknown[]) : []).map((o) => (typeof o === 'string' ? {label: o, description: null} : {label: String((o as Frame)?.label ?? ''), description: text((o as Frame)?.description)})).filter((o) => o.label),
    }))
    .filter((q) => q.question && q.options.length)
}
// The question, in plain words. The bot's computer runs claude in plan mode, so the first ask of
// a piece of work is its plan (ExitPlanMode); then each step that changes something.
export function askOf(id: string, tool: string, input: Frame | undefined): Ask {
  // NotebookEdit names its file notebook_path and its new text new_source; MultiEdit sends its
  // new text inside each of its edits.
  const file = lastPart(tool === 'NotebookEdit' ? input?.notebook_path : input?.file_path)
  const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)
  const base = {id, answering: null}
  const questions = tool === 'AskUserQuestion' ? questionsOf(input) : []
  if (questions.length) return {...base, what: 'ask you something', detail: null, questions}
  switch (tool) {
    case 'ExitPlanMode': return {...base, what: 'start on this plan', detail: text(input?.plan), markdown: true}
    case 'Write': return {...base, what: `write ${file ?? 'a file'}`, detail: text(input?.content)}
    case 'Edit': return {...base, what: `change ${file ?? 'a file'}`, detail: text(input?.new_string), ...diffOf([input], 'old_string', 'new_string')}
    case 'NotebookEdit': return {...base, what: `change ${file ?? 'a file'}`, detail: text(input?.new_source), ...diffOf([input], 'old_source', 'new_source')}
    case 'MultiEdit': {
      const edits = Array.isArray(input?.edits) ? (input!.edits as Frame[]) : []
      return {...base, what: `change ${file ?? 'a file'}`, detail: text(edits.map((e) => e?.new_string).filter((v): v is string => typeof v === 'string').join('\n\n')), ...diffOf(edits, 'old_string', 'new_string')}
    }
    case 'Bash': return {...base, what: 'run a command', detail: text(input?.command)}
    case 'WebFetch': return {...base, what: 'read a web page', detail: text(input?.url)}
    case 'WebSearch': return {...base, what: 'search the web', detail: text(input?.query)}
    case 'Read': return {...base, what: `read ${file ?? 'a file'}`, detail: inputOf(input)}
    case 'Grep': case 'Glob': return {...base, what: typeof input?.pattern === 'string' && input.pattern.trim() ? `search files for ${input.pattern.trim()}` : 'search files', detail: inputOf(input)}
    case 'LS': {
      const dir = lastPart(input?.path)
      return {...base, what: dir ? `list files in ${dir}` : 'list files', detail: inputOf(input)}
    }
    default: return {...base, what: `use ${tool}`, detail: inputOf(input)}
  }
}
// Each edit that sent both its old text and its new text, so the person sees what a change takes
// out as well as what it puts in; none sent (a NotebookEdit with no old_source): no diff.
function diffOf(edits: (Frame | undefined)[], oldKey: string, newKey: string): {diff?: {old: string; new: string}[]} {
  const diff = edits.flatMap((e) => (typeof e?.[oldKey] === 'string' && typeof e?.[newKey] === 'string' ? [{old: e[oldKey] as string, new: e[newKey] as string}] : []))
  return diff.length ? {diff} : {}
}
// What a tool with no words of its own would get, so its ask is never approved blind: each key
// on its own line with its value as compact JSON, 2000 characters at most. Cut by graphemes, as the
// tool label is: a UTF-16 cut left half an emoji's pair (a replacement box) at the end of the card.
function inputOf(input: Frame | undefined): string | null {
  if (!input || typeof input !== 'object') return null
  const lines = Object.entries(input).map(([k, v]) => `${k}: ${JSON.stringify(v) ?? String(v)}`)
  return lines.length ? firstGraphemes(lines.join('\n'), 2000).text : null
}

// Which options a pick-several answer names, null when that cannot be told. The page's own answer is a list. Barkpark
// stores one string: the labels joined with ", " as they were pressed, or the person's own words in their place
// (its question_answer.ex). A label can hold a comma itself, so the string counts only when exactly one set of
// options can have made it.
function pickedOf(labels: string[], answer: string | string[]): Set<string> | null {
  if (typeof answer !== 'string') return answer.every((l) => labels.includes(l)) ? new Set(answer) : null
  const sets = new Map<string, Set<string>>()
  const read = (rest: string, had: string[]) => {
    for (const l of labels) {
      if (sets.size > 1) return
      if (had.includes(l) || !rest.startsWith(l)) continue
      const now = [...had, l]
      if (rest === l) sets.set(JSON.stringify([...now].sort()), new Set(now))
      else if (rest.startsWith(', ', l.length)) read(rest.slice(l.length + 2), now)
    }
  }
  read(answer, [])
  return sets.size === 1 ? [...sets.values()][0] : null
}
const sharedLabel = (q: Question, label: string) => q.options.filter((o) => o.label === label).length > 1
// The rows of a pick-several answer: the chosen options in the question's order, or the answer's words as they are.
function picksOf(q: Question, answer: unknown): PickedRow[] {
  const list = Array.isArray(answer) && answer.every((l) => typeof l === 'string')
  if (!(list || typeof answer === 'string') || !(list ? answer.join('') : (answer as string)).trim()) return []
  const labels = [...new Set(q.options.map((o) => o.label))]
  const picked = pickedOf(labels, answer as string | string[])
  if (!picked) return [{letter: null, label: list ? answer.join(', ') : (answer as string)}]
  return labels.filter((l) => picked.has(l)).map((label) => ({letter: sharedLabel(q, label) ? null : LETTERS[q.options.findIndex((o) => o.label === label)] ?? '·', label}))
}
// The answered card of each question. A single-choice one that has its chosen label among its options is
// as the oracle keeps it (1.0.3, oracle-choice-answered): its chosen row alone; an answer that names no option has
// none. A pick-several one has a row for each chosen option (not read on the oracle: the same card).
function answeredCards(questions: Question[], answers: Record<string, unknown>): NonNullable<Bubble['answered']>[] {
  return questions.flatMap((q) => {
    // The header can be the only difference between two questions with the same wording.
    const head = {question: q.question, ...(q.header && {header: q.header})}
    if (q.multi) {
      const picks = picksOf(q, answers[q.question])
      return picks.length ? [{...head, letter: picks.map((p) => p.letter ?? '·').join(', '), label: picks.map((p) => p.label).join(', '), picks}] : []
    }
    const label = answers[q.question]
    if (typeof label === 'string' && sharedLabel(q, label)) return [{...head, letter: '·', label, picks: [{letter: null, label}]}]
    const i = q.options.findIndex((o) => o.label === label)
    return typeof label === 'string' && i >= 0 ? [{...head, letter: LETTERS[i] ?? '·', label}] : []
  })
}
// Each answered card is keyed by its ask and its place, so the live answer and Barkpark's stored
// row of it (replayed on every stream open) are one card, never two.
const answeredBubbles = (id: string, cards: NonNullable<Bubble['answered']>[], at: string): Bubble[] => cards.map((c, i) => ({key: `answered-${id}-${i}`, role: 'assistant', text: '', answered: c, at}))
// An Allow or Deny answered: one card keyed by its ask, so the live answer and Barkpark's stored row
// of it (replayed on every stream open) are one card, never two.
const decidedBubble = (ask: Ask, decision: 'allow' | 'deny', at: string): Bubble => ({
  key: `decided-${ask.id}`,
  role: 'assistant',
  text: '',
  answered: {question: ask.what, letter: '', label: '', decision, detail: ask.detail?.split('\n').find((l) => l.trim())?.trim() ?? null},
  at,
})
const withNew = (all: Bubble[], more: Bubble[]) => {
  // All cards of one ask share a row. On reopening, the newest ask can be answered first.
  const seq = more[0]?.seq
  if (seq !== undefined) return withCards(all, more, seq)
  const fresh = more.filter((b) => !all.some((x) => x.key === b.key))
  return fresh.length ? [...all, ...fresh] : all
}

const NO_ASKS: Ask[] = []

let n = 0
export const key = () => `local-${++n}`

/** What goes with a message, as base64: a picture, or a text file or PDF (`file`, named by its name).
 *  `id`: a picture this conversation already stored (the picture viewer's): named by it, not stored again; with
 *  `file`, a text file or PDF already stored (Send again's), named by its id and name, its card saying `size`. */
export type Outgoing = {data: string; name: string; file?: boolean; id?: string; size?: string}
/** One stored attachment, as Barkpark answers the upload. */
type Stored = {id: string; media_type: string; byte_size: number}
const isPicture = (mediaType?: string) => !mediaType || mediaType.startsWith('image/')
const pictureRef = (id: string, name: string): AttachmentRef => sendableName(name) ? {id, name} : id
/** A file's size as its card says it: "25B" for 25 bytes, no space (the oracle's 1.0.3 card, oracle-file-sent, seen
 *  on its screenshot 2026-11-14). KB and MB were not seen: written the same way, a guess. */
export const fileSize = (bytes: number) => (bytes < 1000 ? `${bytes}B` : bytes < 999_500 ? `${Math.round(bytes / 1000)}KB` : `${(bytes / 1_000_000).toFixed(1)}MB`)
/** Barkpark's chat_unsupported tells us the computer cannot run this conversation. Even for a bot in
 *  its own folder, the reply does not say whether the host or Claude is missing something. */
export const CANNOT_RUN_HERE = "The bot's computer cannot run this conversation, so nothing was sent — check its setup (bp on PATH, Claude installed and signed in), restart barkpark-chat-host there, and update it only if it lacks bot folders."
/** The one sentence for a message whose fate is not known: it ends every such line in the app. */
export const MAY_HAVE_GONE = 'it may have been sent: look in the conversation before sending it again.'
/** Barkpark may have taken it (it gave no answer): the words stay, and this says so, so one Enter
 *  does not send it twice without a word. */
export const NO_ANSWER = `This message had no answer from Barkpark, so ${MAY_HAVE_GONE}`
/** The one sentence for a message whose fate is not known but whose resend is safe: it carries the
 *  same Idempotency-Key, so Barkpark runs it at most once. */
export const SAFE_AGAIN = 'sending it again is safe: it will not go twice.'
/** Barkpark gave no answer of its own, and the message has its key: the words stay, and sending
 *  them again as they are either sends them or finds they already went. */
export const NO_ANSWER_SAFE = `This message had no answer from Barkpark, so it may have been sent, but ${SAFE_AGAIN}`
/** That again is safe is so only of words in a box with their key. Of any other the line says to look first, as before
 *  keys: once the box holds other words than the ones it is about (typed meanwhile, another message's, or an edit), and
 *  after Send again, whose words are in no box: whatever is sent then goes under another key. */
export const besideOthers = (why: string) => why.replace(`it may have been sent, but ${SAFE_AGAIN}`, MAY_HAVE_GONE)
export const CANNOT_TAKE_FILES = "The bot's computer cannot take this file yet, so nothing was sent. Update its chat host, or send the words alone."

/** The conversation has given up listening, and Listen again's one try is under way. Each is said for as long as it is so, where no other line stands. */
const STOPPED = 'The conversation stopped listening for replies. Listen again, or reload the page to hear them.'
const TRYING = 'Listening for replies again…'
const RECONNECTING = 'Reconnecting to the conversation… replies will show once it is back'
/** The page's own call with an answer to the bot was lost (fetch rejects with a TypeError, "Failed to fetch"): nobody heard whether it got
 *  there. Said till the conversation is listened to again, or its card goes. */
export const ANSWER_LOST = 'The connection was lost, so your answer may not have reached the bot. If the card is still here when the connection is back, answer again.'

/** What Barkpark called what goes with a message, and what its bubble shows of it. */
export type Parts = {refs: AttachmentRef[]; images: string[]; imageNames: string[]; files: {id: string; name: string; size: string}[]}
/** One message, the same for as long as it is not known to have gone or not: sent again, it goes under the same key with
 *  the same stored ids, so Barkpark answers the first answer again and runs nothing twice (it keeps a key 24 h). `went`:
 *  when it first may have gone. Refused for sure, nothing ran, and Barkpark remembers that answer under the key: the next
 *  try has the next key, the same one in every tab. `look`: a try ended so that Barkpark may have run it and not remember
 *  its key (its own 5xx, or an answer this page never heard): from then no try is said to be safe. `how`: what became of this
 *  try, once that is known (tries.ts). The box that has the message keeps this with it (chat/outbox.ts). */
export type Message = {id: string; key: string; parts?: Parts; went?: number; look?: true; how?: How}
/** What a message's bubble has stood on the page with since Enter: here it goes on as that one. */
export type Shown = Pick<Bubble, 'key' | 'at' | 'srcs'>
const newMessage = (): Message => {
  const id = newId()
  return {id, key: id}
}
const nextKey = (key: string) => key.slice(0, -12) + ((parseInt(key.slice(-12), 16) + 1) % 2 ** 48).toString(16).padStart(12, '0')

/** How long the page waits for an answer of its own server, which itself gives up after about 68 s (server/ and api.ts):
 *  a line that died without a word would else hold the words for as long as the browser keeps the call. */
export const ANSWER_MS = 80_000
/** The same for one picture or file, with the time it takes to get there: the page is not told how far an upload has come,
 *  so it goes by size, at 250 kbit/s. The largest (3 MB, 4 MB as it is sent) has 208 s; at 1 Mbit/s it is there in 32. */
export const uploadMs = (data: string) => ANSWER_MS + (data.length * 8) / 250
class Deadline extends Error {}
/** The call is let go when its time is up: it holds nothing back, and nothing of it is heard later. */
const within = <T,>(ms: number, call: (signal: AbortSignal) => Promise<T>): Promise<T> => {
  const stop = new AbortController()
  let t: ReturnType<typeof setTimeout>
  const up = new Promise<never>((_, no) => {
    t = setTimeout(() => (no(new Deadline('there was no answer')), stop.abort()), ms)
  })
  return Promise.race([call(stop.signal), up]).finally(() => clearTimeout(t))
}

// The messages on their way now, from before their uploads: the page's, not one bot's, so leaving asks whichever is open.
const flying = new Set<object>()
// Home remounts on a bot switch. Its transport stays, as does a decision until it fails or the card closes.
type Decision = {word: 'allow' | 'deny'; sent: Promise<boolean | undefined>} | {confirmed: number}
const decisions = new WeakMap<Transport, Map<string, Decision>>()
// Keep direct choices and Send locked across bot switches until the call fails or the question closes.
const sendingPicks = new WeakMap<Transport, Map<string, Promise<boolean | undefined>>>()

const PER_FRAME = 200 // stored rows drawn in one frame (useConversation's later)
/** Runs f on the next frame (a hidden tab draws none: a short timer stands in); gives back its stop. */
const soon = (f: () => void): (() => void) => {
  if (document.hidden) {
    const t = setTimeout(f, 16)
    return () => clearTimeout(t)
  }
  const id = requestAnimationFrame(f)
  return () => cancelAnimationFrame(id)
}
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

/** Where a conversation's events come from and where a send goes: Barkpark, or Gate B's replay.
 *  `fleet` is the stream of every bot's state (Barkpark's /v1/chat/events: snapshot, then state).
 *  `answerSignal` opts into the fourth argument. Other transports receive only the three parts of an answer. */
export type Transport = {events: (sessionId: string) => string; fleet?: (sessionId: string) => string; send: (sessionId: string, content: string, attachments?: AttachmentRef[], key?: string, signal?: AbortSignal) => Promise<unknown>; upload?: (sessionId: string, data: string, signal?: AbortSignal) => Promise<Stored | {refused: string}>; picture?: (sessionId: string, id: string) => string; answerSignal?: boolean; answer?: (sessionId: string, requestId: string, decision: 'allow' | 'deny', signal?: AbortSignal) => Promise<unknown>; choose?: (sessionId: string, requestId: string, answers: Answers, signal?: AbortSignal) => Promise<unknown>}
/** A server function's refusal of a conversation that is not one of BarkBot's own (it throws NOT_OWN) as
 *  the answer `no`; anything else it throws is thrown on. */
const notOwn = <T, N>(call: Promise<T>, no: N): Promise<T | N> => call.catch((e: unknown) => {
  if (e instanceof Error && e.message === NOT_OWN) return no
  throw e
})
export const barkpark: Transport = {
  events: (id) => `/api/chat/${id}/events`,
  fleet: () => '/api/chat/events',
  // A conversation that is not one of BarkBot's own refuses before anything goes (server/own-session.ts):
  // a sure no, said as Barkpark's own refusals are, so the words and the files stay in the box. It says nothing of an earlier
  // try (`kept`).
  send: (id, content, attachments, key, signal) => notOwn(sendMessage({data: {id, content, attachments, key}, signal}), {failed: NOT_OWN, kept: true}),
  upload: (id, data, signal) => notOwn(uploadAttachment({data: {id, data}, signal}), {refused: NOT_OWN}),
  picture: (id, aid) => `/api/chat/${id}/attachments/${aid}`,
  answerSignal: true,
  answer: (id, requestId, decision, signal) => answerApproval({data: {id, requestId, decision}, signal}),
  choose: (id, requestId, answers, signal) => answerQuestion({data: {id, requestId, answers}, signal}),
}

/** One conversation. `transport` must be stable (module-level or memoized): a new one reconnects.
 *  `fleetState`: the bot's state as the page's one fleet stream says it (useFleet). Given, the
 *  conversation opens no fleet stream of its own; left out, it opens `transport.fleet` (Gate B). */
export function useConversation(sessionId: string | null, transport: Transport = barkpark, fleetState?: BotState, existing = false) {
  const [bubbles, setNow] = useState<Bubble[]>([])
  // Stored rows come in a burst on every stream open (a long conversation: thousands); each its own
  // render made opening one roughly cubic in its length. They are gathered and drawn once a frame;
  // any other change to the bubbles draws what is gathered first, so the order holds. A hidden tab
  // draws no frames: there a short timer stands in, so its rows are there all the same. A frame draws
  // at most PER_FRAME of them and asks for the next frame for the rest: one render of a whole long
  // conversation was one long task (1,500 rows, over 200 ms on a slow machine); rows are memoized
  // (Transcript.tsx Row), so each later frame renders only its own.
  const gathered = useRef<((all: Bubble[]) => Bubble[])[]>([])
  const filled = useRef(false) // something was put among the bubbles since they were last emptied
  // Whether the stored rows are all here (stored-known.ts), told of what the stream does below.
  const [word, setKnown] = useState<StoredWord>(sessionId ? 'waiting' : 'known')
  const kept = useRef<ReturnType<typeof storedRows> | null>(null)
  const stored = (kept.current ??= storedRows(setKnown, () => gathered.current.length > 0, sessionId))
  // The first render already belongs to this conversation, before the stream effect runs.
  const known = stored.first(sessionId, existing) ?? word
  const frame = useRef<(() => void) | null>(null) // stops the frame (or timer) asked for
  const draw = useCallback((most = Infinity) => {
    if (frame.current) frame.current(), (frame.current = null)
    const fs = gathered.current.splice(0, most)
    if (gathered.current.length) frame.current = soon(() => ((frame.current = null), draw(PER_FRAME)))
    if (fs.length) (filled.current = true), setNow((all) => fs.reduce((a, f) => f(a), all))
    stored.drawn()
  }, [])
  const setBubbles = useCallback((u: Bubble[] | ((all: Bubble[]) => Bubble[])) => (draw(), (filled.current = true), setNow(u)), [draw])
  const later = useCallback((f: (all: Bubble[]) => Bubble[]) => {
    gathered.current.push(f)
    if (!frame.current) frame.current = soon(() => ((frame.current = null), draw(PER_FRAME)))
  }, [draw])
  // The tools the working line named this page's life, each with the message it answered (Activity's Turns, chat/turns.ts).
  const [tools, setTools] = useState<ToolUse[]>([])
  const corrected = useRef<{old: string; key: string} | null>(null) // the opening question can change before the next drawing
  const usedAny = useRef(false) // something was put among them since they were last emptied
  const said = useRef<Bubble[]>(bubbles)
  said.current = bubbles
  // A press may come between a stored row and the frame that draws it.
  const includingRows = useCallback(() => gathered.current.reduce((all, f) => f(all), said.current), [])
  // A tool heard twice on claude's stream counts once by id. A turn whose question was missing
  // must not give its tools to an older question while the rows are on their way.
  const used = useCallback((name: unknown, id: unknown, asks: boolean, input?: Frame) => {
    if (typeof name !== 'string') return
    // On return the question may be waiting for its frame. After a drop the
    // same turn number can survive even though a newer question has arrived.
    const local = heard.current.local
    const last = lastUser(asks && local?.turn === turn.current ? includingRows() : said.current)
    if (!last || (!asks && last.turn !== turn.current)) return
    usedAny.current = true
    const owner = corrected.current?.old === last.key ? corrected.current.key : last.key
    const file = fileOf(name, input) // on claude's stream only the second hearing has it
    setTools((all) => {
      const at = all.findIndex((t) => t.id === id)
      if (at < 0) return [...all, {id: typeof id === 'string' ? id : newId(), name, turn: owner, file}]
      return file && !all[at].file ? all.map((t, i) => (i === at ? {...t, file} : t)) : all
    })
  }, [includingRows])
  const [working, setWorking] = useState<Working>(null)
  // The turn that runs began where this page could not hear it: before it opened, or while the stream was away. `silent`: nothing
  // of it is heard yet, only that the bot works. `since`: when it was said to begin, if that was heard. `heard`: when this page first knew of it.
  const [mid, setMid] = useState<{silent: boolean; heard: number; since?: number} | null>(null)
  const [awaited, setAwaited] = useState(false) // a turn is over and its answer is not on the page yet: nobody says "replied"
  const [error, setError] = useState<string | null>(null)
  // A fresh read can switch conversations in place. Retire the old retry warning before drawing the new one.
  const [errorSession, setErrorSession] = useState(sessionId)
  if (errorSession !== sessionId) {
    setErrorSession(sessionId)
    if (error === NO_ANSWER) setError(null)
  }
  // Keep both reports if a newer error has the line, even before the next drawing.
  const [retryReason, setRetryReason] = useState<string | null>(null)
  const lineNow = useRef(error)
  lineNow.current = error
  const [failed, setFailed] = useState<FailedRun | null>(null)
  // Only live reports, independent of the alert and its retry target. Two turns can
  // end in one render. Retire only the reports in that render, even with voice off.
  const [liveFailures, setLiveFailures] = useState<{sessionId: string; turn: number; line: string}[]>([])
  useEffect(() => {
    if (liveFailures.length) setLiveFailures((all) => all.filter((f) => !liveFailures.includes(f)))
  }, [liveFailures])
  const failure = useRef<FailedRun | null>(null) // current even between two live events in one drawing
  const covered = useRef<string | null>(null) // the line Reconnecting replaced
  const retire = useCallback((was: FailedRun | null) => {
    if (!was || failure.current !== was) return
    failure.current = null
    if (covered.current === was.line) covered.current = null
    setError((e) => (e === was.line ? null : e))
    setFailed(null)
  }, [])
  useEffect(() => {
    if (retryReason && error === retryReason) setRetryReason(null)
    // Reopened after a race with Reconnecting. Restore only the words.
    if (retryReason && error === null) retire(failed?.line === retryReason ? failed : null), setError((e) => e ?? retryReason)
  }, [error, retryReason, failed, retire])
  useEffect(() => {
    if (!failed) return
    // A late question may stand above even the previous turn's words. Only
    // a question below this turn's last words (or its known question if it
    // said nothing) supersedes the failure. Cards belong to neither side.
    let at = -1
    bubbles.forEach((b, i) => {
      if (b.answered) return
      if (b.role === 'user' ? b.key === failed.key : failed.turn && b.turn === failed.turn) at = i
    })
    // A phone question already heard when this turn failed cannot supersede the failure, even if drawn later.
    if (at >= 0 && bubbles.some((b, i) => i > at && userMessage(b) && !b.sending && b.key !== failed.key && (b.seq ?? Infinity) > failed.lastQuestion)) retire(failed)
  }, [bubbles, failed, retire])
  const [advisory, setAdvisory] = useState<MinMacsAdvisory | null>(null)
  // What waits for the person's answer. A bot can ask for more than one thing at once (two pages read side by side, two helpers),
  // and its turn goes on only when each has its answer: the first stands as the card, the others come after it.
  const [asks, setAsks] = useState(NO_ASKS)
  const ask = asks[0] ?? null
  const waiting = useRef(asks) // the same, at once: more than one may come before the next drawing
  const setWaiting = useCallback((f: (all: Ask[]) => Ask[]) => setAsks((waiting.current = f(waiting.current))), [])
  const change = useCallback((id: string, what: Partial<Ask>) => setWaiting((all) => all.map((a) => (a.id === id ? {...a, ...what} : a))), [])
  const cameAt = useRef(0) // when a card last came out from behind another
  const settled = useCallback((id: string) => {
    if (!waiting.current.some((a) => a.id === id)) return
    if (waiting.current[0].id === id && waiting.current.length > 1) cameAt.current = Date.now()
    setWaiting((all) => all.filter((a) => a.id !== id))
  }, [])
  const answered = useRef<{id: string; cards: NonNullable<Bubble['answered']>[]; decided?: Bubble; sure?: boolean; seq?: number} | null>(null) // an answer given, until its card goes
  const [listening, setReady] = useState<boolean | 'paused'>(false)
  const ready = listening === true, paused = listening === 'paused'
  const room = useRef<ReturnType<typeof streamRoom>>(undefined)
  const [stopped, setStopped] = useState(false) // the stream gave up for good: no send can be heard until Listen again or a reload
  // After the stop, by Listen again or by itself, the stream is tried once more while `trying`; `relistened` counts the
  // presses that opened it, so the page can say so once and put the focus back in Prompt.
  const [trying, setTrying] = useState(false)
  const [relistened, setRelistened] = useState(0)
  const relisten = useRef<(() => void) | null>(null)
  const text = useRef<string | null>(null) // the reply block being written, not shown until it ends
  const leave = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [botState, setBotState] = useState<BotState>(null)
  const bot = useRef<BotState>(null) // the same, for event handlers
  const heard = useRef<Heard>(nothingHeard())
  // A refusal or replay can be heard after the failure it seemed to own.
  const disown = useCallback((key: string) => {
    if (heard.current.local?.key === key) heard.current.local = undefined
    const run = failure.current
    if (run?.key === key) setFailed((failure.current = {...run, key: undefined}))
  }, [])
  // It waits out the end of the bot's turn: drawn last, and no message of the conversation yet, whose answer is still coming in.
  const [resting, setResting] = useState<Bubble | null>(null)
  // A message, most likely one from here, that the bot may not have got: said till its person sends, or takes it away.
  const [notGot, setNotGot] = useState(false)
  const dismiss = useCallback(() => {
    if (sessionId) owedOf(sessionId).line = false
    setNotGot(false)
  }, [sessionId])
  const turned = useCallback(() => Object.assign(heard.current, {asked: null, sentAt: 0, turnAt: Date.now()}), [])
  const runs = useRef(false)
  runs.current = !!(working && !working.ended && !working.leaving) || !!(ask && !ask.stored)
  const botTurn = useCallback((): Turn => {
    const {sentAt, heardAt, endedAt, turnAt, workedAt, going} = heard.current
    // Two streams tell of it, and either may be away: the newest word counts. A turn's end, over the state; and a bot that is
    // idle since, over a line that still waits for its answer.
    return {state: endedAt > workedAt ? null : bot.current, runs: runs.current && !(bot.current === 'idle' && endedAt >= turnAt), sentAt, heardAt, endedAt, going: going > 0}
  }, [])
  const outside = fleetState !== undefined
  const quiet = fleetState === 'idle' && botState === 'idle' && known === 'known' && !working && !mid?.silent && !awaited && !ask && !resting && !notGot && !error
  const idle = useRef(quiet)
  idle.current = quiet
  const given = useRef(fleetState ?? null)
  given.current = fleetState ?? null
  // The open conversation's own ear for the bot's state: it ends a turn whose end the stream missed.
  const stateHeard = useRef<((s: BotState, was: BotState) => void) | null>(null)
  const noCut = useRef<((key: string) => void) | null>(null) // a message has gone: nothing is said of the turn before
  const card = useRef<Ask | null>(null) // the ask as drawn, for the same
  card.current = ask
  const noRow = useRef<((key: string) => void) | null>(null) // the same ear, for a message taken back from the page
  const take = useCallback((s: BotState) => {
    const was = bot.current
    const worked = was === 'working' || was === 'blocked'
    bot.current = s
    setBotState(s)
    heard.current.heardAt = Date.now()
    if (s === 'working' || s === 'blocked') turned().workedAt = Date.now()
    else if (worked) heard.current.endedAt = Date.now()
    if (busy(s)) setWorking((w) => (w?.held ? {...w, held: false} : w))
    stateHeard.current?.(s, was)
  }, [turned])
  // A new line is held while the bot is not Working; once shown it stays until the turn ends.
  const fresh = (w: Working) => !w || w.leaving
  const held = (w: Working) => (fresh(w) ? !busy(bot.current) : w!.held)
  // `now` is read once, where the line is asked for: React works a state that waits out again on each drawing, and a clock
  // read in there began the line's time anew.
  const since = (w: Working, now: number) => (fresh(w) ? now : w!.since)

  const show = useCallback((label: string, toolId?: string) => {
    if (leave.current) clearTimeout(leave.current), (leave.current = null)
    const now = Date.now()
    setWorking((w) => ({label, ...(toolId && {toolId}), leaving: false, first: fresh(w), held: held(w), since: since(w, now)}))
  }, [])
  // "Typing…" waits one frame: text that lands within the frame it began never shows it (the
  // oracle shows no "Typing…" for a reply that arrives whole, Gate B say-hi-2).
  const typing = useRef<number | null>(null)
  const typingSoon = useCallback(() => {
    if (typing.current === null) typing.current = requestAnimationFrame(() => ((typing.current = null), show('Typing…')))
  }, [show])
  // The line starts with the mark alone: the oracle's row has no words until it has something
  // to say (Gate B, say-hi: the row at 960 ms is empty, its first label comes at 2.4 s).
  // A new model message in the same turn keeps what the line said, unless that was "Typing…".
  const resume = useCallback(() => {
    if (leave.current) clearTimeout(leave.current), (leave.current = null)
    const now = Date.now()
    setWorking((w) => (w && !w.leaving && w.label !== 'Typing…' ? (w.ended ? {...w, ended: false} : w) : {label: '', leaving: false, first: fresh(w), held: held(w), since: since(w, now)}))
  }, [])
  const turn = useRef(0) // the turns heard so far: the number of the one that runs
  const land = useCallback((given: Omit<Bubble, 'key'>, running?: number) => {
    // A message the page shows before Barkpark's row comes is timed by the page's clock; the row's own time replaces it when it claims the bubble.
    const b = given.at || given.seq !== undefined ? given : {...given, at: new Date().toISOString()}
    if (b.role === 'assistant' && typing.current !== null) cancelAnimationFrame(typing.current), (typing.current = null)
    // A history row (event: message, replayed on every connect) waits for the frame and claims what
    // the page showed live instead of doubling it (stored-row.ts; Gate B replays it after a reconnect);
    // a live message shows at once (after the rows gathered before it).
    const seq = b.seq
    if (seq !== undefined) later((all) => withRow(all, {...b, seq}, running))
    else {
      const [mine, of] = [{...b, key: key()}, turn.current]
      setBubbles((all) => withHeard(all, mine, of))
      return mine.key
    }
  }, [later, setBubbles])
  const end = useCallback(() => {
    // Measured: the line goes ~100 ms after the reply lands, then a 140 ms exit.
    // A turn can end twice (result then exit): one timer only, or the stray one hides the next line.
    if (leave.current) clearTimeout(leave.current), (leave.current = null)
    if (typing.current !== null) cancelAnimationFrame(typing.current), (typing.current = null)
    setWorking((w) => (w ? {...w, ended: true} : w))
    leave.current = setTimeout(() => {
      setWorking((w) => (w ? {...w, leaving: true} : w))
      leave.current = setTimeout(() => setWorking(null), 140)
    }, 100)
  }, [])

  useEffect(() => {
    // Only a change of session uses existing. A later confirmation keeps the same stream.
    stored.of(sessionId, existing)
    text.current = null // what the last conversation's bot was in the middle of saying is not this one's
    gathered.current = [] // the last conversation's rows not drawn yet stay there
    // Only a list with something in it is emptied. React takes over a page from the server at its lowest priority, and what an
    // effect sets then has that priority too: the emptying waited behind the rows, and till its turn came each drawing ran
    // every row's update again on top of it, so all rows were new and all were drawn again (rows-stay.test.mjs).
    draw()
    if (filled.current) (filled.current = false), setNow([])
    if (usedAny.current) (usedAny.current = false), setTools([])
    corrected.current = null
    setAdvisory(null)
    setWorking(null)
    setMid(null)
    setAwaited(false)
    retire(failure.current)
    setRetryReason(null)
    covered.current = null
    setWaiting(() => NO_ASKS)
    answered.current = null // another conversation: an answer given in the last one stays there
    heard.current = nothingHeard(heard.current.going)
    setNotGot(!!sessionId && owedOf(sessionId).line)
    setResting(null)
    setReady(false)
    setStopped(false)
    setTrying(false)
    setBotState(null)
    if (!sessionId) return
    // EventSource gives up for good on a non-200 answer (404 for a denied session, 502 if the
    // ownership check fails, or Barkpark's stream status): the stream is reopened after a growing delay, 1s up
    // to 16s, five tries, then the conversation's line says so. History replays from 0; land() dedups by seq.
    const ears: [string, (e: Event) => void][] = []
    const on = (type: string, f: (e: Event) => void) => ears.push([type, (e) => ((heard.current.heardAt = Date.now()), f(e))])
    let es: EventSource | null = null
    let replay: Bubble['replay']
    let openings = 0
    let openingQuestion: string | undefined
    let retry: ReturnType<typeof setTimeout> | undefined
    let tries = 0
    let gone = false
    let asleep = false // gave up: the browser coming back online, or the tab being shown, tries once more
    let woken = false // that one more try is under way
    let pressed = false // and Listen again was pressed for it, or during it
    // The lines of that try: while it is under way, and when it was refused too. Each reads
    // differently from the one before it, so the alert says every outcome once.
    const STILL = 'The conversation is still not listening for replies. Listen again, or reload the page to hear them.'
    const deaf = (e: string | null) => e === STOPPED || e === STILL || e === TRYING || e === RECONNECTING
    // A drop not healed within 2 s says so; the next open puts back the line it covered (a run failure
    // said before the drop), or takes it away. A line said meanwhile stays.
    let down: ReturnType<typeof setTimeout> | undefined
    const open = () => {
      if (gone) return
      const s = (es = new EventSource(transport.events(sessionId)))
      for (const [type, f] of ears) s.addEventListener(type, f)
      s.onopen = () => {
        stored.opened()
        replay = replay ? 'reconnect' : 'opening'
        openings++
        ahead.clear() // a new connection replays rows, never the old live events
        tries = 0
        up = true
        // Opened again in the middle of a turn: what the bot said while the stream was down is lost,
        // so the text so far is not the reply. It is dropped, and the rest of the turn is heard as a
        // reload hears it (a tail): the stored row, asked for at the turn's end, lands it whole.
        if (started) (tail = true), (text.current = null)
        if (opened) reopened = true
        opened = Date.now()
        rowed = asked = false
        if (heard.current.asked) heard.current.asked.back = true
        // A whole turn may have passed in the gap. Keep only a link made before it.
        if (!heard.current.local?.turn) heard.current.local = undefined
        unheard()
        unseen()
        // With more than one waiting, the first may have had its answer in the drop: its row does not come again by itself, and the
        // one behind it would never be seen.
        const single = waiting.current[0]
        if (waiting.current.length > 1 || uncertainCard()) rows(0, -1)
        // A lone card can miss its confirmation too. Its pending row is behind the reconnect cursor.
        // Read only its final state, so a late pending copy cannot reopen it after live confirmation.
        else if (single?.answering && single.seq !== undefined) rows(0, -1, true, new Map([[single.id, {}]]))
        if (cutting) cutShort()
        clearTimeout(down), (down = undefined)
        setReady(true)
        setStopped(false)
        const back = covered.current
        covered.current = null
        setError((e) => (e === ANSWER_LOST ? null : deaf(e) ? back : e))
        if (woken) (woken = false), setTrying(false)
        if (pressed) (pressed = false), setRelistened((n) => n + 1)
      }
      s.onerror = () => {
        stored.dropped()
        setReady(false)
        if (up) missedAsks = sawUnblocked
        up = false
        lapsed = true
        running = undefined
        releaseReplies()
        if (!gone) forgetSteps()
        clearTimeout(late), (late = undefined)
        clearTimeout(silent) // it goes on when the stream is back
        if (!gone && started && !lost) (lost = true), expect()
        if (cutting || works) missed = !cutting // what comes after the next drop may be another turn's
        if (!gone) another(), unseen()
        if (!gone && down === undefined) down = setTimeout(() => setError((e) => { if (e === ANSWER_LOST) return e; if (!deaf(e)) covered.current = e; return RECONNECTING }), 2000)
        if (gone || s.readyState !== EventSource.CLOSED) return
        s.close()
        if (tries >= 5) {
          clearTimeout(down)
          asleep = true
          setStopped(true)
          stored.gaveUp()
          setError(woken ? STILL : STOPPED)
          if (woken) (woken = pressed = false), setTrying(false)
          unseen()
          return
        }
        retry = setTimeout(open, 1000 * 2 ** tries++)
      }
    }
    // A laptop that slept through the five tries: one more when it is back (a refusal stops again at once). The line says it is
    // trying until the stream opens (the line goes) or is refused again (it says it is still not listening). Another line stays.
    const wake = () => {
      if (!asleep || gone) return
      asleep = false
      stored.trying()
      woken = true
      setTrying(true)
      setError((e) => (deaf(e) ? TRYING : e))
      open()
    }
    const shown = () => document.visibilityState === 'visible' && wake()
    // Listen again: the same one more try, asked for on the stop line. Pressed while the page tries by itself, that try is its own.
    relisten.current = () => {
      if (gone || !(asleep || woken)) return
      pressed = true
      if (asleep) setError(TRYING)
      wake()
    }
    window.addEventListener('online', wake)
    document.addEventListener('visibilitychange', shown)
    const deciding = decisions.get(transport) ?? new Map<string, Decision>()
    decisions.set(transport, deciding)
    const sendingHere = sendingPicks.get(transport) ?? new Map<string, Promise<boolean | undefined>>()
    sendingPicks.set(transport, sendingHere)
    const closeDecision = (id: string, seq?: number) => {
      const key = picksKey(id, sessionId)
      if (seq === undefined) return deciding.delete(key)
      if (!deciding.has(key)) return false
      // Live confirmation can beat storage. Keep just the row number across bot switches
      // until history shows the result, so a pending copy cannot offer both buttons again.
      deciding.set(key, {confirmed: seq})
      return true
    }
    const closedQuestions = new Set<string>()
    const ahead = new Map<string, string>() // only a separate history read can overtake a live ask
    const closeQuestion = (id: string) => {
      if (closedQuestions.has(id)) return // a final row can follow live confirmation
      closedQuestions.add(id)
      sendingHere.delete(picksKey(id, sessionId))
      keepPicks(id, null, sessionId)
    }
    // One more ask. Heard live, it comes after the card that stands, so a press on its way to that one never lands on another. Read
    // from its row, it is the newer that stands: the other may have had its answer in the drop. That one's row does not come again
    // by itself, so after a drop the rows are read once more: they say which wait still. A card with a message, an answer or a
    // turn's start after it is of a turn that is over, its row never canceled: it goes, and never takes the place of a newer.
    const asksToo = (its: Ask) => {
      if (closedQuestions.has(its.id)) {
        if (its.stored) return
        const earlier = ahead.get(its.id)
        ahead.delete(its.id)
        if (earlier && earlier === JSON.stringify(its.questions)) return
        closedQuestions.delete(its.id)
        for (const q of its.questions ?? []) q.reasked = true
      }
      const sending = its.questions && sendingHere.get(picksKey(its.id, sessionId))
      if (sending) {
        its.answering = 'choice'
        void sending.then((ok) => { if (!ok && !gone && waiting.current.some((a) => a.questions === its.questions)) change(its.id, {answering: null}) })
      }
      const key = picksKey(its.id, sessionId)
      const decision = !its.questions && deciding.get(key)
      if (decision && 'confirmed' in decision) {
        if (its.seq === decision.confirmed) return
        deciding.delete(key) // a new live ask or a different row
      } else if (decision) {
        its.answering = decision.word
        void decision.sent.then((ok) => {
          if (ok || gone || deciding.has(key) || !waiting.current.some((a) => a.id === its.id && a.answering === decision.word)) return
          change(its.id, {answering: null})
          inDoubt(its.id, retryLine)
        })
      }
      const since = Math.max(person, replied, from), had = waiting.current
      if (!had.length) several = lapsed = false
      setWaiting((all) => {
        if (all.some((a) => a.id === its.id)) return all.map((a) => (a.id === its.id ? its : a))
        if (its.seq !== undefined && its.seq <= since && all.length) return all
        const left = all.filter((a) => a.answering || a.seq === undefined || a.seq > since)
        return its.stored && left[0]?.seq !== undefined && left[0].seq < its.seq! && !left[0].answering ? [its, ...left] : [...left, its]
      })
      if (waiting.current.length < 2 || waiting.current.length <= had.length) return
      several = true
      if (its.stored || lapsed) rows(0, -1)
    }
    // A completion heard here without a press tells us where the card stood, but
    // only its row knows the answer. Keep the keys on either side as they land.
    type Place = {after?: string; before?: string}
    let previous: string | undefined
    let remote = new Map<string, Place>(), reading = new Map<string, Place>()
    const beside = (first: string, last = first) => {
      for (const place of remote.values()) place.before ??= first
      previous = last
    }
    const spoken = (text: string) => beside(land({role: 'assistant', text})!)
    const row = (e: Event, cardsOnly = false) => {
      const m = JSON.parse((e as MessageEvent).data) as {seq: number; role: string; source_markdown?: string; turn_outcome?: string; inserted_at?: string; metadata?: Frame; attachments?: {id: string; media_type?: string; byte_size?: number | null; name?: string}[]}
      const meta = m.metadata, id = meta?.request_id
      const terminal = ['approval', 'plan', 'question'].includes(m.role) && ['allowed', 'denied', 'canceled'].includes(meta?.approval_status)
      if (cardsOnly && (!terminal || !reading.has(id))) return
      const place = reading.get(id) ?? remote.get(id)
      if (place && meta?.approval_status === 'pending') return
      // Older rows can have a picture id and no name.
      const held = (m.attachments ?? []).filter((a) => typeof a.id === 'string')
      const pictures = held.filter((a) => isPicture(a.media_type))
      const images = pictures.map((a) => a.id)
      const imageNames = pictures.map((a) => a.name ?? '')
      const imageKinds = pictures.map((a) => a.media_type ?? '')
      const files = held.filter((a) => !isPicture(a.media_type)).map((a) => ({id: a.id, name: a.name || 'file', size: typeof a.byte_size === 'number' ? fileSize(a.byte_size) : ''}))
      if ((m.role === 'user' || m.role === 'assistant') && (m.source_markdown || held.length)) {
        const interrupted = m.role === 'assistant' && m.source_markdown?.trim() && (m.turn_outcome ?? meta?.turn_outcome) === 'interrupted'
        // Capture the stream now: it may reopen before the frame draws this row.
        return land({
          role: m.role, text: m.source_markdown ?? '', seq: m.seq, replay: e.currentTarget === es ? replay : undefined, ...(interrupted && {interrupted: true as const}),
          ...(typeof m.inserted_at === 'string' && Number.isFinite(Date.parse(m.inserted_at)) ? {at: m.inserted_at} : {}),
          ...(images.length ? {images, imageNames, imageKinds} : {}), ...(files.length ? {files} : {}),
        }, running)
      }
      // An ask answered or decided (in another tab too, its control_completed lost in a drop), or canceled as its turn ended: over.
      if (terminal && typeof id === 'string') {
        if (m.role === 'question') {
          if (e.currentTarget !== es && !closedQuestions.has(id) && !waiting.current.some((a) => a.id === id && !a.stored)) ahead.set(id, JSON.stringify(questionsOf(meta?.input)))
          closeQuestion(id)
        } else closeDecision(id)
        settled(id)
        remote.delete(id)
        reading.delete(id)
      }
      const put = (cards: Bubble[]) => setBubbles((all) => {
        if (!place) return withCards(all, cards, m.seq)
        let at = all.findIndex((b) => b.key === place.before)
        if (at < 0) {
          at = all.findIndex((b) => b.key === place.after) + 1
          if (!at) return withCards(all, cards, m.seq)
          // Successive asks at the end share their preceding bubble.
          while (all[at]?.answered && (all[at].seq ?? Infinity) < m.seq) at++
        }
        const fresh = cards.filter((b) => !all.some((x) => x.key === b.key)).map((b) => ({...b, seq: m.seq}))
        return fresh.length ? [...all.slice(0, at), ...fresh, ...all.slice(at)] : all
      })
      // A question already answered: Barkpark's row keeps the chosen answers (metadata.answers,
      // Barkpark #28852), so after a reload its card is back, answered, where it was asked.
      if (m.role === 'question' && meta?.approval_status === 'allowed' && typeof meta.request_id === 'string' && meta.answers && typeof meta.answers === 'object' && !Array.isArray(meta.answers)) {
        const cards = answeredCards(questionsOf(meta.input), meta.answers as Record<string, unknown>)
        const at = typeof m.inserted_at === 'string' && Number.isFinite(Date.parse(m.inserted_at)) ? m.inserted_at : new Date().toISOString()
        if (cards.length) put(answeredBubbles(meta.request_id, cards, at))
        return
      }
      // An Allow or Deny already answered: its card is back, where it was asked.
      if ((m.role === 'approval' || m.role === 'plan') && (meta?.approval_status === 'allowed' || meta?.approval_status === 'denied') && typeof meta.request_id === 'string') {
        const at = typeof m.inserted_at === 'string' && Number.isFinite(Date.parse(m.inserted_at)) ? m.inserted_at : new Date().toISOString()
        const decided = decidedBubble(askOf(meta.request_id, String(meta.tool_name ?? 'a tool'), meta.input), meta.approval_status === 'allowed' ? 'allow' : 'deny', at)
        return put([decided])
      }
      if (['approval', 'plan', 'question'].includes(m.role) && meta?.approval_status === 'pending' && typeof meta.request_id === 'string') {
        // Answered here before its row came: its card gets that number all the same, or a later card would go above it (withCards).
        if (answered.current?.id === meta.request_id) answered.current.seq = m.seq
        // Read again, it is the card that is here already.
        if (waiting.current.some((a) => a.id === meta.request_id)) change(meta.request_id, {seq: m.seq})
        else {
          // Only the reopened conversation's own replay, never a separate history read.
          const recovered = missedAsks && e.currentTarget === es && m.seq > top
          asksToo({...askOf(meta.request_id, String(meta.tool_name ?? 'a tool'), meta.input), stored: true, seq: m.seq, recovered})
        }
      }
    }
    // Its turn was heard on neither stream (both were away for all of it), but its answer is stored and the bot is idle: it is over.
    // Said only when no row and no word of the bot has come for QUIET_MS: the last row may be another message, and the bot's state
    // comes back by a stream of its own. In doubt the next message waits.
    let quieting: ReturnType<typeof setTimeout> | undefined
    let settledOpen: number | null | undefined // null from a pause through its opening replay
    const unheard = () => {
      clearTimeout(quieting)
      quieting = setTimeout(() => {
        const {asked} = heard.current
        if (up && asked?.row && newest === 'assistant' && bot.current === 'idle') turned().endedAt = Date.now()
        if (up && !started && newest === 'assistant' && bot.current === 'idle') unanswered = 0 // what has no answer by now was stopped
        if (up && missed && bot.current === 'unknown') cutting || cutShort() // no more rows come, and it did not end well
        if (up && settledOpen !== opened) (settledOpen = opened), room.current?.check()
      }, QUIET_MS)
    }
    type QuestionRead = boolean | 'opening'
    const taken = (e: Event, forQuestion: QuestionRead = false, lookupTurn?: number) => {
      // The rows of a turn that dropped: the person's messages not stored before, then its answer.
      const {seq, role, source_markdown: words} = JSON.parse((e as MessageEvent).data) as {seq: number; role: string; source_markdown?: string}
      // The extra look can race ahead of the live reply. Only take new questions from it.
      if (forQuestion === 'opening' && (!up || openings !== 1 || role !== 'user' || seq <= top)) return
      // Earlier live replies may have no row number yet. Let them claim their rows
      // before the next question or card can land above them.
      if (lookupTurn !== undefined && role !== 'assistant') releaseReplies()
      // A reply may be this turn's while a question waits for one, or if it holds words the turn has said.
      // Count it now, match it at the end or on a drop. Any other is older, and so are those held before it.
      if (lookupTurn !== undefined && running === lookupTurn && role === 'assistant' && seq > from) {
        if (unanswered || [...uttered, flat(text.current ?? '')].some((w) => w && flat(words ?? '').includes(w))) questionReplies.push(e)
        else releaseReplies(), row(e)
      } else row(e)
      if (forQuestion === 'opening' && openingQuestion) {
        // A card, a tool or even the end of this turn can beat its question here.
        const old = corrected.current?.key ?? openingQuestion, key = `seq-${seq}`
        corrected.current = {old: openingQuestion, key}
        if (before === old) before = key
        if (previous === old) previous = key
        for (const places of [remote, reading]) for (const place of places.values()) if (place.after === old) place.after = key
        if (usedAny.current) setTools((all) => all.map((t) => t.turn === old ? {...t, turn: key} : t))
        // Keep the failure line, but never transfer Send again to a different message.
        const run = failure.current
        if (run?.key === old) setFailed((failure.current = {...run, key: undefined}))
      }
      if (seq > top && role === 'user') {
        if (openings === 1 && e.currentTarget === es) openingQuestion = `seq-${seq}`
        const it = mine.find((m) => !m.came && m.words === flat(words ?? ''))
        if (it) it.came = true
        else owed = Math.max(0, owed - 1)
        answer = false
      }
      if (seq > top && role === 'user') {
        person = seq
        unanswered++
        const {asked} = heard.current
        if (asked?.back && !asked.row && asked.words === flat(words ?? '') && !asked.like--) asked.row = seq
      }
      if (seq > top && role === 'assistant') {
        if (!wholes.delete(flat(words ?? ''))) answer = true
        replied = seq
        unanswered = Math.max(0, unanswered - 1)
        setError((e) => (e === NOT_READ ? null : e))
        if (bot.current === 'idle') alive() // the turn that may have stopped ended well after all
        else if (person > cutAt) unsay() // the answer to a later message than that turn's
        if (!forQuestion && !started && !lost && atWork()) setAwaited((unsure = true)) // of a turn this page knows nothing of, and maybe only its first part
      }
      if (seq > top) (top = seq), (newest = role)
      rowed = true
      unheard()
      if (lost) clearTimeout(late), (late = undefined), unseen()
    }
    on('message', (e) => (stored.heard(), taken(e))) // this stream's own: the one asked for below says nothing of it
    // Barkpark sends a stored row only when a stream opens (from the asked-for cursor), never as
    // it is written (seen live 2026-11-13). So after a turn heard from its middle, the rows are
    // asked for once more: the whole reply is among them, and a row already shown is not doubled.
    // Looking up a question must not cancel an earlier reply's read or its next try.
    let stopRows: (() => void) | undefined
    let stopQuestion: (() => void) | undefined
    let stopCards: (() => void) | undefined
    // Where no other line stands, nor the one of a message the bot may not have got.
    const tell = (why: string) => void (owedOf(sessionId).line || setError((e) => e ?? why))
    const rows = (tried = 0, from = top, forQuestion: QuestionRead = false, cards?: Map<string, Place>) => {
      if (gone) return
      // A new replay can take over a card lookup. A card lookup interrupts neither
      // a reply nor a question sent from another device.
      stopCards?.()
      if (!cards) stopQuestion?.()
      if (!forQuestion) stopRows?.()
      const places = reading = new Map([...reading, ...(cards ?? [])])
      const lookupTurn = forQuestion ? running : undefined
      const more = new EventSource(transport.events(sessionId))
      let asking: ReturnType<typeof setTimeout> | undefined // the end of its silence, or its next try
      const close = () => { clearTimeout(asking); more.close() }
      if (cards) stopCards = close
      else if (forQuestion) stopQuestion = close
      else stopRows = close
      let any = false
      // Closed once it has been silent: 4 s after a row, 10 s before the first (a slow connection). One that gave no row, or
      // was refused, is tried again after 1 s up to 16 s, five times; then the line says so, unless an answer came meanwhile.
      const shut = () => {
        if (gone) return
        close()
        if (reading === places) reading.clear()
        if (forQuestion) return // one look only, with no word about a missing answer
        // All rows were read once more, and the bot is idle: no other answer is to come, however many questions the page had
        // counted in the drop. Words that are in no row even so are no answer: that turn was stopped. Not idle: read again when it is.
        if (any && done && !atWork() && lastReply(said.current)?.seq !== undefined) return arrived()
        if (any && done) unsure = true
        // Asked for from the first row while a card stands: only the rows know whether it waits still, and no answer read before says
        // so. That one is tried again too, as many times. The line is not said of it: it speaks of an answer.
        const card = from < 0 && !done && waiting.current.length > 0
        if (any || (replied > from && !done && !card)) return
        if (tried < 5) asking = setTimeout(() => rows(tried + 1, from), 1000 * 2 ** tried)
        else if (!card) tell(NOT_READ)
      }
      const wait = (ms: number) => (clearTimeout(asking), (asking = setTimeout(shut, ms)))
      wait(10_000)
      more.onerror = () => {
        any = false // cut off: not all were read
        if (forQuestion || more.readyState === EventSource.CLOSED) shut()
      }
      more.addEventListener('message', (e) => {
        if (gone || more.readyState === EventSource.CLOSED) return
        any = true
        wait(4000)
        if (cards) row(e, true)
        else taken(e, forQuestion, lookupTurn)
      })
    }
    // finish clears numbered, but turn.current stays the same until a fresh start,
    // including when all we heard was the end.
    const reportFailure = (line: string) => {
      setError(line)
      const notice = {sessionId, turn: turn.current, line}
      setLiveFailures((all) => [...all, notice])
    }
    on('chat', (e) => {
      const f = JSON.parse((e as MessageEvent).data) as Frame
      if (import.meta.env.DEV) console.debug('[chat]', f.type, f.subtype ?? f.event?.type ?? '')
      const begins = f.type === 'system' && f.subtype === 'init'
      if (begins && done) next()
      if (begins || f.type === 'stream_event' || f.type === 'assistant') hears(), joined(across && !begins, begins)
      if (begins) return show('')
      if (f.type === 'stream_event') {
        const ev = f.event as Frame
        if (ev.type === 'content_block_start' && ev.content_block?.type === 'text') (text.current = ''), show('Typing…')
        else if (ev.type === 'content_block_start' && ev.content_block?.type === 'tool_use') used(ev.content_block.name, ev.content_block.id, asks), show(toolLabel(ev.content_block.name, undefined))
        else if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta' && text.current !== null) text.current += ev.delta.text
        else if (ev.type === 'content_block_stop' && text.current !== null) {
          whole()
          text.current = null
        }
        return
      }
      if (f.type === 'assistant') {
        for (const c of (f.message?.content ?? []) as Frame[]) if (c.type === 'tool_use') used(c.name, c.id, asks, c.input), show(toolLabel(c.name, c.input))
        return
      }
      if (f.type === 'result') {
        if (f.is_error) {
          const line = String(f.result ?? 'The run failed')
          if (gotNoTurn({error: line})) setError(line)
          else reportFailure(line)
        }
        ends(!f.is_error)
      }
    })
    // A registered host (the bot's own computer) speaks in runtime events, not claude's frames:
    // turn_started, text_delta, turn_completed, error. A host with Barkpark's item events
    // (task-f13fc4b4dc2af6de) also sends each tool call (item {type: tool_use, name, input}) and
    // each text block's edges (item {type: text}); an older one sends a turn_started per model
    // message instead. Either way a message that ends lands as its own bubble.
    // A page that opens in the middle of a reply (a reload) hears only the rest of it: the turn's
    // start is not replayed. That tail is not a message, so nothing of such a turn lands from the
    // live events; its stored row, which follows the turn's end, is the whole reply.
    const advise = minmacsAdvisories(() => window.localStorage, () => Math.floor(Date.now() / 1000))
    let pulseShown = false
    let started = false
    const steps = new Map<string, string>() // this turn's live tool labels in start order
    // A dropped stream never replays step endings. Forget the label too, even if no new step comes.
    const forgetSteps = () => {
      steps.clear()
      setWorking((w) => (w?.toolId ? {...w, toolId: undefined, label: ''} : w))
    }
    let first = true // no turn has been heard on this page yet
    let reopened = false // a turn may have passed between two opens
    const unmet = () => setMid((m) => (m?.silent ? null : m)) // the turn nothing was heard of is over
    let tail = false
    let midLine = false // NO_TURN split the words of one line between two bubbles
    let spoke = false // the turn has sent text: a summary label that comes after it is too late
    let silent: ReturnType<typeof setTimeout> | undefined
    let cutting = false
    let cutAt = 0 // the newest row as that was found
    const cutShort = () => {
      cutting = true
      cutAt = top
      clearTimeout(silent)
      silent = setTimeout(() => card.current || tell(STOPPED_AWAY), SILENT_MS)
    }
    const unsay = () => {
      cutting = false
      clearTimeout(silent)
      if (covered.current === STOPPED_AWAY) covered.current = null
      setError((e) => (e === STOPPED_AWAY ? null : e))
    }
    const alive = () => {
      short = missed = false
      unsay()
    }
    let sentHere: string | undefined // the send can beat the drawing of its bubble
    noCut.current = (key) => { sentHere = key; alive() }
    let ran = false // the fleet said this turn's bot Working (or waiting on the person), or nothing yet
    let real = false // the fleet has said this bot Working: a slow stream may tell of a turn after its bot is idle again
    let up = false // the stream is open
    let top = 0 // the newest stored row heard
    // A new question after losing an open stream can have missed its live alert. A first load,
    // even one that had to retry or opened on a waiting bot, and rows already read stay quiet.
    let sawUnblocked = false
    let missedAsks = false
    let newest = '' // whose it is
    let replied = 0 // the newest that is an answer
    let person = 0 // the newest that is a person's
    let from = 0 // the newest row there was as a turn was last heard to begin
    let several = false // more than one ask has waited since none did
    let lapsed = false // the stream has been away since none did
    let numbered: number | undefined // the turn we joined, even across a drop, until it ends or another takes its place
    let running: number | undefined // the turn being heard, with no drop since it began
    let unanswered = 0 // the stored questions read that may still wait for an answer, the running turn's among them
    let uttered: string[] = [] // what the running turn has said, message by message, as flat words
    const questionReplies: Event[] = []
    const releaseReplies = () => {
      for (const e of questionReplies.splice(0)) row(e)
    }
    let before: string | null = null // the message the turn before answered
    let asks = false // the message this turn answers is on the page (another tab's is said to no stream)
    // A turn that ended while the stream was down: its turn_completed was said to no stream, so the
    // working line stayed up for good and the next turn's text was taken for a tail (nothing of it
    // landed until its own end). The bot's state tells it: Working in this turn, then idle with the
    // stream heard nothing since the drop. It ends as turn_completed would, and the stored rows
    // are asked for, so the reply lands whole. A bot never said Working (a stand-in) is not judged.
    // It ends when its answer is on the page, not before: the page would say "replied" with no answer to see.
    //   lost ── the bot is idle ──► done ── its answer lands ──► the line goes, "replied"
    //                                 └── no answer, or the stream gave up ──► the line goes, nothing is said
    //                                                                          (an answer that comes later still lands so)
    // A tail whose end was heard has no line left; it is `done` too, until its answer lands.
    let lost = false // the stream dropped in this turn and has heard nothing of it since
    let done = false // that turn is over: what the bot says next is another turn's
    let short = false // and it did not end well
    let unsure = false // its answer so far is on the page, and nothing has said yet that it ended well: when the bot is idle, the rows are read once more
    const atWork = () => bot.current !== null && bot.current !== 'idle' // or called unknown
    let lives = false // a message got no turn of its own, so one runs, and the bot is called unknown for that: till it is said to work again, or is idle
    // The person's messages whose rows come before the answer: those on the page not stored yet,
    // and how many are not on it (another tab's, and those of turns begun and ended unheard).
    let mine: {key: string; words: string; came?: true}[] = []
    let owed = 0
    let works = false // the fleet has said Working of the turn being heard, whose end was not heard since
    let missed = false // the stream was away while the bot worked, and nothing was heard since: how that turn ended may have been said to no stream
    let idled = false // the bot has been idle since the turn being heard began
    let more = 0 // turns the fleet has told of after that one
    let answer = false // the newest new row is an answer
    const landed = () => answer && !owed && mine.every((m) => m.came) // and it is that turn's
    let opened = 0 // when the wait began
    let rowed = false // a row has come since
    let asked = false // the rows were asked for once more since
    let late: ReturnType<typeof setTimeout> | undefined
    // What was heard whole of the turns before, and is in no row yet: a row that says just that is theirs, and not the answer waited for.
    let wholes = new Set<string>()
    const expect = () => {
      answer = false
      const by = new Map<number, string>()
      for (const b of said.current) if (b.role === 'assistant' && !b.answered && b.whole && b.turn && b.seq === undefined) by.set(b.turn, (by.get(b.turn) ?? '') + flat(b.text))
      wholes = new Set(by.values())
      mine = said.current.filter((b) => b.role === 'user' && !b.answered && b.seq === undefined).map((b) => ({key: b.key, words: flat(b.text)}))
      owed = (asks ? 0 : 1) + more
      more = 0
    }
    // The person's message that stands last on the page, if one does.
    const question = () => {
      const last = [...said.current].reverse().find((b) => !b.answered)
      if (!gathered.current.length && last && last.key === corrected.current?.old) return corrected.current.key
      return gathered.current.length ? (newest === 'user' ? `seq-${top}` : null) : last?.role === 'user' ? last.key : null
    }
    const finish = () => {
      remote = new Map()
      previous = undefined
      clearTimeout(late), (late = undefined)
      started = tail = spoke = ran = lost = done = answer = lives = false
      midLine = false
      text.current = null
      running = numbered = undefined
      steps.clear()
      uttered = []
      releaseReplies()
    }
    // What is over takes its card with it, unless the bot may still wait on it: then the card's own row says (canceled), which
    // comes when the rows are asked for from the first (rows). One card too many is better than one lost.
    const unasked = () => { if (bot.current !== 'blocked' && bot.current !== 'unknown') setWaiting(() => NO_ASKS) }
    const unseen = () => {
      // Its answer is stored only when it is over, so that too tells it of a bot not said to work.
      if (!lost || !(done || ((ran || landed()) && (bot.current === 'idle' || (bot.current === 'unknown' && !lives))))) return
      if (!done && (short = bot.current === 'unknown')) owedOf(sessionId).began = 0 // as a failure that is heard
      done = true
      if (!up && !landed()) {
        unasked()
        setAwaited(true) // also where only a card was up, and no line says it is working
        if (asleep) quiet()
        return
      }
      // Barkpark's rows come one by one, and on a slow connection long after the stream opens: 2 s with no
      // more of them, 10 s with none, 30 s in all.
      late ??= setTimeout(landed() ? arrived : missing, landed() ? 20 : Math.max(0, Math.min(rowed ? 2000 : 10_000, opened + 30_000 - Date.now())))
    }
    // After a turn whose end was lost, another is heard from its start: a turn of its own, on a line of its own.
    const next = () => {
      const half = tail && !landed() && !asked
      finish()
      if (half) rows()
      setAwaited(false)
      setWorking(null)
    }
    const quiet = () => {
      unasked()
      setAwaited(true)
      end()
    }
    const missing = () => {
      if (gone) return
      late = undefined
      quiet()
      if (short) cutShort()
      if (!asked) (asked = true), rows()
    }
    const arrived = () => {
      if (gone) return
      const [again, cut] = [tail, short]
      unasked()
      finish()
      draw() // the answer first, then the word that it is there
      if (again) rows(0, -1) // the answer is here: no more tries, and no word of it
      setAwaited((unsure = cut || atWork())) // of one that may have stopped, or lives, that is no word that the bot has replied
      end()
      if (cut) cutShort()
    }
    // A turn's end, heard. Of a tail only the stored row is the whole answer: nobody says "replied" before it.
    const ends = (well: boolean, interrupted = false) => {
      alive()
      unmet()
      works = works && more > 0 // said of the turn after this one
      const [half, none, counted, of] = [tail || unsure || (done && !started), !started, lost, turn.current] // or its end was known, and the rows are being read
      if (none) heard.current.local = undefined // heard only its end
      if (!half && !none) setNow((all) => closed(all, of, interrupted)), setError((e) => (e === NOT_READ ? null : e)) // that was of an earlier answer
      before = question() ?? before
      const cards = remote
      finish()
      // A stopped turn can close a question before its canceled row arrives.
      for (const a of waiting.current) a.questions ? closeQuestion(a.id) : closeDecision(a.id)
      setWaiting(() => NO_ASKS)
      turned().endedAt = Date.now()
      if (!well) owedOf(sessionId).began = 0
      if (half) reread(counted)
      else {
        if (none) rows() // nothing of it was heard but its end, or its failure: what it had said is stored
        else if (cards.size) rows(0, -1, true, cards)
        setAwaited(false)
      }
      end()
    }
    // A turn is over, and what is on the page of its answer may be a part: all of it is stored, so the rows are read once more.
    const reread = (counted = false) => {
      lost = done = asked = true
      rows()
      unsure = rowed = false
      opened = Date.now()
      if (!counted) expect() // counted at the drop: rows heard since are not drawn yet, and would count as owed
      setAwaited(true)
    }
    // Another turn, begun while the stream is down: its start is not heard, so its line is put up here.
    const another = () => {
      if (!done || up || (bot.current !== 'working' && bot.current !== 'blocked')) return
      numbered = undefined // the fleet alone heard this one, so it has no number of its own
      done = first = false
      started = ran = true
      steps.clear()
      setMid(null)
      setAwaited(false)
      setWorking(null)
      show('')
    }
    // Nothing waits for its row any more: it did not go, or its words are in the box again.
    noRow.current = (key) => {
      if (sentHere === key) sentHere = undefined
      const it = mine.find((m) => m.key === key)
      if (!it) return
      mine = mine.filter((m) => m !== it)
      // A row that was taken for its own was another's with the same words.
      const other = it.came && mine.find((m) => !m.came && m.words === it.words)
      if (other) other.came = true
      if (lost) clearTimeout(late), (late = undefined), unseen()
    }
    // The bot is called unknown and a card read from its row stands: that row alone knows whether it waits still, so it is read again.
    const uncertainCard = () => bot.current === 'unknown' && card.current?.stored
    let parked = false, across = false
    stateHeard.current = (s, was) => {
      // The fleet may hear the whole turn while the new stream opens, or
      // only its end after the opening replay. Read that end as a stored row.
      if (settledOpen === null && s !== 'idle') across = true
      if (across && s === 'idle') {
        across = false
        if (up && !started && !done && !unsure) rows(0, -1, true)
      }
      if (s === 'working' || s === 'idle') sawUnblocked = true
      if (s !== 'working') unmet()
      // It works, and this page did not hear it begin: as it opened, or with its stream away. With the stream open the turn says so itself.
      else if (s !== was && !started && (was === null || !up)) setMid({silent: true, heard: Date.now(), ...(was === 'idle' && {since: Date.now()})})
      if (s === 'working' || s === 'blocked') {
        real = true
        alive()
        if (started) ran = true
        if (idled && lost) owed++, (answer = false)
        else if (idled && started) more++
        else if (lost && started) (done = false), clearTimeout(late), (late = undefined) // that was the state before this turn: the fleet was a little behind
        if (idled) lives = false // the next unknown is another: the turn may have failed
        idled = false
        works = true
        another()
        missed = opened > 0 && (!up || lost)
      } else if (over(s)) {
        if (s === 'idle') lives = false // that turn is over: it says nothing of the next
        // Of a turn not yet said Working, idle is an older word (the state as the page opened, or the turn before's end):
        // counted as this turn's end, its own Working is taken for one more turn, whose answer never comes, and nobody says "replied".
        idled = works || !started
        if (works && !up) missed = true
        works = false
        // Idle, and no turn runs as far as the page knows: a card kept from one it took for over goes, and its row says how it was answered.
        if (s === 'idle' && !started && card.current && !card.current.stored) setWaiting(() => NO_ASKS), rows(0, -1)
        // And the turn that may have stopped ended well: that word goes, and what is stored since is asked for.
        if (s === 'idle') unsure ? reread() : cutting && rows(0, cutAt), alive()
        unheard()
        if (was === 'working' && waiting.current.some((a) => a.stored)) setWaiting((all) => all.filter((a) => !a.stored)) // it had its answer; if it waits all the same, its row says so
        if (up && uncertainCard()) rows(0, -1)
      }
      unseen()
    }
    // One rule: what puts up a line or a card has started a turn, so a drop in it is noticed. Heard from its
    // middle (`half`: the page opened in it), it is a tail. A stored ask is not one: its card follows its own row and the bot's state.
    const joined = (half: boolean, liveStart = !half) => {
      if (started) return
      const opening = liveStart && first && up && openings === 1
      if (!half) setWorking((w) => (w?.ended ? null : w))
      unsure = false // that was of the turn before: this one has an end of its own
      const state = turned()
      if (!half) (owedOf(sessionId).began = Date.now()), (from = top)
      const inside = half && first // the page opened in it
      const heard = Date.now()
      setMid((m) => (inside || (half && m?.silent) ? {heard, ...m, silent: false} : null))
      first = false
      started = true
      const of = (numbered = running = ++turn.current)
      setNow((all) => begun(all, of))
      tail = half
      ran = real || busy(bot.current)
      idled = false
      more = Math.max(0, more - 1)
      const about = question()
      asks = about !== null && about !== before // an earlier turn's, stopped with no answer, is not this one's
      if (state.local) state.local.turn ??= of
      else if (inside && !reopened && asks) {
        // Returning mid-answer, only one question may stand after the last reply.
        // At a live start the row can still be the previous turn's.
        const all = includingRows().filter((b) => !b.answered)
        const q = all.at(-1)
        if (q?.role === 'user' && q.key === about && q.seq !== undefined && all.at(-2)?.role !== 'user') state.local = {key: q.key, turn: of}
      }
      previous = asks ? about! : undefined
      before = about ?? before
      // The opening row could be an earlier question that got no reply. Keep its retry target
      // but check once for a newer question sent elsewhere, unless this page sent the message.
      if (opening && sentHere) return
      if (!half && !asks) rows(0, -1, true) // another device's question comes only as a stored row
      else if (opening && about === openingQuestion) rows(0, -1, 'opening')
    }
    // The stream hears the turn again.
    const hears = () => {
      alive()
      if (!lost) return
      clearTimeout(late), (late = undefined)
      lost = done = answer = lives = false
      setAwaited(false)
    }
    // The turn goes on, as is said by something that is no word of it: its line is up until its next.
    const goesOn = () => {
      if (!started) joined(true), (asks = true) // the one the page had taken for over: its question is no other's
      resume()
    }
    const ACTS = new Set(['status', 'text_delta', 'item_started', 'item_completed', 'approval_requested'])
    const whole = () => {
      // Drop the paragraph break before a block, keeping the first line's list or code indent.
      const raw = text.current ?? ''
      const t = raw.replace(/^(?:[^\S\r\n]*[\r\n])+/, '')
      if (t !== raw) midLine = false // the next line has its own indent
      if (!t.trim() || tail) return
      uttered.push(flat(t))
      spoken(midLine ? t.trimStart() : t)
      midLine = false
    }
    const told = (why: string) => {
      const local = heard.current.local
      const key = numbered && local?.turn === numbered && lastUser(includingRows())?.key === local.key ? local.key : undefined
      const run = {line: why, key, turn: numbered, lastQuestion: person}
      whole()
      ends(false, true) // The last fragment stays marked Stopped even after Send again clears the error.
      failure.current = run
      reportFailure(why)
      setFailed(run)
    }
    const message = () => {
      whole()
      text.current = ''
      resume()
    }
    on('runtime', (e) => {
      missedAsks = false // live events have resumed after the opening rows
      const ev = JSON.parse((e as MessageEvent).data) as Frame
      if (import.meta.env.DEV) console.debug('[runtime]', ev.kind)
      const inside = ACTS.has(ev.kind) && !started
      if (ACTS.has(ev.kind)) hears(), joined(true)
      if (inside && ev.kind !== 'approval_requested') resume() // its line is up from here: its first word may be a while, and with no line the last reply would be told as new
      switch (ev.kind) {
        case 'session_started': // the first sign of a turn
          if (heard.current.sentAt) heard.current.sentAt = Date.now()
          return
        case 'minmacs_advisory': {
          // Later readings may confirm a transition, but a live turn has
          // room for just one line. It never enters history or approvals.
          if (!started || tail || pulseShown) return
          const note = advise(ev.native)
          if (!note) return
          pulseShown = true
          const dismiss = () => {
            note.dismiss?.()
            setAdvisory(null)
          }
          setAdvisory(note.dismiss ? {line: note.line, dismiss} : note)
          return
        }
        case 'turn_started':
          // After a turn whose end was lost, this is another: heard live, on a line of its own.
          if (done) next()
          else if (lost) heard.current.local = undefined // the fleet may not have told us the previous turn ended
          hears()
          setAwaited(false)
          if (!started) {
            pulseShown = false
            setAdvisory(null)
          }
          joined(false)
          // An older host sends one per model message (message_start), so a second one in a
          // turn means the text before it is a whole message: it lands now, not lost (Gate B,
          // storage: a sentence, a tool, then the answer are two bubbles).
          // A run failure's line goes once the bot starts again; any other line stays.
          retire(failure.current)
          return message()
        case 'status': {
          // The bot's own summary of the turn ("Explaining ocean tides"), once a turn, before its
          // first text (Barkpark #26296): the working line says it. Plain words, 60 at most; one
          // that comes after the text has started is ignored, so it never covers "Typing…". Cut by
          // graphemes, so an emoji across the 60th never leaves part of itself as a box.
          const label = ev.native?.label ?? ev.label
          if (typeof label !== 'string' || spoke) return
          const words = firstGraphemes(label.replace(/\s+/g, ' ').trim(), 60).text.trim()
          if (words) show(words)
          return
        }
        case 'text_delta': {
          const d = ev.native?.params?.delta ?? ev.native?.delta
          if (typeof d !== 'string') return
          spoke = true
          if (text.current === null) text.current = ''
          if (!text.current) typingSoon()
          text.current += d
          return
        }
        case 'item_started': {
          const it = ev.native?.params?.item
          if (it?.type !== 'text' && typeof it?.name === 'string') {
            used(it.name, it.id, asks, it.input)
            const label = toolLabel(it.name, it.input)
            const id = typeof it.id === 'string' ? it.id : undefined
            if (id) steps.delete(id), steps.set(id, label)
            show(label, id)
          }
          return
        }
        case 'item_completed': {
          // A text block ended: its text is a whole message.
          const it = ev.native?.params?.item
          if (it?.type === 'text') return message()
          const id = it?.id
          if (typeof id === 'string' && id) {
            steps.delete(id) // a resumed line can still name a step after the map was cleared
            // Take the next label now. A later status with the same words belongs to no tool.
            const [toolId, label = ''] = [...steps].at(-1) ?? []
            setWorking((w) => (w && w.toolId === id ? {...w, toolId, label} : w))
          }
          return
        }
        case 'approval_requested': {
          // The turn waits here until the person answers; the text so far lands first.
          whole()
          text.current = ''
          return asksToo(askOf(String(ev.approval_id), String(ev.native?.tool_name ?? 'a tool'), ev.native?.input))
        }
        case 'control_completed': {
          if (ev.native?.operation !== 'answer_approval') return
          // The bot has an answer. An earlier try may have reached it even while a new one is on its way.
          // In doubt the row says what it got, and where several have waited, which card goes.
          const own = answered.current
          if (own && doubt.current?.id !== own.id && waiting.current.some((a) => a.id === own.id && a.answering)) {
            own.sure = true
            if (!own.decided) closeQuestion(own.id)
            else closeDecision(own.id, own.seq)
            settled(own.id)
            const local = own.decided ? [own.decided] : answeredBubbles(own.id, own.cards, '')
            if (local.length) beside(local[0].key, local[local.length - 1].key)
          } else if (several) rows(0, -1)
          else {
            // Without a try here, a stale pending row would put back an ask answered elsewhere.
            const first = waiting.current[0]
            const tried = (first && !first.questions && closeDecision(first.id, first.seq)) || own || waiting.current.some((a) => a.id === doubt.current?.id)
            if (waiting.current[0]?.questions) closeQuestion(waiting.current[0].id)
            if (!tried && started && !tail && waiting.current.length === 1) remote.set(waiting.current[0].id, {after: previous})
            answered.current = null
            setWaiting(() => NO_ASKS)
            if (tried) rows(0, -1)
          }
          // So the same turn lives, also where the page took it for over or opened in it: its line is up until its next word.
          hears()
          return goesOn()
        }
        case 'turn_completed':
        case 'turn_interrupted': {
          // A Stop from another client or the API ends the turn too: the line goes, its text lands.
          whole()
          const state = ev.terminal_state ?? ev.native?.terminal_state ?? ev.native?.params?.terminal_state
          return ends(true, ev.kind === 'turn_interrupted' || state === 'interrupted')
        }
        case 'error':
        case 'process_failed':
        case 'protocol_error':
        case 'turn_failed':
          if (gotNoTurn(ev)) {
            heard.current.local = undefined // the two sends crossed: we cannot tell whose turn runs
            whole()
            midLine ||= /\S[^\S\r\n]*$/.test(text.current ?? '')
            // The turn that runs goes on. Barkpark stores its answer so far as a message, and the rest as another.
            if (text.current !== null) text.current = ''
            const over = cutting || (done && short) // called unknown first, and taken for a turn that stopped
            alive()
            if (over) {
              done = answer = false
              clearTimeout(late), (late = undefined)
              setAwaited(false)
              goesOn()
            }
            if (lost && !done) lives = true
            if (!saysNotGot(sessionId)) return
            setError((e) => (e === NOT_READ ? null : e)) // it would hide this one
            turned()
            return setNotGot(true)
          }
          return told(runFailure(ev))
      }
    })
    on('exit', () => {
      // Without a result the lookup can still be on its way. Let even those rows match.
      if (running !== undefined) finish()
      forgetSteps()
      end()
    })
    // The bot's state: Barkpark flips it when a turn starts and ends (Recorder → FleetHub). The
    // working row shows when the bot is Working, which the rail shows too (workingBots).
    const fleet = transport.fleet && !outside ? new EventSource(transport.fleet(sessionId)) : null
    if (outside) take(given.current)
    fleet?.addEventListener('snapshot', (e) => {
      const f = JSON.parse((e as MessageEvent).data) as {sessions?: {session_id: string; agent_state: BotState}[]}
      take(f.sessions?.find((x) => x.session_id === sessionId)?.agent_state ?? 'idle')
    })
    fleet?.addEventListener('state', (e) => {
      const f = JSON.parse((e as MessageEvent).data) as {session_id: string; agent_state: BotState}
      if (f.session_id === sessionId) take(f.agent_state)
    })
    open()
    if (outside) room.current = streamRoom(
      () => idle.current && bot.current === 'idle' && !started && !lost && !works && !waiting.current.length &&
        !flying.size && !heard.current.asked && !heard.current.going && !answered.current &&
        (parked || (up && es?.readyState === 1 && settledOpen === opened)),
      (away) => {
        parked = away
        if (!away) return open()
        // An idle pause has no running turn, retry or error line. Keep the
        // drop's question boundary so a new pending row can speak once.
        missedAsks = sawUnblocked
        lapsed = true
        up = false
        settledOpen = null
        stored.dropped()
        es?.close()
        setReady('paused')
      },
    )
    return () => {
      gone = true
      room.current?.close()
      room.current = undefined
      clearTimeout(quieting)
      stopCards?.()
      stopQuestion?.()
      questionReplies.length = 0
      stopRows?.()
      clearTimeout(silent)
      stored.dropped()
      relisten.current = null
      stateHeard.current = null
      noRow.current = null
      clearTimeout(retry)
      clearTimeout(down)
      clearTimeout(late)
      window.removeEventListener('online', wake)
      document.removeEventListener('visibilitychange', shown)
      es?.close()
      fleet?.close()
      bot.current = null
      if (leave.current) clearTimeout(leave.current)
      if (typing.current !== null) cancelAnimationFrame(typing.current), (typing.current = null)
    }
  }, [sessionId, transport, land, show, resume, typingSoon, end, outside, take, used, draw, retire, includingRows])
  // The page's fleet stream says this bot's state changed.
  useEffect(() => {
    if (outside && sessionId) take(fleetState ?? null)
  }, [outside, sessionId, fleetState, take])
  useEffect(() => room.current?.check(), [quiet, ready])

  // Closing or reloading while a message is on its way asks first: the box is already cleared, so
  // leaving would lose the words and the message might never reach Barkpark. Idle, nothing asks.
  useEffect(() => {
    const stay = (e: BeforeUnloadEvent) => {
      if (!flying.size) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', stay)
    return () => window.removeEventListener('beforeunload', stay)
  }, [])
  const shown = useRef(bubbles)
  shown.current = bubbles
  /** Sends a message with what goes with it. Answers null once it is sent, or the plain words for why it was not
   *  (a file Barkpark does not take, a computer that cannot take files): then nothing was sent and the draft stays.
   *  A send Barkpark refused answers '': its reason is told as the conversation's line (or to `failed`), and
   *  the draft stays too. So it does, with nothing told, when the bot is at work as it is about to go (bot-busy.ts). A send with no answer may have gone: it answers NO_ANSWER_SAFE (its key is kept, a
   *  resend runs at most once) or, after Barkpark's own 5xx (not remembered) or when the page heard nothing, NO_ANSWER; the draft stays. */
  const send = useCallback(
    // `failed`: a send that fails is told there, and shown as the conversation's error only if it answers false.
    // `m`: the message, if it was tried before or its page keeps it; `save`: it has changed (its files are stored, it is
    // about to go, its key). `go`: asked when it is about to go; what it answers is why it does not. `own`: its bubble, if one stands already.
    async (content: string, outgoing: Outgoing[] = [], failed?: (why: string, offlineKey?: string) => void | false, m: Message = newMessage(), save: () => void = () => {}, go?: () => Promise<string | null>, own?: Shown): Promise<string | null> => {
      // No conversation open: nothing went, so the words come back rather than being cleared.
      if (!sessionId) return 'No conversation is open, so nothing was sent.'
      const stood = lineNow.current, {saidAt} = owedOf(sessionId)
      const offline = ' Send it again when the computer is reachable.'
      const told = (why: string, offlineKey?: string) => {
        if (!failed || failed(why, offlineKey) === false) {
          // A different message refused with the same words must not offer the old retry.
          if (failure.current?.line === why && why.endsWith(offline)) retire(failure.current)
          setError(why)
        }
        return ''
      }
      let asked = false // the message itself is on its way: from here a lost answer may mean it went
      const before = m.went
      const trip = {}
      let posted: {taken?: number} | null = null
      heard.current.going++
      flying.add(trip)
      // Known not to have gone: nothing of this try stands for the next.
      const no = () => {
        m.how = 'no'
        m.key = nextKey(m.key)
        if (!m.look) {
          unnote(m.id)
          m.went = m.parts = undefined
        }
        save()
      }
      const unsure = () => (m.look ? NO_ANSWER : NO_ANSWER_SAFE)
      const k = own?.key ?? key()
      const back = (why: string) => (disown(k), noRow.current?.(k), setBubbles((all) => all.filter((b) => b.key !== k || b.seq !== undefined).map((b) => (b.key === k && b.sending ? {...b, sending: undefined} : b))), why)
      try {
        // A picture's name goes on the message when it can. A bad name must never cost the whole message.
        const e: Parts = m.parts ?? {refs: [], images: [], imageNames: [], files: []}
        // The same bytes have one id, and Barkpark refuses a message that repeats one: it goes once, under its first name.
        const named = (id: string) => e.refs.some((r) => (typeof r === 'string' ? r : r.id) === id)
        for (const o of m.parts ? [] : outgoing) {
          if (o.id) {
            if (named(o.id)) continue
            if (o.file) e.refs.push({id: o.id, name: o.name}), e.files.push({id: o.id, name: o.name, size: o.size ?? ''})
            else e.refs.push(pictureRef(o.id, o.name)), e.images.push(o.id), e.imageNames.push(o.name)
            continue
          }
          if (!transport.upload) throw new Error('This conversation cannot take pictures or files')
          // An upload that throws (a gateway's 502, a dropped link) names its file: nothing was sent.
          let r: Stored | {refused: string}
          try {
            r = await within(uploadMs(o.data), (signal) => transport.upload!(sessionId, o.data, signal))
          } catch (err) {
            return uploadFailure(o.name, err)
          }
          if ('refused' in r) return `${o.name} was not taken: ${r.refused}`
          if (named(r.id)) continue
          if (o.file && !isPicture(r.media_type)) e.refs.push({id: r.id, name: o.name}), e.files.push({id: r.id, name: o.name, size: fileSize(r.byte_size)})
          else e.refs.push(pictureRef(r.id, o.name)), e.images.push(r.id), e.imageNames.push(o.name)
        }
        m.parts = e
        // `srcs` has one for each picture that was in the box: with one left out, the tiles are drawn by their ids instead.
        const mine: Bubble = {at: new Date().toISOString(), ...own, ...(e.refs.length < outgoing.length && {srcs: undefined}), key: k, role: 'user', text: content, ...(e.images.length ? {images: e.images, imageNames: e.imageNames} : {}), ...(e.files.length ? {files: e.files} : {}), sending: true}
        const ms = rest(heard.current.endedAt)
        if (ms) {
          setResting(mine)
          await new Promise((r) => setTimeout(r, ms))
        }
        // Asked once more: a turn may have begun since Enter (another device's), or be heard of only now (a page just opened).
        const not = heldBy({...botTurn(), going: false}) ? '' : await go?.()
        if (ms) setResting((b) => (b === mine ? null : b))
        if (typeof not === 'string') return not
        // It goes, and only now does the line that stood at Enter: one told since, as its files were stored, is of something else.
        setError((e) => (e === stood ? null : e))
        setRetryReason(null)
        noCut.current?.(k)
        if (owedOf(sessionId).saidAt === saidAt) dismiss()
        // Your bubble is in place before the send is answered, so a reply heard first lands under it
        // (and its tools are filed under it). A send that did not go takes it back, unless its stored row
        // claimed it: Barkpark has that message, so it stays, no longer marked sending.
        setBubbles((all) => [...all, mine])
        asked = true
        // Kept before it goes: whatever happens to this page, the next one knows it may have gone.
        m.went ??= Date.now()
        note(m.id, sessionId, content, e.refs.map((r) => (typeof r === 'string' ? r : r.id)))
        save()
        const began = Date.now(), its = (posted = {}), o = owedOf(sessionId)
        heard.current.asked = null
        heard.current.local = {key: k}
        o.went.push(its)
        const hadNone = () => (o.went = o.went.filter((x) => x !== its))
        type Sent = {refused?: string; failed?: string; kept?: true; unsure?: string; again?: 'safe' | 'look'; key?: string; accepted?: true; replay?: boolean} | undefined
        const sent = await within(ANSWER_MS, (signal) => transport.send(sessionId, content, e.refs.length ? e.refs : undefined, m.key, signal) as Promise<Sent>)
        // A 422 idempotency_key_reused: the words went again under a new key, kept from here. The old one was used, so a
        // try before this may have gone, and the new one does not find that out.
        if (typeof sent?.key === 'string' && sent.key !== m.key) (m.key = sent.key), (m.look = true), save()
        if (typeof sent?.unsure === 'string') {
          m.how = sent.again === 'safe' ? 'safe' : 'look'
          if (sent.again !== 'safe') m.look = true
          save()
          return back(unsure())
        }
        // `kept`: this try sent nothing, but an earlier one may have: then the box still says so.
        if (sent?.kept) {
          hadNone()
          m.how = 'no'
          const first = before === undefined && !m.look
          if (first) unnote(m.id), (m.went = undefined)
          save()
          return back(told(sent.failed ?? '') || (first ? '' : unsure()))
        }
        // Answered for sure.
        if (sent?.refused || typeof sent?.failed === 'string') {
          no()
          hadNone()
          // This try sent nothing; an earlier one still may have.
          if (m.look) {
            told(sent.refused === 'chat_unsupported' ? CANNOT_RUN_HERE : sent.refused ? CANNOT_TAKE_FILES : sent.failed!)
            return back(NO_ANSWER)
          }
        }
        if (sent?.refused === 'chat_unsupported') return back(CANNOT_RUN_HERE)
        if (sent?.refused) return back(CANNOT_TAKE_FILES)
        // Only api.ts's runtime_unavailable has this ending. An earlier try in doubt returned above.
        if (typeof sent?.failed === 'string') return back(told(sent.failed, sent.failed.endsWith(offline) ? k : undefined))
        took(m.id)
        if (sent?.replay) hadNone(), disown(k)
        else if (heard.current.turnAt < began) {
          const words = flat(content)
          const like = said.current.filter((b) => b.key !== k && b.role === 'user' && !b.answered && b.seq === undefined && flat(b.text) === words).length
          Object.assign(heard.current, {sentAt: Date.now(), asked: {words, like, back: false, row: 0}})
        }
        // A replay: it went before. The conversation may show it already (its stored row): not twice.
        // Pictures alone have no words, so the last bubble is it only if it holds the same pictures and files too.
        const last = sent?.replay ? [...shown.current].reverse().find((b) => b.role === 'user' && b.key !== k) : undefined
        const images = last?.images ?? [], files = last?.files ?? []
        if (last && flat(last.text) === flat(content) &&
          images.length === e.images.length && images.every((id, i) => id === e.images[i]) &&
          files.length === e.files.length && files.every((f, i) => !!f.id && f.id === e.files[i].id && f.name === e.files[i].name)) {
          back('')
          return null
        }
        setBubbles((all) => all.map((b) => (b.key === k ? {...b, sending: undefined} : b)))
      } catch (err) {
        back('')
        // The page's own call was lost on its way back, or never answered: the message may have gone all the same, or
        // Barkpark may have failed after taking it, and nobody heard which: look first.
        if (asked) {
          m.look = true
          save()
          return NO_ANSWER
        }
        return told(err instanceof Error ? err.message : String(err))
      } finally {
        heard.current.going--
        if (posted) (posted as {taken?: number}).taken = Date.now()
        flying.delete(trip)
      }
      return null
    },
    [sessionId, transport, dismiss, botTurn, disown, retire],
  )

  /** Send again, after a run failed: that message goes once more as a new message, its pictures
   *  and files named by their stored ids, so nothing is uploaded twice. Why it did not go is the line.
   *  Answers true if the bot was at work as it was to go: nothing went, and the line it was pressed on stands, with Send again. */
  const sendAgain = useCallback(async (unanswered?: (line: string) => void) => {
    const run = failed && error === failed.line ? failed : null
    if (run && heard.current.going) return // a second press before the button has left
    // Include rows waiting for the next frame. Check again after the short rest before a send.
    const target = () => run && retryTarget(includingRows(), run)
    const current = () => run && failure.current === run && lineNow.current === run.line && target()
    const last = run ? current() : lastUser(shown.current) // the separate "may not have got" action
    if (!last) return
    const pictures = (last.images ?? []).map((id, i): Outgoing => ({data: '', name: last.imageNames?.[i] ?? '', id}))
    const files = (last.files ?? []).flatMap((f): Outgoing[] => (f.id ? [{data: '', name: f.name, id: f.id, file: true, size: f.size}] : []))
    let said = false, superseded = false
    const go = async () => {
      if (current()) return null
      superseded = true
      return ''
    }
    const pressedTurn = turn.current
    const conversation = heard.current
    const refused = (line: string, offlineKey?: string): void | false => {
      said = true
      if (!run || !offlineKey) return false
      if (heard.current !== conversation) return
      // Before back draws the waiting rows, disregard only the bubble it will take away.
      const remaining = includingRows().filter((b) => b.key !== offlineKey || b.seq !== undefined)
      if (failure.current === run && turn.current === pressedTurn && (!lineNow.current || lineNow.current === run.line) && retryTarget(remaining, run)) {
        setFailed((failure.current = {...run, line}))
      } else retire(run)
      setRetryReason(line)
      setError((e) => e ?? line)
    }
    const why = await send(last.text, [...pictures, ...files], refused, undefined, undefined, run ? go : undefined)
    if (why && unanswered && besideOthers(why) === NO_ANSWER) return unanswered(NO_ANSWER)
    if (why) setError(besideOthers(why))
    if (why !== '' || said || superseded) return
    // The turn that began meanwhile has taken a failed run's line with it.
    if (run) {
      if (!target() || (failure.current && failure.current !== run) || (lineNow.current && lineNow.current !== run.line)) return
      failure.current = run
      setError(run.line)
      setFailed(run)
    }
    return true
  }, [send, error, failed, includingRows, retire])

  // The host may already have the first answer. Only the stored row tells which one won.
  const retryLine = 'Barkpark could not confirm your answer. If the card is still here, answer again.'
  const mayHaveReached = (why: string) => `Your answer may have reached the bot (${why}). Wait for the card to go before answering again.`
  // Whether it got there is not known: said only while its card stands, for what became of it is known once the card goes.
  const doubt = useRef<{id: string; line: string} | null>(null)
  const inDoubt = useCallback((id: string, line: string) => {
    if (card.current?.id !== id) return
    doubt.current = {id, line}
    setError(line)
  }, [])
  useEffect(() => {
    if (error !== null && error === doubt.current?.line && ask?.id !== doubt.current.id) setError(null)
  }, [ask, error])
  // Bound only the call. A successful one still waits for control_completed, which can also
  // come first, even before the effect below has drawn the confirmed card.
  const submit = useCallback(async (attempt: NonNullable<typeof answered.current>, call: (signal?: AbortSignal) => Promise<unknown>) => {
    const {id} = attempt
    const prior = failure.current
    answered.current = attempt
    if (covered.current === retryLine) covered.current = null
    setError(null)
    const pending = () => answered.current === attempt && !attempt.sure && waiting.current.some((a) => a.id === id && a.answering)
    try {
      const r = await within(ANSWER_MS, (signal) => transport.answerSignal ? call(signal) : call()) as {unsure?: string; notDelivered?: true} | undefined
      if (r?.notDelivered) {
        if (!pending()) return
        answered.current = null
        change(id, {answering: null})
        return void inDoubt(id, retryLine)
      }
      if (typeof r?.unsure !== 'string') return true
      if (!pending()) return
      change(id, {answering: null})
      inDoubt(id, mayHaveReached(r.unsure))
    } catch (e) {
      const lost = e instanceof TypeError || e instanceof Deadline
      const open = pending()
      if (open) {
        answered.current = null
        change(id, {answering: null})
        if (lost) inDoubt(id, ANSWER_LOST)
      }
      if (!lost) {
        // Another tab can close the card first. Keep only a run failure still offering Send again,
        // even if that failure and this refusal arrive before the same render.
        const run = failure.current
        const keep = !open && run && run !== prior && retryTarget(includingRows(), run) ? run.line : undefined
        const refused = `Your answer did not reach the bot: ${e instanceof Error ? e.message : String(e)}`
        setError((line) => (line === keep ? line : refused))
      }
    }
  }, [change, inDoubt, transport, includingRows])
  // A card that came out from behind another stands where that one stood: the second press of a double one is not for it.
  const justCame = () => {
    const ms = Date.now() - cameAt.current
    return ms >= 0 && ms < 500
  }
  const answer = useCallback(
    async (decision: 'allow' | 'deny') => {
      const post = transport.answer
      if (!sessionId || !ask || ask.answering || !post || justCame()) return
      const id = ask.id
      const key = picksKey(id, sessionId), deciding = decisions.get(transport)!
      if (deciding.has(key)) return
      change(id, {answering: decision})
      const sent = submit({id, seq: ask.seq, cards: [], decided: decidedBubble(ask, decision, '')}, post.bind(transport, sessionId, id, decision))
      const attempt = {word: decision, sent}
      deciding.set(key, attempt)
      if (!(await sent) && deciding.get(key) === attempt) deciding.delete(key)
    },
    [sessionId, transport, ask, submit],
  )

  // The same for a question: one set of choices per ask.
  const choose = useCallback(
    async (answers: Answers) => {
      const post = transport.choose
      if (!sessionId || !ask || ask.answering || !post || justCame()) return
      const id = ask.id
      const key = picksKey(id, sessionId), sendingHere = sendingPicks.get(transport)!
      if (sendingHere.has(key)) return
      change(id, {answering: 'choice'})
      // Once the bot takes the answer the card stays in the conversation, answered (oracle 1.0.3,
      // oracle-choice-answered): one per question, its chosen rows alone.
      const sending = submit({id, seq: ask.seq, cards: answeredCards(ask.questions ?? [], answers)}, post.bind(transport, sessionId, id, answers))
      if (ask.questions) sendingHere.set(key, sending)
      if (!(await sending) && sendingHere.get(key) === sending) sendingHere.delete(key)
    },
    [sessionId, transport, ask, submit],
  )

  // The asked card goes when the bot's computer has the answer; its answered form takes its place.
  useEffect(() => {
    const done = answered.current
    if (!done || (!done.sure && asks.some((a) => a.id === done.id))) return
    answered.current = null
    // An ask can also go when its turn ends or fails. That confirms no answer, even for a choice.
    if (!done.sure) return
    const of = {turn: turn.current, ...(done.seq === undefined ? {} : {seq: done.seq})}
    if (done.decided) {
      setBubbles((all) => withNew(all, [{...done.decided!, at: new Date().toISOString(), ...of}]))
      return
    }
    if (done.cards.length) setBubbles((all) => withNew(all, answeredBubbles(done.id, done.cards, new Date().toISOString()).map((b) => ({...b, ...of}))))
  }, [asks])

  const picture = useCallback((id: string) => (sessionId && transport.picture ? transport.picture(sessionId, id) : null), [sessionId, transport])

  // The line as it is drawn. Of a turn this page did not hear begin it is there as soon as the bot is said to work, and its time
  // is counted from the message it answers, not from when the page opened: only once every stored row is here, and only if that
  // message stands last; one sent from here after the turn was known is not the one it answers. Else no time is shown (Infinity). The same object until something of it changes: the transcript goes by that.
  const lined = useRef<{of: Working; since: number; line: Working} | null>(null)
  const drawnLine = (): Working => {
    const of = working ?? (mid?.silent ? AT_WORK : null)
    if (!of || !mid) return of
    const was = lined.current
    const last = known === 'known' ? [...bubbles].reverse().find((b) => !b.answered && !(b.key.startsWith('local-') && b.at && Date.parse(b.at) > mid.heard)) : undefined
    const at = mid.since ?? (last?.role === 'user' && last.at ? Date.parse(last.at) : NaN)
    const since = was && (of.ended || of.leaving) ? was.since : Number.isFinite(at) ? at : Infinity // on its way out it keeps the time it had
    if (was?.of === of && was.since === since) return was.line
    const line = {...of, since}
    lined.current = {of, since, line}
    return line
  }
  const line = drawnLine()

  const notice = !retryReason || error === retryReason ? error : !error || error === RECONNECTING ? retryReason : `${retryReason} ${error}`
  const maybeNotGot = notGot && notice === null
  const retry = maybeNotGot || (failed && error === failed.line && retryTarget(bubbles, failed)) ? sendAgain : undefined
  // Listen again: offered while the stream has given up; pressed, it stays (`trying`) until the try is answered.
  const listenAgain = useCallback(() => relisten.current?.(), [])
  const listen = stopped || trying ? listenAgain : undefined
  // `working`: the line of a turn heard here. `line`: what the page draws, also of one nothing is heard of yet.
  return {bubbles, stored: known, tools, advisory, working, line, awaited, botState, liveFailures, error: maybeNotGot ? MAYBE_NOT_GOT : notice ?? (trying ? TRYING : stopped ? STOPPED : null), setError, dismiss: maybeNotGot ? dismiss : undefined, ready, paused, stopped, send, turn: botTurn, resting, retry, listen, trying, relistened, picture, ask: ask?.stored && botState !== 'blocked' && botState !== 'unknown' ? null : ask, answer, choose}
}
