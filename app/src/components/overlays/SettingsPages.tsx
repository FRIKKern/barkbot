// Settings pages beside General (item F14: oracle-settings-computer, -permissions, -updates, Grok Bot 1.3.0, decision 0011; first built on 1.2.3).
// Look only: the switches toggle; the selects, Update, Reset, Add rule and Check for Updates do
// nothing yet (0005). Open apps opens Connect apps (onApps). Nothing here installs, updates or resets anything.
import {useEffect, useState, type ReactNode} from 'react'
import {Icon} from '../Composer'
import {SETTINGS, fit} from './fit'
import {ago} from './ago'
import {copyText} from '../../chat/share'
import {Bar, DescRow, Group, PillButton, PlainRow, Select, Switch, info} from './SettingsParts'

/** What a page draws from the live page: `seen`, when Barkpark last heard from the bot's computer;
 *  `computerName`, the name Barkpark lists for that computer; `online`, whether the page's 5 s check
 *  finds it reachable now (the live page only); `onApps`, Permissions' Open apps (Settings closes and
 *  Connect apps opens). */
export type PageProps = {seen?: string | null; computerName?: string | null; online?: boolean; onApps?: () => void}

const START = 'npm run host'

// The device's line: "Computer · Last opened 13 minutes ago" from the computer's last_seen_at. With no
// computer, or one never heard from, the time is a placeholder of the captured length, never made up.
// On the live page (`online` given) it follows the same check as the conversation's unreachable line:
// "Online now" with a green dot while reachable, else "Unreachable · Last opened ..." with a grey dot
// and how to start it (npm run host, with Copy); the exact Last opened time shows on hover.
// With Settings left open the line moves on: one timer re-reads it at each minute boundary of the
// time since `seen` (13 minutes, 14 minutes, ... 1 hour), cleared when the page goes.
function DeviceState({seen, online}: PageProps) {
  const [, tick] = useState(0)
  const [copied, setCopied] = useState(false)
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
  useEffect(() => {
    if (!copied) return
    const id = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(id)
  }, [copied])
  const when = ago(seen)
  // The hover time only on the live page (opened in the browser), never in a server-drawn gate scene.
  const at = online !== undefined && seen && when ? new Date(seen).toLocaleString('en', {dateStyle: 'medium', timeStyle: 'short'}) : undefined
  const head = online === false ? 'Unreachable' : 'Computer'
  const text = when ? `${head} · Last opened ${when}` : null
  return (
    <>
      <span className="set-device-state">
        {online ? (
          <span>
            <span className="set-dot on" />
            Online now
          </span>
        ) : (
          <span title={at}>
            <span className="set-dot" />
            {text ?? (
              <>
                {head} · <Bar w={160} />
              </>
            )}
          </span>
        )}
      </span>
      {online === false && (
        <span className="set-device-start">
          Start it with <code>{START}</code>
          <button type="button" className="set-device-copy" aria-label={`Copy ${START}`} onClick={() => void copyText(START).then(setCopied)}>
            {copied ? 'Copied' : 'Copy'}
          </button>
        </span>
      )}
    </>
  )
}

function ComputerPage({seen, computerName, online}: PageProps) {
  return (
    <>
      <Group title="Your computer">
        <DescRow label="Execution on this computer" desc={{lines: 2}}>
          <Select label="Execution on this computer" value="Always allow" />
        </DescRow>
        <DescRow label="Route traffic through this computer" desc={{lines: 2}}>
          <Switch label="Route traffic through this computer" />
        </DescRow>
      </Group>
      <Group title="Manage devices">
        <div className="set-device">
          <span className="set-device-icon">
            <Icon d="M2.5 3.5h11v7h-11zM6 13.5h4M8 10.5v3" />
          </span>
          <div>
            <div>
              <div className="set-device-name">
                {/* The live page names the bot's computer as Barkpark lists it. The captures redact the owner's
                    Mac, so a gate scene (no name) keeps a placeholder of the captured length. */}
                <span>{computerName ? computerName : <Bar w={64.9} />}</span>
                <span className="set-device-info">
                  <Icon d="M8 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM8 7.25V11M8 5v.25" />
                </span>
              </div>
              <DeviceState seen={seen} online={online} />
            </div>
          </div>
        </div>
      </Group>
      <Group title="Messages">
        <DescRow label="Read texts" desc={{width: 470.4}}>
          <Switch label="Read texts" on={false} />
        </DescRow>
        <DescRow label="Send texts" desc={{width: 373.2}}>
          <Switch label="Send texts" on={false} />
        </DescRow>
      </Group>
      <Group title="Bot's computer">
        <DescRow label="Update Bot's computer" desc={{lines: 2}} nested>
          <PillButton text="Update" label="Update Bot's computer" />
        </DescRow>
        <DescRow label="Reset Bot's Computer" desc={{lines: 2}}>
          <button aria-label="Reset Bot's Computer" className="set-danger">
            <span>Reset</span>
          </button>
        </DescRow>
      </Group>
    </>
  )
}

function Rule({title, width}: {title: string; width: number}) {
  return (
    <section className="set-rule">
      <div>
        <div>
          <div className="set-rule-head">
            <h3 style={fit(SETTINGS, title)}>{title}</h3>
            <span className="set-info">{info}</span>
          </div>
          <p>
            <Bar w={width} h={8} />
          </p>
        </div>
        <div>
          <button aria-label={`Add rule to ${title.toLowerCase()}`} className="set-add">
            <span style={fit(SETTINGS, 'Add rule')}>Add rule</span>
          </button>
        </div>
      </div>
    </section>
  )
}

function PermissionsPage({onApps}: PageProps) {
  return (
    <>
      <section>
        <div className="set-card flush">
          <DescRow label="Approvals" desc={{lines: 2}}>
            <Select label="Approvals" value="Auto-review" />
          </DescRow>
        </div>
      </section>
      <div className="set-rules">
        <Rule title="Always ask" width={281.4} />
        <Rule title="Allow without asking" width={338.3} />
      </div>
      <section>
        <div className="set-card flush">
          <PlainRow label="App permissions" width={437.5}>
            <PillButton text="Open apps" onClick={onApps} />
          </PlainRow>
        </div>
      </section>
    </>
  )
}

function UpdatesPage() {
  return (
    <Group title="Grok Bot updates">
      <DescRow label="Automatic updates" desc={{width: 312.2}}>
        <Switch label="Automatic updates" />
      </DescRow>
      <div className="set-drow">
        <div>
          <div className="set-label">
            {/* The app's own build (__BARKBOT_VERSION__, vite.config.ts), not Grok's number; a placeholder when the build had none. */}
            <span>
              Version <bdi>{__BARKBOT_VERSION__ ?? <Bar w={34} />}</bdi>
            </span>
            <span className="set-info">{info}</span>
            <span className="set-info set-notes">
              <Icon d="M4 2.5h6l2.5 2.5v8.5H4zM6 8h4.5M6 10.5h4.5" />
            </span>
          </div>
          {/* Grok says "You're up to date" here. Nothing checks for updates yet (0005), so nothing may
              claim it: a placeholder of the captured length. */}
          <span className="set-uptodate">
            <Bar w={105} />
          </span>
        </div>
        <div>
          <PillButton text="Check for updates" />
        </div>
      </div>
    </Group>
  )
}

export const pages: Record<string, (p: PageProps) => ReactNode> = {Computer: ComputerPage, Permissions: PermissionsPage, Updates: UpdatesPage}
