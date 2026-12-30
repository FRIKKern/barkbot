// Settings, as captured on Grok Bot 1.3.0 (decision 0011; first built on 1.2.3): the General page (item F13, fixtures/states/oracle-settings.json)
// and the pages beside it (F14, SettingsPages.tsx). Look only (0005): nothing here acts outside the page.
// The owner's name, e-mail, photo and promo copy are lengths only in the fixtures, so they show as
// plain placeholders of the captured size, never text. Vault and Usage & billing are never captured
// (O2): their tabs show their own heading and one plain line that they are not in BarkBot yet.
import {useContext, useEffect, useId, useRef, useState, type KeyboardEvent} from 'react'
import {Icon} from '../Composer'
import {searchRows, settingsSections} from './data'
import {SETTINGS, fit} from './fit'
import {askToNotify, useNotifyPermission} from '../../chat/notify'
import {Bar, GroupHead, PlainRow, SceneText, Select, SettingRow, Switch, SwitchNote, SwitchState, chevronDown, info, useNotYet, x} from './SettingsParts'
import {MicTest} from './MicTest'
import {RailBots} from './RailBots'
import {arrange, useRailOrder} from '../../chat/railOrder'
import {pages, type PageProps} from './SettingsPages'
import {filler} from '../../chat/turn'
import {Art} from './Art'
import type {Prefs} from '../../chat/settings'
import type {SceneBot} from '../Shell'
import {THEMES, followTheme, pickTheme, readTheme, type Theme} from '../../chat/theme'
import {TEXT_SIZES, followTextSize, pickTextSize, readTextSize, type TextSize} from '../../chat/text-size'

// The switches that act (General's, Updates' Automatic updates), by label: their positions are the account's kept ones (prefs) and
// a flip saves one (onPref). The Computer page's three steer nothing, so they do not flip (SettingsPages.tsx).
const kept: Record<string, keyof Prefs> = {'Send with ⌘↵': 'sendWithCmdEnter', 'Check spelling while typing': 'spellCheck', 'Desktop notifications': 'notify', 'Automatic updates': 'autoUpdates'}
const standing = (prefs?: Prefs): Record<string, boolean> => (prefs ? Object.fromEntries(Object.entries(kept).map(([label, field]) => [label, prefs[field]])) : {})

// Desktop notifications (live page only, below the captured view): on, a reply or ask heard while
// BarkBot is away notifies (chat/notify.ts); off, none does. Switching it on asks the browser at once
// (a press is the gesture it wants). While the browser has not allowed it yet the switch alone would
// pretend: a quiet line under the label says so, read again when an ask settles, the browser's
// permission changes or the window takes the focus back. Blocked, or in a browser that cannot show any, the row is that one line instead.
const NOTIFY = 'Desktop notifications'
function NotifyRow() {
  const kept = useContext(SwitchState)
  const on = kept?.flipped[NOTIFY] ?? true
  const [perm, reread] = useNotifyPermission()
  // An answer that changes the row's shape redraws its switch: one that had the focus keeps it.
  const row = useRef<HTMLDivElement>(null)
  const refocus = useRef(false)
  useEffect(() => {
    if (refocus.current) row.current?.querySelector<HTMLElement>('[role=switch]')?.focus()
    refocus.current = false
  }, [perm])
  const onFlip = (next: boolean) => {
    if (next)
      void askToNotify().then(() => {
        const had = document.activeElement
        refocus.current = !had || had === document.body || !!row.current?.contains(had)
        reread()
      })
  }
  if (perm === 'denied' || perm === 'none')
    return (
      <div className="set-prow">
        <div>
          <div className="set-plabel">
            <span>{NOTIFY}</span>
          </div>
          <span role="status" className="set-desc">
            {perm === 'none' ? 'This browser cannot show notifications from BarkBot' : "Blocked for BarkBot in this browser's site settings"}
          </span>
        </div>
      </div>
    )
  // Not answered yet: one shape whichever way the switch is (a flip keeps its focus); the line shows while on.
  if (perm === 'default')
    return (
      <div className="set-prow" ref={row}>
        <div>
          <div className="set-plabel">
            <span>{NOTIFY}</span>
          </div>
          <span role="status" className="set-desc">
            {on ? 'Not allowed by the browser yet' : ''}
          </span>
        </div>
        <div>
          <Switch label={NOTIFY} onFlip={onFlip} />
        </div>
      </div>
    )
  return (
    <div ref={row}>
      <SettingRow label={NOTIFY} short>
        <Switch label={NOTIFY} onFlip={onFlip} />
      </SettingRow>
    </div>
  )
}

