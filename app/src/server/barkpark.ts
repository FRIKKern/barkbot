// The only module that talks to Barkpark. Server-only: importing it from browser code fails
// the build (vite.config.ts), so the token never reaches a page.
import '@tanstack/react-start/server-only'
import {readFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'

type Conf = {url: string; token: string; workspace: string; project: string; dataset: string}
let cached: Conf | null = null

export class BarkparkNotSetUp extends Error {}

/**
 * Where Barkpark is and who we are: BARKPARK_URL, BARKPARK_TOKEN, BARKPARK_WORKSPACE, _PROJECT and _DATASET from
 * the repo's .env, else the owner's own `bp` login on this machine. Phase 1 runs on the
 * owner's Mac, so the owner's login is the honest default; nothing is copied anywhere.
 */
export function conf(): Conf {
  if (cached) return cached
  let bp: {server?: string; token?: string; workspace?: string; project?: string; dataset?: string} = {}
  try {
    bp = JSON.parse(readFileSync(join(homedir(), '.config', 'barkpark', 'config.json'), 'utf8'))
  } catch {}
  const url = process.env.BARKPARK_URL || bp.server
  const token = process.env.BARKPARK_TOKEN || bp.token
  if (!url || !token) throw new BarkparkNotSetUp('No Barkpark: set BARKPARK_URL and BARKPARK_TOKEN in .env, or log in with bp')
  cached = {
    url: url.replace(/\/$/, ''),
    token,
    workspace: process.env.BARKPARK_WORKSPACE || bp.workspace || 'default',
    project: process.env.BARKPARK_PROJECT || bp.project || 'default',
    dataset: process.env.BARKPARK_DATASET || bp.dataset || 'production',
  }
  return cached
}

export class BarkparkError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

export const BAD_GATEWAY = 'Bad Gateway'

/** A refusal with Barkpark's error envelope. */
export const barkparkRefused = (e: unknown): e is BarkparkError => e instanceof BarkparkError && !e.code.startsWith('http_')

/** Barkpark's own 404 (its error envelope, e.g. not_found): the thing asked for is gone. A 404 whose
 *  body is not Barkpark's (a gateway's page, an empty or foreign JSON body: code http_404) proves
 *  nothing, so a caller that would write or answer 'gone' on a 404 asks this, not the status. */
export const gone = (e: unknown): boolean => barkparkRefused(e) && e.status === 404

/** How long a read (a GET) waits for Barkpark, answer and body: 8 s. A read answers in well under
 *  0.3 s; a slow one under load can take a few seconds and is still an answer (behaviour's slow
 *  page loads hold reads 3 to 4 s), so the bound is twice the slowest answer taken as normal. A page
 *  load waits on a few reads in a row (computers, sessions, bot records, the Main Bot's move-in): a
 *  read that hangs costs it 8 s once, not the whole load, and is then a failed read on the caller's
 *  own failed-read path (the move-in takes nothing).
 *  Not bounded: anything that is not a GET (a message send, an upload, a pref write),
 *  since one with no answer may have been done and is judged so (a long turn is normal), unless its
 *  caller bounds it with its own signal: startChat's create (past
 *  READ_MS it says 'Send it again', and may leave an empty conversation behind), and an answer to an
 *  ask (api.ts answerOnce: past 15 s it is unsure, and the page says it may have reached the bot); an event
 *  stream's body (bpStream bounds only its headers); and a picture's or a file's bytes (`unbounded`): up to 3 MB on a slow link
 *  is not a hang, however long it takes. Only its silence is one: no headers within READ_MS, as a stream's, or then no byte for STALL_MS. */
export const READ_MS = 8000
/** Far longer than a poor link is quiet while its bytes still come. Node's own limit, 300 s, was the only one before. */
export const STALL_MS = 30_000

/** Aborts `signal` when nothing has been heard for READ_MS, or for STALL_MS after `heard`; not once it is `over`. */
function silence() {
  const quiet = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const wait = (ms: number) => {
    clearTimeout(timer)
    timer = setTimeout(() => quiet.abort(new Error(`Barkpark sent nothing of a file for ${ms / 1000} s`)), ms)
  }
  wait(READ_MS)
  return {signal: quiet.signal, heard: () => wait(STALL_MS), over: () => clearTimeout(timer)}
}

/** What `res.text()` gives, with `heard` called as each part of it comes. */
async function textHeard(res: Response, heard: () => void): Promise<string> {
  heard()
  const parts = res.body?.getReader()
  const words = new TextDecoder()
  let text = ''
  for (let part = await parts?.read(); part && !part.done; part = await parts?.read()) {
    heard()
    text += words.decode(part.value, {stream: true})
  }
  return text + words.decode()
}

/** One JSON call. A refusal throws with Barkpark's own code and message when present. Other HTTP
 *  failures throw BarkparkError(status, 'http_<status>') with the trimmed status text or 'Bad Gateway'.
 *  A successful response with invalid JSON throws a plain Error saying 'Bad Gateway'. A bodyless
 *  204 acknowledgment returns null.
 *  A read past READ_MS, or an `unbounded` one that has gone silent, throws a plain Error. A connection failure with a code (refused, reset,
 *  DNS, closed mid-read) throws a plain Error saying 'Barkpark could not be reached (<code>)'. */
export async function bp<T>(path: string, init: {method?: string; json?: unknown; unbounded?: boolean; signal?: AbortSignal; headers?: Record<string, string>; answered?: (res: Response) => void} = {}): Promise<T> {
  const c = conf()
  const method = init.method ?? 'GET'
  const reads = method.toUpperCase() === 'GET'
  const deadline = reads && !init.unbounded ? AbortSignal.timeout(READ_MS) : undefined
  const hush = reads && init.unbounded ? silence() : undefined
  const bound = deadline ?? hush?.signal
  const signal = bound && init.signal ? AbortSignal.any([bound, init.signal]) : bound ?? init.signal
  let text: string
  let res: Response
  try {
    signal?.throwIfAborted()
    res = await fetch(c.url + path, {
      method,
      headers: {authorization: `Bearer ${c.token}`, accept: 'application/json', ...(init.json === undefined ? {} : {'content-type': 'application/json'}), ...init.headers},
      body: init.json === undefined ? undefined : JSON.stringify(init.json),
      signal,
    })
    text = hush ? await textHeard(res, hush.heard) : await res.text()
    signal?.throwIfAborted()
  } catch (e) {
    if (signal?.aborted) {
      if (deadline?.aborted && signal.reason === deadline.reason) throw new Error(`Barkpark did not answer a read within ${READ_MS / 1000} s`)
      throw signal.reason
    }
    // undici's bare 'fetch failed' (or 'terminated' mid-read) carries the real cause: name it.
    const code = (e as {cause?: {code?: unknown}})?.cause?.code
    if (e instanceof TypeError && typeof code === 'string') throw new Error(`Barkpark could not be reached (${code})`)
    throw e
  } finally {
    hush?.over()
  }
  init.answered?.(res)
  if (res.status === 204 && text === '') return null as T
  let body: ReturnType<typeof JSON.parse>
  try {
    body = JSON.parse(text)
  } catch {
    if (res.ok) throw new Error(BAD_GATEWAY)
  }
  if (!res.ok) {
    const {code, message} = body?.error ?? {}
    if (typeof code === 'string' && code.trim() && typeof message === 'string' && message.trim()) {
      throw new BarkparkError(res.status, code, message)
    }
    throw new BarkparkError(res.status, 'http_' + res.status, res.statusText.trim() || BAD_GATEWAY)
  }
  return body as T
}

/** An event stream whose headers did not come within READ_MS; the routes answer it 504. */
export class StreamOpenTimeout extends Error {}

/** A Barkpark event stream, passed through as it arrives. Its headers must come within READ_MS, else
 *  it throws StreamOpenTimeout: an open with no headers left the page's EventSource connecting for
 *  ever, and a 504 makes the page try again. Once headers come, the body is not bounded. */
export async function bpStream(path: string, signal: AbortSignal, lastEventId?: string | null): Promise<Response> {
  const c = conf()
  const late = new AbortController()
  const opening = AbortSignal.any([signal, late.signal])
  const timer = setTimeout(() => late.abort(), READ_MS)
  try {
    opening.throwIfAborted()
    return await fetch(c.url + path, {
      headers: {authorization: `Bearer ${c.token}`, accept: 'text/event-stream', ...(lastEventId ? {'last-event-id': lastEventId} : {})},
      signal: opening,
    })
  } catch (e) {
    if (late.signal.aborted && opening.reason === late.signal.reason) throw new StreamOpenTimeout(`Barkpark did not open the stream within ${READ_MS / 1000} s`)
    if (opening.aborted) throw opening.reason
    throw e
  } finally {
    clearTimeout(timer)
  }
}

/** The history cursor a conversation's stream is opened with. Barkpark replays stored rows only
 *  after a Last-Event-ID, and none when there is no header, so a first connect asks from 0
 *  (a reloaded page showed an empty conversation, seen live 2026-11-11). The real stream route
 *  and Gate B's stand-in both take their cursor from here, so the gate measures this rule. */
export const historyCursor = (request: Request): string => request.headers.get('last-event-id') ?? '0'
