import {useCallback, useEffect, useState, useSyncExternalStore} from 'react'
import {shareFleet} from './fleet-share'
import {applySnapshot, applyState, fleetStatus, readSnapshot, readState, type FleetLookup, type FleetStates} from './fleet-state'

// Whether the fleet stream has been disconnected for at least 3 s
// (FleetNote, Shell.tsx). A blip under 3 s says nothing. Gate scenes open no stream, so it stays false.
let down = false
const heard = new Set<() => void>()
const setDown = (now: boolean) => {
  if (down === now) return
  down = now
  heard.forEach((f) => f())
}
const hear = (f: () => void) => {
  heard.add(f)
  return () => {
    heard.delete(f)
  }
}
export const useFleetDown = (): boolean => useSyncExternalStore(hear, () => down, () => false)

/** Every bot's state, from Barkpark's one fleet stream (/v1/chat/events: a snapshot, then a
 *  `state` flip per session). The browser opens one, whatever the number of bots or tabs (fleet-share.ts), and maps each bot
 *  to its session. Barkpark scopes the stream by workspace, not by a list fixed at connect, so a
 *  conversation started later is heard on it too.
 *  Keeps last-known states during a partial snapshot. Missing sessions read null during that
 *  snapshot, then idle by default once it is complete. */
export function useFleet(url = '/api/chat/events'): FleetLookup {
  const [states, setStates] = useState<FleetStates | null>(null)
  useEffect(() => {
    // EventSource gives up for good on a non-200 answer (the route passes Barkpark's status on), so
    // a closed stream is reopened after a growing delay, 1s up to 15s; the last states stay meanwhile,
    // and from 3s the page says live status is reconnecting (useFleetDown).
    let es: EventSource | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    let tries = 0
    let done = false
    // Repeated errors during one interruption share the same three-second timer.
    let slow: ReturnType<typeof setTimeout> | undefined
    const back = () => {
      clearTimeout(slow)
      slow = undefined
      setDown(false)
    }
    // A frame that does not parse, or a session lacking its id or state, is skipped (logged once):
    // a throw here left states null, and null reads busy for every bot until a reconnect.
    let warned = false
    const skip = (kind: string) => {
      if (!warned) console.warn(`fleet stream: a ${kind} frame that could not be read was skipped`)
      warned = true
    }
    const open = () => {
      const s = shareFleet(url)
      es = s
      const warn = () => { slow ??= setTimeout(() => setDown(true), 3000) }
      s.addEventListener('retrying', (e) => {
        warn()
        const data = (e as MessageEvent<string>).data
        const last = data && readSnapshot(data)
        if (last) setStates((m) => applySnapshot(m, last))
      })
      s.addEventListener('open', back)
      s.addEventListener('snapshot', (e) => {
        tries = 0
        back()
        const f = readSnapshot((e as MessageEvent).data)
        if (!f) return skip('snapshot')
        if (f.invalidRows) skip('snapshot')
        setStates((m) => applySnapshot(m, f))
      })
      s.addEventListener('state', (e) => {
        const f = readState((e as MessageEvent).data)
        if (!f) return skip('state')
        setStates((m) => applyState(m, f))
      })
      s.onerror = () => {
        if (!done) warn() // including the browser's own retries
        if (done || s.readyState !== EventSource.CLOSED) return
        s.close()
        timer = setTimeout(open, Math.min(1000 * 2 ** tries++, 15000))
      }
    }
    // The browser back online, or the tab shown (a laptop that slept through the back-off): a closed
    // stream opens again at once and the back-off starts over. An open stream is left alone.
    const wake = () => {
      if (done || es?.readyState !== EventSource.CLOSED) return
      clearTimeout(timer)
      tries = 0
      open()
    }
    const shown = () => document.visibilityState === 'visible' && wake()
    window.addEventListener('online', wake)
    document.addEventListener('visibilitychange', shown)
    open()
    return () => {
      done = true
      clearTimeout(timer)
      back()
      window.removeEventListener('online', wake)
      document.removeEventListener('visibilitychange', shown)
      es?.close()
    }
  }, [url])
  return useCallback((id, absent) => fleetStatus(states, id, absent), [states])
}
