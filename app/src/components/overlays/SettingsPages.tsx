// Settings pages beside General (item F14: oracle-settings-computer, -permissions, -updates, Grok Bot 1.3.0, decision 0011; first built on 1.2.3).
// Look only (0005): the Computer page's switches, the lists, Add rule, Update and Reset steer nothing yet and say so
// under their row (useNotYet), the switches staying where they stand. Automatic updates is kept and steers
// the check a tab shown again makes (routes/index.tsx); Check for updates asks the
// server which build it runs (chat/version.ts) and says its answer, or why it could not ask. Open apps opens Connect apps (onApps). Nothing here installs, updates or resets anything.
import {useContext, useEffect, useRef, useState, type ReactNode} from 'react'
import {Icon} from '../Composer'
import {SETTINGS, fit} from './fit'
import {ago} from './ago'
import {checkForUpdate, updateWords, type Update} from '../../chat/version'
import {say, sayReady} from '../said'
import {Bar, DescRow, Group, PillButton, PlainRow, SceneText, Select, Switch, SwitchNote, info, useNotYet} from './SettingsParts'
import {WhatsNew} from './WhatsNew'
import type {SceneBot} from '../Shell'
import {useCopy} from './copied'

/** What a page draws from the live page: `seen`, when Barkpark last heard from the bot's computer;
 *  `computerName`, the name Barkpark lists for that computer; `computer`, the page's card word from
 *  its 5 s check (Unreachable, Asleep, Working); `online`, a gate scene whose capture shows the
 *  computer online (its name and time are redacted, so only the line's state is fed); `onApps`, Permissions' Open apps (Settings closes and
 *  Connect apps opens); `live`, the live page (it saves prefs), not a gate scene; `bots`, the rail's
 *  bots, for General's Bots in the rail (RailBots.tsx). */
export type PageProps = {seen?: string | null; computerName?: string | null; computer?: string; online?: boolean; onApps?: () => void; live?: boolean; bots?: SceneBot[]}

// The device's line: "Computer · Last opened 13 minutes ago" from the computer's last_seen_at. With no
// computer, or one never heard from, a gate scene's time is a placeholder of the captured length, never
// made up; the live page says Not connected.
// The live page (a named computer and a card word) says whether it is reachable now, by the same check
// as the conversation's unreachable line: "Computer · Online now" on a green dot, Grok's own words and
// dot (oracle-settings-computer, 1.3.0, as on 0.79.3), or "Unreachable · Last opened 3 hours ago" on the
// grey one; Barkpark's exact last_seen_at shows on hover when available. A gate scene draws Online
// now where its capture does (`online`, gate/transcripts.ts devices).
// With Settings left open the line moves on: one timer re-reads it at each minute boundary of the
// time since `seen` (13 minutes, 14 minutes, ... 1 hour), cleared when the page goes.
function DeviceState({seen, computerName, computer, online}: PageProps) {
  const [, tick] = useState(0)
  useEffect(() => {
    const t = seen ? Date.parse(seen) : NaN
    if (Number.isNaN(t)) return
    let id: ReturnType<typeof setTimeout>
    const next = () => {
      const into = (((Date.now() - t) % 60_000) + 60_000) % 60_000
      id = setTimeout(() => {
        tick((n) => n + 1)
        next()
      }, 60_000 - into + 20)
    }
    next()
    return () => clearTimeout(id)
  }, [seen])
  const scene = useContext(SceneText)
  const when = ago(seen)
  const live = !!(computerName && computer)
  if (live || online) {
    const on = live ? computer !== 'Unreachable' : true
    const t = live && seen ? Date.parse(seen) : NaN
    return (
      <span className="set-device-state" title={Number.isNaN(t) ? undefined : `Last opened ${new Date(t).toLocaleString()}`}>
        <span>
          <span className={on ? 'set-dot on' : 'set-dot'} />
          {on ? 'Computer · Online now' : when ? `Unreachable · Last opened ${when}` : 'Unreachable'}
        </span>
      </span>
    )
  }
  const text = when ? `Computer · Last opened ${when}` : scene ? null : 'Not connected'
  return (
    <span className="set-device-state">
      <span>
        <span className="set-dot" />
        {text ?? (
          <>
            Computer · <Bar w={160} />
          </>
        )}
      </span>
    </span>
  )
}

// An unreachable computer on the live page: how to start it, with Copy for the command (Copied, or
// Could not copy, for 2 s; copied.ts).
function StartHint() {
  const [said, copy] = useCopy()
  return (
    <div className="set-device-hint">
      <span>
        Start it with <code>npm run host</code>
      </span>
      <button aria-label="Copy npm run host" onClick={() => void copy('npm run host')}>
        <span>{said ?? 'Copy'}</span>
      </button>
    </div>
  )
}

