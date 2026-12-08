// Gate B's stand-in for Barkpark (H5, development only): one recorded oracle turn
// (traces/<id>.json) played as Barkpark's own event stream, so a replayed turn reaches the UI
// through the same EventSource and hook a live one does. Nothing here talks to Barkpark.
//   GET  /api/gate-b/<trace>?run=<id>   the stream; quiet until that run sends
//   POST /api/gate-b/<trace>?run=<id>   the send: answers when the oracle's send was accepted,
//                                        and starts the stream's clock (t = 0 is this request)
//   GET  …&status                       what this run has done (for the gate's preconditions)
//   GET  …&fleet                        the fleet stream (Barkpark's /v1/chat/events): a snapshot
//                                        with this run's session idle, then `event: state` flips
//                                        at the oracle rail's times (Working, then not)
// After the turn the stream closes, as a dropped connection would. The browser reconnects and,
// as Barkpark does on every connect, the stream replays the stored rows as `event: message`
// (seq-ascending, `id: <seq>`): the user's row, then the turn's ONE assistant row, holding every
// message's text a paragraph apart, as Barkpark's recorder stores it from either host since #25471
// (task-aa27c3d55ca8d009). `shape` picks the host (turn.ts, Shape): `items` by default, as a
// registered claude host sends since #25471; `shape=legacy` plays the older host.
import '@tanstack/react-start/server-only'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {filler, oracleTurn, replayScript, stateScript, type Milestone, type Shape, type Step, type Trace} from '../chat/turn'

type Run = {
  trace: string
  shape: Shape
  steps: Step[]
  states: Step[]
  accept: number
  milestones: Milestone[]
  streams: Set<Stream>
  fleet: Set<Stream>
  history: {seq: number; frame: string}[]
  state: string
  sent: boolean
  connects: number
  rows: number
}
type Stream = {write: (s: string) => void; close: () => void}
const runs = new Map<string, Run>()
const RUN = /^[\w-]{8,64}$/
const CLOSE_AFTER = 400 // ms after the turn's last event

export function loadTrace(id: string): Trace | null {
  if (!/^[\w.-]+$/.test(id)) return null
  try {
    // vite dev runs in app/; the traces live at the repo root.
    const trace: Trace | null = JSON.parse(readFileSync(resolve(process.cwd(), '..', 'traces', `${id}.json`), 'utf8'))
    if (!trace || trace.id !== id || !Array.isArray(trace.events) || !trace.events.some((e) => e?.type === 'remove' && e.kind === 'main' && e.tag === 'br')) return null
    return trace.events.every((e) => e && Number.isFinite(e.t) &&
      (e.text === undefined || typeof e.text === 'string') && (e.data === undefined || typeof e.data === 'string')) ? trace : null
  } catch {
    return null
  }
}

const sse = (s: Step) => `event: runtime\ndata: ${JSON.stringify(s.data)}\n\n`
const row = (seq: number, role: string, text: string) =>
  `id: ${seq}\nevent: message\ndata: ${JSON.stringify({seq, role, source_markdown: text, metadata: {}, inserted_at: new Date().toISOString()})}\n\n`

function makeRun(run: string, trace: Trace, shape: Shape): Run {
  const {milestones, fleet} = oracleTurn(trace)
  const {accept, steps} = replayScript(milestones, shape)
  const r: Run = {trace: trace.id, shape, steps, states: stateScript(fleet), accept, milestones, streams: new Set(), fleet: new Set(), history: [], state: 'idle', sent: false, connects: 0, rows: 0}
  runs.set(run, r)
  setTimeout(() => {
    runs.delete(run)
    for (const stream of r.streams) stream.close()
    for (const stream of r.fleet) stream.close()
  }, 5 * 60 * 1000).unref()
  return r
}
let fleetSeq = 0
// Barkpark's fleet frames (ChatController.fleet_*_frame): `id: <epoch>:<seq>`, no message content.
const fleetFrame = (event: string, data: unknown) => `id: 1:${++fleetSeq}\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`

