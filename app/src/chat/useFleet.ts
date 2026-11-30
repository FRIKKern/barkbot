import {useEffect, useState} from 'react'
import type {BotState} from './useConversation'

/** Every bot's state, from Barkpark's one fleet stream (/v1/chat/events: a snapshot, then a
 *  `state` flip per session). The page opens one, whatever the number of bots, and maps each bot
 *  to its session. Barkpark scopes the stream by workspace, not by a list fixed at connect, so a
 *  conversation started later is heard on it too.
 *  Answers a session's state: null until the snapshot (busy, as useConversation reads null), and
 *  idle for a session the snapshot does not list (as useConversation did). */
export function useFleet(url = '/api/chat/events'): (sessionId: string | null) => BotState {
  const [states, setStates] = useState<Map<string, BotState> | null>(null)
  useEffect(() => {
    // EventSource gives up for good on a non-200 answer (the route passes Barkpark's status on), so
    // a closed stream is reopened after a growing delay, 1s up to 15s; the last states stay meanwhile.
    let es: EventSource | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    let tries = 0
    let done = false
    const open = () => {
      const s = new EventSource(url)
      es = s
      s.addEventListener('snapshot', (e) => {
        tries = 0
        const f = JSON.parse((e as MessageEvent).data) as {sessions?: {session_id: string; agent_state: BotState}[]}
        setStates(new Map((f.sessions ?? []).map((x) => [x.session_id, x.agent_state])))
      })
      s.addEventListener('state', (e) => {
        const f = JSON.parse((e as MessageEvent).data) as {session_id: string; agent_state: BotState}
        setStates((m) => new Map(m ?? []).set(f.session_id, f.agent_state))
      })
      s.onerror = () => {
        if (done || s.readyState !== EventSource.CLOSED) return
        s.close()
        timer = setTimeout(open, Math.min(1000 * 2 ** tries++, 15000))
      }
    }
    open()
    return () => {
      done = true
      clearTimeout(timer)
      es?.close()
    }
  }, [url])
  return (id) => (id === null || states === null ? null : (states.get(id) ?? 'idle'))
}
