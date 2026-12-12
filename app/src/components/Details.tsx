// The details panel (aside "Conversation details", 720..1040): the bot, its tabs, and the
// Activity cards: Suggested, Computer, Voice chat, Notifications (live page: this bot's desktop alerts), Open work (the pull requests the bot linked), and Turns (chat/turns.ts). Library lists the conversation's pictures,
// files and the web pages the bot linked (newest first, by name) or its empty state, and has a Search button in its header (1.3.0)
// and, while it holds a picture or file, Download all (one zip of those the kind filter shows, chat/zip.ts).
// Grok 1.2.3 (decision 0010): Suggested holds Create a routine only (Add to Slack is gone), and
// Voice chat has two rows: Voice, a button reading "<voice> <speed>" that opens the Voice dialog
// with its Speed slider, and Language.
import {useContext, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent} from 'react'
import type {Scene} from './Shell'
import type {Bubble} from '../chat/useConversation'
import {opened} from './Transcript'
import {numberSame} from './fileNumbers'
import {libraryCount, librarySeen, markLibrarySeen} from './libraryCount'
import {openWork} from '../chat/openWork'
import {zip, type ZipEntry} from '../chat/zip'
import {linksIn} from '../chat/links'
import {dayWord} from '../chat/when'
import {matchWords} from './overlays/data'
import {OpenViewer} from './Viewer'
import {onReveal, reveal} from './reveal'
import {Icon} from './Composer'
import {Face, Pick, Row, Section, VoicePick, blankName, fit} from './parts'
import {Tooltip, useHover} from './tips'
import {BotAlerts} from './BotAlerts'
import {Turns} from './Turns'
import type {ToolUse} from '../chat/turns'

// Download all: how many items it fetches at once, and the largest zip it writes (zip.ts's sizes
// and offsets are 32-bit, with no zip64 record).
const AT_ONCE = 4
const ZIP_LIMIT = 0xffffffff

// A gate scene passes no bubbles: one empty list, so Library's items are read once there too.
const NONE: Bubble[] = []

