// The details panel (aside "Conversation details", 720..1040): the bot, its tabs, and the
// Activity cards: Suggested, Computer and Voice chat, as the real app's, and under one line, More, our own three: Notifications (live page: this bot's desktop alerts), Open work (the pull requests the bot linked), and Turns (chat/turns.ts). Library lists the conversation's pictures,
// files and the web pages the bot linked (newest first, by name) or its empty state, and has a Search button in its header (1.3.0)
// and, while it holds a picture or file, Download all (one zip of those the kind filter shows, chat/zip.ts).
// Grok 1.2.3 (decision 0010): Suggested holds Create a routine only (Add to Slack is gone).
// Grok 1.11.1 (decision 0014): Voice chat is one row, Voice, a button reading the voice's name that opens
// the Voice window: speed, voices and language in one place.
import {createPortal} from 'react-dom'
import {useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type MouseEvent, type PointerEvent, type RefObject, type CSSProperties, type ReactNode} from 'react'
import type {Scene} from './Shell'
import type {Bubble} from '../chat/useConversation'
import type {StoredWord} from '../chat/stored-known'
import {opened} from './Transcript'
import {isPdf} from './Cards'
import {TextFile} from './TextFile'
import {numberSame} from './fileNumbers'
import {saveName} from './savePicture'
import {libraryCount, librarySeen, markLibrarySeen} from './libraryCount'
import {openWork} from '../chat/openWork'
import {zip} from '../chat/zip'
import {dropRead, fileCount, gatherLibraryFiles, gettingOf, hearDownloads, lastTold, libraryDownloadMessage, noteOf, noteRead, sayDownload, setGetting} from '../chat/library-download'
import {linksIn} from '../chat/links'
import {dayWord} from '../chat/when'
import {colourFill, searchRows} from './overlays/data'
import {OpenViewer} from './Viewer'
import {onReveal, reveal} from './reveal'
import {FIND_EVENT} from './toFind'
import {Icon} from './Composer'
import {Face, Row, Section, VoicePick, blankName, fit} from './parts'
import {Tooltip, useHover} from './tips'
import {BotAlerts} from './BotAlerts'
import {Turns} from './Turns'
import {useLocalDay} from './useLocalDay'
import {turns, type AtWork, type ToolUse} from '../chat/turns'
import {useMuted, useMuteNotes} from '../chat/mute'
import {useNotifyPermission} from '../chat/notify'

// A gate scene passes no bubbles: one empty list, so Library's items are read once there too.
const NONE: Bubble[] = []

