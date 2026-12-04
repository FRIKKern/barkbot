// Turns (Activity): every turn in the conversation, newest first. Each is a message the person sent,
// paired with the bot's last reply before the next message (by Bubble.at), so it reads how long the
// whole turn took (Looking, tools, then the answer minutes later counts to the answer), and the tools
// the bot used for it while this page was open (the working line's tool calls; a stored row does not keep them).
import type {Bubble} from './useConversation'
import {dayWord} from './when'

/** A tool call heard on the live stream: its tool's name and the person's message it answered. */
export type ToolUse = {id: string; name: string; turn: string}
export type Turn = {key: string; when: string; took: string; words: string; tools: string | null}

const ms = (at?: string) => (at ? Date.parse(at) : NaN)

/** 72000 -> "1m 12s"; under a minute "12s"; an hour or more "1h 3m". */
export const tookWords = (span: number): string => {
  const s = Math.max(0, Math.round(span / 1000))
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
}

// What each tool did, counted: "read 3 files", "ran 2 commands". Unnamed tools are "other tools".
const KINDS: [string[], string, string][] = [
  [['Read'], 'read 1 file', 'read # files'],
  [['Write', 'Edit', 'MultiEdit', 'NotebookEdit'], 'edited 1 file', 'edited # files'],
  [['Bash'], 'ran 1 command', 'ran # commands'],
  [['Grep', 'Glob', 'LS'], 'searched files once', 'searched files # times'],
  [['WebSearch'], 'searched the web once', 'searched the web # times'],
  [['WebFetch'], 'read 1 web page', 'read # web pages'],
]
export const toolWordsOf = (names: string[]): string | null => {
  if (!names.length) return null
  const counts = new Map<number, number>()
  for (const n of names) {
    const k = KINDS.findIndex(([of]) => of.includes(n))
    const at = k < 0 ? KINDS.length : k
    counts.set(at, (counts.get(at) ?? 0) + 1)
  }
  const said = [...counts].map(([k, n]) => {
    const [one, many] = k < KINDS.length ? [KINDS[k][1], KINDS[k][2]] : ['used 1 other tool', 'used # other tools']
    return n === 1 ? one : many.replace('#', String(n))
  })
  const line = said.join(', ')
  return line[0].toUpperCase() + line.slice(1)
}

/** Every turn, newest first. A message with no reply before the next one (or none yet) reads "no reply yet". */
export function turns(bubbles: Bubble[], tools: ToolUse[] = [], now = new Date()): Turn[] {
  const out: Turn[] = []
  bubbles.forEach((b, i) => {
    if (b.role !== 'user' || b.answered || !Number.isFinite(ms(b.at))) return
    let reply: Bubble | undefined
    for (const n of bubbles.slice(i + 1)) {
      if (n.role === 'user' && !n.answered) break
      if (n.role === 'assistant' && !n.answered && Number.isFinite(ms(n.at)) && ms(n.at) >= ms(b.at)) reply = n
    }
    const d = new Date(ms(b.at))
    // Cut by code points, so an emoji at the edge stays whole (a UTF-16 cut leaves half a pair).
    const words = [...b.text.replace(/\s+/g, ' ').trim()]
    out.push({
      key: b.key,
      when: `${dayWord(d, now)} ${d.toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'})}`,
      took: reply ? `replied in ${tookWords(ms(reply.at) - ms(b.at))}` : 'no reply yet',
      words: words.length > 60 ? `${words.slice(0, 60).join('').trimEnd()}…` : words.join('') || (b.images?.length || b.files?.length ? 'Sent attachments' : ''),
      tools: toolWordsOf(tools.filter((t) => t.turn === b.key).map((t) => t.name)),
    })
  })
  return out.reverse()
}
