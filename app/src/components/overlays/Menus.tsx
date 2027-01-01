// The two menus: Composer actions (opened by the composer's + button) and Account (opened by
// the rail's account button). Measured on fixtures/states/oracle-{composer,account}-menu.json.
// Attach files opens the sending composer's file chooser. The rows BarkBot has nothing behind yet (Teach
// a task, and four of the account menu's) say so under the row (useNotYet).
import {useContext, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type Ref} from 'react'
import {ATTACH_EVENT, Icon} from '../Composer'
import {ComposerSettings} from '../Viewer'
import {weeklyUsage} from './data'
import {useCopy} from './copied'
import {useBeside} from './beside'
import {submenuPlace} from './submenu'

// `popup`: the row opens a submenu (its id, and whether it is open now). `note`: one line under the
// row, in a polite live region (outside the row, so the row's name stays its label).
function Item({icon, label, trail, onPick, popup, rowRef, onKeyDown, note}: {icon: ReactNode; label: string; trail?: ReactNode; onPick?: () => void; popup?: {id: string; open: boolean}; rowRef?: Ref<HTMLDivElement>; onKeyDown?: (e: KeyboardEvent<HTMLDivElement>) => void; note?: string}) {
  const row = (
    <div
      ref={rowRef}
      role="menuitem"
      tabIndex={-1}
      className="menu-item"
      onClick={onPick}
      onKeyDown={onKeyDown}
      aria-haspopup={popup ? 'menu' : undefined}
      aria-expanded={popup ? popup.open : undefined}
      aria-controls={popup?.open ? popup.id : undefined}
    >
      <span className="menu-icon">{icon}</span>
      <div className="menu-label">
        <span>{label}</span>
      </div>
      {trail}
    </div>
  )
  if (note === undefined) return row
  return (
    <>
      {row}
      <p ref={inView} className="menu-note" role="status" aria-live="polite">
        {note}
      </p>
    </>
  )
}

// A note that opens under the menu's last row, in a window so low that the rows scroll, comes into view.
export const inView = (note: HTMLElement | null) => note?.scrollIntoView({block: 'nearest'})

// The rows BarkBot has nothing behind yet: a press keeps the menu open and says '<row> is not in BarkBot
// yet' under that row, until the menu closes or another row is picked.
function useNotYet() {
  const [noted, setNoted] = useState<string | null>(null)
  const dead = (label: string) => ({label, onPick: () => setNoted(label), note: noted === label ? `${label} is not in BarkBot yet` : undefined})
  return {dead, clear: () => setNoted(null)}
}

const chevron = <Icon d="M6 4l4 4-4 4" />

// The + the menu opens from: the picture viewer's while the viewer is open, else the conversation's.
const PLUS = 'button[aria-label="Composer actions"]'

// The menu's left 9 left of the +, its foot 4 above it, measured: the composer is centred and at most
// 768 wide, so at 1600 the + is far right of the rail edge the captured 103.5 (103 since 1.11.1) assumed. It sets
// --plus-left and --plus-foot, which the stylesheet reads (overlays.css), on open and on a resize.
function usePlusAnchor() {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const place = () => {
      const at = (document.querySelector(`.viewer ${PLUS}`) ?? document.querySelector(PLUS))?.getBoundingClientRect()
      const el = ref.current
      if (!el || !at || !at.height) return
      el.style.setProperty('--plus-left', `${at.left - 9}px`)
      el.style.setProperty('--plus-foot', `${innerHeight - at.top + 4}px`)
    }
    place()
    addEventListener('resize', place)
    return () => removeEventListener('resize', place)
  }, [])
  return ref
}

