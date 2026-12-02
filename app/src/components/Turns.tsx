// Activity's Turns card: the five newest turns, each "Today 14:02 - replied in 1m 12s" (or "no reply
// yet"), the first words of what was asked, and the tools the working line named while this page
// was open ("Read 3 files, ran 2 commands"). None asked, no card (a gate scene passes no bubbles).
import type {Bubble} from '../chat/useConversation'
import {duration, turns, type ToolCall} from '../chat/turns'
import {Section} from './parts'

export function Turns({bubbles, tools}: {bubbles: Bubble[]; tools?: ToolCall[]}) {
  const list = turns(bubbles, tools)
  if (list.length === 0) return null
  return (
    <Section title="Turns">
      {list.map((t) => (
        <li key={t.key} className="turn">
          <span className="turn-when">{`${t.asked} - ${t.took === null ? 'no reply yet' : `replied in ${duration(t.took)}`}`}</span>
          <bdi className="turn-asked">{t.words}</bdi>
          {t.tools && <span className="turn-tools">{t.tools}</span>}
        </li>
      ))}
    </Section>
  )
}
