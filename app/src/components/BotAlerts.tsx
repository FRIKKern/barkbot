// Activity's Notifications card (live page only, after Voice chat): one switch, Desktop alerts
// for this bot, on by default. Off, this bot's replies and asks raise no desktop notification
// while every other bot's still do (chat/mute.ts, kept in this browser).
// With Settings' Desktop notifications off (`notify`), or the browser blocking them, no alert can
// come: the switch reads off and cannot be pressed, and a line under it says why. Back on, or
// allowed, the switch shows this bot's own choice again (its mute is kept meanwhile).
import {Section} from './parts'
import {setMuted, useMuted} from '../chat/mute'
import {useNotifyPermission} from '../chat/notify'

export function BotAlerts({id, notify}: {id: string; notify: boolean}) {
  const [perm] = useNotifyPermission()
  const muted = useMuted().includes(id)
  const why = !notify ? 'Off for every bot in Settings' : perm === 'denied' ? "Blocked for BarkBot in this browser's site settings" : null
  const on = !why && !muted
  return (
    <Section title="Notifications">
      <li className="pick">
        <span className="pick-label">
          <span>Desktop alerts for this bot</span>
        </span>
        <button role="switch" aria-checked={on} aria-label="Desktop alerts for this bot" className="set-switch" disabled={!!why} onClick={() => setMuted(id, on)}>
          <span />
        </button>
      </li>
      {why && (
        <li>
          <p className="row-note pick-note" role="status">
            {why}
          </p>
        </li>
      )}
    </Section>
  )
}
