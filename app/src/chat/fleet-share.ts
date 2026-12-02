// One fleet stream for every tab of this browser. The local app speaks HTTP/1.1, so a browser holds
// at most six connections to it; with a fleet stream and a conversation stream each, the fourth tab's
// page loads stalled. Now the tab holding a Web Lock named for the fleet opens the EventSource and
// posts each frame to the others over a BroadcastChannel; when that tab closes its lock goes free and
// the next tab waiting on it opens its own. A tab that joins says hello and the holder replays the last
// snapshot and the states after it. Without Web Locks or BroadcastChannel each tab opens its own.

type Kind = 'snapshot' | 'state'
type Note = {kind: Kind; data: string} | {kind: 'hello'}
const CLOSED = 2

const idOf = (data: string): string | null => {
  try {
    const f = JSON.parse(data) as {session_id?: unknown} | null
    return typeof f?.session_id === 'string' ? f.session_id : null
  } catch {
    return null
  }
}

/** EventSource-like: 'snapshot' and 'state' MessageEvents, onerror, readyState and close. */
class SharedFleet extends EventTarget {
  readyState = 1
  onerror: ((this: EventSource, ev: Event) => unknown) | null = null
  private es: EventSource | null = null
  private bc: BroadcastChannel
  private stop = new AbortController()
  private release = () => {}
  private leading = false
  private snapshot: string | null = null
  private states = new Map<string, string>()

  constructor(url: string) {
    super()
    const name = `barkbot.fleet ${url}`
    this.bc = new BroadcastChannel(name)
    this.bc.onmessage = (e: MessageEvent<Note>) => this.heard(e.data)
    navigator.locks
      .request(name, {signal: this.stop.signal}, () => {
        if (this.readyState === CLOSED) return
        this.lead(url)
        return new Promise<void>((ok) => (this.release = ok))
      })
      .catch(() => {})
    this.bc.postMessage({kind: 'hello'} satisfies Note)
  }

  private heard(m: Note) {
    if (m.kind === 'hello') {
      if (!this.leading || this.snapshot === null) return
      this.bc.postMessage({kind: 'snapshot', data: this.snapshot} satisfies Note)
      for (const data of this.states.values()) this.bc.postMessage({kind: 'state', data} satisfies Note)
    } else if (!this.leading) this.dispatchEvent(new MessageEvent(m.kind, {data: m.data}))
  }

  private lead(url: string) {
    this.leading = true
    const es = new EventSource(url)
    this.es = es
    for (const kind of ['snapshot', 'state'] as const)
      es.addEventListener(kind, (e) => {
        const data = (e as MessageEvent).data as string
        if (kind === 'snapshot') {
          this.snapshot = data
          this.states.clear()
        } else {
          const id = idOf(data)
          if (id !== null) this.states.set(id, data)
        }
        this.bc.postMessage({kind, data} satisfies Note)
        this.dispatchEvent(new MessageEvent(kind, {data}))
      })
    // Closed for good (a non-200): the lock goes free and useFleet's back-off opens a new source.
    es.onerror = (e) => {
      if (es.readyState !== CLOSED) return
      this.close()
      this.onerror?.call(this as unknown as EventSource, e)
    }
  }

  close() {
    this.readyState = CLOSED
    this.es?.close()
    this.stop.abort()
    this.release()
    this.bc.close()
  }
}

/** The fleet stream at `url`, shared between this browser's tabs. */
export function shareFleet(url: string): EventSource {
  if (typeof navigator === 'undefined' || !navigator.locks || typeof BroadcastChannel === 'undefined') return new EventSource(url)
  return new SharedFleet(url) as unknown as EventSource
}
