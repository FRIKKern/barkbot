// The details panel (aside "Conversation details", 720..1040): the bot, its tabs, and the
// Activity cards: Suggested, Computer, Voice chat, and Open work (the pull requests the bot linked). Library lists the conversation's pictures and
// files (newest first, by name) or its empty state, and has a Search button in its header (1.3.0).
// Grok 1.2.3 (decision 0010): Suggested holds Create a routine only (Add to Slack is gone), and
// Voice chat has two rows: Voice, a button reading "<voice> <speed>" that opens the Voice dialog
// with its Speed slider, and Language.
import {useContext, useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent} from 'react'
import type {Scene} from './Shell'
import type {Bubble} from '../chat/useConversation'
import {opened} from './Transcript'
import {numberSame} from './fileNumbers'
import {openWork} from '../chat/openWork'
import {OpenViewer} from './Viewer'
import {Icon} from './Composer'
import {Face, Pick, Row, Section, VoicePick, blankName, fit} from './parts'
import {Tooltip, useHover} from './tips'

// Always mounted: closing runs its width 320 -> 0 (styles/details.css), and a closed panel is
// inert. The tab starts on the scene's and follows clicks.
// `bubbles`, `picture`: the open conversation and how its pictures load (the live page's; a gate
// scene passes none, so its Library keeps the captured empty state).
// `suggestedHidden`, `onHide`: whether the account hid the Suggested card, and how Hide saves that
// (the live page's kept pref; a gate scene passes neither, so every captured state keeps the card).
export function Details({scene, name, between, onRename, onClose, bubbles = [], picture, suggestedHidden, onHide, width}: {scene: Scene; width?: PanelWidth; name?: string; between?: boolean; onRename?: (name: string) => void; onClose?: () => void; bubbles?: Bubble[]; picture?: (id: string) => string | null; suggestedHidden?: boolean; onHide?: () => void}) {
  const active = scene.active ?? ''
  const openBot = scene.bots.find((b) => b.id === active)
  const view = useContext(OpenViewer)
  const [tab, setTab] = useState(scene.tab ?? 'activity')
  const library = tab === 'library'
  const avatar = useHover()
  // Library's search (Grok 1.3.0, measured 2026-11-29: task-5ead377f77510a2d). A press on Search puts
  // a field in its place with the focus in it, and a Close search button; what is typed filters the
  // Library live, and with no match it says so. Close search or Escape closes it and gives the focus
  // back to Search; the panel stays open. Leaving the Library tab closes it and drops the query; a
  // press on Library while on it changes nothing.
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  // Open work shows its five newest links; a last row opens the rest in place. Kept per bot, so
  // another bot's card starts folded.
  const [allWork, setAllWork] = useState<Record<string, boolean>>({})
  const searchButton = useRef<HTMLButtonElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const back = useRef(false)
  useEffect(() => {
    if (searching) field.current?.focus()
    else if (back.current) searchButton.current?.focus()
    back.current = false
  }, [searching])
  const closeSearch = () => {
    back.current = true
    setSearching(false)
    setQuery('')
  }
  const pick = (t: 'activity' | 'library') => {
    if (t === tab) return
    setTab(t)
    setSearching(false)
    setQuery('')
  }
  // The tab list's keys, as a tab list's are: Left and Right move to the other tab and show it,
  // Home and End to the first and last; only the selected tab is a Tab stop.
  const ids = useId()
  const tabs = useRef<HTMLDivElement>(null)
  const tabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const order = ['activity', 'library'] as const
    const at = order.indexOf(library ? 'library' : 'activity')
    const to = {ArrowRight: (at + 1) % 2, ArrowLeft: (at + 1) % 2, Home: 0, End: 1}[e.key]
    if (to === undefined) return
    e.preventDefault()
    pick(order[to])
    tabs.current?.querySelectorAll<HTMLButtonElement>('[role=tab]')[to]?.focus()
  }
  // Library's arrows: Down in the search field moves to the first match; Up and Down walk the items
  // (a disabled one is skipped), and Up from the first goes back to the field, its words kept.
  const list = useRef<HTMLUListElement>(null)
  const items = () => [...(list.current?.querySelectorAll<HTMLButtonElement>('.library-item:not(:disabled)') ?? [])]
  const listKey = (e: KeyboardEvent<HTMLUListElement>) => {
    if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    const all = items()
    const at = all.indexOf(e.target as HTMLButtonElement)
    if (at < 0) return
    e.preventDefault()
    if (e.key === 'ArrowUp' && at === 0) field.current?.focus()
    else all[Math.max(0, Math.min(all.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus()
  }
  return (
    <aside className="details" aria-label="Conversation details" inert={!scene.panelOpen}>
      {width && <PanelEdge width={width} />}
      <header className="details-head">
        {/* Grok 1.3.0 (decision 0011, oracle-library): Library's header gains a Search button at its
            left, drawn as Close is. Pressed, the field takes its place (760,13 194x34 in a 320 panel)
            and Close search sits at its right end (954,18 24x24). The field's look is not captured. */}
        {library && !searching && (
          <button ref={searchButton} className="close lib-search" aria-label="Search" onClick={() => setSearching(true)}>
            <Icon d="M7 2.5a4.5 4.5 0 1 1 0 9a4.5 4.5 0 1 1 0-9M10.5 10.5l3 3" />
          </button>
        )}
        {library && searching && (
          <>
            <input
              ref={field}
              className="lib-search-field"
              aria-label="Search"
              placeholder="Search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown' && !e.nativeEvent.isComposing && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
                  const first = items()[0]
                  if (first) {
                    e.preventDefault()
                    first.focus()
                  }
                  return
                }
                if (e.key !== 'Escape' || e.nativeEvent.isComposing) return // an input method's Escape drops its word only
                e.preventDefault()
                e.stopPropagation()
                closeSearch()
              }}
            />
            <button className="lib-search-close" aria-label="Close search" onClick={closeSearch}>
              <Icon d="M5 5l6 6M11 5l-6 6" />
            </button>
          </>
        )}
        <button className="close" aria-label="Close" onClick={onClose}>
          <Icon d="M4 4l8 8M12 4l-8 8" />
        </button>
      </header>
      <div className={library ? 'details-body lib' : 'details-body'}>
        <div className="who">
          <button className="who-face" aria-label="Edit Bot avatar" data-editing={scene.overlay === 'edit-avatar' || undefined} {...avatar.on}>
            <Face size={52} shape={openBot?.shape} colour={openBot?.colour} />
            {/* The pencil's 14 pt box sits at the face's centre in every capture; it draws on
                hover and while the avatar editor is open (oracle-edit-avatar). */}
            <i className="who-pencil" aria-hidden="true">
              <Icon d="M10.5 2.5l3 3-7.5 7.5H3v-3z" />
            </i>
          </button>
          <Tooltip box={avatar.box} side="bottom">
            Edit avatar
          </Tooltip>
          <BotName key={active} name={name ?? ''} readOnly={between} onRename={onRename} />
        </div>
        <div className="tabs-row">
          <div ref={tabs} role="tablist" aria-label="Conversation details" className="tabs" onKeyDown={tabKey}>
            <button role="tab" id={`${ids}-activity`} aria-selected={!library} tabIndex={library ? -1 : 0} className="tab" onClick={() => pick('activity')}>
              Activity
            </button>
            <button role="tab" id={`${ids}-library`} aria-selected={library} tabIndex={library ? 0 : -1} className="tab" onClick={() => pick('library')}>
              Library
            </button>
          </div>
          <span className="tabs-fade" />
        </div>
        {library ? (
          <div role="tabpanel" aria-labelledby={`${ids}-library`} className="tabpanel library">
            {(() => {
              const shown = libraryItems(bubbles).filter((it) => it.name.toLowerCase().includes(query.trim().toLowerCase()))
              if (shown.length === 0)
                return (
                  <div className="library-empty">
                    <div>
                      {/* No item, or none the query fits (Grok: No matches for "<query>" in curly
                          quotes; its look is not captured, so it takes the empty line's). */}
                      <p>{query ? `No matches for \u201c${query}\u201d` : 'Pages, files, and apps this Bot makes show up here'}</p>
                    </div>
                  </div>
                )
              return (
                <ul ref={list} className="library-items" onKeyDown={listKey}>
                  {shown.map((it) => {
                    // A picture opens in the viewer at its place in its message; a file as its card opens it.
                    const src = it.picture && picture?.(it.id ?? '')
                    const href = !it.picture && it.id && picture ? opened(picture(it.id), it.sent) : null
                    const press = it.picture
                      ? src && view && picture ? (e: MouseEvent<HTMLButtonElement>) => view({ids: it.bubble.images!, names: it.bubble.imageNames ?? [], kinds: it.bubble.imageKinds, at: it.at, picture, from: e.currentTarget}) : undefined
                      : href ? () => window.open(href, '_blank', 'noopener,noreferrer') : undefined
                    return (
                      <li key={it.key}>
                        <button className="library-item" aria-label={`Open ${it.name}`} disabled={!press} onClick={press}>
                          <span className="library-thumb" aria-hidden="true">
                            {src ? <img src={src} alt="" loading="lazy" /> : <Icon d="M4 2.5h5l3 3v8H4zM9 2.5v3h3" />}
                          </span>
                          <bdi className="library-name">{it.name}</bdi>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )
            })()}
            <div className="library-end" />
          </div>
        ) : (
          <div role="tabpanel" aria-labelledby={`${ids}-activity`} className="tabpanel">
            {!suggestedHidden && (
              <Section title="Suggested" action={<button className="section-hide" onClick={onHide}>Hide</button>}>
                <Row icon={<Icon d="M8 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM8 5v3l2 1.25" />} label="Create a routine" />
              </Section>
            )}
            {scene.computer !== undefined && (
              <Section title="Computer">
                <li>
                  {/* A press opens Settings on its Computer page (data-picker names the overlay, as the Voice row does). */}
                  <button className="computer" data-picker="settings-computer">
                    <span className="computer-text">
                      <span className="computer-name">
                        <bdi style={fit("Bot's computer")}>Bot's computer</bdi>
                      </span>
                      <span className="computer-state">
                        <bdi>{scene.computer}</bdi>
                      </span>
                    </span>
                    {/* While the computer is Unreachable Grok 1.3.0 keeps the tile but draws no
                        screen in it, only a 16 glyph at its centre (oracle-edit-avatar: i 971.5,384.5);
                        Asleep shows the screen (task-eb971645686aa637). The glyph is our own. */}
                    <span className="thumb">
                      {scene.computer === 'Unreachable' ? <Icon d="M3 3l10 10M5.5 5.5A4 4 0 0 0 8 12.5M10.5 10.5A4 4 0 0 0 8 3.5" /> : <Face size={20} />}
                    </span>
                  </button>
                </li>
              </Section>
            )}
            {scene.voice && (
              <Section title="Voice chat">
                <VoicePick voice={scene.voice.voice} speed={scene.voice.speed} open={scene.overlay === 'voice-picker'} />
                <Pick label="Language" value={scene.voice.language} open={scene.overlay === 'language-picker'} />
              </Section>
            )}
            {(() => {
              // The pull requests and issues the bot linked here, newest first; none, no card (a gate scene passes no bubbles).
              const work = openWork(bubbles)
              if (work.length === 0) return null
              // Past five, the rest fold behind a last row: "Show N more", and "Show less" once open.
              const all = !!allWork[active]
              const shown = all ? work : work.slice(0, 5)
              return (
                <Section title="Open work">
                  {shown.map((w) => (
                    <Row key={w.key} icon={<Icon d="M4.5 3v10M11.5 9v4M4.5 3a1.5 1.5 0 1 1 0 .01M11.5 9V6a2 2 0 0 0-2-2H7" />} label={w.label} onClick={() => window.open(w.href, '_blank', 'noopener,noreferrer')} />
                  ))}
                  {work.length > 5 && (
                    <li>
                      <button className="row work-more" aria-expanded={all} onClick={() => setAllWork((m) => ({...m, [active]: !all}))}>
                        <span className="row-label">
                          <span>{all ? 'Show less' : `Show ${work.length - 5} more`}</span>
                        </span>
                      </button>
                    </li>
                  )}
                </Section>
              )
            })()}
          </div>
        )}
      </div>
    </aside>
  )
}

// The conversation's pictures and files, newest first: later messages first, and within a message
// its last item first. A picture is named as it was sent ("image" when it has no name). Files of one
// message that share a name read numbered, as their cards do (fileNumbers.ts); `sent` is the name
// as sent, which the file still opens and downloads under.
type LibraryItem = {key: string; name: string; sent: string; id?: string; picture: boolean; bubble: Bubble; at: number}
function libraryItems(bubbles: Bubble[]): LibraryItem[] {
  const all: LibraryItem[] = []
  for (const b of bubbles) {
    ;(b.images ?? []).forEach((id, i) => {
      const name = b.imageNames?.[i] || 'image'
      all.push({key: `${b.key} p${i}`, name, sent: name, id, picture: true, bubble: b, at: i})
    })
    const files = b.files ?? []
    numberSame(files).forEach((f, i) => all.push({key: `${b.key} f${i}`, name: f.name, sent: files[i].name, id: f.id, picture: false, bubble: b, at: i}))
  }
  return all.reverse()
}

// The Bot name field, as traces/2026-11-09-rename.json shows it. A click puts the caret where it
// lands (no select-all). Enter saves and leaves the field (focus on body); Escape puts the old
// name back and leaves it; a click elsewhere saves (focus goes where the click went). An empty
// name, or one of only invisible characters (blankName), is never saved: the old one comes back.
function BotName({name, readOnly, onRename}: {name: string; readOnly?: boolean; onRename?: (name: string) => void}) {
  const [draft, setDraft] = useState(name)
  const cancelled = useRef(false)
  // Saves what the field holds, not `draft`: the same native change event can update draft
  // after this closure was made, and the field is what the person sees.
  const save = (field: HTMLInputElement) => {
    const next = field.value.trim()
    if (blankName(next)) {
      field.value = name
      setDraft(name)
      return
    }
    // The name is saved trimmed, so the field shows it trimmed too, as the header and tile do.
    if (next !== field.value) {
      field.value = next
      setDraft(next)
    }
    if (next !== name) onRename?.(next)
  }
  return (
    <input
      className="who-name"
      aria-label="Bot name"
      readOnly={readOnly}
      maxLength={200}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return // Enter or Escape here confirms or drops an input method's word
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          e.preventDefault() // taken: it puts the old name back, and the panel stays open
          // Put the old name in the field itself before leaving it. blur() fires the native change
          // event, and React raises onChange from it whenever its own record of the value is behind
          // the field; with the typed text still in the field, that onChange re-applied it after
          // setDraft(name) (seen on CI: field "Oracle Two", header "Oracle"). With the old name
          // already there, nothing has changed and no onChange can bring the typing back.
          cancelled.current = true
          e.currentTarget.value = name
          setDraft(name)
          e.currentTarget.blur()
        }
      }}
      onBlur={(e) => {
        if (cancelled.current) cancelled.current = false
        else save(e.currentTarget)
      }}
    />
  )
}