const sectionIcons: Record<string, string> = {
  General:
    'M8 5.75a2.25 2.25 0 1 1 0 4.5 2.25 2.25 0 0 1 0-4.5zM8 1.75v1.5M8 12.75v1.5M1.75 8h1.5M12.75 8h1.5M3.6 3.6l1.05 1.05M11.35 11.35l1.05 1.05M3.6 12.4l1.05-1.05M11.35 4.65l1.05-1.05',
  Computer: 'M2.5 3.5h11v7h-11zM6 13.5h4M8 10.5v3',
  Permissions: 'M8 2l5 2v4c0 3-2.2 5-5 6-2.8-1-5-3-5-6V4z',
  Vault: 'M3 6.5h10v7H3zM5 6.5V5a3 3 0 0 1 6 0v1.5',
  'Usage & billing': 'M2.5 4h11v8h-11zM2.5 7h11',
  Updates: 'M13 8a5 5 0 1 1-1.5-3.55M13 2.5v2.5h-2.5',
}

// Search settings (live page only): the rows each page draws, by the label it draws, in page order.
// scripts/lib/settings-search.mjs reads every page's drawn rows on the live page and fails on a row
// missing here (Text size was, #650), so a new row goes in this list too. General's Bots in the rail
// rows (RailBots) are the bots' own, so they join General's at search time, by name, in rail order.
const settingsRows: [string, string[]][] = [
  ['General', ['Theme', 'Accent', 'Language', 'Text size', 'Check spelling while typing', 'Send with ⌘↵', 'Microphone', 'Desktop notifications']],
  ['Computer', ['Execution on this computer', 'Route traffic through this computer', 'Read texts', 'Send texts', "Update Bot's computer", "Reset Bot's Computer"]],
  ['Permissions', ['Approvals', 'App permissions']],
  ['Updates', ['Automatic updates', 'Version']],
]
// Case and accents do not count: "resume" finds "Résumé".
const fold = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
type SettingHit = {key: string; page: string; label: string; botId?: string}
const matching = (q: string, rail: SceneBot[]) => {
  const want = fold(q.trim())
  if (!want) return []
  const all = settingsRows.flatMap(([page, labels]) => {
    const rows: SettingHit[] = labels.map((label) => ({key: `${page}:${label}`, page, label}))
    if (page === 'General') {
      for (const b of rail) rows.push({key: `bot:${b.id}`, page, label: b.name, botId: b.id})
    }
    return rows
  })
  return searchRows(all, q, (h) => [h.label], (label) => fold(label).includes(want))
}
// RailBots draws one switch per made bot in rail order. Two bots can share a name, even "Theme".
const botSwitch = 'button[role=switch][aria-label^="Show "][aria-label$=" in rail"]'
// The row a page draws for a label, and its control (the row itself when it has none, as a blocked
// Desktop notifications); in a radio group (Text size) the picked radio, its one Tab stop.
function rowControl(body: HTMLElement, label: string, botAt: number | null) {
  if (botAt !== null) {
    const control = body.querySelectorAll<HTMLButtonElement>(botSwitch)[botAt]
    const row = control?.closest<HTMLElement>('.set-row')
    return row ? {row, control} : null
  }
  const name = [...body.querySelectorAll('.set-label span, .set-plabel span')].find((s) => s.firstChild?.textContent?.trim() === label && !s.closest('.set-row')?.querySelector(botSwitch))
  const row = name?.closest<HTMLElement>('.set-row, .set-drow, .set-prow')
  if (!row) return null
  const end = row.children.length > 1 ? row.children[row.children.length - 1] : null
  const control = end?.querySelector<HTMLElement>('[role=radio][aria-checked=true]') ?? end?.querySelector<HTMLElement>('button, [role=combobox], input') ?? null
  return {row, control}
}

// Nothing picked reads Dark: the app is dark until a pick is made.
function ThemeSelect() {
  const [theme, setTheme] = useState<Theme>(() => (typeof window === 'undefined' ? null : readTheme()) ?? 'dark')
  // A pick in another tab shows here too.
  useEffect(() => followTheme(() => setTheme(readTheme() ?? 'dark')), [])
  const names = Object.entries(THEMES) as [Theme, string][]
  return (
    <Select
      label="Theme"
      value={THEMES[theme]}
      options={names.map(([, n]) => n)}
      onPick={(n) => {
        const t = names.find(([, m]) => m === n)?.[0]
        if (!t) return
        setTheme(t)
        pickTheme(t)
      }}
    />
  )
}

