// Turns (Activity): every turn in the conversation, newest first. Each is a message the person sent,
// paired with the bot's last reply before the next message (by Bubble.at), so it reads how long the
// whole turn took (Looking, tools, then the answer minutes later counts to the answer), and the tools
// the bot used for it while this page was open (the working line's tool calls; a stored row does not keep them).
import {appOf, type Bubble} from './useConversation'
import {dayWord} from './when'

/** A tool call heard on the live stream: its tool's name and the person's message it answered. */
export type ToolUse = {id: string; name: string; turn: string}
/** `at`: when the message was sent; whenOf words it, for the turns on show only (a long conversation's every time is not worded on each change). */
export type Turn = {key: string; at: number; took: string; words: string; tools: string | null}

const ms = (at?: string) => (at ? Date.parse(at) : NaN)

/** A turn's time as Turns reads it: "Today 9:41 AM", "Yesterday 8:02 PM", "Nov 30 11:31 PM". */
export const whenOf = (at: number, now = new Date()): string => {
  const d = new Date(at)
  return `${dayWord(d, now)} ${d.toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'})}`
}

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

/** Every turn, newest first. A message with no reply before the next one (or none yet) reads "no reply yet".
 *  `working`: the bot's turn still runs (the working line is up), so the newest turn reads "Working",
 *  even after an early reply (Looking…); it reads its time once the turn ends. */
export function turns(bubbles: Bubble[], tools: ToolUse[] = [], working = false): Turn[] {
  const out: Turn[] = []
  bubbles.forEach((b, i) => {
    if (b.role !== 'user' || b.answered || !Number.isFinite(ms(b.at))) return
    let reply: Bubble | undefined
    // Up to the next message only, read in place: no copy of every later row per message.
    for (let j = i + 1; j < bubbles.length; j++) {
      const n = bubbles[j]
      if (n.role === 'user' && !n.answered) break
      if (n.role === 'assistant' && !n.answered && Number.isFinite(ms(n.at)) && ms(n.at) >= ms(b.at)) reply = n
    }
    // Cut by code points, so an emoji at the edge stays whole (a UTF-16 cut leaves half a pair).
    const words = [...b.text.replace(/\s+/g, ' ').trim()]
    out.push({
      key: b.key,
      at: ms(b.at),
      took: reply ? `replied in ${tookWords(ms(reply.at) - ms(b.at))}` : 'no reply yet',
      words: words.length > 60 ? `${words.slice(0, 60).join('').trimEnd()}…` : words.join('') || (b.images?.length || b.files?.length ? 'Sent attachments' : ''),
      tools: toolWordsOf(tools.filter((t) => t.turn === b.key).map((t) => t.name)),
    })
  })
  if (working && out.length) out[out.length - 1].took = 'Working'
  return out.reverse()
}
