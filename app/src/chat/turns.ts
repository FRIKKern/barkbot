// Activity's Turns card: each question the person asked, paired with the first reply after it (by
// Bubble.at), how long that reply took, and the tools the working line named in between (only for
// turns run while the page was open: the tools are not stored).
import type {Bubble} from './useConversation'

/** A tool the working line named, by its tool name, and when (ms). */
export type ToolSeen = {name: string; at: number}
export type Turn = {key: string; when: string; took: string; asked: string; tools: string}

const ms = (iso?: string) => (iso ? Date.parse(iso) : NaN)
const two = (n: number) => String(n).padStart(2, '0')

/** "Today 14:02", "Yesterday 09:15", or "29 Nov 14:02", in the page's own clock. */
export function whenOf(t: number, now: number): string {
  const d = new Date(t)
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const days = Math.round((day(new Date(now)) - day(d)) / 86400000)
  const name = days === 0 ? 'Today' : days === 1 ? 'Yesterday' : `${d.getDate()} ${d.toLocaleString('en', {month: 'short'})}`
  return `${name} ${two(d.getHours())}:${two(d.getMinutes())}`
}

/** "12s", "1m 12s", "1h 3m". */
export function tookOf(span: number): string {
  const s = Math.max(0, Math.round(span / 1000))
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
}

// Each tool said as a verb and a count: "Read 3 files, ran 2 commands".
const KINDS: [test: (n: string) => boolean, one: string, many: string][] = [
  [(n) => n === 'Read', 'read 1 file', 'read # files'],
  [(n) => ['Write', 'Edit', 'MultiEdit', 'NotebookEdit'].includes(n), 'edited 1 file', 'edited # files'],
  [(n) => n === 'Bash', 'ran 1 command', 'ran # commands'],
  [(n) => ['Grep', 'Glob', 'LS'].includes(n), 'searched files once', 'searched files # times'],
  [(n) => n === 'WebSearch' || n === 'WebFetch', 'used the web once', 'used the web # times'],
]
export function toolsOf(names: string[]): string {
  const counts = new Map<string, {one: string; many: string; n: number}>()
  for (const name of names) {
    const k = KINDS.find(([t]) => t(name))
    const [one, many] = k ? [k[1], k[2]] : ['used 1 other tool', 'used # other tools']
    const c = counts.get(one) ?? {one, many, n: 0}
    c.n++
    counts.set(one, c)
  }
  const said = [...counts.values()].map((c) => (c.n === 1 ? c.one : c.many.replace('#', String(c.n)))).join(', ')
  return said.replace(/^./, (x) => x.toUpperCase())
}

/** The newest `most` turns, newest first. */
export function turns(bubbles: Bubble[], tools: ToolSeen[], now: number, most = 5): Turn[] {
  const all: Turn[] = []
  bubbles.forEach((b, i) => {
    if (b.role !== 'user' || b.answered) return
    const asked = ms(b.at)
    if (!Number.isFinite(asked)) return
    const next = bubbles.findIndex((x, j) => j > i && x.role === 'user' && !x.answered)
    const upTo = next < 0 ? bubbles.length : next
    const reply = bubbles.slice(i + 1, upTo).find((x) => x.role === 'assistant' && Number.isFinite(ms(x.at)) && ms(x.at) >= asked)
    const end = next < 0 ? Infinity : ms(bubbles[next].at)
    const used = tools.filter((t) => t.at >= asked && !(t.at >= end)).map((t) => t.name)
    const words = Array.from(b.text.replace(/\s+/g, ' ').trim()) // by code points: an emoji is never cut in half
    all.push({
      key: b.key,
      when: whenOf(asked, now),
      took: reply ? `replied in ${tookOf(ms(reply.at) - asked)}` : 'no reply yet',
      asked: words.length > 48 ? `${words.slice(0, 47).join('').trimEnd()}…` : words.join('') || (b.images?.length || b.files?.length ? 'Sent files' : ''),
      tools: toolsOf(used),
    })
  })
  return all.reverse().slice(0, most)
}