// Text size (live page only): three buttons as one radio group, kept in this browser (chat/text-size.ts).
// Left and Up pick the previous, Right and Down the next, Home and End the ends; only the picked one is a Tab stop.
function TextSizeRow() {
  const [size, setSize] = useState<TextSize>(() => (typeof window === 'undefined' ? 'default' : readTextSize()))
  // A pick in another window shows here too.
  useEffect(() => followTextSize(() => setSize(readTextSize())), [])
  const pick = (s: TextSize) => {
    setSize(s)
    pickTextSize(s)
  }
  const keys = (e: KeyboardEvent<HTMLElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    const at = TEXT_SIZES.findIndex(([s]) => s === size)
    const last = TEXT_SIZES.length - 1
    const to = ({ArrowLeft: Math.max(0, at - 1), ArrowUp: Math.max(0, at - 1), ArrowRight: Math.min(last, at + 1), ArrowDown: Math.min(last, at + 1), Home: 0, End: last} as Record<string, number>)[e.key]
    if (to === undefined) return
    e.preventDefault()
    pick(TEXT_SIZES[to][0])
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=radio]')[to]?.focus()
  }
  return (
    <SettingRow label="Text size" stack>
      <div role="radiogroup" aria-label="Text size" className="set-sizes" onKeyDown={keys}>
        {TEXT_SIZES.map(([s, name]) => (
          <button key={s} role="radio" aria-checked={s === size} tabIndex={s === size ? 0 : -1} className="pill" onClick={() => pick(s)}>
            <span>{name}</span>
          </button>
        ))}
      </div>
    </SettingRow>
  )
}

// The promo's copy under its title: oracle-settings keeps it as a length only (p 368, 154 characters,
// three 13/18 lines in 340 x 54). A gate scene shows that length as placeholder words, so Gate A
// scores the oracle's text box (box:page › p#1); the live page has no copy to show and draws none
// (check.mjs holds the length to the capture).
const PROMO_LEN = 154

// The pictures General shows, as plain squares at their captured boxes (Art; O2: never the pictures
// themselves), each left, top, width and height from its holder's outer edge (scripts/lib/settings-art.mjs,
// check.mjs holds them to oracle-settings). The promo's art (img 372) is far larger than its 250 x 127
// frame, which cuts it; on it sit four logos (img 375, 377, 382, 386), each in its 32 slot, 7 apart, the
// row 51 in and 48 down. The owner's photo (img 398) fills the 44 disc inside its 0.5 ring.
const promoArt = [-15.6, -111.8, 348.5, 249]
const promoLogos = [
  [4, 2.7, 23.5, 26.7],
  [0, 0, 32, 32],
  [2.7, 2.7, 26.7, 26.7],
  [0, 0, 32, 32],
]
const photoArt = [0.5, 0.5, 43, 43]

// General's buttons with nothing behind them yet say so (useNotYet, SettingsParts.tsx). Nothing else
// happens: no sign-in or sign-out, and nothing on the clipboard.
const ACCENT = 'Choosing an accent'
const LANGUAGE = "Choosing the app's language"
const MICROPHONE = 'Choosing a microphone'

