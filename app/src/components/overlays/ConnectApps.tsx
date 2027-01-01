// Connect apps, look only (fixtures/states/oracle-connect-apps.json, Grok Bot 1.3.0, decision 0011; first built on 1.2.3). Nothing here acts
// outside the page (0005): Open and Connect act on nothing yet; a press on either says so in one quiet line under
// the app's name (a polite status, gone after a few seconds or the next press), and Close and Escape close the view (an Escape in a
// search with words empties it first, the view open). Your plugins, More and View all act on nothing yet either; a press on one says
// so in one quiet line on the title row (above the list once scrolled), gone the same way; on a phone the line is drawn
// under what was pressed (Near). The search and a category narrow the apps shown (All with an empty query is the capture), with one
// line when none is left (a search with matches in All offers them there: Show 2 in All picks All); a hidden polite status says how many apps are left (or that none is) about 400 ms after the
// search or category last changed, so each letter is not read, and says nothing on open. The connected count is a length only in the fixture (O2), so a placeholder bar.
//
// `today` is the day the Calendar tile shows (the oracle's tile shows the current day): a scene
// passes the captured day (Scene.apps), the live page shows today. The capture had Calendar's and
// Contacts' Connect under way (a spinner, faded); ours draws no under-way look, since Connect does
// nothing yet (0005) and a scene may only show what the live page can draw.
//
// Bot templates (ours): a press opens a short list of starting bots under it (a menu; the overlay host
// walks its rows; Down on the button opens it too, as the Language and Theme lists); a pick fills Create new Bot with the bot's name (onTemplate) and makes
// nothing; after Create its opening words (`first`) lie unsent in the new bot's Prompt. Escape, a second press or a click elsewhere closes the list, the view open.
// The mouse lights a row only when a person moves it or turns the wheel (litRow.ts).
import {useEffect, useRef, useState, type KeyboardEvent} from 'react'
import {Icon} from '../Composer'
import {useLitRow} from '../litRow'
import {appCategories, appSections, filterSections, labelledConnect, pluginAvatars, type App} from './data'
import {APP, CATEGORY, SECTION, fit} from './fit'
import {Art} from './Art'

const x = <Icon d="M4 4l8 8M12 4l-8 8" />
const chevronDown = <Icon d="M4.5 6.5L8 10l3.5-3.5" />
export type BotTemplate = {name: string; does: string; first: string}
export const botTemplates: BotTemplate[] = [
  {name: 'Planner', does: 'Plans your day and keeps a short to-do list', first: 'Help me plan today. Ask what I have on, then give me a short list in order.'},
  {name: 'Writer', does: 'Drafts and tightens emails, notes and posts', first: 'I will paste some writing. Tighten it, keep my voice, and say what you changed.'},
  {name: 'Researcher', does: 'Reads up on a topic and sums it up with links', first: 'I want to learn about something. Ask me what, then sum it up in a few lines with links.'},
  {name: 'Coder', does: 'Helps with code in a project on this computer', first: 'Help me with some code on this computer. Ask which project and what I want done first.'},
  {name: 'Tutor', does: 'Explains a subject step by step, with questions', first: 'Teach me something step by step. Ask what I want to learn and what I know already.'},
]
const Bar = ({w, h = 10}: {w: number | string; h?: number}) => <span className="ph" style={{width: w, height: h}} />

// This Mac's tiles: a plain white glyph of our own on the captured colour; Calendar shows the day, and
// Reminders three rows of a coloured dot and a grey line, as captured (on its white tile a white glyph
// did not show).
const macGlyphs: Record<string, string> = {
  Messages: 'M12 4.5c4.4 0 8 2.9 8 6.5s-3.6 6.5-8 6.5c-1 0-2-.2-2.9-.5L5 18.5l1.2-3.4C4.8 13.9 4 12.5 4 11c0-3.6 3.6-6.5 8-6.5z',
  Notes: 'M6 4.5h12v15H6zM8.5 9h7M8.5 12h7M8.5 15h4',
  Location: 'M19 5L4.5 11l6.5 2 2 6.5z',
  Contacts: 'M12 5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM5 19.5c.8-3.2 3.6-5 7-5s6.2 1.8 7 5',
}