// `onAttach`: closes the menu with the focus going on to Prompt. While the last message waits no file is taken: then as any row.
export function ComposerMenu({onPick, onAttach = onPick}: {onPick?: () => void; onAttach?: () => void}) {
  const {waits} = useContext(ComposerSettings)
  const root = usePlusAnchor()
  const {dead} = useNotYet()
  return (
    <div ref={root} role="presentation" className="pop menu-pop composer-menu">
      <div role="menu" tabIndex={-1} aria-label="Composer actions" className="menu">
        <Item
          icon={<Icon d="M10.5 5.5l-4.25 4.25a1.25 1.25 0 0 0 1.77 1.77l4.6-4.6a2.5 2.5 0 0 0-3.54-3.54L4.5 8a3.75 3.75 0 0 0 5.3 5.3l3.7-3.7" />}
          label="Attach files"
          onPick={() => {
            ;(waits ? onPick : onAttach)?.()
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
          {...dead('Teach a task')}
        />
      </div>
    </div>
  )
}

// Where Report a problem files an issue: BarkBot's own repository.
const ISSUES_NEW = 'https://github.com/FRIKKern/barkbot/issues/new'

/** A new issue's address, its body carrying the build, the browser and the window size. */
function problemUrl(version: string | null, agent: string, width: number, height: number) {
  const body = ['**What happened**', '', '', '**BarkBot**', '', `- Version: ${version ?? 'unknown'}`, `- Browser: ${agent}`, `- Window: ${width} x ${height}`].join('\n')
  return `${ISSUES_NEW}?${new URLSearchParams({body})}`
}

// Support's submenu, to the right of the account menu, or where it is whole when there is no room there (submenu.ts):
// Report a problem opens a prefilled issue in a
// new tab and closes the menu; Copy version puts the build on the clipboard (without the clipboard
// API too) and says Copied, or Could not copy, for 2 s (copied.ts); Keyboard shortcuts gives way to that
// list, the way to it with no key, as a browser may keep the key for itself. On open its first row has focus;
// Left or Escape closes it and gives focus back to Support (the overlay's Escape is left alone:
// defaultPrevented).
function SupportMenu({id, onPick, onKeys}: {id: string; onPick?: () => void; onKeys?: () => void}) {
  const box = useBeside<HTMLDivElement>('.account-menu [aria-haspopup=menu]', (row, el) => {
    const root = el.parentElement!.getBoundingClientRect()
    el.style.left = el.style.top = ''
    const to = submenuPlace(el.getBoundingClientRect(), root, row, innerWidth, innerHeight)
    if (to) Object.assign(el.style, {left: `${to.left - root.left}px`, top: `${to.top - root.top}px`})
    el.toggleAttribute('data-over', !!to?.over)
  })
  const [said, copy] = useCopy()
  useEffect(() => box.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus(), [])
  const version = __BARKBOT_VERSION__
  return (
    <div ref={box} id={id} role="menu" tabIndex={-1} aria-label="Support" className="menu support-menu">
      <Item
        icon={<Icon d="M8 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM8 5v3.5M8 10.75v.25" />}
        label="Report a problem"
        onPick={() => {
          window.open(problemUrl(version, navigator.userAgent, window.innerWidth, window.innerHeight), '_blank', 'noopener,noreferrer')
          onPick?.()
        }}
      />
      <Item
        icon={<Icon d="M5.5 5.5h7v7h-7zM3.5 10.5v-7h7" />}
        label={said ?? 'Copy version'}
        onPick={() => void copy(version ?? 'unknown')}
      />
      <Item
        icon={<Icon d="M3 4h10a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM4.75 6.75v.25M8 6.75v.25M11.25 6.75v.25M5.5 9.5h5" />}
        label="Keyboard shortcuts"
        onPick={onKeys ?? onPick}
      />
    </div>
  )
}

// 1.2.3 (oracle-account-menu): three groups, Upgrade plan under Weekly usage, Support's trail a
// chevron, 228 wide. The oracle's Support says aria-haspopup="menu"; no capture shows its submenu,
// so ours (SupportMenu) is our own. The Upgrade plan glyph is a stand-in. Settings and Get Grok Bot
// for mobile open their dialogs (go); Support opens its submenu (a press, Enter or Right). Weekly
// usage, Upgrade plan, Add account and Log out have no page in BarkBot and say so (useNotYet; Log out
// only says so; nothing signs out). Focus on another row closes the submenu.
// `onShortcuts` is `onKeys` in SupportMenu: scripts/lib/overlay-routes.mjs takes a row with the registry's own name for a row of the
// account menu itself, and this one is there only once Support is open. That rule goes on opening the list by its key.
export function AccountMenu({usage, onPick, onSettings, onMobile, onShortcuts}: {usage?: string; onPick?: () => void; onSettings?: () => void; onMobile?: () => void; onShortcuts?: () => void}) {
  const [sub, setSub] = useState(false)
  const {dead, clear} = useNotYet()
  const support = useRef<HTMLDivElement>(null)
  const subId = useId()
  const back = () => {
    setSub(false)
    support.current?.focus()
  }
  // Beside the menu, a second click on Support puts focus back on the row while its submenu
  // stays open. Take Escape and Left from either menu until the submenu closes.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // Opening Support moves focus to Report a problem. A held key must not pick it too.
    if (sub && e.repeat && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault()
      e.stopPropagation()
      return
    }
    if (!sub || (e.key !== 'Escape' && e.key !== 'ArrowLeft') || e.nativeEvent.isComposing) return
    e.preventDefault()
    e.stopPropagation()
    back()
  }
  return (
    <div role="presentation" className="pop menu-pop account-menu" onKeyDown={onKeyDown}>
      <div role="menu" tabIndex={-1} aria-label="Account" className="menu" onFocus={(e) => e.target !== support.current && setSub(false)}>
        <div role="group" className="menu-group">
          <Item
            icon={<Icon d="M8 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM8 2.5V8l3.9 3.9" />}
            {...dead('Weekly usage')}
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
          <Item icon={<Icon d="M8 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM8 10.75v-5.5M5.75 7.5L8 5.25l2.25 2.25" />} {...dead('Upgrade plan')} />
        </div>
        <div role="group" className="menu-group">
          <Item
            icon={<Icon d="M5 2.5h6a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zM7 11.5h2" />}
            label="Get BarkBot for mobile"
            onPick={onMobile ?? onPick}
          />
          <Item
            icon={<Icon d="M8 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM6.5 6.5a1.5 1.5 0 1 1 2 1.4c-.4.2-.5.5-.5.9M8 10.75v.25" />}
            label="Support"
            rowRef={support}
            popup={{id: subId, open: sub}}
            onPick={() => {
              clear()
              // Lying on the rows, it hides some of them: a second press on Support takes it away.
              if (document.getElementById(subId)?.hasAttribute('data-over')) back()
              else setSub(true)
            }}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowRight') return
              e.preventDefault()
              clear() // its note above would stand the row off its submenu
              setSub(true)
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
            {...dead('Add account')}
          />
          <Item icon={<Icon d="M6.5 13.5h-3v-11h3M10.5 11L13.5 8l-3-3M13.5 8h-7" />} {...dead('Log out')} />
        </div>
      </div>
      {sub && <SupportMenu id={subId} onPick={onPick} onKeys={onShortcuts} />}
    </div>
  )
}
