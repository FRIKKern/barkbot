// Barkpark's fleet stream (/v1/chat/events), cut down to what the page reads, for our own sessions
// only. Barkpark sends every session the token can see: the workspace's, or every one for a global
// admin token. Each snapshot entry is {session_id, agent_state, ts, title}, a `state` flip is
// {session_id, agent_state, ts, title: null}, and id-less `heartbeat` {session_id, ts} and `title`
// {session_id, title} frames come too (Barkpark studio_chat.ex fleet_snapshot,
// chat_controller.ex fleet_*_frame). A title is written from the conversation, so a
// workspace-mate's title is their words. So only two events go out, `snapshot` and `state`, each
// entry only {session_id, agent_state}, and only for a session that is ours (ourSessions). Every
// other event, field and session is dropped. `id:` lines advance the reconnect cursor through
// resolved frames, including filtered ones. While an ownership check is pending, proven updates
// still go out and Barkpark can replay from before the gap on reconnect. A partial snapshot keeps
// the page's previous states until its completion, without sending the ids of unproven sessions.
// A comment-only block goes out as one `: keepalive` line and its id is ignored.
import {ourSessions, type FleetCheck} from './own-session'
import {pooled, READ_POOL} from './bots'

// A workspace-wide feed can keep sending states even while its ownership checks are stalled.
const MAX_PENDING = 1000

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
const frame = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
const withId = (id: string | undefined, body: string) => id === undefined ? body : `id: ${id}\n${body || '\n'}`
const commentOnly = (f: Frame) => f.comment && !f.event && f.data.length === 0
type Entry = {session_id: string; agent_state: string}
const entry = (x: unknown): Entry | null => {
  if (!x || typeof x !== 'object') return null
  const r = x as Record<string, unknown>
  return typeof r.session_id === 'string' && STATES.has(r.agent_state as string) ? {session_id: r.session_id, agent_state: r.agent_state as string} : null
}

/** One frame of Barkpark's, as it goes to the page: its id alone, or '' with no id, when nothing else of it may. */
export async function cut(block: string, ours: (id: string) => Promise<boolean>): Promise<string> {
  const f = parse(block)
  if (commentOnly(f)) return ': keepalive\n\n'
  return withId(f.id, await keep(f, (x) => ours(x.session_id)))
}

async function keep(f: Frame, allows: (x: Entry) => Promise<boolean | 'pending'>): Promise<string> {
  let data: unknown
  try { data = JSON.parse(f.data.join('\n')) } catch { return '' }
  if (f.event === 'snapshot') {
    const all = (data as {sessions?: unknown} | null)?.sessions
    if (!Array.isArray(all) || all.length > MAX_PENDING) return ''
    const entries = all.map(entry).filter((x) => x !== null)
    const allowed = await pooled(entries, READ_POOL, allows)
    return frame('snapshot', {
      sessions: entries.filter((_, i) => allowed[i] === true),
      phase: allowed.includes('pending') ? 'partial' : undefined,
    })
  }
  if (f.event === 'state') {
    const x = entry(data)
    return x && (await allows(x)) === true ? frame('state', x) : ''
  }
  return ''
}

// One judge for every open fleet stream, made on first use: the bot records it reads are read once
// per 10 s however many streams (tabs, reconnects) are open, not again on each one's first frame.
let judge: ReturnType<typeof ourSessions> | null = null
type PendingFrame = {row: Entry; check: FleetCheck}
type Pending = {frames: PendingFrame[]; before: string | undefined}
type Output = TransformStreamDefaultController<Uint8Array>