function sseResponse(clients: Set<Stream>, signal: AbortSignal, start: (write: Stream['write']) => void): Response {
  const enc = new TextEncoder()
  let dispose: () => void
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      const stream: Stream = {
        write: (s) => c.enqueue(enc.encode(s)),
        close: () => {
          dispose()
          c.close()
        },
      }
      dispose = () => {
        clients.delete(stream)
        signal.removeEventListener('abort', stream.close)
      }
      if (signal.aborted) return stream.close()
      clients.add(stream)
      signal.addEventListener('abort', stream.close, {once: true})
      start(stream.write)
    },
    cancel() { dispose() },
  })
  return new Response(body, {headers: {'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive'}})
}

/** The stored rows after the turn, as Barkpark replays them on connect. */
function history(r: Run, cursor: string | null): string {
  if (cursor === null || !r.history.some(({seq}) => seq === 1)) return ''
  const since = /^\d+$/.test(cursor) ? Number(cursor) : 0
  const rows = r.history.filter(({seq}) => seq > since).sort((a, b) => a.seq - b.seq)
  r.rows += rows.length
  return rows.map(({frame}) => frame).join('')
}

/** `cursor` is the Last-Event-ID the app would send Barkpark (server/barkpark historyCursor). */
export function replayStream(id: string, request: Request, cursor: string | null): Response {
  const url = new URL(request.url)
  const run = url.searchParams.get('run')
  if (!run || !RUN.test(run)) return new Response('no such run', {status: 404})
  let r = runs.get(run)
  if (r && r.trace !== id) return new Response('no such run', {status: 404})
  if (url.searchParams.has('status')) {
    return Response.json(r ? {connects: r.connects, rows: r.rows, sent: r.sent} : null, {status: r ? 200 : 404})
  }
  const shape: Shape = url.searchParams.get('shape') === 'legacy' ? 'legacy' : 'items'
  if (r && r.shape !== shape) return new Response('no such run', {status: 404})
  if (!r) {
    const trace = loadTrace(id)
    if (!trace) return new Response('no such trace', {status: 404})
    r = makeRun(run, trace, shape)
  }
  const current = r
  if (url.searchParams.has('fleet'))
    return sseResponse(current.fleet, request.signal, (write) => {
      write('retry: 50\n\n')
      write(fleetFrame('snapshot', {sessions: [{session_id: run, agent_state: current.state, ts: new Date().toISOString(), title: null}]}))
    })
  return sseResponse(current.streams, request.signal, (write) => {
    current.connects++
    write('retry: 50\n\n') // reconnect soon after a drop; the first bytes also open the EventSource
    const h = history(current, cursor)
    if (h) write(h)
  })
}

export async function replaySend(trace: string, run: string | null): Promise<Response> {
  const r = run ? runs.get(run) : undefined
  if (r && r.trace !== trace) return new Response('no such run', {status: 404})
  if (r?.sent) return new Response('this run already sent', {status: 409})
  if (!r?.streams.size) return new Response('no stream open for this run', {status: 409})
  r.sent = true
  // Steps at the same moment go out in one write, as one network read would bring them.
  const at = new Map<number, Step[]>()
  for (const s of r.steps) {
    const group = at.get(s.t)
    if (group) group.push(s)
    else at.set(s.t, [s])
  }
  for (const [t, group] of at) setTimeout(() => {
    if (group.some((s) => s.data.kind === 'turn_completed')) {
      const replies = r.milestones.filter((m) => m.kind === 'assistant').map((m) => filler(m.len ?? 0))
      r.history.push({seq: 2, frame: row(2, 'assistant', replies.join('\n\n'))})
    }
    const frames = group.map(sse).join('')
    for (const stream of r.streams) stream.write(frames)
  }, t)
  for (const st of r.states) setTimeout(() => {
    r.state = String(st.data.agent_state)
    const frame = fleetFrame('state', {session_id: run, ...st.data, ts: new Date().toISOString()})
    for (const stream of r.fleet) stream.write(frame)
  }, st.t)
  const last = Math.max(r.accept, r.steps.at(-1)?.t ?? 0)
  setTimeout(() => { for (const stream of r.streams) stream.close() }, last + CLOSE_AFTER)
  await new Promise((ok) => setTimeout(ok, r.accept))
  const user = r.milestones.find((m) => m.kind === 'user')
  if (user) r.history.push({seq: 1, frame: row(1, 'user', filler(user.len ?? 0))})
  return Response.json({accepted: true})
}