// Always mounted: closing runs its width 320 -> 0 (styles/details.css), and a closed panel is
// inert. The tab starts on the scene's and follows clicks.
// `bubbles`, `picture`: the open conversation and how its pictures load (the live page's; a gate
// scene passes none, so its Library keeps the captured empty state). `stored`: whether its stored rows are all here.
// `suggestedHidden`, `onHide`: whether the account hid the Suggested card, and how Hide saves that
// (the live page's kept pref; a gate scene passes neither, so every captured state keeps the card).
// `resize`: the panel's width as Shell holds it, how a drag or key on the left edge sets it, and
// whether a drag is on (no transition then). Without it no edge is drawn.
// `onGear`, `gearRef`: the gear at the panel's top left (Grok 1.11.1), which opens the bot's page; `covered`: that
// page is open over the panel, which is inert meanwhile.
export function Details({scene, name, between, onRename, onClose, covered, viewerOpen, onGear, gearRef, resize, bubbles = NONE, stored, tools, working, picture, suggestedHidden, onHide}: {scene: Scene; resize?: {width: number; set: (w: number) => void; drag: (on: boolean) => void}; name?: string; between?: boolean; onRename?: (name: string) => void; onClose?: () => void; covered?: boolean; viewerOpen: boolean; onGear?: () => void; gearRef?: RefObject<HTMLButtonElement | null>; bubbles?: Bubble[]; stored?: StoredWord; tools?: ToolUse[]; working?: AtWork; picture?: (id: string) => string | null; suggestedHidden?: boolean; onHide?: () => void}) {
  const active = scene.active ?? ''
  // The bot this panel is drawn for now: when a pick takes the name field away it is another one already (BotName).
  const shows = useRef(active)
  shows.current = active
  const openBot = scene.bots.find((b) => b.id === active)
  const tint = colourFill(openBot?.colour)
  const view = useContext(OpenViewer)
  const [tab, setTab] = useState(scene.tab ?? 'activity')
  const library = tab === 'library'
  const avatar = useHover({focus: true, touch: false})
  // A closed or covered panel keeps its tab. During a pick the rows can still belong to the previous bot.
  const libraryShows = library && scene.panelOpen && !covered && !between
  // A file on its way is in the list and its spoken total. Until accepted it can disappear, so it
  // counts on neither side of the comparison that gives the tab its dot and its spoken number of new items.
  const {count, confirmed} = useMemo(() => {
    const count = libraryCount(bubbles)
    return {count, confirmed: count - libraryCount(bubbles.filter((b) => b.sending))}
  }, [bubbles])
  const fresh = libraryShows ? 0 : Math.max(0, confirmed - librarySeen(active))
  useEffect(() => {
    if (libraryShows) markLibrarySeen(active, confirmed)
  }, [libraryShows, active, confirmed])
  // Library's search (Grok 1.3.0, measured 2026-11-29: task-5ead377f77510a2d). A press on Search puts
  // a field in its place with the focus in it, and a Close search button; what is typed filters the
  // Library live, and with no match it says so. Close search or Escape closes it and gives the focus
  // back to Search; the panel stays open. Leaving the Library tab closes it and drops the query; a
  // press on Library while on it changes nothing.
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  // Library's filter row: All, Pictures, Files or Links (KindFilter). Leaving the Library drops it, as
  // it drops the query; the number a screen reader hears of the tab stays the whole Library's.
  const [kind, setKind] = useState<Kind>('all')
  useLayoutEffect(() => { shownFilter = {bot: active, kind} }, [active, kind])
  // Open work shows its five newest links; a last row opens the rest in place. Kept per bot, so
  // another bot's card starts folded.
  const [allWork, setAllWork] = useState<Record<string, boolean>>({})
  // One archive per press, for the selected kind. The button stays focused and guards against
  // another press while fetching. Announce the start and outcome, with visual counts in between.
  // The live region sits on the body, outside this panel: closing the panel makes it inert while the
  // download goes on, and the outcome must still be heard. It mounts after hydration.
  // Another bot picked makes this panel anew, so what a download does and says is kept outside it
  // (chat/library-download.ts): its outcome is heard whichever bot is open, and stands in its own bot's
  // Library till it has been on show there. What was said before this panel came is not said again.
  const [liveRoot, setLiveRoot] = useState<HTMLElement | null>(null)
  useEffect(() => setLiveRoot(document.body), [])
  // A line of it can take the list's own scroll from it, or give it back (Place, below). The place is read as the news comes or
  // Search is pressed, before anything is drawn, and put back as that is drawn; where nothing is, it is let go at once.
  const held = useRef<Place | null>(null)
  const hold = () => {
    held.current = placeIn(list.current)
    setTimeout(() => (held.current = null))
  }
  const hearHeld = useCallback((hear: () => void) => hearDownloads(() => (hold(), hear())), [])
  useLayoutEffect(() => {
    const place = held.current
    held.current = null
    if (place) putBack(place)
  })
  const getting = useSyncExternalStore(hearHeld, () => gettingOf(active), () => undefined)
  const note = useSyncExternalStore(hearDownloads, () => noteOf(active), () => undefined)
  const origin = downloadFilters.get(active)
  const told = useSyncExternalStore(hearDownloads, lastTold, lastTold)
  const [toldBefore] = useState(() => lastTold().event)
  useEffect(() => dropRead(active), [])
  // Not while another bot loads: this panel then shows that bot's line for a moment only, and nobody has read it.
  // The viewer covers Library at every width and manages inert itself. Done can close both at once.
  const noteShows = libraryShows && !viewerOpen && note !== undefined
  useEffect(() => {
    if (noteShows) noteRead(active)
  }, [noteShows, active])
  // Read once per conversation change, not on each render: a letter typed in Library's search would
  // otherwise read every reply's links again (links.ts). The hook keeps `bubbles` until a message lands.
  const listed = useMemo(() => libraryItems(bubbles), [bubbles])
  // The file whose row was pressed, open in the reader its card opens. It is found in the list each time: gone from there (another
  // bot picked, its message taken back), the reader goes too, and does not come back by itself if the file does.
  const [reading, setReading] = useState<{key: string; href: string; from: HTMLElement} | null>(null)
  const read = reading && listed.find((it) => it.key === reading.key)
  // TextFile gives focus back to the row. If the row went, try Library instead. A narrower window can
  // leave both inert, so after the reader lets go of the page, use the panel button if focus is still lost.
  const gone = !!reading && !read
  const hadReader = useRef(false)
  useEffect(() => {
    const closed = hadReader.current && !read
    hadReader.current = !!read
    if (gone) setReading(null)
    if (!closed || document.activeElement !== document.body) return
    if (gone) tabs.current?.querySelector<HTMLButtonElement>(`[id="${ids}-library"]`)?.focus()
    if (document.activeElement === document.body) tabs.current?.closest('.app')?.querySelector<HTMLButtonElement>('.bot-pill')?.focus({preventScroll: true})
  }, [gone, read])
  // Enter held down presses once: a row opens its file once, as the file's card does, and the reader's Close, which has the focus from
  // then on, is not pressed by the same Enter. The reader's keys come to the panel too, though it is drawn outside it.
  const pressOnce = (e: KeyboardEvent) => e.key === 'Enter' && e.repeat && e.preventDefault()
  // Not known to be empty: the Library keeps a full one's place and says nothing (also while a pick loads).
  const waits = library && listed.length === 0 && ((stored !== undefined && stored !== 'known') || between)
  // Said once to a screen reader: only to someone who stood in the Library while it was loading, as it turns out empty.
  // Not on a visit to a Library known to be empty, nor as a search is cleared. The words go with the tab, or a first item.
  const [emptied, setEmptied] = useState(false)
  const stood = useRef(false)
  const empty = library && listed.length === 0 && !waits
  useEffect(() => {
    if (!empty) setEmptied(false)
    else if (stood.current && !query) setEmptied(true)
    stood.current = !!waits && !between // a pick on its way is no loading of this one
  }, [empty, waits, between])
  // The Turns card's rows, and to a screen reader the Library's, say their day ("Today 9:05 AM", cameAt, chat/turns.ts):
  // the panel is drawn again when the local day turns, so a panel left open past midnight reads
  // "Yesterday" for them, as the transcript's time rows do. Before, it read "Today" until something else
  // drew it (a new message, a tab press).
  useLocalDay()
  const keepable = picture ? listed.filter((it) => !it.href && it.id && (kind === 'all' || kindOf(it) === kind)) : []
  const downloadAll = async () => {
    if (!picture || gettingOf(active) || keepable.length === 0) return
    downloadFilters.set(active, KINDS.find(([k]) => k === kind)!)
    // Report misses by their Library labels. The ZIP uses single-download names, numbered only among the files kept.
    const named = keepable.map((it) => ({
      name: it.name,
      id: it.id!,
      saveAs: it.picture ? saveName(it.sent, it.bubble.imageKinds?.[it.at]) : it.sent,
    }))
    const report = (text: string, visible = false) => sayDownload(active, text, visible)
    const retry = () => (shownFilter?.bot === active ? shownFilter.kind : 'all') === kind
      ? 'Try Download all again.' : `Choose ${KINDS.find(([k]) => k === kind)![1]}, then try Download all again.`
    const progress = (done: number) => setGetting(active, {done, of: named.length})
    progress(0)
    report(`Preparing download for ${fileCount(named.length)}.`)
    try {
      const result = await gatherLibraryFiles(named, picture, progress, undefined, kind === 'all' ? undefined : downloadFilters.get(active)?.[1])
      if (!result.tooLarge && result.entries.length) {
        const href = URL.createObjectURL(zip(result.entries))
        const a = document.createElement('a')
        a.href = href
        a.download = `${(name || 'Bot').replace(/[/\\:]/g, '-')} files.zip`
        document.body.append(a)
        try {
          a.click()
        } finally {
          a.remove()
          setTimeout(() => URL.revokeObjectURL(href), 10000)
        }
      }
      const {text, visible} = libraryDownloadMessage(result, named.length, retry())
      report(text, visible)
    } catch {
      report(`Could not prepare the ZIP. ${retry()}`, true)
    } finally {
      setGetting(active, null)
    }
  }
  // On a phone (under 600) the open panel is a sheet over the conversation (styles/mobile.css), so
  // Show in conversation and a Turns row close it: the marked row is in view, not behind the sheet. It
  // goes first: the conversation under it takes no focus till it is gone (Shell.tsx sheet).
  useEffect(
    () =>
      onReveal(() => {
        if (matchMedia('(max-width: 599.98px)').matches) onClose?.()
      }, true),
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
    hold()
    back.current = true
    setSearching(false)
    setQuery('')
  }
  const searchEscape = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.nativeEvent.isComposing || e.defaultPrevented) return
    // Focus returns to Search. Keep a held Escape there, but leave a fresh press to the panel.
    if (!searching && !(e.repeat && e.currentTarget === searchButton.current)) return
    if (document.querySelector('[role=dialog]:not(.preview), [role=menu], [role=listbox], [data-rail-open]')) return
    e.preventDefault()
    e.stopPropagation()
    if (searching) closeSearch()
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
  // A tab opens at its top, not where the other one was scrolled to: right under the tabs, which stay where they were
  // pressed. What the oracle does here was not recorded.
  const body = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement | null>(null)
  useLayoutEffect(() => {
    const seen = body.current && barWidth(body.current, '--bar')
    return () => seen?.disconnect()
  }, [])
  useLayoutEffect(() => {
    // A new query or kind starts at the first match. In short windows the panel scrolls instead
    // of the list. Closing Search keeps the reader's place (closeSearch).
    if (back.current) return
    if (list.current) list.current.scrollTop = 0
    const b = body.current
    if (b) b.scrollTop = Math.min(b.scrollTop, b.querySelector<HTMLElement>('.who')?.offsetHeight ?? 0)
  }, [library, query, kind])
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
  // The list scrolls in itself in an ordinary window, so its bar is measured too. It is there only while it has an item.
  const listBar = useRef<ResizeObserver | null>(null)
  const listRef = useCallback((el: HTMLUListElement | null) => {
    list.current = el
    listBar.current?.disconnect()
    listBar.current = el && barWidth(el, '--own-bar')
  }, [])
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
  // The live page only: it saves prefs. `notify` is Settings' switch for every bot.
  const alerts = !!scene.onPref && !!active
  const notify = scene.prefs?.notify ?? true
  // A choice of alerts this browser did not keep opens More, for this page only: the rail's menu sends the person to the
  // Notifications card for the reason (TileMenu.tsx), and its Try again is there.
  const unkept = useMuteNotes().some((n) => n.item === active) && alerts
  useEffect(() => {
    if (unkept) setMore(true, false)
  }, [active, unkept])
  return (
    <aside className="details" aria-label="Conversation details" inert={!scene.panelOpen || covered} onKeyDown={read ? (e) => (e.target as Element).matches('[aria-label="Close"]') && pressOnce(e) : undefined}>
      {/* Replace the message, keeping its live region, so identical results can be announced again. */}
      {liveRoot &&
        createPortal(
          <span className="sr-only library-download-status" role="status" aria-live="polite" aria-atomic="true">
            {told.event > toldBefore && <span key={told.event}>{told.text}</span>}
          </span>,
          liveRoot,
        )}
      {resize && <PanelEdge {...resize} />}
      <header className="details-head">
        {/* The 1.11.1 Library picture starts at the tabs. We keep the gear and put Search beside it. */}
        {onGear && (
          <button ref={gearRef} className="close bot-gear" aria-label="Bot settings" onClick={onGear}>
            <Icon d="M8 5.8a2.2 2.2 0 1 1 0 4.4a2.2 2.2 0 1 1 0-4.4M6.19 2.81L6.86 1.12L9.14 1.12L9.81 2.81L11.59 3.84L13.39 3.57L14.53 5.55L13.40 6.97L13.40 9.03L14.53 10.45L13.39 12.43L11.59 12.16L9.81 13.19L9.14 14.88L6.86 14.88L6.19 13.19L4.41 12.16L2.61 12.43L1.47 10.45L2.60 9.03L2.60 6.97L1.47 5.55L2.61 3.57L4.41 3.84z" />
          </button>
        )}
        {/* Grok 1.3.0 (decision 0011, oracle-library): Library's header gains a Search button at its
            left, 36 round at 732,12 (the gear's place since 1.11.1; ours is 8 right of it). Unlike Close, the oracle draws its disc on a div (206: the raised
            ground, the hairline, the 90% glyph) and lays the button over it, clear, in white ink (209).
            Pressed, the field takes its place (760,13 194x34 in a 320 panel; ours starts at 776) and Close search sits at
            its right end (954,18 24x24). The field's look is not captured. */}
        {/* A phone's way to Find in the conversation (phone.css: drawn there alone). The sheet goes first, so Find is seen. */}
        {!library && (
          <button
            className="close convo-find"
            aria-label="Find in conversation"
            onClick={() => {
              onClose?.()
              window.dispatchEvent(new Event(FIND_EVENT))
            }}
          >
            <Icon d="M7 2.5a4.5 4.5 0 1 1 0 9a4.5 4.5 0 1 1 0-9M10.5 10.5l3 3" />
          </button>
        )}
        {library && !searching && (
          <div className="close lib-search">
            <Icon d="M7 2.5a4.5 4.5 0 1 1 0 9a4.5 4.5 0 1 1 0-9M10.5 10.5l3 3" />
            <button ref={searchButton} className="lib-search-hit" aria-label="Search" onKeyDown={searchEscape} onClick={() => (hold(), setSearching(true))} />
          </div>
        )}
        {library && !searching && keepable.length > 0 && (
          <button className="close lib-download" aria-label="Download all" aria-busy={!!getting || undefined} aria-disabled={!!getting || undefined} onClick={downloadAll}>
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
                searchEscape(e)
              }}
            />
            <button className="lib-search-close" aria-label="Close search" onKeyDown={searchEscape} onClick={closeSearch}>
              <Icon d="M5 5l6 6M11 5l-6 6" />
            </button>
          </>
        )}
        {/* The native label sits inside the button so a screen reader hears Close just once (1.11.1, film-close). */}
        <button className="close" aria-label="Close" onClick={onClose}>
          <span className="close-mark" title="Close" aria-hidden="true">
            <Icon d="M2.7 2.7l10.6 10.6M13.3 2.7L2.7 13.3" />
          </span>
        </button>
      </header>
      <div ref={body} className={library ? 'details-body lib' : 'details-body'} data-waits={waits ? '' : undefined}>
        <div className="who">
          <button className="who-face" aria-label="Edit Bot avatar" data-editing={scene.overlay === 'edit-avatar' || undefined} {...avatar.on}>
            <Face size={52} shape={openBot?.shape} colour={openBot?.colour} main={openBot?.main} />
            {/* The pencil's 14 pt box sits at the face's centre in every capture; it draws on
                hover and while the avatar editor is open (oracle-edit-avatar). */}
            <i className="who-pencil" aria-hidden="true">
              <Icon d="M11.3 1.5l3.2 3.2-9.8 9.8H1.5v-3.2zM9.15 3.65l3.2 3.2" />
            </i>
          </button>
          <Tooltip box={avatar.box} side="bottom">
            Edit avatar
          </Tooltip>
          <BotName key={active} id={active} name={name ?? ''} readOnly={between} onRename={onRename} picked={() => shows.current !== active} typedAs={scene.typedAs} />
        </div>
        {/* Always here, and empty but for the one moment a screen reader should hear of (emptied, above). */}
        <span className="sr-only library-told" role="status" aria-live="polite">{emptied && 'Pages, files, and apps this Bot makes show up here'}</span>
        <div className="tabs-row">
          <div ref={tabs} role="tablist" aria-label="Conversation details" className="tabs" onKeyDown={tabKey}>
            <button role="tab" id={`${ids}-activity`} aria-selected={!library} tabIndex={library ? -1 : 0} className="tab" onClick={() => pick('activity')}>
              Activity
            </button>
            {/* The dot is drawn by CSS (details.css); it and the number are said in the tab's name. */}
            <button role="tab" id={`${ids}-library`} aria-selected={library} tabIndex={library ? 0 : -1} className="tab" data-new={fresh > 0 || undefined} aria-label={count ? `Library, ${count} ${count === 1 ? 'item' : 'items'}${fresh ? `, ${fresh} new` : ''}` : undefined} onClick={() => pick('library')}>
              Library
            </button>
          </div>
          <span className="tabs-fade" />
        </div>
        {library ? (
          <div role="tabpanel" aria-busy={(waits && stored !== 'failed') || undefined} aria-labelledby={`${ids}-library`} className="tabpanel library" onKeyDown={searchEscape}>
            {/* None while the Library is empty, so a gate scene keeps the captured empty state. */}
            {listed.length > 0 && <KindFilter kind={kind} onPick={setKind} />}
            {getting && (
              <p className="library-getting" aria-hidden="true">
                Getting {Math.min(getting.done + 1, getting.of)} of {getting.of}
              </p>
            )}
            {note !== undefined && (
              <p className="library-note" aria-hidden="true">
                {note.replace(/(?:Choose \w+, then )?Try Download all again\.(?=(?: See MISSING\.txt in the ZIP for details\.)?$)/i, origin && origin[0] !== kind ? `Choose ${origin[1]}, then try Download all again.` : 'Try Download all again.')}
              </p>
            )}
            {(() => {
              // Search keeps an item when every word of the query is in its names or a link's address,
              // in any order, case and accents aside, as Connect apps' search does.
              const eligible = kind === 'all' ? listed : listed.filter((it) => kindOf(it) === kind)
              const shown = searchRows(eligible, query, (it) => it.terms ?? [it.name])
              // Even with other items already here, a later row can still satisfy the filter.
              const settled = !between && (stored === undefined || stored === 'known')
              // Nothing of this kind fits: what does in the whole Library is counted and offered, as Connect apps does.
              const elsewhere = shown.length === 0 && query.trim() !== '' && kind !== 'all' ? searchRows(listed, query, (it) => it.terms ?? [it.name]).length : 0
              if (shown.length === 0)
                return (
                  <div className="library-empty">
                    <div>
                      {/* No item, or none the query fits (Grok: No matches for "<query>" in curly
                          quotes; its look is not captured, so it takes the empty line's). */}
                      {settled && elsewhere === 0 && <p>{query ? `No matches for \u201c${query}\u201d` : listed.length > 0 ? `No ${kind} yet` : 'Pages, files, and apps this Bot makes show up here'}</p>}
                      {settled && elsewhere > 0 && (
                        <p>
                          {`No ${kind} match \u201c${query.trim()}\u201d`}
                          <button className="ca-elsewhere" onClick={() => {
                            setKind('all')
                            body.current?.querySelector<HTMLButtonElement>('.library-kind')?.focus() // All, as this button goes
                          }}>{`Show ${elsewhere} in All`}</button>
                        </p>
                      )}
                    </div>
                  </div>
                )
              return (
                <div className="library-card">
                  <ul ref={listRef} className="library-items" onKeyDown={listKey}>
                    {shown.map((it) => {
                      // A web link is a link: it opens its page in a new tab, and the list's arrows walk it as a row.
                      if (it.href)
                        return (
                          <li key={it.key}>
                            <a className="library-item" href={it.href} target="_blank" rel="noopener noreferrer" aria-label={openLabel(it)}>
                              <span className="library-thumb" aria-hidden="true">
                                <Icon d="M7 9a2.5 2.5 0 0 0 3.5 0l2.5-2.5a2.5 2.5 0 0 0-3.5-3.5l-1 1M9 7a2.5 2.5 0 0 0-3.5 0L3 9.5a2.5 2.5 0 0 0 3.5 3.5l1-1" />
                              </span>
                              <bdi className="library-name" title={it.name}>{it.name}</bdi>
                            </a>
                            <ShowIn name={it.name} bubble={it.bubble.key} />
                          </li>
                        )
                      // A picture opens in the viewer at its place in its message; a file as its card opens it.
                      const src = it.picture && picture?.(it.id ?? '')
                      const href = !it.picture && it.id && picture ? opened(picture(it.id), it.sent) : null
                      const press = it.picture
                        ? src && view && picture ? (e: MouseEvent<HTMLButtonElement>) => view({ids: it.bubble.images!, names: it.bubble.imageNames ?? [], kinds: it.bubble.imageKinds, at: it.at, picture, from: e.currentTarget}) : undefined
                        : href ? (e: MouseEvent<HTMLButtonElement>) => (isPdf(it.name) ? window.open(href, '_blank', 'noopener,noreferrer') : setReading({key: it.key, href, from: e.currentTarget})) : undefined
                      return (
                        <li key={it.key}>
                          <button className="library-item" aria-label={openLabel(it)} disabled={!press} onClick={press} onKeyDown={pressOnce}>
                            <span className="library-thumb" aria-hidden="true">
                              {src ? <img src={src} alt="" loading="lazy" /> : <Icon d="M4 2.5h5l3 3v8H4zM9 2.5v3h3" />}
                            </span>
                            <bdi className="library-name" title={it.name}>{it.name}</bdi>
                          </button>
                          <ShowIn name={it.name} bubble={it.bubble.key} />
                        </li>
                      )
                    })}
                  </ul>
                </div>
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
                <Row icon={<Icon d="M8 1.1a6.9 6.9 0 1 1 0 13.8 6.9 6.9 0 0 1 0-13.8zM8 4.6V8H4.6" />} label="Create a routine" onClick={() => setRoutineNoted(true)} note={routineNoted ? 'Create a routine is not in BarkBot yet' : undefined} />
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
                    <span className="thumb" style={tint ? ({'--bot': tint} as CSSProperties) : undefined}>
                      {scene.computer === 'Unreachable' ? (
                        <Icon d="M3 3l10 10M5.5 5.5A4 4 0 0 0 8 12.5M10.5 10.5A4 4 0 0 0 8 3.5" />
                      ) : scene.computer === 'Asleep' ? (
                        // Asleep, the face breathes and three z's rise from its top right, as in every
                        // 1.3.0 capture of the card (details.css .sleeper; scripts/lib/computer-zzz.mjs).
                        <span className="sleeper" aria-hidden="true">
                          <span className="sleeper-face"><Face size={20} asleep shape={openBot?.shape} colour={openBot?.colour} main={openBot?.main} /></span>
                          <span className="sleeper-z z1" />
                          <span className="sleeper-z z2" />
                          <span className="sleeper-z z3" />
                        </span>
                      ) : (
                        <Face size={20} shape={openBot?.shape} colour={openBot?.colour} main={openBot?.main} />
                      )}
                    </span>
                  </button>
                </li>
              </Section>
            )}
            {scene.voice && (
              <Section title="Voice chat">
                <VoicePick voice={scene.voice.voice} off={between} open={scene.overlay === 'voice-picker' || scene.overlay === 'language-picker'} />
              </Section>
            )}
            {/* Our own cards, folded together. A gate scene has none of them, so it has no line. */}
            <More id={active} alerts={alerts} notify={notify} any={() => alerts || openWork(bubbles).length > 0 || turns(bubbles, tools, undefined, working, 0).total > 0}>
              {() => (
                <>
                  {/* The live page only (it saves prefs; a gate scene keeps the captured cards). */}
                  {alerts && <BotAlerts id={active} notify={notify} />}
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
                          <Row key={w.key} icon={<Icon d={w.kind === 'commit' ? 'M1.5 8h4M10.5 8h4M5.5 8a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0' : 'M4.5 3v10M11.5 9v4M4.5 3a1.5 1.5 0 1 1 0 .01M11.5 9V6a2 2 0 0 0-2-2H7'} />} label={w.label} end={w.label.slice(w.label.indexOf(' '))} href={w.href} after={<ShowIn name={w.label} bubble={w.bubble} />} />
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
                </>
              )}
            </More>
          </div>
        )}
      </div>
      {reading && read && <TextFile name={read.name} size={read.bubble.files![read.at].size} href={reading.href} from={reading.from} onClose={() => setReading(null)} />}
    </aside>
  )
}

