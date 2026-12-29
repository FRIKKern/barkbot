// The bot's own page, which the gear at the panel's top left opens over the conversation and the panel
// (Grok 1.11.1, seen 22 December 2026 in one picture at 1042 x 760; places in styles/bot-page.css). The rail
// stays. Shell keeps the conversation and the panel drawn underneath, inert, so its scroll, its draft and
// the panel are untouched when X or Escape closes this.
//
// Not recorded on 1.11.1, so ours: it opens and closes at once; the Knowledge tab says plainly that there is
// nothing behind it yet. The one-line description is BotLine.tsx. Said otherwise: BarkBot has no connectors, so the card says that. Share
// shares the conversation, as ours always has, and its name, hint and answer say so: what 1.11.1's Share does
// here was not recorded. The band has a drawing of our own, in the bot's colour (0005).
import {useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject} from 'react'
import type {SceneBot} from './Shell'
import {Icon} from './Composer'
import {BotLine} from './BotLine'
import {Face} from './parts'
import {Tooltip, useHover} from './tips'
import {colourFill, heldDown, shapes} from './overlays/data'
import {BotPageBand} from './BotPageBand'
import {pictureOf} from './bandHills'
import {MARK} from './mark'

const TABS = ['General', 'Knowledge'] as const

// The panel's key, ⌘\ (Ctrl+\ off a Mac): Shell.tsx acts on it, and the page holds it back. On a Norwegian, Swedish, Danish or
// German Mac keyboard a \ is Option+Shift+7, so ⌘ with those two is the key too: by the 7's place, as with ⌘ held a browser may
// give the 7 or another character of that key, or where the character is a \, but for a key that types it by itself (a US
// keyboard's Backslash). Not with Ctrl: Ctrl and Alt are AltGr on Windows, which types the \.
// Only a press the browser hands to the page: Safari keeps ⌘⌥⇧7 for its tab overview on a Norwegian keyboard. The button with the
// bot's name over the conversation (View conversation details, Shell.tsx) shows and hides the panel with no key.
export const panelKey = (e: globalThis.KeyboardEvent) =>
  e.altKey || e.shiftKey
    ? e.altKey && e.shiftKey && e.metaKey && !e.ctrlKey && (e.code === 'Digit7' || (e.key === '\\' && e.code !== 'Backslash'))
    : e.key === '\\' && (e.metaKey || e.ctrlKey)