function GeneralPage({live, bots}: PageProps) {
  const {dead, note} = useNotYet()
  return (
    <>
      <section className="set-promo">
        <div className="set-promo-text">
          <div>
            <p style={fit(SETTINGS, 'Unlock the ultimate AI subscription')}>Unlock the ultimate AI subscription</p>
            {!live && (
              <p className="set-promo-copy set-promo-words" data-barkbot-placeholder="">
                {filler(PROMO_LEN)}
              </p>
            )}
          </div>
          <button className="set-cta" onClick={dead('Get started')}>
            <span>Get started</span>
          </button>
          {note(['Get started'], {margin: '8px 0 0', padding: 0})}
        </div>
        <div className="set-promo-art" aria-hidden="true">
          <Art box={promoArt} className="set-art" />
          <div className="set-promo-logos">
            {promoLogos.map((box, i) => (
              <span key={i}>
                <Art box={box} className="set-art set-logo" />
              </span>
            ))}
          </div>
        </div>
      </section>
      <section>
        <GroupHead title="Account" />
        <div className="set-card">
          <div className="set-account">
            <div className="set-who">
              {/* The owner's photo is theirs (O2): a plain person at the photo's captured box. */}
              <button aria-label="Change profile photo" className="set-photo" onClick={dead('Change profile photo')}>
                <span className="set-avatar">
                  <Art box={photoArt} className="set-photo-art person" />
                </span>
              </button>
              <div role="status" className="set-id">
                <span>
                  <Bar w={72} />
                </span>
                <span className="set-email">
                  <span>
                    <bdi>
                      <Bar w={109} />
                    </bdi>
                  </span>
                  <button aria-label="Copy email address" className="set-copy" onClick={dead('Copy email address')}>
                    <Icon d="M5.5 5.5h7v7h-7zM3.5 10.5v-7h7" />
                  </button>
                </span>
              </div>
            </div>
            <div className="set-actions">
              <button className="pill" onClick={dead('Add account')}>
                <span style={fit(SETTINGS, 'Add account')}>Add account</span>
              </button>
              <button className="pill" onClick={dead('Sign out')}>
                <span>Sign out</span>
              </button>
            </div>
          </div>
          {note(['Change profile photo', 'Copy email address', 'Add account', 'Sign out'])}
        </div>
      </section>
      <section>
        <GroupHead title="Appearance" />
        <div className="set-card">
          <SettingRow label="Theme">
            {/* The live page picks and keeps it in this browser (chat/theme.ts); a gate scene keeps the captured row. */}
            {live ? <ThemeSelect /> : <Select label="Theme" value="Follow system" />}
          </SettingRow>
          <SettingRow label="Accent">
            {/* Select acts only with options: the press is heard on a holder that draws no box of its own. */}
            <span style={{display: 'contents'}} onClick={dead(ACCENT)}>
              <Select label="Accent" value="Bot color" />
            </span>
          </SettingRow>
          {note([ACCENT])}
          <SettingRow label="Language">
            <button aria-label="Language, Follow system" className="set-select" onClick={dead(LANGUAGE)}>
              <span>Follow system</span>
              {chevronDown}
            </button>
          </SettingRow>
          {note([LANGUAGE])}
          {/* The live page only: a gate scene keeps the captured rows. */}
          {live && <TextSizeRow />}
          <SettingRow label="Check spelling while typing" short>
            <Switch label="Check spelling while typing" />
          </SettingRow>
          <SwitchNote field="spellCheck" />
          <PlainRow label="Send with ⌘↵" width={351.3} says="When on, Enter makes a new line">
            <Switch label="Send with ⌘↵" on={false} />
          </PlainRow>
          <SwitchNote field="sendWithCmdEnter" />
        </div>
      </section>
      {/* Below the captured view (the 1.2.3 capture ends inside Appearance): kept from 0.79.3. */}
      <section>
        <GroupHead title="System" />
        <div className="set-card">
          {/* The live page adds Test (MicTest); a gate scene keeps the captured row. */}
          {live ? (
            <MicTest onPick={dead(MICROPHONE)} note={note([MICROPHONE])} />
          ) : (
            <>
              <SettingRow label="Microphone">
                <Select label="Microphone" value="System Default" onPress={dead(MICROPHONE)} />
              </SettingRow>
              {note([MICROPHONE])}
            </>
          )}
          {live && <NotifyRow />}
          <SwitchNote field="notify" />
        </div>
      </section>
      {/* Not on the oracle: hide a bot's tile from the rail (live page only). */}
      {live && bots && <RailBots bots={bots} />}
    </>
  )
}

// The section last shown, kept for the page's life: Settings opened with no page of its own comes
// back on it, as a Mac app's Settings does; a reload starts on General. A named page wins.
let lastSection: string | undefined

