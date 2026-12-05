// Activity's Turns card: the five newest turns, each "<when> · replied in 1m 12s" (or "no reply
// yet", or "Working" on the newest while the bot's turn runs), the first words of what was asked, and, for a turn run while this page was open, what its
// tools did ("Read 3 files, ran 2 commands"). A press shows the message in the transcript (reveal.ts).
// Past five, the rest fold behind a last row: "Show N more turns", and "Show less" once open.
// No turn with a time, no card (a gate scene passes no bubbles).
import {useState} from 'react'
import type {Bubble} from '../chat/useConversation'
import {turns, whenOf, type ToolUse} from '../chat/turns'
import {reveal} from './reveal'
import {Section} from './parts'

export function Turns({bubbles, tools, working}: {bubbles: Bubble[]; tools?: ToolUse[]; working?: boolean}) {
  const [all, setAll] = useState(false)
  const list = turns(bubbles, tools, working)
  if (list.length === 0) return null
  const shown = all ? list : list.slice(0, 5)
  return (
    <Section title="Turns">
      {shown.map((t) => (
        <li key={t.key}>
          <button className="row turn" onClick={() => reveal(t.key)}>
            <span className="row-label">
              <span className="turn-time">{`${whenOf(t.at)} · ${t.took}`}</span>
              {t.words && <bdi className="turn-words">{t.words}</bdi>}
              {t.tools && <span className="turn-tools">{t.tools}</span>}
            </span>
          </button>
        </li>
      ))}
      {list.length > 5 && (
        <li>
          <button className="row turns-more" aria-expanded={all} onClick={() => setAll(!all)}>
            <span className="row-label">
              <span>{all ? 'Show less' : `Show ${list.length - 5} more turns`}</span>
            </span>
          </button>
        </li>
      )}
    </Section>
  )
}