// `bots`: on a phone, the button that opens the list of bots (Shell.tsx), which the page keeps in reach.
// `said`: what Share last said. The conversation's own live region is inert under the page, so it is said here.
export function BotPage({bot, name, bots, onLine, lineNote, said, shareRef, onShare, onClose}: {bot: SceneBot; name: string; onLine?: (line: string) => void; lineNote?: ReactNode; bots?: ReactNode; said?: string; shareRef: RefObject<HTMLButtonElement | null>; onShare: (button: HTMLElement) => void; onClose: () => void}) {
  const page = useRef<HTMLElement>(null)
  const tabs = useRef<HTMLDivElement>(null)
  const ids = useId()
  const [tab, setTab] = useState<(typeof TABS)[number]>('General')
  const hint = useHover({focus: true})
  // The focus comes to the page itself, so a screen reader names it and Tab goes to its first control.
  useEffect(() => page.current?.focus({preventScroll: true}), [])
  // Keys that act on what is under the page wait until it is closed: ⌘D (dictation into Prompt), ⌘\ (the
  // panel) and ⌘⇧. (Quote). Taken first, before the listeners that would act on them out of sight.
  useEffect(() => {
    const hold = (e: globalThis.KeyboardEvent) => {
      const others = (e.metaKey || e.ctrlKey) && !e.altKey && (e.shiftKey ? e.code === 'Period' : e.key.toLowerCase() === 'd')
      if (!others && !panelKey(e)) return
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    window.addEventListener('keydown', hold, true)
    return () => window.removeEventListener('keydown', hold, true)
  }, [])
  // The tab list's keys, as the panel's: Left and Right move to the other tab and show it, Home and End to the ends.
  const tabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const other = tab === 'General' ? 1 : 0
    const to = ({ArrowRight: other, ArrowLeft: other, Home: 0, End: 1} as Record<string, number | undefined>)[e.key]
    if (to === undefined) return
    e.preventDefault()
    setTab(TABS[to])
    tabs.current?.querySelectorAll<HTMLButtonElement>('[role=tab]')[to]?.focus()
  }
  const colour = colourFill(bot.colour)
  // Where the Labrador stands in its own colour, the drawing is in that colour too; a bot with another picture and none stays grey.
  const dog = bot.main && !colour && !(bot.shape && shapes[bot.shape])
  // The two whose own colour went olive-brown at night have tones of their own. The dog's colour is Amber (saved as Yellow; data.ts).
  const tone = dog || bot.colour === 'Yellow' ? 'amber' : bot.colour === 'Lemon' ? 'yellow' : undefined
  // `main` too, for the Main Bot's own picture where the face knows it (parts.tsx).
  const looks = {shape: bot.shape, colour: bot.colour, main: bot.main}
  return (
    <section ref={page} className="bot-page" aria-label={`${name || 'Bot'} settings`} tabIndex={-1} style={colour ? ({'--bot': colour, '--bot-held': heldDown(colour)} as CSSProperties) : undefined}>
      <div className="bot-page-scroll">
        {bots}
        <div className="bot-page-acts">
          <button ref={shareRef} className="bot-page-share" aria-label="Share conversation" onClick={(e) => onShare(e.currentTarget)} {...hint.on}>
            Share
          </button>
          <Tooltip box={said ? null : hint.box} side="bottom">
            Share conversation
          </Tooltip>
          <button className="bot-page-close" aria-label="Close" onClick={onClose}>
            <Icon d="M2.7 2.7l10.6 10.6M13.3 2.7L2.7 13.3" />
          </button>
          <span className="sr-only" role="status" aria-live="polite">
            {said}
          </span>
        </div>
        <BotPageBand picture={pictureOf(bot.id, bot.main)} tone={tone} />
        <div className="bot-page-body">
          <div className="bot-page-face" aria-hidden="true" style={{'--dog': colour ?? MARK.colour} as CSSProperties}>
            {/* The plain square leans, so it is drawn smaller than the box it fills; a picture fills it. */}
            <Face size={bot.shape || bot.main ? 64 : 61} {...looks} />
          </div>
          <h1 className="bot-page-name" title={name}>
            {name}
          </h1>
          <BotLine line={bot.description ?? ''} onLine={onLine} note={lineNote} />
          <p className="bot-page-private">
            <Icon d="M3.25 7.25h9.5v5.5h-9.5zM5.5 7.25v-1a2.5 2.5 0 0 1 5 0v1" />
            Private to you
          </p>
          <div ref={tabs} role="tablist" aria-label="Bot settings" className="tabs bot-page-tabs" onKeyDown={tabKey}>
            {TABS.map((t) => (
              <button key={t} role="tab" id={`${ids}-${t}`} aria-selected={t === tab} tabIndex={t === tab ? 0 : -1} className="tab" onClick={() => setTab(t)}>
                {t}
              </button>
            ))}
          </div>
          <div role="tabpanel" aria-labelledby={`${ids}-${tab}`} className="bot-page-panel">
            {tab === 'General' ? (
              <>
                <div className="bot-page-head">
                  <h2>Bot's connectors</h2>
                  {/* data-picker names the overlay a press opens (overlays/index.tsx), as the panel's rows do. */}
                  <button className="bot-page-apps" data-picker="connect-apps">
                    Connect apps
                  </button>
                </div>
                <p className="card bot-page-card">
                  <span className="bot-page-plug">
                    <Icon d="M6.25 3v2.75M9.75 3v2.75M4.75 5.75h6.5v1.5a3.25 3.25 0 0 1-6.5 0zM8 10.5V13" />
                  </span>
                  <span className="bot-page-says">Connectors are not in BarkBot yet</span>
                </p>
              </>
            ) : (
              <div className="bot-page-empty">
                <p>No knowledge here</p>
                <p>Giving a Bot things to know is not in BarkBot yet</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
