// Activity's Notifications card (live page only, after Voice chat): one switch, Desktop alerts
// for this bot, on by default. Off, this bot's replies and asks raise no desktop notification
// while every other bot's still do (chat/mute.ts, kept in this browser).
import {Section} from './parts'
import {setMuted, useMuted} from '../chat/mute'

export function BotAlerts({id}: {id: string}) {
  const on = !useMuted().includes(id)
  return (
    <Section title="Notifications">
      <li className="pick">
        <span className="pick-label">
          <span>Desktop alerts for this bot</span>
        </span>
        <button role="switch" aria-checked={on} aria-label="Desktop alerts for this bot" className="set-switch" onClick={() => setMuted(id, on)}>
          <span />
        </button>
      </li>
    </Section>
  )
}
