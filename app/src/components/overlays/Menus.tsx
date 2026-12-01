// The two menus: Composer actions (opened by the composer's + button) and Account (opened by
// the rail's account button). Measured on fixtures/states/oracle-{composer,account}-menu.json.
// Attach files opens the sending composer's file chooser. Rows that would leave the app
// (Teach a task, Log out ...) render 1:1 and do nothing yet (0005).
import {useEffect, useRef, useState, type HTMLAttributes, type KeyboardEvent, type ReactNode, type Ref} from 'react'
import {ATTACH_EVENT, Icon} from '../Composer'
import {weeklyUsage} from './data'

type ItemProps = {icon: ReactNode; label: string; trail?: ReactNode; onPick?: () => void; ref?: Ref<HTMLDivElement>} & Omit<HTMLAttributes<HTMLDivElement>, 'onClick'>

function Item({icon, label, trail, onPick, ...rest}: ItemProps) {
  return (
    <div role="menuitem" tabIndex={-1} className="menu-item" onClick={onPick} {...rest}>
      <span className="menu-icon">{icon}</span>
      <div className="menu-label">
        <span>{label}</span>
      </div>
      {trail}
    </div>
  )
}

const chevron = <Icon d="M6 4l4 4-4 4" />

export function ComposerMenu({onPick}: {onPick?: () => void}) {
  return (
    <div role="presentation" className="pop menu-pop composer-menu">
      <div role="menu" tabIndex={-1} aria-label="Composer actions" className="menu">
        <Item
          icon={<Icon d="M10.5 5.5l-4.25 4.25a1.25 1.25 0 0 0 1.77 1.77l4.6-4.6a2.5 2.5 0 0 0-3.54-3.54L4.5 8a3.75 3.75 0 0 0 5.3 5.3l3.7-3.7" />}
          label="Attach files"
          onPick={() => {
            onPick?.()
            window.dispatchEvent(new Event(ATTACH_EVENT))
          }}
        />
        <Item
          icon={
            <svg className="rec" viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">
              <circle cx="9" cy="9" r="5.5" />
              <circle cx="9" cy="9" r="3.2" />
            </svg>
          }
          label="Teach a task"
          onPick={onPick}
        />
      </div>
    </div>
  )
}

// Where Report a problem files an issue: BarkBot's own repository, the body naming the build,
// the browser and the window, so a report says what it was seen on.
const ISSUES = 'https://github.com/FRIKKern/barkbot/issues/new'
const version = () => (typeof __BARKBOT_VERSION__ === 'string' && __BARKBOT_VERSION__) || 'unknown'
export function problemUrl() {
  const body = ['**What happened**', '', '', '**What I expected**', '', '', '---', `Version: ${version()}`, `Browser: ${navigator.userAgent}`, `Window: ${window.innerWidth} x ${window.innerHeight}`].join('\n')
  return `${ISSUES}?${new URLSearchParams({body})}`
}

// Support's submenu, to its right: Report a problem opens a prefilled issue in a new tab and
// closes the menus; Copy version puts the build on the clipboard and reads Copied. Left or Escape
// closes it back to Support (taken here, so the account menu stays open).
function SupportMenu({top, onPick, onBack}: {top: number; onPick?: () => void; onBack: () => void}) {
  const box = useRef<HTMLDivElement>(null)
  const [copied, setCopied] = useState(false)
  useEffect(() => box.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus(), [])
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.key !== 'ArrowLeft' && e.key !== 'Escape') || e.nativeEvent.isComposing) return
    e.preventDefault()
    e.stopPropagation()
    onBack()
  }
  return (
    <div ref={box} id="support-menu" role="menu" tabIndex={-1} aria-label="Support" className="menu support-menu" style={{top}} onKeyDown={onKeyDown}>
      <Item
        icon={<Icon d="M8 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM8 5v3.5M8 10.75v.25" />}
        label="Report a problem"
        onPick={() => {
          window.open(problemUrl(), '_blank', 'noopener,noreferrer')
          onPick?.()
        }}
      />
      <Item
        icon={<Icon d="M5.5 5.5h7v7h-7zM10.5 5.5v-2h-7v7h2" />}
        label="Copy version"
        onPick={() => {
          navigator.clipboard?.writeText(version()).then(() => setCopied(true), () => {})
        }}
        trail={copied ? <span className="menu-trail" aria-live="polite">Copied</span> : null}
      />
    </div>
  )
}