// Always mounted: closing runs its width 320 -> 0 (styles/details.css), and a closed panel is
// inert. The tab starts on the scene's and follows clicks.
// `bubbles`, `picture`: the open conversation and how its pictures load (the live page's; a gate
// scene passes none, so its Library keeps the captured empty state).
// `suggestedHidden`, `onHide`: whether the account hid the Suggested card, and how Hide saves that
// (the live page's kept pref; a gate scene passes neither, so every captured state keeps the card).
// `resize`: the panel's width as Shell holds it, how a drag or key on the left edge sets it, and
// whether a drag is on (no transition then). Without it no edge is drawn.
export function Details({scene, name, between, onRename, onClose, resize, bubbles = NONE, tools, working, picture, suggestedHidden, onHide}: {scene: Scene; resize?: {width: number; set: (w: number) => void; drag: (on: boolean) => void}; name?: string; between?: boolean; onRename?: (name: string) => void; onClose?: () => void; bubbles?: Bubble[]; tools?: ToolUse[]; working?: boolean; picture?: (id: string) => string | null; suggestedHidden?: boolean; onHide?: () => void}) {
  const active = scene.active ?? ''
  const openBot = scene.bots.find((b) => b.id === active)
  const view = useContext(OpenViewer)
  const [tab, setTab] = useState(scene.tab ?? 'activity')
  const library = tab === 'library'
  const avatar = useHover()
  // The Library tab reads "Library 7" (none when empty), and a dot marks pictures and files that
  // came while another tab was on show; the Library tab on show counts them seen.
  const count = libraryCount(bubbles)
  const fresh = library ? 0 : Math.max(0, count - librarySeen(active))
  useEffect(() => {
    if (library) markLibrarySeen(active, count)
  }, [library, active, count])
  // Library's search (Grok 1.3.0, measured 2026-11-29: task-5ead377f77510a2d). A press on Search puts
  // a field in its place with the focus in it, and a Close search button; what is typed filters the
  // Library live, and with no match it says so. Close search or Escape closes it and gives the focus
  // back to Search; the panel stays open. Leaving the Library tab closes it and drops the query; a
  // press on Library while on it changes nothing.
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  // Library's filter row: All, Pictures, Files or Links (KindFilter). Leaving the Library drops it, as
  // it drops the query; the tab's number stays the whole Library.
  const [kind, setKind] = useState<Kind>('all')
  // Open work shows its five newest links; a last row opens the rest in place. Kept per bot, so
  // another bot's card starts folded.
  const [allWork, setAllWork] = useState<Record<string, boolean>>({})
  // Download all: every picture and file the Library lists under the picked kind (All, Pictures or
  // Files; under Links there is none to save, so no button), fetched by our route (which checks the
  // conversation is the caller's own) and saved as one '<bot> files.zip', each under the name Library
  // shows (same names numbered across the whole zip, as fileNumbers.ts does). Web links are pages, not
  // files: they stay out. When some cannot be fetched a line under the header says how many, and the
  // zip still holds the rest; when none can, nothing is saved. The line belongs to the bot it was for.
  // At most AT_ONCE items are fetched at a time. A zip's sizes and offsets are 32-bit (zip.ts), so
  // once the sizes the route reports, or the bytes already held, would take the zip past ZIP_LIMIT,
  // the fetches stop, nothing is saved and the line says the Library is too large.
  // While it gathers, a polite status line under the header reads 'Getting n of N' (n: the item it is
  // on, counting those finished, fetched or not), gone once the zip is saved. It is not a
  // .library-note, so it never reads as the could-not-fetch or too-large line.
  // While saving the button is aria-disabled, not disabled: a disabled button drops the keyboard
  // focus to body. downloadAll ignores a press then, so no second save starts.
  const [saving, setSaving] = useState(false)
  const [zipNote, setZipNote] = useState<{bot: string; text: string} | null>(null)
  const [getting, setGetting] = useState<{bot: string; done: number; of: number} | null>(null)
  // Read once per conversation change, not on each render: a letter typed in Library's search would
  // otherwise read every reply's links again (links.ts). The hook keeps `bubbles` until a message lands.
  const listed = useMemo(() => libraryItems(bubbles), [bubbles])
  const keepable = picture ? listed.filter((it) => !it.href && it.id && (kind === 'all' || kindOf(it) === kind)) : []
  const downloadAll = async () => {
    if (!picture || saving || keepable.length === 0) return
    setSaving(true)
    setZipNote(null)
    const named = numberSame(keepable.map((it) => ({name: it.name.replace(/[/\\]/g, '-'), id: it.id!})))
    const got: (ZipEntry | null)[] = named.map(() => null)
    const enc = new TextEncoder()
    const stop = new AbortController()
    // The zip's size so far: by the lengths the route says, and by the bytes held. 22: the end record.
    let said = 22
    let held = 22
    let next = 0
    let done = 0
    const bot = active
    setGetting({bot, done, of: named.length})
    const one = async () => {
      while (!stop.signal.aborted && next < named.length) {
        const i = next++
        try {
          const url = picture(named[i].id)
          if (!url) continue
          const r = await fetch(url, {signal: stop.signal})
          if (!r.ok) continue
          // A local header and a central record, each with the name.
          const head = 76 + 2 * enc.encode(named[i].name).length
          said += head + (Number(r.headers.get('content-length')) || 0)
          if (said > ZIP_LIMIT) return stop.abort()
          const bytes = new Uint8Array(await r.arrayBuffer())
          held += head + bytes.length
          if (held > ZIP_LIMIT) return stop.abort()
          got[i] = {name: named[i].name, bytes}
        } catch {
          // Not fetched (or stopped): counted below.
        } finally {
          // Finished, fetched or not: the status line counts it.
          if (!stop.signal.aborted) setGetting({bot, done: ++done, of: named.length})
        }
      }
    }
    await Promise.all(Array.from({length: Math.min(AT_ONCE, named.length)}, one))
    setGetting(null)
    if (stop.signal.aborted) {
      setZipNote({bot: active, text: 'Too large to save as one zip (over 4 GB)'})
      setSaving(false)
      return
    }
    const kept = got.filter((e): e is ZipEntry => !!e)
    if (kept.length < named.length) setZipNote({bot: active, text: `Could not fetch ${named.length - kept.length} of ${named.length}`})
    if (kept.length > 0) {
      const href = URL.createObjectURL(zip(kept))
      const a = document.createElement('a')
      a.href = href
      a.download = `${(name || 'Bot').replace(/[/\\:]/g, '-')} files.zip`
      document.body.append(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(href), 10000)
    }
    setSaving(false)
  }
  // On a phone (under 600) the open panel is a sheet over the conversation (styles/mobile.css), so
  // Show in conversation and a Turns row close it: the marked row is in view, not behind the sheet.
  useEffect(
    () =>
      onReveal(() => {
        if (matchMedia('(max-width: 599.98px)').matches) onClose?.()
      }),
    [onClose],
  )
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
    setKind('all')
  }
  // The tab list's keys, as a tab list's are: Left and Right move to the other tab and show it,
  // Home and End to the first and last; only the selected tab is a Tab stop.
  const ids = useId()
  const tabs = useRef<HTMLDivElement>(null)
  const [routineNoted, setRoutineNoted] = useState(false)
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
      {resize && <PanelEdge {...resize} />}
      <header className="details-head">
        {/* Grok 1.3.0 (decision 0011, oracle-library): Library's header gains a Search button at its
            left, 36 round at 732,12. Unlike Close, the oracle draws its disc on a div (206: the raised
            ground, the hairline, the 90% glyph) and lays the button over it, clear, in white ink (209).
            Pressed, the field takes its place (760,13 194x34 in a 320 panel) and Close search sits at
            its right end (954,18 24x24). The field's look is not captured. */}
        {library && !searching && (
          <div className="close lib-search">
            <Icon d="M7 2.5a4.5 4.5 0 1 1 0 9a4.5 4.5 0 1 1 0-9M10.5 10.5l3 3" />
            <button ref={searchButton} className="lib-search-hit" aria-label="Search" onClick={() => setSearching(true)} />
          </div>
        )}
        {library && !searching && keepable.length > 0 && (
          <button className="close lib-download" aria-label="Download all" aria-busy={saving || undefined} aria-disabled={saving || undefined} onClick={downloadAll}>
            <Icon d="M8 2.5v8M4.5 7l3.5 3.5L11.5 7M3 13.5h10" />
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
            {/* The number and dot are drawn by CSS (details.css), so the tab's text stays Library. */}
            <button role="tab" id={`${ids}-library`} aria-selected={library} tabIndex={library ? 0 : -1} className="tab" data-count={count || undefined} data-new={fresh > 0 || undefined} aria-label={count ? `Library, ${count} ${count === 1 ? 'item' : 'items'}${fresh ? `, ${fresh} new` : ''}` : undefined} onClick={() => pick('library')}>
              Library
            </button>
          </div>
          <span className="tabs-fade" />
        </div>
        {library ? (
          <div role="tabpanel" aria-labelledby={`${ids}-library`} className="tabpanel library">
            {/* None while the Library is empty, so a gate scene keeps the captured empty state. */}
            {listed.length > 0 && <KindFilter kind={kind} onPick={setKind} />}
            {getting?.bot === active && (
              <p className="library-getting" role="status" aria-live="polite">
                Getting {Math.min(getting.done + 1, getting.of)} of {getting.of}
              </p>
            )}
            {zipNote?.bot === active && (
              <p className="library-note" role="status">
                {zipNote.text}
              </p>
            )}
            {(() => {
              // Search keeps an item when every word of the query is in its name (or a link's address),
              // in any order, case and accents aside, as Connect apps' search does.
              const holds = matchWords(query)
              const shown = listed.filter((it) => (kind === 'all' || kindOf(it) === kind) && holds(it.href ? [it.name, it.href] : [it.name]))
              if (shown.length === 0)
                return (
                  <div className="library-empty">
                    <div>
                      {/* No item, or none the query fits (Grok: No matches for "<query>" in curly
                          quotes; its look is not captured, so it takes the empty line's). */}
                      <p>{query ? `No matches for \u201c${query}\u201d` : listed.length > 0 ? `No ${kind} yet` : 'Pages, files, and apps this Bot makes show up here'}</p>
                    </div>
                  </div>
                )
              return (
                <ul ref={list} className="library-items" onKeyDown={listKey}>
                  {shown.map((it) => {
                    // A web link is a link: it opens its page in a new tab, and the list's arrows walk it as a row.
                    if (it.href)
                      return (
                        <li key={it.key}>
                          <a className="library-item" href={it.href} target="_blank" rel="noopener noreferrer" aria-label={openLabel(it)}>
                            <span className="library-thumb" aria-hidden="true">
                              <Icon d="M7 9a2.5 2.5 0 0 0 3.5 0l2.5-2.5a2.5 2.5 0 0 0-3.5-3.5l-1 1M9 7a2.5 2.5 0 0 0-3.5 0L3 9.5a2.5 2.5 0 0 0 3.5 3.5l1-1" />
                            </span>
                            <RowText it={it} />
                          </a>
                          <ShowIn name={it.name} bubble={it.bubble.key} />
                        </li>
                      )
                    // A picture opens in the viewer at its place in its message; a file as its card opens it.
                    const src = it.picture && picture?.(it.id ?? '')
                    const href = !it.picture && it.id && picture ? opened(picture(it.id), it.sent) : null
                    const press = it.picture
                      ? src && view && picture ? (e: MouseEvent<HTMLButtonElement>) => view({ids: it.bubble.images!, names: it.bubble.imageNames ?? [], kinds: it.bubble.imageKinds, at: it.at, picture, from: e.currentTarget}) : undefined
                      : href ? () => window.open(href, '_blank', 'noopener,noreferrer') : undefined
                    return (
                      <li key={it.key}>
                        <button className="library-item" aria-label={openLabel(it)} disabled={!press} onClick={press}>
                          <span className="library-thumb" aria-hidden="true">
                            {src ? <img src={src} alt="" loading="lazy" /> : <Icon d="M4 2.5h5l3 3v8H4zM9 2.5v3h3" />}
                          </span>
                          <RowText it={it} />
                        </button>
                        <ShowIn name={it.name} bubble={it.bubble.key} />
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
              // Hide takes away the card that holds its own button, so the focus moves to the Activity
              // tab first and stays in the panel. Create a routine has no page in BarkBot: a press says so.
              <Section
                title="Suggested"
                action={
                  <button
                    className="section-hide"
                    onClick={() => {
                      tabs.current?.querySelector<HTMLButtonElement>(`[id="${ids}-activity"]`)?.focus()
                      onHide?.()
                    }}
                  >
                    Hide
                  </button>
                }
              >
                <Row icon={<Icon d="M8 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM8 5v3l2 1.25" />} label="Create a routine" onClick={() => setRoutineNoted(true)} note={routineNoted ? 'Create a routine is not in BarkBot yet' : undefined} />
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
                      {scene.computer === 'Unreachable' ? (
                        <Icon d="M3 3l10 10M5.5 5.5A4 4 0 0 0 8 12.5M10.5 10.5A4 4 0 0 0 8 3.5" />
                      ) : scene.computer === 'Asleep' ? (
                        // Asleep, the face breathes and three z's rise from its top right, as in every
                        // 1.3.0 capture of the card (details.css .sleeper; scripts/lib/computer-zzz.mjs).
                        <span className="sleeper" aria-hidden="true">
                          <span className="sleeper-face"><Face size={20} /></span>
                          <span className="sleeper-z z1" />
                          <span className="sleeper-z z2" />
                          <span className="sleeper-z z3" />
                        </span>
                      ) : (
                        <Face size={20} />
                      )}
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
            {/* The live page only (it saves prefs; a gate scene keeps the captured cards). */}
            {scene.onPref && active && <BotAlerts id={active} notify={scene.prefs?.notify ?? true} />}
            {(() => {
              // The pull requests, issues and commits the bot linked here, newest first; none, no card (a gate scene passes no bubbles).
              const work = openWork(bubbles)
              if (work.length === 0) return null
              // Past five, the rest fold behind a last row: "Show N more", and "Show less" once open.
              const all = !!allWork[active]
              const shown = all ? work : work.slice(0, 5)
              return (
                <Section title="Open work">
                  {shown.map((w) => (
                    <Row key={w.key} icon={<Icon d={w.kind === 'commit' ? 'M1.5 8h4M10.5 8h4M5.5 8a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0' : 'M4.5 3v10M11.5 9v4M4.5 3a1.5 1.5 0 1 1 0 .01M11.5 9V6a2 2 0 0 0-2-2H7'} />} label={w.label} href={w.href} after={<ShowIn name={w.label} bubble={w.bubble} />} />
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
            <Turns bubbles={bubbles} tools={tools} working={working} />
          </div>
        )}
      </div>
    </aside>
  )
}

// A Library item's or an Open work row's second button: the message the item came with (for a row,
// the reply that linked it last), shown in the transcript (reveal.ts).
function ShowIn({name, bubble}: {name: string; bubble: string}) {
  return (
    <button className="library-show" aria-label={`Show ${name} in conversation`} title="Show in conversation" onClick={() => reveal(bubble)}>
      <Icon d="M2.5 3.5h11v7.5H7l-3 2.5V11H2.5z" />
    </button>
  )
}

// When a Library item came: its message's time, "Today 9:05 AM", "Yesterday 4:12 PM", the weekday
// this week, else the month and day (dayWord, as the transcript's time rows read). Null for a message
// with no readable time (one just sent before the page's clock stamped it): no line, never "Invalid Date".
const cameAt = (it: LibraryItem): string | null => {
  const d = it.bubble.at ? new Date(it.bubble.at) : null
  if (!d || !Number.isFinite(d.getTime())) return null
  return `${dayWord(d, new Date())} ${d.toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'})}`
}
const openLabel = (it: LibraryItem): string => {
  const when = cameAt(it)
  return when ? `Open ${it.name}, ${when}` : `Open ${it.name}`
}

// A Library row's words: the name, and under it a quiet line saying when it came (styles/library.css),
// so six pictures named image tell apart. The row's aria-label says the time too (openLabel).
function RowText({it}: {it: LibraryItem}) {
  const when = cameAt(it)
  return (
    <span className="library-text">
      <bdi className="library-name">{it.name}</bdi>
      {when && <span className="library-when">{when}</span>}
    </span>
  )
}

// The conversation's pictures and files, newest first: later messages first, and within a message
// its last item first. A picture is named as it was sent ("image" when it has no name). Files of one
// message that share a name read numbered, as their cards do (fileNumbers.ts); `sent` is the name
// as sent, which the file still opens and downloads under. A reply's web links (links.ts) follow its
// files, by their words or host and path; one linked again keeps its newest place only.
type LibraryItem = {key: string; name: string; sent: string; id?: string; href?: string; picture: boolean; bubble: Bubble; at: number}
// A reply's links, read once per bubble: a bubble keeps its identity until it changes, so a new
// message reads its own words only, not every reply's again (2,000 rows; its rule comes back with task-181819113d8ac05f).
const linked = new WeakMap<Bubble, ReturnType<typeof linksIn>>()
const linksOf = (b: Bubble) => {
  const had = linked.get(b)
  if (had) return had
  const links = linksIn(b.text)
  linked.set(b, links)
  return links
}
function libraryItems(bubbles: Bubble[]): LibraryItem[] {
  const all: LibraryItem[] = []
  for (const b of bubbles) {
    ;(b.images ?? []).forEach((id, i) => {
      const name = b.imageNames?.[i] || 'image'
      all.push({key: `${b.key} p${i}`, name, sent: name, id, picture: true, bubble: b, at: i})
    })
    const files = b.files ?? []
    numberSame(files).forEach((f, i) => all.push({key: `${b.key} f${i}`, name: f.name, sent: files[i].name, id: f.id, picture: false, bubble: b, at: i}))
    if (b.role === 'assistant') linksOf(b).forEach((l, i) => all.push({key: `${b.key} l${i}`, name: l.name, sent: l.name, href: l.href, picture: false, bubble: b, at: i}))
  }
  const seen = new Set<string>()
  return all.reverse().filter((it) => !it.href || (!seen.has(it.href) && !!seen.add(it.href)))
}

// Library's filters, and the kind of each item.
const KINDS = [['all', 'All'], ['pictures', 'Pictures'], ['files', 'Files'], ['links', 'Links']] as const
type Kind = (typeof KINDS)[number][0]
const kindOf = (it: LibraryItem): Kind => (it.href ? 'links' : it.picture ? 'pictures' : 'files')

// Library's filter row (ours: no oracle capture holds a filled Library). One Tab stop, the chosen
// button; Left and Right move to the next one round and choose it, Home and End the first and last,
// as a radio group's keys do.
function KindFilter({kind, onPick}: {kind: Kind; onPick: (k: Kind) => void}) {
  const row = useRef<HTMLDivElement>(null)
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const n = KINDS.length
    const at = KINDS.findIndex(([k]) => k === kind)
    const to = ({ArrowRight: (at + 1) % n, ArrowLeft: (at + n - 1) % n, Home: 0, End: n - 1} as Record<string, number>)[e.key]
    if (to === undefined) return
    e.preventDefault()
    onPick(KINDS[to][0])
    row.current?.querySelectorAll<HTMLButtonElement>('[role=radio]')[to]?.focus()
  }
  return (
    <div ref={row} role="radiogroup" aria-label="Show" className="library-kinds" onKeyDown={key}>
      {KINDS.map(([k, label]) => (
        <button key={k} type="button" role="radio" aria-checked={k === kind} tabIndex={k === kind ? 0 : -1} className="library-kind" onClick={() => onPick(k)}>
          {label}
        </button>
      ))}
    </div>
  )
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

// The width a drag on the panel's edge may give (--details), and the one it starts at.
export const PANEL_WIDTH = {min: 280, max: 560, start: 320}

// The panel's left edge: a separator that draws nothing until hovered or focused. A drag moves the
// edge (left is wider), Left and Right step 16, Home gives 280 and End 560 (the separator's ends),
// a double-click puts back 320 (Shell clamps 280..560).
function PanelEdge({width, set, drag}: {width: number; set: (w: number) => void; drag: (on: boolean) => void}) {
  const from = useRef<{x: number; width: number} | null>(null)
  const end = (e: PointerEvent<HTMLDivElement>) => {
    if (!from.current) return
    from.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    drag(false)
  }
  return (
    <div
      className="details-edge"
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize conversation details"
      aria-valuenow={width}
      aria-valuemin={PANEL_WIDTH.min}
      aria-valuemax={PANEL_WIDTH.max}
      tabIndex={0}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        from.current = {x: e.clientX, width}
        drag(true)
      }}
      onPointerMove={(e) => {
        if (from.current) set(from.current.width + from.current.x - e.clientX)
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onDoubleClick={() => set(PANEL_WIDTH.start)}
      onKeyDown={(e) => {
        const to = ({ArrowLeft: width + 16, ArrowRight: width - 16, Home: PANEL_WIDTH.min, End: PANEL_WIDTH.max} as Record<string, number | undefined>)[e.key]
        if (to === undefined || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
        e.preventDefault()
        set(to)
      }}
    />
  )
}
