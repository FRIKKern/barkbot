import {useEffect, useRef, useState} from 'react'
import type {ChatBot} from '../chat/api'
import type {BotState} from '../chat/useConversation'
import {Face} from './parts'

// How long BarkBot must be hidden or without focus before coming back says what happened meanwhile.
export const AWAY_MS = 2 * 60 * 1000

type Kind = 'replied' | 'waiting'

// While you were away: the rail's unread dots clear the moment the window gets focus (Shell.tsx
// useUnread) and so do the notifications (chat/notify.ts closeAll), so after a long break nothing
// said which bots did something. This watches every bot's fleet state; a turn that ends (working,
// then idle) or stops to ask (blocked) while BarkBot is hidden or unfocused is noted. Coming back
// after at least AWAY_MS shows a card listing those bots, not the open one; a press opens that bot,
// Dismiss or Escape closes the card.
export function Away({bots, open, states, previews, onOpen}: {bots: ChatBot[]; open: string; states: Record<string, BotState>; previews: Record<string, string>; onOpen: (id: string) => void}) {
  const since = useRef<number | null>(null)
  const noted = useRef<Map<string, Kind>>(new Map())
  const was = useRef<Record<string, BotState>>({})
  const [shown, setShown] = useState<[string, Kind][]>([])

  const key = Object.entries(states).map(([id, s]) => `${id}:${s}`).join(' ')
  useEffect(() => {
    if (since.current !== null)
      for (const [id, s] of Object.entries(states)) {
        const before = was.current[id]
        if (before === 'working' && s === 'idle') noted.current.set(id, 'replied')
        else if (s === 'blocked' && before !== 'blocked') noted.current.set(id, 'waiting')
      }
    was.current = {...states}
  }, [key])

  useEffect(() => {
    const leave = () => {
      if (since.current === null) since.current = Date.now()
    }
    const back = () => {
      if (document.hidden || !document.hasFocus() || since.current === null) return
      const long = Date.now() - since.current >= AWAY_MS
      since.current = null
      if (long && noted.current.size) setShown([...noted.current])
      noted.current = new Map()
    }
    const seen = () => (document.hidden ? leave() : back())
    if (document.hidden || !document.hasFocus()) leave()
    window.addEventListener('blur', leave)
    window.addEventListener('focus', back)
    document.addEventListener('visibilitychange', seen)
    return () => {
      window.removeEventListener('blur', leave)
      window.removeEventListener('focus', back)
      document.removeEventListener('visibilitychange', seen)
    }
  }, [])

  const rows = shown.filter(([id]) => id !== open && bots.some((b) => b.id === id))
  useEffect(() => {
    if (!rows.length) return
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) setShown([])
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [rows.length > 0])
  if (!rows.length) return null

  return (
    <section className="away" aria-label="While you were away">
      <div className="away-head">
        <h2>While you were away</h2>
        <button className="away-dismiss" onClick={() => setShown([])}>Dismiss</button>
      </div>
      <ul>
        {rows.map(([id, kind]) => {
          const b = bots.find((x) => x.id === id)!
          const said = kind === 'replied' ? 'replied' : 'is waiting for you'
          return (
            <li key={id}>
              <button
                className="away-bot"
                aria-label={`Open ${b.name}, ${said}`}
                onClick={() => {
                  setShown((s) => s.filter(([x]) => x !== id))
                  onOpen(id)
                }}
              >
                <Face size={24} shape={b.shape} colour={b.colour} />
                <span className="away-text">
                  <span className="away-line">
                    <strong>{b.name}</strong> {said}
                  </span>
                  {previews[id] ? <span className="away-preview">{previews[id]}</span> : null}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
