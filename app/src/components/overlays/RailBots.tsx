// Settings > General > Bots in the rail (live page only, after General's last group): one row per
// made bot, its face and name, with a Show in rail switch. Off, the bot's tile leaves the rail and
// ⌘ and a digit skip it (chat/hidden.ts); a link to it still opens it. The Main Bot has no row.
// The rows follow the rail's kept order (chat/railOrder.ts), as the tiles do.
// A choice this browser did not keep stays on the switch (and in the rail), and a line under its row
// says so, why, and offers Try again (chat/kept-list.ts; WCAG 3.3.1 / 3.3.3 / 4.1.3: the oracle has
// no such line).
import {Fragment, useEffect, useRef} from 'react'
import type {SceneBot} from '../Shell'
import {Face} from '../parts'
import {Group} from './SettingsParts'
import {hiddenAgain, setHidden, useHidden, useHiddenNotes} from '../../chat/hidden'
import {arrange, useRailOrder} from '../../chat/railOrder'
import {focusBack, keptWords} from '../../chat/kept-list'

/** The not-saved line's pick, and what a reload shows for the other position. */
export const railPick = (name: string, hidden: boolean) => `“${name}” ${hidden ? 'hidden from' : 'shown in'} the rail`
export const railBack = (hidden: boolean) => (hidden ? 'it hidden' : 'it in the rail')

export function RailBots({bots}: {bots: SceneBot[]}) {
  const hidden = useHidden()
  const notes = useHiddenNotes()
  const made = arrange(bots.filter((b) => !b.main), useRailOrder())
  const flips = useRef(new Map<string, HTMLButtonElement | null>())
  const live = useRef(false)
  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
    }
  }, [])
  if (!made.length) return null
  const again = (id: string, pressed: HTMLElement) => {
    void hiddenAgain(id).then((kept) => {
      if (kept && live.current) focusBack(document, pressed, flips.current.get(id) ?? null)
    })
  }
  return (
    <Group title="Bots in the rail">
      {made.map((b) => {
        const on = !hidden.includes(b.id)
        const note = notes.find((n) => n.item === b.id)
        return (
          <Fragment key={b.id}>
            <div className="set-row">
              <div className="set-label">
                <Face size={20} shape={b.shape} colour={b.colour} />
                <span>{b.name}</span>
              </div>
              <div>
                <button ref={(el) => void flips.current.set(b.id, el)} role="switch" aria-checked={on} aria-label={`Show ${b.name} in rail`} className="set-switch" onClick={() => void setHidden(b.id, on)}>
                  <span />
                </button>
              </div>
            </div>
            {note && (
              <p className="set-note kept-note" role="alert">
                {keptWords(note, railPick(b.name, note.inList), railBack)}
                <button className="chat-retry kept-again" aria-disabled={note.trying || undefined} onClick={(e) => !note.trying && again(b.id, e.currentTarget)}>
                  Try again
                </button>
              </p>
            )}
          </Fragment>
        )
      })}
    </Group>
  )
}
