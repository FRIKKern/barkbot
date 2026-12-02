// Turns (Activity): the conversation's recent turns, newest first. A turn is one message the person
// sent and the first reply after it (before their next message), timed by Bubble.at; what the bot
// did in it is the tool calls the working line named while this page was open (useConversation's
// `tools`), so a turn read back from stored rows lists none.
import type {Bubble} from './useConversation'
import {dayWord} from './when'

/** One tool call heard live: its id when the event gave one (the same call can come twice), its name, when (ms). */
export type ToolUse = {id?: string; name: string; at: number}
export type Turn = {key: string; when: string; took: string | null; asked: string; did: string | null}

// "1m 12s", "12s", "1h 3m": the reply's time after the question, whole seconds.
export const took = (ms: number): string => {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
}

// Tool calls said as counts, in the order first used: "Read 3 files, ran 2 commands". A tool with
// no count words is said once, as the working line said it.
const COUNTED: Record<string, [string, string, string]> = {
  Read: ['read', 'file', 'files'],
  Write: ['edited', 'file', 'files'],
  Edit: ['edited', 'file', 'files'],
  MultiEdit: ['edited', 'file', 'files'],
  NotebookEdit: ['edited', 'file', 'files'],
  Bash: ['ran', 'command', 'commands'],
  Grep: ['ran', 'search', 'searches'],
  Glob: ['ran', 'search', 'searches'],
  WebFetch: ['read', 'web page', 'web pages'],
}
export function toolWords(uses: {name: string; label: string}[]): string | null {
  const groups = new Map<string, number>()
  for (const u of uses) {
    const c = COUNTED[u.name]
    const key = c ? `${c[0]}|${c[1]}|${c[2]}` : u.label.replace(/^./, (x) => x.toLowerCase())
    groups.set(key, (groups.get(key) ?? 0) + 1)
  }
  const words = [...groups].map(([key, n]) => {
    const [verb, one, many] = key.split('|')
    return many === undefined ? key : `${verb} ${n} ${n === 1 ? one : many}`
  })
  const all = words.join(', ')
  return all ? all.replace(/^./, (x) => x.toUpperCase()) : null
}

const ms = (at?: string) => (at ? Date.parse(at) : NaN)
// The first words asked: the first line, 60 characters at most; a message of pictures or files alone names them.
const askedWords = (b: Bubble): string => {
  const line = b.text.split('\n').map((l) => l.trim()).find(Boolean) ?? ''
  if (line) {
    const cut = Array.from(line)
    return cut.length > 60 ? `${cut.slice(0, 59).join('').trimEnd()}…` : line
  }
  if (b.images?.length) return b.images.length === 1 ? 'A picture' : `${b.images.length} pictures`
  return b.files?.[0]?.name ?? ''
}

/** The newest `count` turns, newest first. `label` says a tool as the working line does. */
export function turns(bubbles: Bubble[], tools: ToolUse[], label: (name: string) => string, now = new Date(), count = 5): Turn[] {
  const asks = bubbles.map((b, i) => ({b, i})).filter(({b}) => b.role === 'user' && !b.answered && Number.isFinite(ms(b.at)))
  return asks
    .map(({b, i}, n) => {
      const next = asks[n + 1]
      const from = ms(b.at)
      const until = next ? ms(next.b.at) : Infinity
      const reply = bubbles.slice(i + 1, next ? next.i : undefined).find((x) => x.role === 'assistant' && !x.answered && Number.isFinite(ms(x.at)))
      const d = new Date(from)
      const used = tools.filter((t) => t.at >= from && t.at < until).map((t) => ({name: t.name, label: label(t.name)}))
      return {
        key: b.key,
        when: `${dayWord(d, now)} ${d.toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'})}`,
        took: reply ? took(ms(reply.at) - from) : null,
        asked: askedWords(b),
        did: toolWords(used),
      }
    })
    .slice(-count)
    .reverse()
}
