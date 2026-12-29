import {useEffect, useRef, useState} from 'react'
import type {BotState} from '../chat/useConversation'
import type {ChatBot} from '../chat/api'
import {otherInFront} from '../chat/notify'
import {fleetTurns, type FleetLookup} from '../chat/fleet-state'
import type {Last} from '../chat/previews'
import {Face} from './parts'
import {takeEscape} from './takeEscape'
import {toBox} from './toFind'

/** How long BarkBot must be hidden or without focus before coming back shows the card. */
export const AWAY_MS = 2 * 60 * 1000

type Did = 'replied' | 'waiting'
export type Preview = Last & {session: string}
export type AwayRead = {session: string; receive: (row: Preview | null) => void}

// The card's entries, kept in this tab (sessionStorage barkbot.away), so a reload after coming back
// still shows who replied or is waiting until Dismiss or each bot is opened. Blocked storage changes
// nothing: the card then lasts for the page's life only.
const KEPT = 'barkbot.away'

function readKept(): Record<string, Did> {
  try {
    const v: unknown = JSON.parse(window.sessionStorage.getItem(KEPT) ?? '{}')
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    return Object.fromEntries(Object.entries(v).filter((e): e is [string, Did] => e[1] === 'replied' || e[1] === 'waiting'))
  } catch {
    return {}
  }
}

function keep(card: Record<string, Did>) {
  try {
    if (Object.keys(card).length) window.sessionStorage.setItem(KEPT, JSON.stringify(card))
    else window.sessionStorage.removeItem(KEPT)
  } catch {
    return
  }
}

/** Closing the card while it holds the focus hands the focus to Prompt (to Find while that is open), so it does not fall to the page. */
function handOff(box: HTMLElement | null) {
  if (box?.contains(document.activeElement)) toBox(document.querySelector<HTMLElement>('.composer .prompt'))
}

/** While you were away: coming back to BarkBot after AWAY_MS or more hidden or unfocused, a card at
 *  the top of the conversation names each other bot that finished a turn (the fleet stream's working
 *  to idle) or stopped to ask (to blocked) meanwhile, with its preview line; a press opens that bot.
 *  The rail's unread dots and the desktop notifications are cleared on return (Shell.tsx useUnread,
 *  chat/notify.ts), so this is what still says who did something. The open bot is never listed, and a
 *  bot opened any way leaves the card; a waiting line goes once that bot is no longer blocked.
 *  `sessions`: the conversations of the bots still in the rail. */
