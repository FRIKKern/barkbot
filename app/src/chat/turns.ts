// Turns (Activity): each thing the person asked, when, how long the bot took to reply, and the tools
// the working line named while this page was open. A turn is a user bubble and the first assistant
// bubble after it by Bubble.at; the next user bubble ends it, so a question left unanswered reads
// "no reply yet". Newest first, five at most. Tools are only what this page heard live (a stored row
// does not keep them), so a turn from before the page opened lists none.
import type {Bubble} from './useConversation'

/** One tool call heard live: its tool name, when (ms) and its id where the frame gives one. */
export type ToolCall = {name: string; at: number; id?: string}

// Per conversation, kept while the page is open (a bot switch and back keeps its list).
const heard = new Map<string, ToolCall[]>()
export function noteTool(session: string | null, name: string, id?: string, at = Date.now()) {
  if (!session) return
  const list = heard.get(session) ?? []
  // The same call can come twice (its stream start, then the whole message): once by id.
  if (id && list.some((t) => t.id === id)) return
  heard.set(session, [...list, {name, at, ...(id ? {id} : {})}])
}
export const toolsOf = (session: string | null): ToolCall[] => (session ? heard.get(session) ?? [] : [])

export type Turn = {key: string; asked: string; at: number; took: number | null; words: string; tools: string}

const time = (b: Bubble) => (b.at ? Date.parse(b.at) : NaN)

// 72 s -> "1m 12s"; under a minute "12s"; from an hour "1h 3m".
export function duration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
}

// "Today 14:02", "Yesterday 09:00", else "2 Dec 14:02": the page's local time, 24 h.
export function askedAt(at: number, now = Date.now()): string {
  const d = new Date(at)
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const gap = Math.round((day(new Date(now)) - day(d)) / 86400000)
  if (gap === 0) return `Today ${hm}`
  if (gap === 1) return `Yesterday ${hm}`
  return `${d.getDate()} ${d.toLocaleString('en', {month: 'short'})} ${hm}`
}

// What the tools did, in plain words: "Read 3 files, ran 2 commands". Unknown tools by name.
const KINDS: [test: (n: string) => boolean, one: string, many: string][] = [
  [(n) => n === 'Read', 'read 1 file', 'read # files'],
  [(n) => ['Write', 'Edit', 'MultiEdit', 'NotebookEdit'].includes(n), 'edited 1 file', 'edited # files'],
  [(n) => n === 'Bash', 'ran 1 command', 'ran # commands'],
  [(n) => n === 'Grep' || n === 'Glob' || n === 'LS', 'searched files once', 'searched files # times'],
  [(n) => n === 'WebSearch', 'searched the web once', 'searched the web # times'],
  [(n) => n === 'WebFetch', 'read 1 web page', 'read # web pages'],
  [(n) => n === 'Task' || n === 'Agent', 'handed work to a helper', 'handed work to # helpers'],
]
export function toolWords(calls: ToolCall[]): string {
  const counts = new Map<string, number>()
  for (const c of calls) {
    if (c.name === 'TodoWrite') continue
    const k = KINDS.findIndex(([test]) => test(c.name))
    const key = k >= 0 ? String(k) : `used ${c.name.replace(/^mcp__(.+?)__(.+)$/, '$1: $2').replace(/[_-]+/g, ' ')}`
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const said = [...counts].map(([key, n]) => {
    const kind = KINDS[Number(key)]
    if (!kind || !/^\d+$/.test(key)) return n > 1 ? `${key} ${n} times` : key
    return n === 1 ? kind[1] : kind[2].replace('#', String(n))
  })
  const line = said.join(', ')
  return line.charAt(0).toUpperCase() + line.slice(1)
}

export function turns(bubbles: Bubble[], tools: ToolCall[] = [], now = Date.now()): Turn[] {
  const out: Turn[] = []
  bubbles.forEach((b, i) => {
    if (b.role !== 'user' || b.answered) return
    const at = time(b)
    if (!Number.isFinite(at)) return
    // Its reply: the first assistant bubble (not an answered card) after it, before the next question.
    let reply: Bubble | undefined
    let end = Infinity
    for (const x of bubbles.slice(i + 1)) {
      if (x.role === 'user' && !x.answered) {
        if (Number.isFinite(time(x))) end = time(x)
        break
      }
      if (x.role === 'assistant' && !x.answered && x.text.trim() && Number.isFinite(time(x)) && time(x) >= at) {
        reply = x
        break
      }
    }
    const took = reply ? time(reply) - at : null
    const until = reply ? time(reply) : Math.min(end, now)
    const words = b.text.replace(/\s+/g, ' ').trim()
    out.push({
      key: b.key,
      asked: askedAt(at, now),
      at,
      took,
      words: words.length > 48 ? `${words.slice(0, 47).trimEnd()}…` : words,
      tools: toolWords(tools.filter((t) => t.at >= at && t.at <= until)),
    })
  })
  return out.sort((a, b) => b.at - a.at).slice(0, 5)
}