function Day({today}: {today: Date}) {
  return (
    <span className="ca-day">
      <span>{today.toLocaleDateString('en-US', {weekday: 'short'})}</span>
      <span>{today.getDate()}</span>
    </span>
  )
}

// oracle-connect-apps span 493-502: rows 25 x 5, 8 apart, each a 5 pt dot and a 17 x 1 line 3 to its right.
const reminderDots = ['rgb(0, 122, 255)', 'rgb(255, 59, 48)', 'rgb(255, 149, 0)']
function Reminders() {
  return (
    <span className="ca-rem" aria-hidden="true">
      {reminderDots.map((c) => (
        <span key={c}>
          <span style={{background: c}} />
          <span />
        </span>
      ))}
    </span>
  )
}

// Art (./Art.tsx): a plain square where the oracle draws an app's logo (O2: never the logo itself), at the captured box.

function AppRow({app, mac, today, note, onPress}: {app: App; mac?: boolean; today: Date; note: boolean; onPress: () => void}) {
  const action = app.action ?? 'Connect'
  return (
    <li className="ca-app">
      <button aria-label={`Open ${app.name}`} className={mac ? 'ca-open ca-open-mac' : 'ca-open'} onClick={onPress}>
        <span className={mac ? 'ca-tile ca-tile-mac' : 'ca-tile'} style={app.tile ? {background: app.tile} : undefined}>
          {app.art && <Art box={app.art} />}
          {app.name === 'Calendar' ? (
            <Day today={today} />
          ) : app.name === 'Reminders' ? (
            <Reminders />
          ) : (
            mac &&
            macGlyphs[app.name] && (
              <svg className="ca-glyph" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                <path d={macGlyphs[app.name]} />
              </svg>
            )
          )}
        </span>
        <span className="ca-name">
          {mac ? (
            <>
              <span>{app.name}</span>
              <span className="ca-desc">{app.desc}</span>
            </>
          ) : (
            <span>
              <span style={fit(APP, app.name)}>{app.name}</span>
            </span>
          )}
        </span>
      </button>
      <span className="ca-action">
        {/* The label is the captured one, which the comparison with the recording reads; which app it is, a screen reader has beside it. */}
        <button aria-label={labelledConnect.has(app.name) ? `Connect ${app.name}` : undefined} aria-description={labelledConnect.has(app.name) ? undefined : app.name} className="ca-connect" onClick={onPress}>
          <span>
            <span>
              {action}
            </span>
          </span>
        </button>
      </span>
      {note && <p role="status" aria-live="polite" className="ca-note">{`${app.name} can\u2019t be connected from BarkBot yet`}</p>}
    </li>
  )
}

// The title row's line once more, for the eye on a phone (styles/views.css): the title row's own is the one that is read aloud.
const Near = ({name}: {name: string}) => <p aria-hidden="true" className="ca-note ca-note-near">{`${name} is not in BarkBot yet`}</p>