// More: whether the line stands open, one choice for every bot, kept in this browser. A browser that keeps nothing
// holds it for the page's life.
const MORE_KEY = 'barkbot.panelMore'
let moreNow: boolean | undefined
const moreTold = new Set<() => void>()
const moreOpen = (): boolean => {
  if (moreNow === undefined) {
    try {
      moreNow = window.localStorage.getItem(MORE_KEY) === 'open'
    } catch {
      moreNow = false
    }
  }
  return moreNow
}
const hearMore = (f: () => void) => {
  moreTold.add(f)
  return () => void moreTold.delete(f)
}
function setMore(open: boolean, keep: boolean) {
  moreNow = open
  if (keep) {
    try {
      window.localStorage.setItem(MORE_KEY, open ? 'open' : 'closed')
    } catch {}
  }
  moreTold.forEach((f) => f())
}

// The line over our own cards (the real app has none of them): closed until it is pressed, and nothing at all with no
// card under it. Closed, it says when this bot's notifications are off, or a person would wonder why nothing is heard.
function More({id, alerts, notify, any, children}: {id: string; alerts: boolean; notify: boolean; any: () => boolean; children: () => ReactNode}) {
  const open = useSyncExternalStore(hearMore, moreOpen, () => false)
  const [perm] = useNotifyPermission()
  const muted = useMuted().includes(id)
  if (!any()) return null
  const quiet = open || !alerts ? null : !notify || muted ? 'Notifications off' : perm === 'denied' ? 'Notifications blocked' : null
  return (
    <>
      <ul className="card">
        <li>
          <button className="row more-row" aria-expanded={open} onClick={() => setMore(!open, true)}>
            <span className="row-label">
              <span>More</span>
              {quiet && <span className="more-quiet">{quiet}</span>}
            </span>
            <span className="row-chevron">
              <Icon d="M4 6l4 4 4-4" />
            </span>
          </button>
        </li>
      </ul>
      {open && children()}
    </>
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
// with no readable time (one just sent before the page's clock stamped it): no words, never "Invalid Date".
// A row shows its name alone, as 1.11.1's; the time is in what a screen reader hears of it, so there two files of one name tell apart.
const cameAt = (it: LibraryItem): string | null => {
  const d = it.bubble.at ? new Date(it.bubble.at) : null
  if (!d || !Number.isFinite(d.getTime())) return null
  return `${dayWord(d, new Date())} ${d.toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'})}`
}
const openLabel = (it: LibraryItem): string => {
  const when = cameAt(it)
  return when ? `Open ${it.name}, ${when}` : `Open ${it.name}`
}

// The conversation's pictures and files, newest first: later messages first, and within a message
// its last item first. A picture is named as it was sent ("image" when it has no name). Files of one
// message that share a name read numbered, as their cards do (fileNumbers.ts); `sent` is the name
// as sent, which the file still opens and downloads under. A reply's web links (links.ts) follow its
// files, by their words or host and path; one linked again keeps its newest place only.
type LibraryItem = {key: string; name: string; sent: string; id?: string; href?: string; terms?: string[]; picture: boolean; bubble: Bubble; at: number}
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
    // Keep the focused row when a newer reply links the same page.
    if (b.role === 'assistant') linksOf(b).forEach((l, i) => all.push({key: `link:${l.href}`, name: l.name, sent: l.name, href: l.href, picture: false, bubble: b, at: i}))
  }
  // Only the newest row is shown. Collect the other names on that fresh row, never on a cached link.
  const pages = new Map<string, Set<string>>()
  const rows = all.reverse().filter((it) => {
    if (!it.href) return true
    const names = pages.get(it.href)
    if (names) {
      names.add(it.name)
      return false
    }
    pages.set(it.href, new Set([it.name]))
    return true
  })
  for (const it of rows) if (it.href) it.terms = [it.href, ...pages.get(it.href)!]
  return rows
}

