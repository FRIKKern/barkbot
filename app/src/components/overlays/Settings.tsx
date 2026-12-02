// Settings, as captured on Grok Bot 1.3.0 (decision 0011; first built on 1.2.3): the General page (item F13, fixtures/states/oracle-settings.json)
// and the pages beside it (F14, SettingsPages.tsx). Look only (0005): nothing here acts outside the page.
// The owner's name, e-mail, photo and promo copy are lengths only in the fixtures, so they show as
// plain placeholders of the captured size, never text. Vault and Usage & billing are never captured
// (O2): their tabs show their own heading and one plain line that they are not in BarkBot yet.
import {useState, type KeyboardEvent} from 'react'
import {Icon} from '../Composer'
import {settingsSections} from './data'
import {SETTINGS, fit} from './fit'
import {Bar, GroupHead, PlainRow, Select, SettingRow, Switch, SwitchState, chevronDown, info, x} from './SettingsParts'
import {MicTest} from './MicTest'
import {RailBots} from './RailBots'
import {pages, type PageProps} from './SettingsPages'
import type {Prefs} from '../../chat/settings'
import type {SceneBot} from '../Shell'
import {THEMES, pickTheme, readTheme, type Theme} from '../../chat/theme'
import {TEXT_SIZES, pickTextSize, readTextSize, type TextSize} from '../../chat/text-size'

// The General switches that act, by label: their positions are the account's kept ones (prefs) and
// a flip saves one (onPref). The rest only flip, for the dialog's life.
const kept: Record<string, keyof Prefs> = {'Send with ⌘↵': 'sendWithCmdEnter', 'Check spelling while typing': 'spellCheck', 'Desktop notifications': 'notify'}

// Desktop notifications (live page only, below the captured view): on, a reply or ask heard while
// BarkBot is away notifies (chat/notify.ts); off, none does. Blocked by the browser, the switch
// would pretend: the row says so in one quiet line instead.
function NotifyRow() {
  const blocked = typeof Notification !== 'undefined' && Notification.permission === 'denied'
  return blocked ? (
    <div className="set-prow">
      <div>
        <div className="set-plabel">
          <span>Desktop notifications</span>
        </div>
        <span role="status" className="set-desc">
          Blocked for BarkBot in this browser's site settings
        </span>
      </div>
    </div>
  ) : (
    <SettingRow label="Desktop notifications" short>
      <Switch label="Desktop notifications" />
    </SettingRow>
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

// Nothing picked reads Dark: the app is dark until a pick is made.
function ThemeSelect() {
  const [theme, setTheme] = useState<Theme>(() => (typeof window === 'undefined' ? null : readTheme()) ?? 'dark')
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
    <SettingRow label="Text size">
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

function GeneralPage({live, bots}: PageProps) {
  return (
    <>
      <section className="set-promo">
        <div className="set-promo-text">
          <div>
            <p style={fit(SETTINGS, 'Unlock the ultimate AI subscription')}>Unlock the ultimate AI subscription</p>
            <p className="set-promo-copy">
              <Bar w="100%" />
              <Bar w="100%" />
              <Bar w="60%" />
            </p>
          </div>
          <button className="set-cta">
            <span>Get started</span>
          </button>
        </div>
        <div className="set-promo-art" />
      </section>
      <section>
        <GroupHead title="Account" />
        <div className="set-card">
          <div className="set-account">
            <div className="set-who">
              {/* The owner's photo is theirs (O2): a plain disc of the captured size. Look only. */}
              <button aria-label="Change profile photo" className="set-photo">
                <span className="set-avatar" />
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
                  <button aria-label="Copy email address" className="set-copy">
                    <Icon d="M5.5 5.5h7v7h-7zM3.5 10.5v-7h7" />
                  </button>
                </span>
              </div>
            </div>
            <div className="set-actions">
              <button className="pill">
                <span style={fit(SETTINGS, 'Add account')}>Add account</span>
              </button>
              <button className="pill">
                <span>Sign out</span>
              </button>
            </div>
          </div>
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
            <Select label="Accent" value="Bot color" />
          </SettingRow>
          <SettingRow label="Language">
            <button aria-label="Language, Follow system" className="set-select">
              <span>Follow system</span>
              {chevronDown}
            </button>
          </SettingRow>
          {/* The live page only: a gate scene keeps the captured rows. */}
          {live && <TextSizeRow />}
          <SettingRow label="Check spelling while typing" short>
            <Switch label="Check spelling while typing" />
          </SettingRow>
          <PlainRow label="Send with ⌘↵" width={351.3}>
            <Switch label="Send with ⌘↵" on={false} />
          </PlainRow>
        </div>
      </section>
      {/* Below the captured view (the 1.2.3 capture ends inside Appearance): kept from 0.79.3. */}
      <section>
        <GroupHead title="System" />
        <div className="set-card">
          {/* The live page adds Test (MicTest); a gate scene keeps the captured row. */}
          {live ? (
            <MicTest>
              <Select label="Microphone" value="System Default" />
            </MicTest>
          ) : (
            <SettingRow label="Microphone">
              <Select label="Microphone" value="System Default" />
            </SettingRow>
          )}
          {live && <NotifyRow />}
        </div>
      </section>
      {/* Not on the oracle: hide a bot's tile from the rail (live page only). */}
      {live && bots && <RailBots bots={bots} />}
    </>
  )
}

// `seen`: when Barkpark last heard from the bot's computer (Scene.seen), and `computerName`, its name
// (Scene.computerName), for the Computer page. `computer`: the card word (Scene.computer), whether it is reachable now. `onApps`: Permissions' Open apps (Connect apps in its place).
export function Settings({page = 'General', seen, computerName, computer, bots, prefs, onPref, onClose, onApps}: {page?: string; seen?: string | null; computerName?: string | null; computer?: string; bots?: SceneBot[]; prefs?: Prefs; onPref?: (field: keyof Prefs, on: boolean) => void; onClose?: () => void; onApps?: () => void}) {
  const [section, setSection] = useState(page)
  // The switches' positions for the whole dialog, so a tab change keeps a flipped one (SwitchState).
  const [flipped, setFlipped] = useState<Record<string, boolean>>(() => (prefs ? Object.fromEntries(Object.entries(kept).map(([label, field]) => [label, prefs[field]])) : {}))
  const flip = (label: string, on: boolean) => {
    setFlipped((f) => ({...f, [label]: on}))
    if (kept[label]) onPref?.(kept[label], on)
  }
  // A section with no page of its own (Vault, Usage & billing) shows its name and a plain line.
  const shown = settingsSections.includes(section) ? section : 'General'
  const Page = pages[shown] ?? (shown === 'General' ? GeneralPage : null)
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
      <div role="dialog" tabIndex={-1} aria-modal="true" aria-label="Grok Bot settings" className="view settings">
        <div className="set-wrap">
          <nav aria-label="Settings sections" className="set-nav" onKeyDown={walk}>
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
              <div className="set-body">
                <SwitchState.Provider value={{flipped, flip}}>
                  {Page ? <Page seen={seen} computerName={computerName} computer={computer} onApps={onApps} live={!!onPref} bots={bots} /> : <p className="set-empty">{shown} is not in BarkBot yet</p>}
                </SwitchState.Provider>
              </div>
            </div>
          </section>
        </div>
      </div>
    </>
  )
}