export function ConnectApps({onClose, today, onTemplate}: {onClose?: () => void; today?: string; onTemplate?: (t: BotTemplate) => void}) {
  const [templates, setTemplates] = useState(false)
  const templatesButton = useRef<HTMLButtonElement>(null)
  const templatesMenu = useRef<HTMLDivElement>(null)
  const lit = useLitRow(templates)
  useEffect(() => {
    if (templates) templatesMenu.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus()
  }, [templates])
  const [category, setCategory] = useState('All')
  const [query, setQuery] = useState('')
  const [scrolled, setScrolled] = useState(false)
  // The app whose Connect or Open was pressed last, or the control (Your plugins, More, View all) that
  // was (a fresh object each press, so the timer restarts). Any press in the view clears it first, so a
  // press elsewhere takes it away.
  const [note, setNote] = useState<{name: string; control?: boolean} | null>(null)
  const notYet = (name: string) => () => setNote({name, control: true})
  const near = (name: string) => note?.control && note.name === name && <Near name={name} />
  useEffect(() => {
    if (!note) return
    const t = setTimeout(() => setNote(null), 4000)
    return () => clearTimeout(t)
  }, [note])
  const cats = useRef<(HTMLButtonElement | null)[]>([])
  // The category row is one Tab stop (the pressed one); Left, Right, Home and End walk it and press
  // what they reach, as a click does. More is not a category and keeps its own stop.
  const walk = (e: KeyboardEvent, i: number) => {
    const last = appCategories.length - 1
    const keys: Record<string, number> = {ArrowRight: i === last ? 0 : i + 1, ArrowLeft: i === 0 ? last : i - 1, Home: 0, End: last}
    const to = keys[e.key]
    if (to === undefined) return
    e.preventDefault()
    setCategory(appCategories[to])
    cats.current[to]?.focus()
  }
  const sections = filterSections(appSections, query, category)
  const left = sections.reduce((n, s) => n + s.apps.length, 0)
  const empty = query.trim() ? `No apps match \u201c${query.trim()}\u201d` : `No apps in ${category}`
  const count = left === 0 ? empty : `${left} app${left === 1 ? '' : 's'}`
  // A search that leaves nothing in the picked category counts its matches in All, so the empty line
  // can offer them: one press picks All (and moves the focus to it, as the button goes).
  const elsewhere = left === 0 && query.trim() !== '' && category !== 'All'
    ? filterSections(appSections, query, 'All').reduce((n, s) => n + s.apps.length, 0) : 0
  // Silent until the search or category changes from what the view opened on (a re-run with the same
  // pair, as React's dev mount does, says nothing); then the count, once the changes stop for 400 ms.
  const [said, setSaid] = useState('')
  const shown = useRef({query, category})
  useEffect(() => {
    if (shown.current.query === query && shown.current.category === category) return
    shown.current = {query, category}
    const t = setTimeout(() => setSaid(count), 400)
    return () => clearTimeout(t)
  }, [query, category, count])
  const day = today ? new Date(`${today}T12:00:00`) : new Date()
  return (
    <>
      <div className="scrim" />
      <div role="dialog" tabIndex={-1} aria-modal="true" aria-label="Connect apps" className="view connect-apps" onClickCapture={(e) => {
        setNote(null)
        if (!(e.target as Element).closest('.ca-templates, .ca-templates-menu')) setTemplates(false)
      }}>
        <button aria-label="Close dialog" className="view-close ca-close" onClick={onClose}>
          <span>{x}</span>
        </button>
        <div className="ca-head" />
        <div className="view-scroll" onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 0)}>
          <div className="ca-body">
            <div className="ca-title">
              <h2>Connect apps</h2>
              <div className="ca-plugins-wrap">
                <button aria-label="Your plugins" className="ca-plugins" onClick={notYet('Your plugins')}>
                  <span className="ca-stack">
                    {pluginAvatars.map((a, i) => (
                      <span key={i}>
                        <span style={{background: a.tile}}>
                          <Art box={a.art} dark={a.dark} />
                        </span>
                      </span>
                    ))}
                  </span>
                  {/* A gate scene (`today`) keeps the captured length; the live page says what the button is. */}
                  {today ? <Bar w={71.3} /> : <span>Your plugins</span>}
                  <Icon d="M6 4l4 4-4 4" />
                </button>
              </div>
              {note?.control && <p role="status" aria-live="polite" className="ca-note ca-note-view" data-scrolled={scrolled || undefined}>{`${note.name} is not in BarkBot yet`}</p>}
              {near('Your plugins')}
            </div>
            <div className="ca-tools">
              <div className="ca-search-row">
                <div className="ca-search">
                  <Icon d="M7 2.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zM10.25 10.25L13.5 13.5" />
                  <input role="combobox" aria-expanded="false" aria-label="Search across apps and skills" placeholder="Search across apps and skills" value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      // Escape empties a search first and keeps the view; on an empty field it closes the view
                      // (the overlay host's Escape). An input method's Escape drops its word only.
                      if (e.key !== 'Escape' || e.nativeEvent.isComposing || query === '') return
                      e.preventDefault()
                      e.stopPropagation()
                      setQuery('')
                    }}
                  />
                </div>
                <button ref={templatesButton} aria-haspopup="menu" aria-expanded={templates} className="ca-templates" onClick={() => setTemplates((o) => !o)}
                  onKeyDown={(e) => {
                    if (templates || e.key !== 'ArrowDown' || e.nativeEvent.isComposing || e.metaKey || e.ctrlKey || e.shiftKey) return
                    e.preventDefault()
                    setTemplates(true)
                  }}>
                  <span className="ca-templates-icon">
                    {/* The oracle's glyph box is 27.6 on the 18 slot's centre (svg 375); the drawing keeps the 16 grid's scale. */}
                    <svg className="icon ca-templates-glyph" viewBox="-5.8 -5.8 27.6 27.6" width="27.6" height="27.6" aria-hidden="true">
                      <path d="M3 3h4v4H3zM9 3h4v4H9zM3 9h4v4H3zM9 9h4v4H9z" />
                    </svg>
                  </span>
                  Bot templates
                  <span className="ca-templates-chev">{chevronDown}</span>
                </button>
                {templates && (
                  <div ref={templatesMenu} role="menu" tabIndex={-1} aria-label="Bot templates" className="menu ca-templates-menu"
                    onKeyDown={(e) => {
                      // Escape closes the list only (taken, so the overlay host keeps the view open).
                      if (e.key !== 'Escape' || e.nativeEvent.isComposing) return
                      e.preventDefault()
                      e.stopPropagation()
                      setTemplates(false)
                      templatesButton.current?.focus()
                    }}>
                    {botTemplates.map((t) => (
                      <div key={t.name} role="menuitem" tabIndex={-1} className="ca-template" {...lit}
                        onClick={() => {
                          setTemplates(false)
                          onTemplate?.(t)
                        }}>
                        <span className="ca-template-name">{t.name}</span>
                        <span className="ca-template-does">{t.does}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <span role="status" aria-live="polite" className="sr-only ca-count">{said}</span>
              <div role="group" aria-label="Plugin categories" className="ca-cats">
                {appCategories.map((c, i) => (
                  <button key={c} ref={(b) => { cats.current[i] = b }} aria-pressed={c === category} tabIndex={c === category ? 0 : -1} className="ca-cat" style={fit(CATEGORY, c)} onClick={() => setCategory(c)} onKeyDown={(e) => walk(e, i)}>
                    {c}
                  </button>
                ))}
                <button className="ca-cat" style={fit(CATEGORY, 'More')} onClick={notYet('More')}>
                  More
                  <span>{chevronDown}</span>
                </button>
                {near('More')}
              </div>
            </div>
            <div className="ca-sections">
              {sections.length === 0 && (
                <p className="ca-empty">
                  {empty}
                  {elsewhere > 0 && (
                    <button className="ca-elsewhere" onClick={() => {
                      setCategory('All')
                      cats.current[0]?.focus()
                    }}>{`Show ${elsewhere} in All`}</button>
                  )}
                </p>
              )}
              {sections.map((s) => (
                <section key={s.title}>
                  <div className="ca-sec-head">
                    <h3 style={fit(SECTION, s.title)}>{s.title}</h3>
                    {s.viewAll && <button className="ca-viewall" onClick={notYet('View all')}>View all</button>}
                    {s.viewAll && near('View all')}
                  </div>
                  <ul className="ca-grid">
                    {s.apps.map((a) => (
                      <AppRow key={a.name} app={a} mac={s.mac} today={day} note={!note?.control && note?.name === a.name}
                        onPress={() => setNote({name: a.name})} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
