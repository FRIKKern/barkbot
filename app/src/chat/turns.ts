// Turns (Activity): every turn in the conversation, newest first. Each is a message the person sent,
// paired with the bot's last reply before the next message (by Bubble.at), so it reads how long the
// whole turn took (Looking, tools, then the answer minutes later counts to the answer), and the tools
// the bot used for it while this page was open (the working line's tool calls; a stored row does not keep them).
import {appOf, type Bubble} from './useConversation'
import {fenceEnd} from '../components/ownParts.ts'
import {firstGraphemes} from './cut'
import {clockOf, dayWord} from './when'

/** A tool call heard on the live stream: its tool's name, the person's message it answered, and the path of the file it read or edited. */
export type ToolUse = {id: string; name: string; turn: string; file?: string}
export type Turn = {key: string; when: string; took: string; words: string; tools: string | null}
/** Whether the bot's turn still runs, or stands still until the person has answered what it asked. */
export type AtWork = boolean | 'waiting'

const ms = (at?: string) => (at ? Date.parse(at) : NaN)
// Read once per bubble (a bubble keeps its identity until it changes): its time, and its turn's
// time and first words for a day. A send in a 2,000-row conversation read and formatted every
// turn's again (scripts/lib/long-transcript.mjs).
const times = new WeakMap<Bubble, number>()
const timeOf = (b: Bubble) => {
  let t = times.get(b)
  if (t === undefined) times.set(b, (t = ms(b.at)))
  return t
}
const said = new WeakMap<Bubble, {day: string; when: string; words: string}>()
// A quote as Reply and Quote write it (QuoteSelection.tsx quoted, Composer.tsx take): a paragraph of its own, each line "> …" or a
// bare ">". Never bare first or last: the words are trimmed. Any other ">" is the person's own, and so is one in a code block.
const QUOTE = /(^|\n[ \t]*\n)(> \S(?:[^\r\n]*\S)?(?:(?:\n>(?: [^\r\n]*\S)?)*\n> [^\r\n]*\S)?)(?=\n[ \t]*\n|$)/g
// Keep line endings for exact offsets. Inside a closed block the other kind of fence is just code.
const unquoted = (text: string) => {
  if (!text.includes('> ')) return text
  const lines = text.split(/(?<=\n)|(?<=\r)(?!\n)/)
  const code = new Set<number>()
  for (let i = 0, at = 0, end = -1; i < lines.length; at += lines[i++].length) {
    if (i > end) end = fenceEnd(lines, i, true)
    if (i < end && lines[i].startsWith('>')) code.add(at)
  }
  return text.replace(QUOTE, (all, gap, _quote, at) => (code.has(at + gap.length) ? all : gap))
}
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

/** 72000 -> "1m 12s"; under a minute "12s"; an hour or more "1h 3m". */
export const tookWords = (span: number): string => {
  const s = Math.max(0, Math.round(span / 1000))
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
}

// What each tool did, counted: "read 3 files", "ran 2 commands". A connected app's tools count by
// the app, named as the working line names it ("used GitHub 2 times"); the to-do list and helpers say
// what they do. Any other tool is "other tools".
const KINDS: [string[], string, string][] = [
  [['Read'], 'read 1 file', 'read # files'],
  [['Write', 'Edit', 'MultiEdit', 'NotebookEdit'], 'edited 1 file', 'edited # files'],
  [['Bash'], 'ran 1 command', 'ran # commands'],
  [['Grep', 'Glob', 'LS'], 'searched files once', 'searched files # times'],
  [['WebSearch'], 'searched the web once', 'searched the web # times'],
  [['WebFetch'], 'read 1 web page', 'read # web pages'],
  [['TodoWrite'], 'updated the to-do list', 'updated the to-do list # times'],
  [['Task', 'Agent'], 'handed work to a helper', 'handed work to helpers # times'],
]
const OTHER: [string, string] = ['used 1 other tool', 'used # other tools']
const wordsOf = (name: string): [string, string] => {
  const kind = KINDS.find(([of]) => of.includes(name))
  if (kind) return [kind[1], kind[2]]
  const app = appOf(name)
  return app ? [`used ${app} once`, `used ${app} # times`] : OTHER
}
export const toolWordsOf = (names: string[]): string | null => {
  if (!names.length) return null
  // Counted by their words, in the order first used.
  const counts = new Map<string, {many: string; n: number}>()
  for (const name of names) {
    const [one, many] = wordsOf(name)
    counts.set(one, {many, n: (counts.get(one)?.n ?? 0) + 1})
  }
  const said = [...counts].map(([one, {many, n}]) => (n === 1 ? one : many.replace('#', String(n))))
  const line = said.join(', ')
  return line[0].toUpperCase() + line.slice(1)
}
// A file read or edited again in one turn is still one file. A call with no path counts as one.
const oncePerFile = (calls: ToolUse[]) => {
  const had = new Set<string>()
  return calls.filter((c) => !c.file || had.size < had.add(`${wordsOf(c.name)[0]} ${c.file}`).size)
}

/** Turns, newest first, and the total before the display limit. A message with no reply before the next one reads "no reply yet".
 *  `working`: the bot's turn still runs (the working line is up), so the newest turn reads "Working",
 *  even after an early reply (Looking…); it reads its time once the turn ends. 'waiting': it reads "Waiting for you", as the Computer
 *  card and the bot's tile do. */
export function turns(bubbles: Bubble[], tools: ToolUse[] = [], now = new Date(), working: AtWork = false, limit = Infinity): {shown: Turn[]; total: number} {
  const out: Turn[] = []
  const day = now.toDateString()
  let total = 0
  let end = bubbles.length
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i]
    if (b.role !== 'user' || b.answered) continue
    const next = end
    end = i
    const t = timeOf(b)
    if (!Number.isFinite(t)) continue
    // A reply can arrive before the send returns. Keep its boundary above so neither
    // that reply nor the working line moves to the previous turn while this row waits.
    if (b.sending) {
      working = false
      continue
    }
    total++
    if (total > limit) continue
    let reply: Bubble | undefined
    for (let j = next - 1; j > i; j--) {
      const n = bubbles[j]
      if (n.role === 'assistant' && !n.answered && Number.isFinite(timeOf(n)) && timeOf(n) >= t) {
        reply = n
        break
      }
    }
    let seen = said.get(b)
    if (seen?.day !== day) {
      const d = new Date(t)
      // Cut by graphemes, so an emoji at the edge stays whole: a code point cut split a flag into a
      // lone letter box and dropped a skin tone, as a UTF-16 cut leaves half a pair.
      // Without what they quoted: it came first, and filled the row. A quote sent alone keeps its words.
      const words = firstGraphemes(oneLine(unquoted(b.text)) || oneLine(b.text), 60)
      seen = {
        day,
        when: `${dayWord(d, now)} ${clockOf(d)}`,
        words: words.cut ? `${words.text.trimEnd()}…` : words.text || (b.images?.length || b.files?.length ? 'Sent attachments' : ''),
      }
      said.set(b, seen)
    }
    out.push({
      key: b.key,
      when: seen.when,
      took: working && total === 1 ? (working === 'waiting' ? 'Waiting for you' : 'Working') :
        reply?.interrupted ? 'Stopped' : reply ? `replied in ${tookWords(timeOf(reply) - t)}` : 'no reply yet',
      words: seen.words,
      tools: toolWordsOf(oncePerFile(tools.filter((t) => t.turn === b.key)).map((t) => t.name)),
    })
  }
  return {shown: out, total}
}
