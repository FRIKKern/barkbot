import {useEffect, useState, useSyncExternalStore} from 'react'
import type {BotState} from './useConversation'
import {shareFleet} from './fleet-share'

type Row = {session_id: string; agent_state: BotState}
const read = (data: string): unknown => {
  try {
    return JSON.parse(data)
  } catch {
    return null
  }
}
const ok = (x: unknown): x is Row =>
  typeof x === 'object' && x !== null && typeof (x as Row).session_id === 'string' && typeof (x as Row).agent_state === 'string'

// Whether the fleet stream has been closed 3 s or more and has not brought a snapshot since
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
 *  Answers a session's state: null until the snapshot (busy, as useConversation reads null), and
 *  idle for a session the snapshot does not list (as useConversation did). */
export function useFleet(url = '/api/chat/events'): (sessionId: string | null) => BotState {
  const [states, setStates] = useState<Map<string, BotState> | null>(null)
  useEffect(() => {
    // EventSource gives up for good on a non-200 answer (the route passes Barkpark's status on), so
    // a closed stream is reopened after a growing delay, 1s up to 15s; the last states stay meanwhile,
    // and from 3s the page says live status is reconnecting (useFleetDown).
    let es: EventSource | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    let tries = 0
    let done = false
    // Started when the stream closes; at 3 s the page says it is down, until a snapshot comes.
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
      s.addEventListener('snapshot', (e) => {
        tries = 0
        back()
        const f = read((e as MessageEvent).data) as {sessions?: unknown} | null
        if (typeof f !== 'object' || f === null || (f.sessions !== undefined && !Array.isArray(f.sessions))) return skip('snapshot')
        const all = (f.sessions ?? []) as unknown[]
        const rows = all.filter(ok)
        if (rows.length < all.length) skip('snapshot')
        setStates(new Map(rows.map((x) => [x.session_id, x.agent_state])))
      })
      s.addEventListener('state', (e) => {
        const f = read((e as MessageEvent).data)
        if (!ok(f)) return skip('state')
        // Barkpark sends frames for the whole workspace. One that changes no session's state, as the
        // page reads it (unlisted reads idle), keeps the same Map, so the page draws nothing again.
        setStates((m) =>
          m !== null && (m.get(f.session_id) ?? 'idle') === f.agent_state ? m : new Map(m ?? []).set(f.session_id, f.agent_state),
        )
      })
      s.onerror = () => {
        if (done || s.readyState !== EventSource.CLOSED) return
        s.close()
        slow ??= setTimeout(() => setDown(true), 3000)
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
  return (id) => (id === null || states === null ? null : (states.get(id) ?? 'idle'))
}