/** The panel's width as Shell holds it: `set` clamps it to 280..560 and, with `save`, keeps it;
 *  `drag` says a drag is on (no width transition meanwhile). */
export type PanelWidth = {now: number; set: (w: number, save: boolean) => void; drag: (on: boolean) => void}

// The panel's left edge: a vertical separator that draws nothing until hovered or focused
// (styles/details.css). Dragging it left widens the panel, right narrows it; Left and Right move it
// 16 at a time, and a double-click puts back 320.
function PanelEdge({width}: {width: PanelWidth}) {
  const from = useRef<{x: number; w: number; now: number} | null>(null)
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = from.current
    if (!d) return
    d.now = d.w + (d.x - e.clientX)
    width.set(d.now, false)
  }
  const end = (e: PointerEvent<HTMLDivElement>) => {
    const d = from.current
    if (!d) return
    from.current = null
    e.currentTarget.releasePointerCapture?.(e.pointerId)
    width.drag(false)
    width.set(d.now, true)
  }
  return (
    <div
      className="details-edge"
      role="separator"
      aria-orientation="vertical"
      aria-label="Panel width"
      aria-valuenow={width.now}
      aria-valuemin={280}
      aria-valuemax={560}
      tabIndex={0}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.preventDefault()
        e.currentTarget.setPointerCapture?.(e.pointerId)
        from.current = {x: e.clientX, w: width.now, now: width.now}
        width.drag(true)
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onDoubleClick={() => width.set(320, true)}
      onKeyDown={(e) => {
        const by = e.key === 'ArrowLeft' ? 16 : e.key === 'ArrowRight' ? -16 : 0
        if (!by || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
        e.preventDefault()
        width.set(width.now + by, true)
      }}
    />
  )
}