// Library's filters, and the kind of each item.
const KINDS = [['all', 'All'], ['pictures', 'Pictures'], ['files', 'Files'], ['links', 'Links']] as const
type Kind = (typeof KINDS)[number][0]
const downloadFilters = new Map<string, (typeof KINDS)[number]>()
let shownFilter: {bot: string; kind: Kind} | undefined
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

// Where a person is in the Library's list. Between 600 and 791 wide with Search open the list has no scroll of its own while a line of a
// download stands over it (library.css), and the panel scrolls; the one that takes over starts at its top. So what was looked at is
// noted before the change and put back after it, as far down the window as it stood: the row with the focus where that is in
// sight, else the first row in sight. `top` is null where nothing was scrolled: then the row is only kept in sight.
type Place = {list: HTMLElement; own: boolean; row: Element; top: number | null}
const scrollsItself = (list: HTMLElement) => getComputedStyle(list).overflowY !== 'visible'
/** What of the list can be seen: from under the tabs, which stay, to the foot of what scrolls. */
function sightOf(list: HTMLElement): {box: HTMLElement; top: number; bottom: number} | null {
  const body = list.closest<HTMLElement>('.details-body')
  if (!body) return null
  const box = scrollsItself(list) ? list : body
  const {top, bottom} = box.getBoundingClientRect()
  return {box, top: Math.max(top, body.querySelector('.tabs-row')?.getBoundingClientRect().bottom ?? top), bottom}
}
function placeIn(list: HTMLElement | null): Place | null {
  if (!list) return null
  const sight = sightOf(list)
  if (!sight) return null
  const seen = (row: Element) => {
    const r = row.getBoundingClientRect(), middle = (r.top + r.bottom) / 2
    return middle > sight.top && middle < sight.bottom
  }
  const scrolled = sight.box.scrollTop > 0
  const on = document.activeElement?.closest('.library-items > li')
  const row = on && list.contains(on) && seen(on) ? on : scrolled ? [...list.children].find(seen) : undefined
  return row ? {list, own: scrollsItself(list), row, top: scrolled ? row.getBoundingClientRect().top : null} : null
}
function putBack({list, own, row, top}: Place) {
  if (!row.isConnected || scrollsItself(list) === own) return
  const sight = sightOf(list), r = row.getBoundingClientRect()
  if (sight) sight.box.scrollTop += r.top - Math.max(sight.top, Math.min(top ?? r.top, sight.bottom - r.height))
}

