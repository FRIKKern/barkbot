// One fleet stream for every tab of this browser. The local app speaks HTTP/1.1, so a browser holds
// at most six connections to it; with a fleet stream and a conversation stream each, the fourth tab's
// page loads stalled. Now the tab holding a Web Lock named for the fleet opens the EventSource and
// posts each frame to the others over a BroadcastChannel; when that tab closes its lock goes free and
// the next tab waiting on it opens its own. A tab that joins says hello and the holder replays the last
// snapshot with the states confirmed since it began. Without Web Locks or BroadcastChannel, or where the
// browser refuses them (site data blocked), each tab opens its own.

import {applySnapshot, applyState, readSnapshot, readState, replaySnapshot, type FleetStates} from './fleet-state'

type Kind = 'snapshot' | 'state'
type Note = {kind: Kind; data: string} | {kind: 'hello'}
const CLOSED = 2

/** EventSource-like: 'snapshot' and 'state' MessageEvents, onerror, readyState and close. */
class SharedFleet extends EventTarget {
  readyState = 1
  onerror: ((this: EventSource, ev: Event) => unknown) | null = null
  private es: EventSource | null = null
  private bc: BroadcastChannel
  private stop = new AbortController()
  private release = () => {}
  private leading = false
  private states: FleetStates | null = null

  constructor(url: string) {
    super()
    const name = `barkbot.fleet ${url}`
    this.bc = new BroadcastChannel(name)
    this.bc.onmessage = (e: MessageEvent<Note>) => this.heard(e.data)
    const turn = async () =>
      navigator.locks.request(name, {signal: this.stop.signal}, () => {
        if (this.readyState === CLOSED) return
        this.lead(url)
        return new Promise<void>((ok) => (this.release = ok))
      })
    // Refused: no tab holds it for the others. (Closed: the wait was called off, by us.)
    turn().catch(() => {
      if (this.readyState !== CLOSED && !this.leading) this.lead(url)
    })
    this.bc.postMessage({kind: 'hello'} satisfies Note)
  }

  private heard(m: Note) {
    if (m.kind === 'hello') {
      if (!this.leading || this.states === null) return
      this.bc.postMessage({kind: 'snapshot', data: JSON.stringify(replaySnapshot(this.states))} satisfies Note)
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
          const snapshot = readSnapshot(data)
          if (snapshot) this.states = applySnapshot(this.states, snapshot)
        } else {
          const row = readState(data)
          if (row) this.states = applyState(this.states, row)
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
  try {
    if (navigator.locks && typeof BroadcastChannel !== 'undefined') return new SharedFleet(url) as unknown as EventSource
  } catch {} // refused before it was asked for
  return new EventSource(url)
}
