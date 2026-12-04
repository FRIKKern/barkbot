// Connect apps' Bot templates (ours; the button is the oracle's, the list behind it was not captured): a short list of
// starting bots, each a name, one line of what it does and a First message. A pick puts the name and
// the First message in Create new Bot's draft and opens that dialog (ConnectApps' onTemplate); nothing
// is made until Create is pressed there. The list is a menu: the overlay host walks its rows with the
// arrows, Home, End and typeahead and holds Tab; Escape closes the list only, Connect apps open.
import {useEffect, useRef, type KeyboardEvent} from 'react'

export type BotTemplate = {name: string; what: string; first: string}

export const botTemplates: BotTemplate[] = [
  {name: 'Day planner', what: 'Turns what you have on into a plan for today', first: 'Help me plan today. Ask me what I have on first, then give me a short plan in order.'},
  {name: 'Writing helper', what: 'Makes your writing shorter and clearer', first: 'I will paste some writing. Make it shorter and clearer, and tell me what you changed.'},
  {name: 'Code reviewer', what: 'Reads a change and points out bugs', first: 'I will share a change. Point out bugs and risky spots, the most serious first.'},
  {name: 'Meeting notes', what: 'Turns rough notes into a summary and actions', first: 'I will paste rough meeting notes. Give me a short summary and a list of actions, each with who does it.'},
  {name: 'Research digest', what: 'Looks into a topic and sums it up', first: 'When I name a topic, look into it and give me a short summary with where each point came from.'},
]

export function BotTemplates({onPick, onClose}: {onPick: (t: BotTemplate) => void; onClose: () => void}) {
  const menu = useRef<HTMLDivElement>(null)
  // The list takes the focus as it opens, with no row highlighted (as the host's menus do): Down goes to the first.
  useEffect(() => menu.current?.focus(), [])
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Escape' || e.nativeEvent.isComposing) return
    // Taken here, so the host's Escape (it reads defaultPrevented) leaves Connect apps open.
    e.preventDefault()
    e.stopPropagation()
    onClose()
  }
  return (
    <div ref={menu} role="menu" tabIndex={-1} aria-label="Bot templates" className="ca-tpl-list" onKeyDown={onKeyDown}>
      {botTemplates.map((t) => (
        <button key={t.name} role="menuitem" tabIndex={-1} className="ca-tpl" onClick={() => onPick(t)}>
          <span className="ca-tpl-name">{t.name}</span>
          <span className="ca-tpl-what">{t.what}</span>
        </button>
      ))}
    </div>
  )
}