// 1.2.3 (oracle-account-menu): three groups, Upgrade plan under Weekly usage, Support's trail a
// chevron, 228 wide. Support opens its submenu (SupportMenu) on a press, Enter or Right, and says
// so (aria-haspopup, aria-expanded). The Upgrade plan glyph is a stand-in. Settings and
// Get Grok Bot for mobile open their dialogs (go); every other row closes the menu.
export function AccountMenu({usage, onPick, onSettings, onMobile}: {usage?: string; onPick?: () => void; onSettings?: () => void; onMobile?: () => void}) {
  // The submenu's top, level with Support's row (6 pt above it, the menu's inset); null: closed.
  const [support, setSupport] = useState<number | null>(null)
  const supportRow = useRef<HTMLDivElement>(null)
  const openSupport = () => setSupport((supportRow.current?.offsetTop ?? 6) - 6)
  return (
    <div role="presentation" className="pop menu-pop account-menu">
      <div role="menu" tabIndex={-1} aria-label="Account" className="menu">
        <div role="group" className="menu-group">
          <Item
            icon={<Icon d="M8 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM8 2.5V8l3.9 3.9" />}
            label="Weekly usage"
            onPick={onPick}
            trail={
              <span className="menu-trail">
                {/* A scene's usage is placeholder words of the captured length (O2): marked so
                    Gate A judges it as the oracle's redacted text, by its box (task-f19cd92181342b3b). */}
                <span className="menu-usage" data-barkbot-placeholder={usage === undefined ? undefined : ''}>
                  {usage ?? weeklyUsage}
                </span>
              </span>
            }
          />
          <Item icon={<Icon d="M8 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM8 10.75v-5.5M5.75 7.5L8 5.25l2.25 2.25" />} label="Upgrade plan" onPick={onPick} />
        </div>
        <div role="group" className="menu-group">
          <Item
            icon={<Icon d="M5 2.5h6a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zM7 11.5h2" />}
            label="Get Grok Bot for mobile"
            onPick={onMobile ?? onPick}
          />
          <Item
            icon={<Icon d="M8 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM6.5 6.5a1.5 1.5 0 1 1 2 1.4c-.4.2-.5.5-.5.9M8 10.75v.25" />}
            label="Support"
            ref={supportRow}
            aria-haspopup="menu"
            aria-expanded={support !== null}
            aria-controls={support !== null ? 'support-menu' : undefined}
            onPick={() => (support === null ? openSupport() : setSupport(null))}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowRight' || e.nativeEvent.isComposing) return
              e.preventDefault()
              e.stopPropagation()
              openSupport()
            }}
            trail={
              <span className="menu-trail">
                <span>{chevron}</span>
              </span>
            }
          />
          <Item
            icon={
              <Icon d="M8 5.75a2.25 2.25 0 1 1 0 4.5 2.25 2.25 0 0 1 0-4.5zM8 1.75v1.5M8 12.75v1.5M1.75 8h1.5M12.75 8h1.5M3.6 3.6l1.05 1.05M11.35 11.35l1.05 1.05M3.6 12.4l1.05-1.05M11.35 4.65l1.05-1.05" />
            }
            label="Settings"
            onPick={onSettings ?? onPick}
          />
        </div>
        <div role="group" className="menu-group">
          <Item
            icon={<Icon d="M6.5 3a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM2 13c.5-2.3 2.3-3.5 4.5-3.5s4 1.2 4.5 3.5M12.5 5.5v4M10.5 7.5h4" />}
            label="Add account"
            onPick={onPick}
          />
          <Item icon={<Icon d="M6.5 13.5h-3v-11h3M10.5 11L13.5 8l-3-3M13.5 8h-7" />} label="Log out" onPick={onPick} />
        </div>
      </div>
      {support !== null && (
        <SupportMenu
          top={support}
          onPick={onPick}
          onBack={() => {
            setSupport(null)
            supportRow.current?.focus()
          }}
        />
      )}
    </div>
  )
}