/** Barkpark's fleet stream, cut as above. */
export function ourFleet(up: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  const ours = (judge ??= ourSessions())
  const dec = new TextDecoder()
  const enc = new TextEncoder()
  let rest = ''
  let splitCRLF = false
  const pending = new Map<string, Pending>()
  let queued = 0
  let upstreamId: string | undefined
  let sentId: string | undefined
  let snapshotPending: Set<string> | null = null
  const checking = new Map<string, Promise<void>>()
  const waiting = new Map<Promise<void>, Promise<void>>()
  let cancelled = false
  let resume: (() => void) | undefined
  const waitForProgress = () => new Promise<void>((resolve) => { resume = resolve })
  const wakeTransform = () => {
    const resolve = resume
    resume = undefined
    resolve?.()
  }
  const discard = (item: Pending) => {
    queued -= item.frames.length
    item.frames.length = 0
  }
  const supersede = () => { for (const item of pending.values()) discard(item) }
  const cancelPending = () => { supersede(); pending.clear() }
  const publish = (out: Output, body: string) => {
    // Keep each session's replay gap until its queue drains, even when another session finishes first.
    const first = pending.values().next().value
    const cursor = first ? first.before : upstreamId
    const id = cursor === sentId ? undefined : cursor
    // Put the cursor on the completion so a reconnect between these events can still replay it.
    const complete = snapshotPending?.size === 0
    if (complete) snapshotPending = null
    const block = complete ? body + withId(id, frame('snapshot', {sessions: [], phase: 'complete'})) : withId(id, body)
    if (block) out.enqueue(enc.encode(block))
    sentId = cursor
  }
  const resolvePending = async (out: Output, id: string, item: Pending) => {
    const first = item.frames[0]
    try {
      const allowed = first && await first.check.verify()
      // A snapshot or replacement claim can supersede this row while it is checked.
      if (pending.get(id) !== item || item.frames[0] !== first) return
      if (first) { item.frames.shift(); queued-- }
      if (!item.frames.length) pending.delete(id)
      snapshotPending?.delete(id)
      publish(out, allowed ? frame('state', first.row) : '')
    } catch { cancelPending() }
  }
  const checkPending = (out: Output) => {
    // Wake all claims sharing a preference refresh without taking up a detail slot.
    for (const [id, item] of pending) {
      if (checking.size >= READ_POOL) break
      if (checking.has(id)) continue
      const refresh = item.frames[0]?.check.preferenceRefresh
      if (refresh) {
        if (!waiting.has(refresh)) waiting.set(refresh, refresh.then(() => {
          waiting.delete(refresh)
          checkPending(out)
        }))
        continue
      }
      checking.set(id, resolvePending(out, id, item).finally(() => {
        checking.delete(id)
        checkPending(out)
        wakeTransform()
      }))
    }
  }
  const transform: Transformer<Uint8Array, Uint8Array> & {cancel: () => void} = {
    async transform(chunk, out) {
      let text = dec.decode(chunk, {stream: true})
      if (!text) return
      if (splitCRLF && text.startsWith('\n')) text = text.slice(1)
      splitCRLF = text.endsWith('\r')
      rest += text.replace(/\r\n?/g, '\n')
      let at: number
      while ((at = rest.indexOf('\n\n')) >= 0) {
        const f = parse(rest.slice(0, at))
        rest = rest.slice(at + 2)
        if (commentOnly(f)) { out.enqueue(enc.encode(': keepalive\n\n')); continue }
        const changes: {row: Entry; check?: FleetCheck}[] = []
        const body = await keep(f, async (row) => {
          let check: FleetCheck | undefined
          const allowed = await ours(row.session_id, (later) => { check = later })
          if (check || pending.has(row.session_id)) changes.push({row, check})
          return check ? 'pending' : allowed
        })
        if (cancelled) return
        const snapshot = f.event === 'snapshot' && Boolean(body)
        if (snapshot) {
          // Reserve room before staging rows so the partial snapshot always goes out first.
          while (pending.size + changes.length > MAX_PENDING) {
            await waitForProgress()
            if (cancelled) return
          }
          supersede()
          snapshotPending = changes.some(({check}) => check) ? new Set() : null
        }
        for (const {row, check} of changes) {
          const id = row.session_id
          let earlier = pending.get(id)
          if (!check) {
            if (earlier) discard(earlier)
            snapshotPending?.delete(id)
            continue
          }
          // Proven sessions keep their state transitions in order. A newer record claim must
          // carry its own proof, so it continues to replace any older deferred claim.
          if (earlier && (!check.ordered || !earlier.frames[0]?.check.ordered)) discard(earlier)
          while (queued >= MAX_PENDING || (!earlier && pending.size >= MAX_PENDING)) {
            // Pause input at the limit. Barkpark's replay ring and recent-session snapshot
            // can both miss these queued transitions, so keep the frame on this stream.
            await waitForProgress()
            if (cancelled) return
            earlier = pending.get(id)
          }
          const item = earlier ?? {frames: [], before: upstreamId}
          item.frames.push({row, check})
          queued++
          if (!earlier) pending.set(id, item)
          if (snapshot) snapshotPending?.add(id)
        }
        if (f.id !== undefined) upstreamId = f.id
        publish(out, body)
        checkPending(out)
      }
    },
    async flush() {
      while (checking.size || waiting.size) await Promise.all([...checking.values(), ...waiting.values()])
    },
    cancel() {
      cancelled = true
      cancelPending()
      wakeTransform()
    },
  }
  return up.pipeThrough(new TransformStream(transform))
}
