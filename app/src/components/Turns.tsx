// Activity's Turns card: the five newest turns, each "<when> · replied in 1m 12s" (or "no reply
// yet", or "Working" on the newest while the bot's turn runs, "Waiting for you" while it asks you something), the first words of what was asked, and, for a turn run while this page was open, what its
// tools did ("Read 3 files, ran 2 commands"). A press shows the message in the transcript (reveal.ts).
// Past five, the rest fold behind a last row: "Show N more turns", and "Show less" once open.
// No turn with a time, no card (a gate scene passes no bubbles).
import {useLayoutEffect, useRef, useState} from 'react'
import type {Bubble} from '../chat/useConversation'
import {turns, type AtWork, type ToolUse} from '../chat/turns'
import {reveal} from './reveal'
import {Section} from './parts'

const FOLDED = 5

export function Turns({bubbles, tools, working}: {bubbles: Bubble[]; tools?: ToolUse[]; working?: AtWork}) {
  const [all, setAll] = useState(false)
  // The older rows appear before Show less. Tab from there would skip all of them.
  const firstOlder = useRef<HTMLButtonElement>(null)
  const byKey = useRef(false)
  useLayoutEffect(() => {
    if (all && byKey.current) firstOlder.current?.focus()
  }, [all])
  const {shown, total} = turns(bubbles, tools, undefined, working, all ? Infinity : FOLDED)
  if (total === 0) return null
  return (
    <Section title="Turns">
      {shown.map((t, i) => (
        <li key={t.key}>
          <button ref={i === FOLDED ? firstOlder : undefined} className="row turn" onClick={() => reveal(t.key)}>
            <span className="row-label">
              <span className="turn-time">{`${t.when} · ${t.took}`}</span>
              {t.words && <bdi className="turn-words">{t.words}</bdi>}
              {t.tools && <span className="turn-tools">{t.tools}</span>}
            </span>
          </button>
        </li>
      ))}
      {total > FOLDED && (
        <li>
          <button className="row turns-more" aria-expanded={all} onClick={(e) => {
            byKey.current = e.detail === 0
            setAll(!all)
          }}>
            <span className="row-label">
              <span>{all ? 'Show less' : `Show ${total - FOLDED} more ${total - FOLDED === 1 ? 'turn' : 'turns'}`}</span>
            </span>
          </button>
        </li>
      )}
    </Section>
  )
}