// "Choosing ...": bots do run on the computer and do ask for approval; it is the choice that is not here yet.
const EXECUTION = 'Choosing when to allow execution on this computer'
const APPROVALS = 'Choosing how approvals work'

function ComputerPage({seen, computerName, computer, online, live}: PageProps) {
  const hint = !!computerName && computer === 'Unreachable'
  const {dead, note} = useNotYet()
  return (
    <>
      <Group title="Your computer">
        <DescRow label="Execution on this computer" desc={{lines: 2, len: 98}} says="The choice is not in BarkBot yet" stack>
          <Select label="Execution on this computer" value="Always allow" onPress={dead(EXECUTION)} />
        </DescRow>
        {note([EXECUTION])}
        <DescRow label="Route traffic through this computer" desc={{lines: 2, len: 127}} says="Not in BarkBot yet">
          <Switch label="Route traffic through this computer" onPress={dead('Route traffic through this computer')} />
        </DescRow>
        {note(['Route traffic through this computer'])}
      </Group>
      <Group title="Manage devices">
        <div className={hint ? 'set-device with-hint' : 'set-device'}>
          <span className="set-device-icon">
            <Icon d="M2.5 3.5h11v7h-11zM6 13.5h4M8 10.5v3" />
          </span>
          <div>
            <div>
              <div className="set-device-name">
                {/* The live page names the bot's computer as Barkpark lists it. The captures redact the owner's
                    Mac, so a gate scene (no name) keeps a placeholder of the captured length. */}
                <span>{computerName ? computerName : live ? 'No computer yet' : <Bar w={64.9} />}</span>
                <span className="set-device-info">
                  <Icon d="M8 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM8 7.25V11M8 5v.25" />
                </span>
              </div>
              <DeviceState seen={seen} computerName={computerName} computer={computer} online={online} />
              {hint && <StartHint />}
            </div>
          </div>
        </div>
      </Group>
      <Group title="Messages">
        <DescRow label="Read texts" desc={{width: 470.4}} says="Not in BarkBot yet">
          <Switch label="Read texts" on={false} onPress={dead('Read texts')} />
        </DescRow>
        {note(['Read texts'])}
        <DescRow label="Send texts" desc={{width: 373.2}} says="Not in BarkBot yet">
          <Switch label="Send texts" on={false} onPress={dead('Send texts')} />
        </DescRow>
        {note(['Send texts'])}
      </Group>
      <Group title="Bot's computer">
        <DescRow label="Update Bot's computer" desc={{lines: 2, len: 136}} says="Not in BarkBot yet" nested stack>
          <PillButton text="Update" label="Update Bot's computer" onClick={dead("Update Bot's computer")} />
        </DescRow>
        {note(["Update Bot's computer"])}
        <DescRow label="Reset Bot's Computer" desc={{lines: 2}} says="Not in BarkBot yet" stack>
          <button aria-label="Reset Bot's Computer" className="set-danger" onClick={dead("Reset Bot's Computer")}>
            <span>Reset</span>
          </button>
        </DescRow>
        {note(["Reset Bot's Computer"])}
      </Group>
    </>
  )
}

function Rule({title, width, onAdd}: {title: string; width: number; onAdd: () => void}) {
  const scene = useContext(SceneText)
  return (
    <section className="set-rule">
      <div>
        <div>
          <div className="set-rule-head">
            <h3 style={fit(SETTINGS, title)}>{title}</h3>
            <span className="set-info">{info}</span>
          </div>
          <p>{scene ? <Bar w={width} h={8} /> : 'Not in BarkBot yet'}</p>
        </div>
        <div>
          <button aria-label={`Add rule to ${title.toLowerCase()}`} className="set-add" onClick={onAdd}>
            <span style={fit(SETTINGS, 'Add rule')}>Add rule</span>
          </button>
        </div>
      </div>
    </section>
  )
}

const ASK = 'Add rule to always ask'
const ALLOW = 'Add rule to allow without asking'
// The rules stand 24 apart: the line under one is drawn up to 4 below it.
const underRule = {margin: '-20px 0 0'}

function PermissionsPage({onApps}: PageProps) {
  const {dead, note} = useNotYet()
  return (
    <>
      <section>
        <div className="set-card flush">
          <DescRow label="Approvals" desc={{lines: 2, len: 78}} says="The choice is not in BarkBot yet" stack>
            <Select label="Approvals" value="Auto-review" onPress={dead(APPROVALS)} />
          </DescRow>
          {note([APPROVALS])}
        </div>
      </section>
      <div className="set-rules">
        <Rule title="Always ask" width={281.4} onAdd={dead(ASK)} />
        {note([ASK], underRule)}
        <Rule title="Allow without asking" width={338.3} onAdd={dead(ALLOW)} />
        {note([ALLOW], underRule)}
      </div>
      <section>
        <div className="set-card flush">
          <PlainRow label="App permissions" width={437.5} says="Apps cannot be connected yet" stack>
            <PillButton text="Open apps" onClick={onApps} />
          </PlainRow>
        </div>
      </section>
    </>
  )
}

