// Activity's Turns card: the five newest turns, each "<when> · replied in 1m 12s" (or "no reply
// yet"), the first words of what was asked, and, for a turn run while this page was open, what its
// tools did ("Read 3 files, ran 2 commands"). A press shows the message in the transcript (reveal.ts).
// No turn with a time, no card (a gate scene passes no bubbles).
import type {Bubble} from '../chat/useConversation'
import {turns, type ToolUse} from '../chat/turns'
import {reveal} from './reveal'
import {Section} from './parts'

export function Turns({bubbles, tools}: {bubbles: Bubble[]; tools?: ToolUse[]}) {
  const list = turns(bubbles, tools)
  if (list.length === 0) return null
  return (
    <Section title="Turns">
      {list.map((t) => (
        <li key={t.key}>
          <button className="row turn" onClick={() => reveal(t.key)}>
            <span className="row-label">
              <span className="turn-time">{`${t.when} · ${t.took}`}</span>
              {t.words && <bdi className="turn-words">{t.words}</bdi>}
              {t.tools && <span className="turn-tools">{t.tools}</span>}
            </span>
          </button>
        </li>
      ))}
    </Section>
  )
}
