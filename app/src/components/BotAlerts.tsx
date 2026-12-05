// Activity's Notifications card (live page only, after Voice chat): one switch, Desktop alerts
// for this bot, on by default. Off, this bot's replies and asks raise no desktop notification
// while every other bot's still do (chat/mute.ts, kept in this browser). Settings' Desktop
// notifications is the master switch: with it off (`notify`) no alert can come, so the switch reads
// off, cannot be pressed, and a line under it says so; it reads this bot's own choice again once
// Settings turns alerts back on. With the browser blocking alerts the line names that instead and
// the switch still keeps this bot's choice for when the browser allows them.
import {Section} from './parts'
import {setMuted, useMuted} from '../chat/mute'
import {useNotifyPermission} from '../chat/notify'

export const ALERTS_OFF = 'Off for every bot in Settings'
export const ALERTS_BLOCKED = "Blocked for BarkBot in this browser's site settings"

export function BotAlerts({id, notify}: {id: string; notify: boolean}) {
  const [perm] = useNotifyPermission()
  const muted = useMuted()
  const why = !notify ? ALERTS_OFF : perm === 'denied' ? ALERTS_BLOCKED : null
  const on = notify && !muted.includes(id)
  return (
    <Section title="Notifications">
      <li className="pick">
        <span className="pick-label">
          <span>Desktop alerts for this bot</span>
        </span>
        <button role="switch" aria-checked={on} aria-label="Desktop alerts for this bot" className="set-switch" disabled={!notify} onClick={() => setMuted(id, on)}>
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
    </Section>
  )
}
