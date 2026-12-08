// Barkpark's fleet stream (/v1/chat/events), cut down to what the page reads, for our own sessions
// only. Barkpark sends every session the token can see: the workspace's, or every one for a global
// admin token. Each snapshot entry is {session_id, agent_state, ts, title}, a `state` flip is
// {session_id, agent_state, ts, title: null}, and id-less `heartbeat` {session_id, ts} and `title`
// {session_id, title} frames come too (Barkpark studio_chat.ex fleet_snapshot,
// chat_controller.ex fleet_*_frame). A title is written from the conversation, so a
// workspace-mate's title is their words. So only two events go out, `snapshot` and `state`, each
// entry only {session_id, agent_state}, and only for a session that is ours (ourSessions). Every
// other event, field and session is dropped. `id:` lines go out with the frames that keep them, so
// a reconnect resumes (Barkpark replays from the cursor, and the replay is cut the same way). A
// dropped frame that carried an id goes out as that one `id:` line and nothing else: the page's
// cursor moves past it and nothing is dispatched, so a reconnect does not replay foreign frames.
// A comment-only block goes out as one `: keepalive` line, whatever its text, and any `id:` with it
// is not kept.
import {ourSessions} from './own-session'
import {pooled, READ_POOL} from './bots'

type Frame = {id?: string; event?: string; data: string[]; comment: boolean}

function parse(block: string): Frame {
  const f: Frame = {data: [], comment: false}
  for (const line of block.split('\n')) {
    if (line.startsWith(':')) { f.comment = true; continue }
    const at = line.indexOf(':')
    const field = at < 0 ? line : line.slice(0, at)
    const value = at < 0 ? '' : line.slice(at + 1).replace(/^ /, '')
    if (field === 'id' && !value.includes('\0')) f.id = value
    else if (field === 'event') f.event = value
    else if (field === 'data') f.data.push(value)
  }
  return f
}

// Barkpark's four states (studio_chat/session.ex @agent_states). Anything else, an object that
// carries text among them, is not passed on: the entry is dropped (rev299 on #324).
const STATES = new Set(['working', 'blocked', 'idle', 'unknown'])
const frame = (event: string, data: unknown, id?: string) => `${id !== undefined ? `id: ${id}\n` : ''}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
const entry = (x: unknown): {session_id: string; agent_state: string} | null => {
  if (!x || typeof x !== 'object') return null
  const r = x as Record<string, unknown>
  return typeof r.session_id === 'string' && STATES.has(r.agent_state as string) ? {session_id: r.session_id, agent_state: r.agent_state as string} : null
}

/** One frame of Barkpark's, as it goes to the page: its id alone, or '' with no id, when nothing else of it may. */
export async function cut(block: string, ours: (id: string) => Promise<boolean>): Promise<string> {
  const f = parse(block)
  if (f.comment && !f.event && f.data.length === 0) return ': keepalive\n\n'
  const kept = await keep(f, ours)
  return kept || (f.id !== undefined ? `id: ${f.id}\n\n` : '')
}

async function keep(f: Frame, ours: (id: string) => Promise<boolean>): Promise<string> {
  let data: unknown
  try { data = JSON.parse(f.data.join('\n')) } catch { return '' }
  if (f.event === 'snapshot') {
    const all = (data as {sessions?: unknown} | null)?.sessions
    if (!Array.isArray(all)) return ''
    const entries = all.map(entry).filter((x) => x !== null)
    const allowed = await pooled(entries, READ_POOL, (x) => ours(x.session_id))
    return frame('snapshot', {sessions: entries.filter((_, i) => allowed[i])}, f.id)
  }
  if (f.event === 'state') {
    const x = entry(data)
    return x && (await ours(x.session_id)) ? frame('state', x, f.id) : ''
  }
  return ''
}

// One judge for every open fleet stream, made on first use: the bot records it reads are read once
// per 10 s however many streams (tabs, reconnects) are open, not again on each one's first frame.
let judge: ((id: string) => Promise<boolean>) | null = null

/** Barkpark's fleet stream, cut as above. */
export function ourFleet(up: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  const ours = (judge ??= ourSessions())
  const dec = new TextDecoder()
  const enc = new TextEncoder()
  let rest = ''
  let splitCRLF = false
  return up.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    async transform(chunk, out) {
      let text = dec.decode(chunk, {stream: true})
      if (!text) return
      if (splitCRLF && text.startsWith('\n')) text = text.slice(1)
      splitCRLF = text.endsWith('\r')
      rest += text.replace(/\r\n?/g, '\n')
      let at: number
      while ((at = rest.indexOf('\n\n')) >= 0) {
        const block = rest.slice(0, at)
        rest = rest.slice(at + 2)
        const s = await cut(block, ours)
        if (s) out.enqueue(enc.encode(s))
      }
    },
  }))
}
