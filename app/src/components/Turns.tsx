// Activity's Turns card (under Open work): the five newest questions, newest first, each with when it
// was asked and how long the reply took ("Today 14:02 - replied in 1m 12s", or "no reply yet"), its
// first words, and for a turn run while the page was open the tools the working line named.
// None asked, no card (a gate scene passes no bubbles).
import type {Bubble} from '../chat/useConversation'
import {turns, type ToolSeen} from '../chat/turns'
import {Section} from './parts'

export function Turns({bubbles, tools = []}: {bubbles: Bubble[]; tools?: ToolSeen[]}) {
  const list = turns(bubbles, tools, Date.now())
  if (list.length === 0) return null
  return (
    <Section title="Turns">
      {list.map((t) => (
        <li key={t.key} className="turn">
          <span className="turn-time">{`${t.when} - ${t.took}`}</span>
          <bdi className="turn-asked">{t.asked}</bdi>
          {t.tools && <span className="turn-tools">{t.tools}</span>}
        </li>
      ))}
    </Section>
  )
}
