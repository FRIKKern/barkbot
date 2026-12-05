import {useEffect, useRef, useState} from 'react'
import type {BotState} from '../chat/useConversation'
import type {ChatBot} from '../chat/api'
import {Face} from './parts'

/** How long BarkBot must be hidden or without focus before coming back shows the card. */
export const AWAY_MS = 2 * 60 * 1000

type Did = 'replied' | 'waiting'

/** Closing the card while it holds the focus hands the focus to Prompt, so it does not fall to the page. */
function handOff(box: HTMLElement | null) {
  if (box?.contains(document.activeElement)) document.querySelector<HTMLElement>('.composer .prompt')?.focus()
}

/** While you were away: coming back to BarkBot after AWAY_MS or more hidden or unfocused, a card at
 *  the top of the conversation names each other bot that finished a turn (the fleet stream's working
 *  to idle) or stopped to ask (to blocked) meanwhile, with its preview line; a press opens that bot.
 *  The rail's unread dots and the desktop notifications are cleared on return (Shell.tsx useUnread,
 *  chat/notify.ts), so this is what still says who did something. The open bot is never listed, and a
 *  bot opened any way leaves the card; a waiting line goes once that bot is no longer blocked.
 *  `states`: each bot with a conversation, by id, as the fleet stream says now. */
export function Away({bots, states, open, previews, onOpen}: {bots: ChatBot[]; states: Record<string, BotState>; open: string; previews: Record<string, string>; onOpen: (id: string) => void}) {
  // When the window was left (null: here), and what each other bot did since.
  const since = useRef<number | null>(null)
  const seen = useRef<Record<string, Did>>({})
  const was = useRef<Record<string, BotState>>({})
  const openRef = useRef(open)
  openRef.current = open
  const [card, setCard] = useState<Record<string, Did>>({})
  const box = useRef<HTMLElement>(null)
  const key = Object.entries(states).map(([id, s]) => `${id}=${s}`).join(' ')
  useEffect(() => {
    const before = was.current
    was.current = states
    for (const [id, s] of Object.entries(states)) {
      const b = before[id]
      if (s !== 'blocked' && seen.current[id] === 'waiting') delete seen.current[id]
      const did: Did | null = b === 'working' && s === 'idle' ? 'replied' : s === 'blocked' && b != null && b !== 'blocked' ? 'waiting' : null
      if (!did || id === openRef.current) continue
      // A flip that finds the window left before any blur was heard starts the time away there.
      if (since.current === null && (document.hidden || !document.hasFocus())) since.current = Date.now()
      if (since.current !== null) seen.current[id] = did
    }
    // A bot no longer blocked is no longer waiting for you: its line goes.
    setCard((c) => {
      const gone = Object.keys(c).filter((id) => c[id] === 'waiting' && states[id] !== 'blocked')
      if (!gone.length) return c
      const left = {...c}
      for (const id of gone) delete left[id]
      return left
    })
  }, [key])
  // A bot opened any way (the rail, Command+number, a notification) is seen: it leaves the card for good.
  useEffect(() => {
    delete seen.current[open]
    setCard((c) => {
      if (!(open in c)) return c
      const {[open]: _, ...left} = c
      return left
    })
  }, [open])
  useEffect(() => {
    const leave = () => void (since.current ??= Date.now())
    const back = () => {
      const from = since.current
      const did = seen.current
      since.current = null
      seen.current = {}
      if (from === null || Date.now() - from < AWAY_MS || !Object.keys(did).length) return
      setCard((c) => ({...c, ...did}))
    }
    const vis = () => (document.hidden ? leave() : document.hasFocus() && back())
    window.addEventListener('blur', leave)
    window.addEventListener('focus', back)
    document.addEventListener('visibilitychange', vis)
    return () => {
      window.removeEventListener('blur', leave)
      window.removeEventListener('focus', back)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [])
  const rows = bots.filter((b) => card[b.id] && b.id !== open)
  const showing = rows.length > 0
  // Escape closes the card first (taken, so the details panel stays as it is), unless a menu,
  // picker or dialog is up: that Escape is theirs.
  useEffect(() => {
    if (!showing) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return
      if (document.querySelector('[role=dialog]:not(.preview), [role=menu], [role=listbox]')) return
      e.preventDefault()
      handOff(box.current)
      setCard({})
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [showing])
  if (!showing) return null
  return (
    <section ref={box} className="away" aria-labelledby="away-title">
      <h2 id="away-title" className="away-title">While you were away</h2>
      <ul className="away-list">
        {rows.map((b) => (
          <li key={b.id}>
            <button
              className="away-bot"
              onClick={() => {
                setCard(({[b.id]: _, ...c}) => c)
                onOpen(b.id)
              }}
            >
              <Face size={20} shape={b.shape} colour={b.colour} />
              <span className="away-name">{b.name}</span>
              <span className="away-did">{card[b.id] === 'replied' ? 'replied' : 'is waiting for you'}</span>
              {previews[b.id] && <span className="away-line" dir="auto">{previews[b.id]}</span>}
            </button>
          </li>
        ))}
      </ul>
      <button
        className="away-dismiss"
        onClick={() => {
          handOff(box.current)
          setCard({})
        }}
      >
        Dismiss
      </button>
    </section>
  )
}