// The width a box's scroll bar takes, kept in `name` on it (details.css): its inside changes as the bar comes or goes, seen
// before it is drawn.
function barWidth(box: HTMLElement, name: string): ResizeObserver {
  const seen = new ResizeObserver(() => box.style.setProperty(name, `${box.offsetWidth - box.clientWidth}px`))
  seen.observe(box)
  return seen
}

// The Bot name field, as traces/2026-11-09-rename.json shows it. A click puts the caret where it
// lands (no select-all). Enter saves and leaves the field (focus on body); Escape puts the old
// name back and leaves it; a click elsewhere saves (focus goes where the click went). An empty
// name, or one of only invisible characters (blankName), is never saved: the old one comes back.
// Command and a digit, or Back, with the cursor still in the field saves as a click elsewhere does. What is typed after Back is
// saved by Enter or by leaving the field only.
// Every name goes with the mark of the page it was typed on (`typedAs`, chat/rename-again.ts), and the server saves it only when its
// own is the same. With no mark known it is not saved: a line says so when the field was left, and it still shows what was typed;
// Command and a digit, or Back, puts the old name back.
// `picked`: whether another bot was picked in this same page, which takes this field away at the press.
function BotName({id, name, readOnly, onRename, picked, typedAs}: {id: string; name: string; readOnly?: boolean; onRename?: (name: string) => void; picked: () => boolean; typedAs?: Scene['typedAs']}) {
  const [draft, setDraft] = useState(name)
  const cancelled = useRef(false)
  const box = useRef<HTMLInputElement>(null)
  // The mark of the page on which something was typed that is not saved yet; null: it was not known, or a newer read brought another.
  // undefined: nothing was typed. The way out never saves what an untouched field showed before over a newer name.
  const typed = useRef<string | null | undefined>(undefined)
  // A cached conversation can refresh with a new name for the same bot. Leave an edit in progress alone.
  useLayoutEffect(() => {
    if (typed.current === undefined) setDraft(name)
  }, [name])
  // The mark of the page the field came with, for what was put in it with no change heard, as before the page's code ran.
  const first = useRef(typedAs?.account ?? null)
  const wentBack = useRef(false)
  // The mouse or a finger put the focus here, not the keyboard: then the field draws no ring (details.css).
  const [pressed, setPressed] = useState(false)
  // Saves what the field holds, not `draft`: the same native change event can update draft
  // after this closure was made, and the field is what the person sees.
  const save = (field: HTMLInputElement, account: string | null) => {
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
    if (next === name) return
    typedAs?.note(id, next, account)
    onRename?.(next)
  }
  // On the way out. With no mark known the old name comes back, so that nothing sends this one later either.
  const go = (field: HTMLInputElement, account: string | null) => {
    if (account) return save(field, account)
    field.value = name
    setDraft(name)
  }
  // As last drawn, so it is this field's own bot that is named, also when another is picked.
  const goNow = useRef(go)
  goNow.current = go
  useLayoutEffect(() => {
    const field = box.current
    const keep = () => {
      const account = typed.current
      if (!field || account === undefined || wentBack.current) return
      typed.current = undefined
      goNow.current(field, account)
    }
    // Back saves at the press: the next page is read first, and that read can fail.
    const back = () => {
      keep()
      wentBack.current = true
    }
    window.addEventListener('popstate', back, {capture: true})
    return () => {
      window.removeEventListener('popstate', back, {capture: true})
      // A bot picked by key takes the field away with the cursor in it: React says no blur then. A page that goes by itself saves nothing.
      if (picked()) keep()
    }
  }, [])
  return (
    <input
      ref={box}
      className="who-name"
      data-pressed={pressed ? '' : undefined}
      onPointerDown={() => setPressed(true)}
      aria-label="Bot name"
      title={draft || undefined}
      readOnly={readOnly}
      maxLength={200}
      value={draft}
      onChange={(e) => {
        const account = typedAs?.account ?? null
        typed.current = typed.current === undefined || typed.current === account ? account : null
        setDraft(e.target.value)
      }}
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
        // Another window in front takes the focus for a while; the field is still the one that has it here.
        if (document.activeElement !== e.currentTarget) setPressed(false)
        const account = typed.current === undefined ? first.current : typed.current
        typed.current = undefined
        if (cancelled.current) cancelled.current = false
        else save(e.currentTarget, account)
      }}
    />
  )
}

