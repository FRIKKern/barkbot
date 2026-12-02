// Activity's Turns card: the five newest turns, newest first. Each reads when it was asked and how
// long the reply took ("Today 9:00 AM · replied in 1m 12s", or "no reply yet"), the first words
// asked, and, for a turn run while this page was open, what the bot did ("Read 3 files, ran 2 commands").
// None asked, no card (a gate scene passes no bubbles).
import {toolLabel, type Bubble} from '../chat/useConversation'
import {turns, type ToolUse} from '../chat/turns'
import {Section} from './parts'

export function Turns({bubbles, tools}: {bubbles: Bubble[]; tools: ToolUse[]}) {
  const list = turns(bubbles, tools, (name) => toolLabel(name, undefined))
  if (list.length === 0) return null
  return (
    <Section title="Turns">
      {list.map((t) => (
        <li key={t.key} className="turn">
          <span className="turn-when">{`${t.when} · ${t.took === null ? 'no reply yet' : `replied in ${t.took}`}`}</span>
          {t.asked && <bdi className="turn-asked">{t.asked}</bdi>}
          {t.did && <span className="turn-did">{t.did}</span>}
        </li>
      ))}
    </Section>
  )
}
