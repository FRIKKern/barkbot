// Activity's Notifications card (the live page only): one switch, 'Desktop alerts for this bot',
// on by default; off, this bot's replies and asks raise no desktop notification (chat/mute.ts).
// Read after mount, as storage is not there in a server render; keyed by bot where it is mounted.
import {useEffect, useState} from 'react'
import {isMuted, setMuted} from '../chat/mute'
import {Section, fit} from './parts'

const LABEL = 'Desktop alerts for this bot'

export function Alerts({bot}: {bot: string}) {
  const [on, setOn] = useState(true)
  useEffect(() => setOn(!isMuted(bot)), [bot])
  return (
    <Section title="Notifications">
      <li className="pick">
        <span className="pick-label">
          <span style={fit(LABEL)}>{LABEL}</span>
        </span>
        <button role="switch" aria-checked={on} aria-label={LABEL} className="set-switch" onClick={() => {
          setMuted(bot, on)
          setOn(!on)
        }}>
          <span />
        </button>
      </li>
    </Section>
  )
}
