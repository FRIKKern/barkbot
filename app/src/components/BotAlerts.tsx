// Activity's Notifications card (live page only, after Voice chat): one switch, Desktop alerts
// for this bot, on by default. Off, this bot's replies and asks raise no desktop notification
// while every other bot's still do (chat/mute.ts, kept in this browser). Settings' Desktop
// notifications is the master switch: with it off (`notify`) no alert can come, so the switch reads
// off, cannot be pressed, and a line under it says so; it reads this bot's own choice again once
// Settings turns alerts back on. With the browser blocking alerts the line names that instead and
// the switch still keeps this bot's choice for when the browser allows them. Not asked yet, or its question closed without an
// answer, no alert comes either: while the switch is on the line says that, in the words of Settings' own row (Settings.tsx NotifyRow).
// In a browser that cannot show any, the switch reads off and cannot be pressed, and the line says that, whatever Settings' switch is.
// A choice this browser did not keep (here or from the rail tile's menu) stays on the switch, and a
// line under it says so, why, and offers Try again (chat/kept-list.ts; WCAG 3.3.1 / 3.3.3 / 4.1.3:
// the oracle has no such line).
import {useEffect, useRef} from 'react'
import {Section} from './parts'
import {muteAgain, setMuted, useMuted, useMuteNotes} from '../chat/mute'
import {useNotifyPermission} from '../chat/notify'
import {focusBack, keptWords} from '../chat/kept-list'

export const ALERTS_OFF = 'Off for every bot in Settings'
export const ALERTS_BLOCKED = "Blocked for BarkBot in this browser's site settings"
export const ALERTS_NONE = 'This browser cannot show notifications from BarkBot'
export const ALERTS_NOT_YET = 'Not allowed by the browser yet'

/** What still prevents alerts, on the card and after Turn on in the tile menu. */
export function alertReason(perm: NotificationPermission | 'none' | null, notify: boolean, on: boolean) {
  if (perm === 'none') return ALERTS_NONE
  if (!notify) return ALERTS_OFF
  if (perm === 'denied') return ALERTS_BLOCKED
  return perm === 'default' && on ? ALERTS_NOT_YET : null
}

/** The not-saved line's pick, and what a reload shows for the other position. */
export const alertsPick = (muted: boolean) => `Desktop alerts ${muted ? 'off' : 'on'} for this bot`
export const alertsBack = (muted: boolean) => (muted ? 'them off' : 'them on')

export function BotAlerts({id, notify}: {id: string; notify: boolean}) {
  const [perm] = useNotifyPermission()
  const muted = useMuted()
  const note = useMuteNotes().find((n) => n.item === id) ?? null
  const none = perm === 'none'
  const on = notify && !none && !muted.includes(id)
  const why = alertReason(perm, notify, on)
  const flip = useRef<HTMLButtonElement>(null)
  const live = useRef(false)
  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
    }
  }, [])
  const again = (pressed: HTMLElement) => {
    void muteAgain(id).then((kept) => {
      if (kept && live.current) focusBack(document, pressed, flip.current)
    })
  }
  return (
    <Section title="Notifications">
      <li className="pick">
        <span className="pick-label">
          <span>Desktop alerts for this bot</span>
        </span>
        <button ref={flip} role="switch" aria-checked={on} aria-label="Desktop alerts for this bot" className="set-switch" disabled={!notify || none} onClick={() => void setMuted(id, on)}>
          <span />
        </button>
      </li>
      {why && (
        <li>
          <p className="row-note pick-note" role="status" aria-live="polite">
            {why}
          </p>
        </li>
      )}
      {note && (
        <li>
          <p className="row-note pick-note kept-note" role="alert">
            {keptWords(note, alertsPick(note.inList), alertsBack)}
            <button className="chat-retry kept-again" aria-disabled={note.trying || undefined} onClick={(e) => !note.trying && again(e.currentTarget)}>
              Try again
            </button>
          </p>
        </li>
      )}
    </Section>
  )
}