// The width a drag on the panel's edge may give (--details), and the one it starts at.
export const PANEL_WIDTH = {min: 280, max: 560, start: 320}

// The panel's left edge: a separator that draws nothing until hovered or focused. A drag moves the
// edge (left is wider), Left and Right step 16, Home gives 280 and End the most that fits (up to 560),
// a double-click puts back 320 (Shell clamps 280..560).
// A narrow window draws the panel narrower than the width kept (base.css --panel): the rail's 88 and the conversation's
// 424 come first. The edge is moved, held and said by the width drawn; a drag or key that moves nothing keeps the kept one.
const panelRoom = () => Math.min(PANEL_WIDTH.max, window.innerWidth - 88 - 424)
function PanelEdge({width, set, drag}: {width: number; set: (w: number) => void; drag: (on: boolean) => void}) {
  const [room, setRoom] = useState(PANEL_WIDTH.max)
  useEffect(() => {
    const read = () => setRoom(panelRoom())
    read()
    window.addEventListener('resize', read)
    return () => window.removeEventListener('resize', read)
  }, [])
  const drawn = Math.min(width, room)
  // A move or key can arrive before the resize has rendered. Read the limit at the event.
  const hold = (w: number, limit: number) => Math.min(limit, Math.max(PANEL_WIDTH.min, Math.round(w)))
  const here = (x: number, limit = panelRoom(), kept = width) => ({x, last: x, width: Math.min(kept, limit), kept, room: limit})
  const from = useRef<ReturnType<typeof here> | null>(null)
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
      aria-valuenow={drawn}
      aria-valuemin={PANEL_WIDTH.min}
      aria-valuemax={room}
      tabIndex={0}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        from.current = here(e.clientX)
        drag(true)
      }}
      onPointerMove={(e) => {
        if (!from.current) return
        const limit = panelRoom()
        // Start again at the last pointer position, even if the preceding move has yet to render.
        if (from.current.room !== limit) from.current = here(from.current.last, limit, from.current.kept)
        from.current.last = e.clientX
        const to = hold(from.current.width + from.current.x - e.clientX, limit)
        if (to !== Math.min(from.current.kept, limit)) set((from.current.kept = to))
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onDoubleClick={() => set(PANEL_WIDTH.start)}
      onKeyDown={(e) => {
        const limit = panelRoom(), current = Math.min(width, limit)
        const to = ({ArrowLeft: current + 16, ArrowRight: current - 16, Home: PANEL_WIDTH.min, End: limit} as Record<string, number | undefined>)[e.key]
        if (to === undefined || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
        e.preventDefault()
        const next = hold(to, limit)
        if (next !== current) set(next)
      }}
    />
  )
}