// `seen`: when Barkpark last heard from the bot's computer (Scene.seen), and `computerName`, its name
// (Scene.computerName), for the Computer page. `computer`: the card word (Scene.computer), whether it is reachable now. `online`: a gate scene's capture shows the computer online (Scene.online). `onApps`: Permissions' Open apps (Connect apps in its place).
export function Settings({page, seen, computerName, computer, online, bots, prefs, onPref, onClose, onApps}: {page?: string; seen?: string | null; computerName?: string | null; computer?: string; online?: boolean; bots?: SceneBot[]; prefs?: Prefs; onPref?: (field: keyof Prefs, on: boolean) => void; onClose?: () => void; onApps?: () => void}) {
  const [section, setShown] = useState(page ?? lastSection ?? 'General')
  const setSection = (s: string) => {
    lastSection = s
    setShown(s)
  }
  // Reopened on a kept section: its sidebar tab takes the focus (the overlay leaves focus inside alone).
  const [reopened] = useState(() => !page && lastSection !== undefined)
  const nav = useRef<HTMLElement>(null)
  useEffect(() => {
    if (reopened) nav.current?.querySelector<HTMLButtonElement>('.set-tab[tabindex="0"]')?.focus()
  }, [reopened])
  // The switches' positions for the whole dialog, so a tab change keeps a flipped one (SwitchState).
  const [flipped, setFlipped] = useState<Record<string, boolean>>(() => standing(prefs))
  // One flipped in another window (the page hears it, routes/index.tsx) stands so here too. Before, the switch went on saying what it said as Settings opened.
  const [heard, setHeard] = useState(prefs)
  if (prefs !== heard) {
    setHeard(prefs)
    setFlipped((f) => ({...f, ...standing(prefs)}))
  }
  const flip = (label: string, on: boolean) => {
    setFlipped((f) => ({...f, [label]: on}))
    if (kept[label]) onPref?.(kept[label], on)
  }
  // A section with no page of its own (Vault, Usage & billing) shows its name and a plain line.
  const shown = settingsSections.includes(section) ? section : 'General'
  const Page = pages[shown] ?? (shown === 'General' ? GeneralPage : null)
  // Search settings: matching rows from every page; Up and Down pick one, Enter or a click shows its
  // page with the focus on its control, the row lit briefly. Escape empties the field first.
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const [found, setFound] = useState<SettingHit | null>(null)
  const field = useRef<HTMLInputElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const listId = useId()
  const live = !!onPref
  const order = useRailOrder()
  const rail = live && bots ? arrange(bots.filter((b) => !b.main), order) : []
  const hits = matching(query, rail)
  // Keep the row through a move or rename. A new search or a lost row starts afresh at the first hit.
  const active = hits.length ? Math.max(0, hits.findIndex((h) => h.key === selected)) : -1
  const activeKey = hits[active]?.key ?? null
  if (selected !== activeKey) setSelected(activeKey)
  const optionId = (key: string) => `${listId}-${encodeURIComponent(key)}`
  // Move only the matches. A count announced later must leave a list scrolled by hand alone.
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = list.current
    const row = box?.children[active] as HTMLElement | undefined
    if (!box || !row) return
    const top = row.offsetTop, bottom = top + row.offsetHeight
    if (top < box.scrollTop) box.scrollTop = top
    else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight
  }, [active, activeKey, query])
  // A screen reader hears how many rows match once typing stops for 400 ms, not each letter; an
  // empty field (Settings just opened, a pick, Escape) says nothing.
  const count = !query.trim() ? '' : hits.length ? `${hits.length} setting${hits.length === 1 ? '' : 's'}` : 'No settings match'
  const [said, setSaid] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setSaid(count), count ? 400 : 0)
    return () => clearTimeout(t)
  }, [count])
  const pick = (hit: SettingHit) => {
    setQuery('')
    setSection(hit.page)
    setFound(hit)
  }
  const botAt = found?.botId === undefined ? null : rail.findIndex((b) => b.id === found.botId)
  useEffect(() => {
    if (!found || !body.current) return
    const got = rowControl(body.current, found.label, botAt)
    setFound(null)
    if (!got) return
    got.row.classList.add('set-found')
    if (!got.control) got.row.tabIndex = -1
    ;(got.control ?? got.row).focus()
    got.row.scrollIntoView({block: 'nearest'})
    setTimeout(() => got.row.classList.remove('set-found'), 1500)
  }, [found, shown, botAt])
  // Command+F inside Settings goes to the field, not the conversation's find bar behind it. Under 700 wide the field is
  // not drawn (settings.css): the key is left alone and the browser's own find runs, on the page that shows.
  useEffect(() => {
    if (!live) return
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'f' || !e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.isComposing) return
      if (!field.current?.getClientRects().length) return
      e.preventDefault()
      field.current.focus()
      field.current.select()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [live])
  // A window made too narrow to draw the field takes the focus from it. Wide again, the field has it back, the caret where it stood
  // (the words are in `query`), unless something else has the focus by then.
  const writing = useRef(false)
  useEffect(() => {
    if (!live) return
    const sized = () => {
      const el = field.current, has = document.activeElement
      if (!writing.current || !el || has === el || !el.getClientRects().length) return
      if (has && has !== document.body) return void (writing.current = false)
      const {selectionStart, selectionEnd, selectionDirection} = el
      el.focus({preventScroll: true})
      el.setSelectionRange(selectionStart, selectionEnd, selectionDirection ?? undefined)
    }
    window.addEventListener('resize', sized)
    return () => window.removeEventListener('resize', sized)
  }, [live])
  const searchKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === 'Escape') {
      if (query === '') return // the overlay host closes Settings
      e.preventDefault()
      setQuery('')
    } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && hits.length) {
      e.preventDefault()
      const next = Math.max(0, Math.min(hits.length - 1, active + (e.key === 'ArrowDown' ? 1 : -1)))
      setSelected(hits[next].key)
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault()
      pick(hits[active])
    }
  }
  // The sidebar answers the keys a Mac settings sidebar does: Down and Up the next and previous
  // section, Home and End the first and last, each shown and focused. Only the shown one is a Tab stop.
  const walk = (e: KeyboardEvent<HTMLElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.nativeEvent.isComposing) return
    const tabs = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('.set-tab')]
    const at = tabs.indexOf(e.target as HTMLButtonElement)
    if (at < 0) return
    const last = settingsSections.length - 1
    const to = ({ArrowDown: Math.min(last, at + 1), ArrowUp: Math.max(0, at - 1), Home: 0, End: last} as Record<string, number>)[e.key]
    if (to === undefined) return
    e.preventDefault()
    setSection(settingsSections[to])
    tabs[to]?.focus()
  }
  return (
    <>
      <div className="scrim" />
      <div role="dialog" tabIndex={-1} aria-modal="true" aria-label="BarkBot settings" className="view settings">
        <div className="set-wrap">
          <nav ref={nav} aria-label="Settings sections" className="set-nav" data-searching={(live && !!query.trim()) || undefined} onKeyDown={walk}>
            {/* A gate scene keeps the captured sidebar: the field is the live page's only. */}
            {live && (
              <div className="set-search">
                <Icon d="M7 2.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zM10.25 10.25L13.5 13.5" />
                <input ref={field} role="combobox" aria-expanded={!!query.trim()} aria-controls={listId} aria-activedescendant={activeKey ? optionId(activeKey) : undefined} aria-label="Search settings" placeholder="Search settings" value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setSelected(null)
                  }}
                  onKeyDown={searchKey}
                  onFocus={() => (writing.current = true)}
                  // Not left by its person if it is not drawn, or if the whole window lost the focus.
                  onBlur={(e) => { if (e.currentTarget.getClientRects().length && document.activeElement !== e.currentTarget) writing.current = false }}
                />
                <span role="status" aria-live="polite" className="sr-only set-count">{said}</span>
              </div>
            )}
            {live && query.trim() && (
              // A press anywhere in here, its scrollbar too, leaves the focus in the field.
              <div ref={list} id={listId} role="listbox" tabIndex={-1} aria-label="Matching settings" className="set-hits" onMouseDown={(e) => e.preventDefault()}>
                {hits.length ? hits.map((h, i) => (
                  <div key={h.key} id={optionId(h.key)} role="option" aria-selected={i === active} className="set-hit" onClick={() => pick(h)}>
                    {h.label} · {h.page}
                  </div>
                )) : <p className="set-nohits">No settings match</p>}
              </div>
            )}
            {/* Always here: while the field has words settings.css hides them for the matches, but not in a window too
                narrow to draw the field, where they are the only way to another page. */}
            {settingsSections.map((s) => (
              <button key={s} aria-current={s === section ? 'page' : undefined} tabIndex={s === shown ? 0 : -1} className="set-tab" onClick={() => setSection(s)}>
                <Icon d={sectionIcons[s]} />
                <span style={fit(SETTINGS, s)}>{s}</span>
              </button>
            ))}
          </nav>
          <section className="set-page">
            <button aria-label="Close dialog" className="view-close set-close" onClick={onClose}>
              <span>{x}</span>
            </button>
            <header className="set-head">
              <div>
                <h2>{shown}</h2>
                <span className="set-info">{info}</span>
              </div>
            </header>
            <div className="view-scroll">
              <div ref={body} className="set-body">
                <SwitchState.Provider value={{flipped, flip}}>
                  <SceneText.Provider value={!onPref}>
                    {Page ? <Page seen={seen} computerName={computerName} computer={computer} online={online} onApps={onApps} live={!!onPref} bots={bots} /> : <p className="set-empty">{shown} is not in BarkBot yet</p>}
                  </SceneText.Provider>
                </SwitchState.Provider>
              </div>
            </div>
          </section>
        </div>
      </div>
    </>
  )
}