export function Away({bots, sessions, fleet, open, previews, reads, onOpen}: {bots: ChatBot[]; sessions: Record<string, string>; fleet: FleetLookup; open: string; previews: Record<string, Preview>; reads: Map<string, AwayRead>; onOpen: (id: string) => void}) {
  // When the window was left (null: here), and what each other bot did since.
  const since = useRef<number | null>(null)
  const seen = useRef<Record<string, Did>>({})
  // Each reply asks about the other tabs at its own flip. A positive answer skips
  // only that reply, even if this same bot replied twice while we were away.
  const checks = useRef(new Set<{id: string; during: Record<string, Did>}>())
  const forget = (id: string) => {
    reads.delete(id)
    for (const check of checks.current) if (check.id === id) checks.current.delete(check)
  }
  const latest = useRef(previews)
  latest.current = previews
  const was = useRef<Record<string, BotState>>({})
  const working = useRef(new Map<string, string>())
  const openRef = useRef(open)
  openRef.current = open
  const [card, setCard] = useState<Record<string, Did>>({})
  const box = useRef<HTMLElement>(null)
  const dismiss = () => {
    handOff(box.current)
    checks.current.clear()
    reads.clear()
    setCard({})
  }
  // The first run reads the kept card back; each change after is kept. Read before the effects below,
  // so their updates (the open bot leaves, a waiting bot no longer blocked goes) apply on top of it.
  const loaded = useRef(false)
  useEffect(() => {
    if (loaded.current) return keep(card)
    loaded.current = true
    const kept = readKept()
    if (Object.keys(kept).length) setCard(kept)
  }, [card])
  useEffect(() => {
    const turns = fleetTurns(working.current, sessions, fleet)
    working.current = turns.working
    const before = was.current
    for (const [id, {session}] of reads) {
      const state = fleet(session, null)
      if (sessions[id] !== session || state === null || state === 'blocked' || (state === 'working' && before[session] !== 'working')) reads.delete(id)
    }
    const states: Record<string, BotState> = {}
    was.current = states
    for (const [id, session] of Object.entries(sessions)) {
      // A complete snapshot can omit a bot before it asks. Only turns.ended can confirm a reply.
      const s = fleet(session, 'unknown')
      states[session] = s
      const b = before[session]
      if (s !== 'blocked' && seen.current[id] === 'waiting') delete seen.current[id]
      const did: Did | null = turns.ended.has(id) ? 'replied' : s === 'blocked' && b != null && b !== 'blocked' ? 'waiting' : null
      if (!did || id === openRef.current) continue
      // A flip that finds the window left before any blur was heard starts the time away there.
      if (since.current === null && (document.hidden || !document.hasFocus())) {
        reads.clear()
        since.current = Date.now()
      }
      if (since.current === null) continue
      if (did === 'waiting') {
        forget(id)
        seen.current[id] = did
        continue
      }
      const check = {id, during: seen.current}
      checks.current.add(check)
      void otherInFront(id).then((shown) => {
        if (!checks.current.delete(check) || shown || openRef.current === id) return
        if (check.during === seen.current) check.during[id] = 'replied'
        else setCard((c) => ({...c, [id]: 'replied'}))
      })
    }
    // A bot no longer blocked is no longer waiting for you: its line goes. Not yet known (no
    // conversation read, or no fleet snapshot yet, as after a reload) is not no longer blocked.
    setCard((c) => {
      const gone = Object.keys(c).filter((id) => c[id] === 'waiting' && fleet(sessions[id] ?? null) != null && states[sessions[id]] !== 'blocked')
      if (!gone.length) return c
      const left = {...c}
      for (const id of gone) delete left[id]
      return left
    })
  }, [fleet, sessions])
  // A bot opened any way (the rail, Command+number, a notification) is seen: it leaves the card for good.
  useEffect(() => {
    forget(open)
    delete seen.current[open]
    setCard((c) => {
      if (!(open in c)) return c
      const {[open]: _, ...left} = c
      return left
    })
  }, [open])
  useEffect(() => {
    const leave = () => {
      reads.clear()
      since.current ??= Date.now()
    }
    const back = () => {
      const from = since.current
      const to = Date.now()
      const did = seen.current
      since.current = null
      seen.current = {}
      if (from === null || to - from < AWAY_MS) {
        for (const check of checks.current) if (check.during === did) checks.current.delete(check)
        return
      }
      // Pending replies can join this card separately, without holding up any other bot.
      if (Object.keys(did).length) setCard((c) => ({...c, ...did}))
      // A sleeping tab can still show Working until the next snapshot. Its
      // ordinary turn-end read can prove a reply belonged to this closed interval.
      for (const [id, session] of working.current) {
        const prior = latest.current[id]
        if (id === openRef.current || was.current[session] !== 'working' || prior?.session !== session || prior.seq == null) continue
        const baseline = prior.seq
        const read: AwayRead = {session, receive: (row) => {
          if (reads.get(id) !== read) return
          reads.delete(id)
          if (!row || row.session !== session || row.yours || row.seq == null || row.seq <= baseline || !row.at || id === openRef.current) return
          const at = Date.parse(row.at)
          if (at >= from && at <= to) setCard((c) => ({...c, [id]: 'replied'}))
        }}
        reads.set(id, read)
      }
    }
    const vis = () => (document.hidden ? leave() : document.hasFocus() && back())
    window.addEventListener('blur', leave)
    window.addEventListener('focus', back)
    document.addEventListener('visibilitychange', vis)
    return () => {
      reads.clear()
      window.removeEventListener('blur', leave)
      window.removeEventListener('focus', back)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [])
  const rows = bots.filter((b) => card[b.id] && b.id !== open)
  const showing = rows.length > 0
  // The polite status speaks once when a bot joins or changes state. A preview alone stays quiet.
  // Clear the old words on removal so the same list can be announced again.
  const [said, setSaid] = useState('')
  const heard = useRef<string[]>([])
  const entries = rows.map((b) => `${b.id}:${card[b.id]}`)
  const listed = entries.join(' ')
  useEffect(() => {
    const changed = entries.some((entry) => !heard.current.includes(entry))
    const shrank = entries.length < heard.current.length
    heard.current = entries
    if (!entries.length || (shrank && !changed)) setSaid('')
    else if (changed) setSaid(`While you were away: ${rows.map((b) => `${b.name} ${card[b.id] === 'replied' ? 'replied' : 'is waiting for you'}`).join(', ')}`)
  }, [listed])
  // Escape closes the card first (taken, so the details panel stays as it is), unless a menu,
  // picker or dialog is up, or a field outside the card takes it (takeEscape.ts).
  useEffect(() => {
    if (!showing) return
    return takeEscape(() => box.current, dismiss)
  }, [showing])
  // The find bar (FindBar.tsx, Command+F) sits at the same top 60, at the conversation's right: on a
  // window up to about 1170 wide with the panel open the two meet, and the card hid the find field.
  // Then the card goes 8 under the bar; where they do not meet it stays at 60. The panel can be dragged
  // to any width, so this is measured, not a breakpoint.
  const [below, setBelow] = useState<number | null>(null)
  useEffect(() => {
    if (!showing) return
    let bar: Element | null = null
    const place = () => {
      const b = bar?.getBoundingClientRect()
      const c = box.current?.getBoundingClientRect()
      setBelow(b && c && b.left < c.right && c.left < b.right ? Math.ceil(b.bottom) + 8 : null)
    }
    // The conversation's width changes with the window and the panel; the bar comes and goes.
    const sized = new ResizeObserver(place)
    const look = () => {
      const now = document.querySelector('.find-bar')
      if (now === bar) return
      bar = now
      sized.disconnect()
      const convo = bar?.closest('.convo')
      if (convo) sized.observe(convo)
      place()
    }
    const added = new MutationObserver(look)
    added.observe(document.body, {childList: true, subtree: true})
    look()
    return () => {
      added.disconnect()
      sized.disconnect()
      setBelow(null)
    }
  }, [showing])
  return (
    <>
      <div className="sr-only away-said" role="status" aria-live="polite">
        {said}
      </div>
      {showing && (
        <section ref={box} className="away" aria-labelledby="away-title" style={below === null ? undefined : {top: below}}>
          <h2 id="away-title" className="away-title">While you were away</h2>
          <ul className="away-list">
            {rows.map((b) => (
              <li key={b.id}>
                <button
                  className="away-bot"
                  onClick={() => {
                    forget(b.id)
                    setCard(({[b.id]: _, ...c}) => c)
                    onOpen(b.id)
                  }}
                >
                  <Face size={20} shape={b.shape} colour={b.colour} main={b.main} />
                  <span className="away-name">{b.name}</span>
                  <span className="away-did">{card[b.id] === 'replied' ? 'replied' : 'is waiting for you'}</span>
                  {previews[b.id]?.line && <span className="away-line" dir="auto">{previews[b.id].line}</span>}
                </button>
              </li>
            ))}
          </ul>
          <button className="away-dismiss" onClick={dismiss}>
            Dismiss
          </button>
        </section>
      )}
    </>
  )
}