const notes = <Icon d="M4 2.5h6l2.5 2.5v8.5H4zM6 8h4.5M6 10.5h4.5" />

function UpdatesPage({live}: PageProps) {
  // Before a check, a gate scene keeps a placeholder of the captured length and the live page says none was made; then Checking… while the server is asked,
  // then its answer: up to date, a newer build with Reload, or why it could not check (chat/version.ts):
  // for now (press again later), the sign-in ended (Sign in again), refused for good, or no check on
  // the server (Reload). Only the live page checks (a gate scene keeps the placeholder, as it keeps
  // the captured notes mark).
  // The press and its answer are also said aloud (../said.ts): in a live region inside this dialog while
  // it is open (macOS hides everything outside an aria-modal dialog), and in the page's region on the
  // body once Settings closed, so an answer that lands after Escape is still said; a second press with
  // the same answer is said again. The button stays enabled and keeps the focus throughout; a press while
  // a check runs is ignored (aria-busy says so).
  const [update, setUpdate] = useState<Update | 'checking' | null>(null)
  const running = useRef(false)
  // An automatic check and a button press can overlap. Keep the answer to the newer request.
  const latest = useRef(-1)
  useEffect(() => {
    if (!live) return
    sayReady()
    const automatic = (e: Event) => {
      const {at, update} = (e as CustomEvent<{at: number; update: Update}>).detail
      if (at < latest.current) return
      latest.current = at
      if (running.current) void say(updateWords(update))
      running.current = false
      setUpdate(update)
    }
    document.addEventListener('barkbot:version', automatic)
    return () => document.removeEventListener('barkbot:version', automatic)
  }, [live])
  const check = () => {
    if (running.current) return
    running.current = true
    const at = performance.now()
    latest.current = at
    setUpdate('checking')
    void say('Checking for updates')
    void checkForUpdate().then((u) => {
      if (at !== latest.current) return
      running.current = false
      setUpdate(u)
      void say(updateWords(u))
    })
  }
  // Reload loads the build the server runs; behind a sign-in, it is also what signs in again.
  const done = update === null || update === 'checking' ? null : update
  const again = done?.state === 'newer' || (done?.state === 'failed' && done.why === 'not-found') ? 'Reload' : done?.state === 'failed' && done.why === 'unauthorized' ? 'Sign in again' : null
  return (
    <Group title="BarkBot updates">
      <DescRow label="Automatic updates" desc={{width: 312.2}} says="Looks for a newer build when you come back to this tab">
        <Switch label="Automatic updates" />
      </DescRow>
      <SwitchNote field="autoUpdates" />
      <div className="set-drow stack">
        <div>
          <div className="set-label">
            {/* The app's own build (__BARKBOT_VERSION__, vite.config.ts), not Grok's number; when the build had none, a placeholder in a gate scene and the word unknown on the live page. */}
            <span>
              Version <bdi>{__BARKBOT_VERSION__ ?? (live ? 'unknown' : <Bar w={34} />)}</bdi>
            </span>
            <span className="set-info">{info}</span>
            {/* The live page's notes mark opens What's new (WhatsNew.tsx); a gate scene, or a build
                with no changes known, keeps the captured mark. */}
            {live && __BARKBOT_CHANGES__ ? <WhatsNew changes={__BARKBOT_CHANGES__}>{notes}</WhatsNew> : <span className="set-info set-notes">{notes}</span>}
          </div>
          <span className="set-uptodate" data-failed={done?.state === 'failed' ? done.why : undefined}>
            {update === null ? (
              live ? 'Not checked yet' : <Bar w={105} />
            ) : update === 'checking' ? (
              'Checking…'
            ) : (
              <>
                {updateWords(update)}
                {again && (
                  <>
                    {' '}
                    <button className="link" onClick={() => location.reload()}>
                      {again}
                    </button>
                  </>
                )}
              </>
            )}
          </span>
        </div>
        <div>
          <PillButton text="Check for updates" onClick={live ? check : undefined} busy={update === 'checking'} />
        </div>
      </div>
    </Group>
  )
}

export const pages: Record<string, (p: PageProps) => ReactNode> = {Computer: ComputerPage, Permissions: PermissionsPage, Updates: UpdatesPage}
