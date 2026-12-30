// Overlays: menus, open pickers, dialogs. The overlays lane owns this folder; the frame mounts
// whatever a scene names here (Scene.overlay), so neither lane edits the other's files.
// Captured targets: oracle-composer-menu, oracle-account-menu, oracle-{voice,language}-picker,
// oracle-new-bot-dialog. Each is a fixed layer over the frame, placed by its anchor (styles/overlays.css).
//
// A scene that names an overlay holds it open (Gate A). Otherwise the overlay opens from its
// trigger, found by the trigger's captured label, so the frame needs no handler of its own yet;
// Escape or a click outside closes it.
//
// A modal (Create new Bot, Connect apps, Settings) hides the rest of the window while it is open
// (aria-hidden, and inert): traces/2026-11-08-new-bot.json shows the oracle (Floating UI) setting
// aria-hidden on the rail, the conversation and the panel the moment the dialog appears.
//
// Keys and focus, as traces/2026-11-09-keys.json measured them on the oracle:
//   on open   a modal focuses the dialog itself (Create new Bot: its name field); a menu focuses
//             the menu with no row highlighted; a picker focuses its picked option, highlighted
//             (traced on 0.79.3's Speed list; 1.2.3's Voice dialog focuses its checked voice: ours)
//   arrows    move focus and data-highlighted through the rows (no wrap)
//   Escape    closes without choosing; focus goes back to what had it when the overlay opened
//             (the trigger, when the trigger took focus on the click)
//             The Language list inside the Voice window closes first, back to its own box (VoiceDialog.tsx).
//             A view opened from a menu's row (account menu > Settings): what had it before the
//             menu opened (the trace: Connect apps, not the account menu's button)
//   outside   a click outside closes it and leaves focus on the page (body)
// Enter or Space on a highlighted row clicks it; Home, End and typeahead (a letter, or a quick run of
// letters as a prefix) move focus as a listbox's do. The oracle probe pressed none of these: ours.
import {useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FocusEvent, type KeyboardEvent, type ReactNode} from 'react'
import type {Scene} from '../Shell'
import {AccountMenu, ComposerMenu} from './Menus'
import {VoiceDialog} from './VoiceDialog'
import {NewBotDialog, startFrom} from './NewBotDialog'
import {ConnectApps} from './ConnectApps'
import {AvatarEditor, Settings, type LookLine, type PickLook} from './Views'
import {GetMobile} from './GetMobile'
import {Shortcuts} from './Shortcuts'
import {colourFill, knobOn} from './data'

// `before`: what had focus before the trigger was pressed (a click on a button moves focus to it
// first). A view opened from a menu's row gives focus back there on close: the keys trace's
// Settings (account menu > Settings) gave it to Connect apps, focused before the menu opened.
// `carried`: New Bot, open over from the page before (below).
type Open = {name: string; trigger?: HTMLElement; back?: HTMLElement | null; before?: HTMLElement | null; carried?: Carried}

// Create new Bot opened while a picked bot's page is on its way. That page is made anew (routes/index.tsx Home key={botId}), and this
// layer with it: the dialog closed under the person's hands. So the page that goes notes how the dialog stood, and the page that takes
// its place opens it again before anything is drawn; its words and looks are in new-bot-draft.ts all the time.
// `to`: the bots that page was on its way to as the dialog opened. Another bot's page (the bot just made, Back) comes without it.
// `at`, `caret`: which of the dialog's controls had the focus (-1: none), and the caret or marked letters in its name field.
type Carried = {to: (string | undefined)[]; at: number; caret: [number | null, number | null, 'forward' | 'backward' | 'none' | undefined] | null}
let carried: Carried | null = null
/** The dialog itself, then its fields and buttons in order. */
const controls = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('[role=dialog], [role=dialog] input, [role=dialog] button')]
/** What gets the focus as a dialog that was carried closes, as what opened it went with its page: New Bot, or on a phone, where the list of bots is shut, Bots. */
const openerHere = () => {
  const bots = document.querySelector<HTMLElement>('.convo-head .rail-toggle')
  return bots?.getClientRects().length ? bots : document.querySelector<HTMLElement>('.rail-icon[aria-label="New Bot"]')
}
/** Create in the New Bot dialog: makes the bot; the dialog closes once it is made. `retry`: the id of
 *  a bot whose record write got no answer (CreateRetry), which this Create finishes. `first`: words
 *  that lie unsent in the new bot's Prompt as it opens (never to the server function that makes it). */
export type CreateBot = (b: {name: string; shape: string; colour: string; retry?: string; first?: string}) => Promise<void>
/** A pick in the Voice window: 'voice-picker' (the voice), 'voice-speed' or 'language-picker', and the value. */
export type Choose = (overlay: string, value: string | number) => void
// `change` hands a value on and leaves the overlay open (the Voice window).
// `go` gives way to another overlay; `turn` is the same window with its list open or closed, so what gets the
// focus back when it closes stays as it was.
type Render = (o: {scene?: Scene; close: () => void; away: () => void; change: (overlay: string, value: string | number) => void; go: (name: string) => void; turn: (name: string) => void; create?: CreateBot; look?: Look; carried?: boolean}) => ReactNode
/** The avatar editor's pick for the open bot (Shell), and why its last one was not kept. */
export type Look = {pick: PickLook; note: LookLine | null}

const voiceWindow = (scene: Scene | undefined, change: (overlay: string, value: string | number) => void) => ({
  picked: scene?.voice?.voice,
  speed: scene?.voice?.speed,
  language: scene?.voice?.language,
  bot: scene?.bots.find((b) => b.id === scene.active),
  bots: scene?.bots,
  onPick: (v: string) => change('voice-picker', v),
  onSpeed: (n: number) => change('voice-speed', n),
  onLanguage: (l: string) => change('language-picker', l),
})

const overlays: Record<string, Render> = {
  'composer-menu': ({close}) => <ComposerMenu onPick={close} />,
  'account-menu': ({close, go, scene}) => <AccountMenu usage={scene?.usage} onPick={close} onSettings={() => go('settings')} onMobile={() => go('get-mobile')} onShortcuts={() => go('shortcuts')} />,
  // One window, and the same one with its Language list open: the element is kept between the two.
  'voice-picker': ({scene, change, turn, away}) => <VoiceDialog {...voiceWindow(scene, change)} onGone={away} onList={() => turn('language-picker')} />,
  'language-picker': ({scene, change, turn, away}) => <VoiceDialog {...voiceWindow(scene, change)} list onGone={away} onList={() => turn('voice-picker')} />,
  'new-bot-dialog': ({close, create, scene, carried}) => <NewBotDialog carried={carried} onClose={close} onCreate={create} pick={scene?.newBot} names={scene?.bots.map((b) => b.name)} looks={scene?.bots.map((b) => ({shape: b.shape, colour: b.colour}))} computerName={scene?.computerName} computer={scene?.computer} />,
  // A Bot template's pick fills the half-made bot and gives way to Create new Bot (go).
  'connect-apps': ({close, go, scene}) => (
    <ConnectApps onClose={close} today={scene?.apps?.today} onTemplate={(t) => {
      startFrom(t, scene?.bots.map((b) => ({shape: b.shape, colour: b.colour})))
      go('new-bot-dialog')
    }} />
  ),
  'get-mobile': ({close, scene}) => <GetMobile onClose={close} address={scene?.address} />,
  shortcuts: ({close, scene}) => <Shortcuts onClose={close} sendWithCmd={scene?.prefs?.sendWithCmdEnter} />,
  // The open bot's own looks (scene.bots, with Shell's picks in them); a gate scene's bots have none.
  'edit-avatar': ({scene, look}) => {
    const bot = scene?.bots.find((b) => b.id === scene.active)
    return <AvatarEditor key={scene?.active} shape={bot?.shape} colour={bot?.colour} onPick={look?.pick} note={look?.note} />
  },
  settings: ({scene, close, go}) => <Settings seen={scene?.seen} computerName={scene?.computerName} computer={scene?.computer} online={scene?.online} bots={scene?.bots} prefs={scene?.prefs} onPref={scene?.onPref} onClose={close} onApps={() => go('connect-apps')} />,
  // Permissions' Open apps: Settings gives way to Connect apps (go), whose close gives focus back to
  // what had it before Settings opened.
  // A scene can open Settings on another page (oracle-settings-computer, ...); the tabs switch it.
  'settings-computer': ({scene, close, go}) => <Settings page="Computer" seen={scene?.seen} computerName={scene?.computerName} computer={scene?.computer} online={scene?.online} bots={scene?.bots} prefs={scene?.prefs} onPref={scene?.onPref} onClose={close} onApps={() => go('connect-apps')} />,
  'settings-permissions': ({scene, close, go}) => <Settings page="Permissions" seen={scene?.seen} computerName={scene?.computerName} computer={scene?.computer} online={scene?.online} bots={scene?.bots} prefs={scene?.prefs} onPref={scene?.onPref} onClose={close} onApps={() => go('connect-apps')} />,
  'settings-updates': ({scene, close, go}) => <Settings page="Updates" seen={scene?.seen} computerName={scene?.computerName} computer={scene?.computer} online={scene?.online} bots={scene?.bots} prefs={scene?.prefs} onPref={scene?.onPref} onClose={close} onApps={() => go('connect-apps')} />,
}

const modals = new Set(['new-bot-dialog', 'connect-apps', 'get-mobile', 'shortcuts', 'settings', 'settings-computer', 'settings-permissions', 'settings-updates'])
const rows = '[role=menuitem], [role=option]'

const triggers: Record<string, string> = {
  'Composer actions': 'composer-menu',
  'Open account menu': 'account-menu',
  'New Bot': 'new-bot-dialog',
  'Connect apps': 'connect-apps',
  'Edit Bot avatar': 'edit-avatar',
}

// A modal's Tab stops, in order, found as Viewer.tsx's wrap finds them.
const stops = (dialog: HTMLElement) =>
  [...dialog.querySelectorAll<HTMLElement>('button, [href], input, textarea, select, [contenteditable=true], [tabindex]')].filter((x) => x.tabIndex >= 0 && !x.hasAttribute('disabled') && x.getClientRects().length > 0)

// Which overlay a clicked trigger opens: the one it names (data-picker, as the Voice row, which has no
// label of its own), or by the trigger's label (a label's tail after a comma is a
// status: "Open account menu, new update available"). A bot's rail tile is labelled by the bot's
// name, so a bot named "New Bot" would read as the control; its tile only picks the bot.
function triggered(el: Element | null): Open | null {
  const t = el?.closest<HTMLElement>('button')
  if (t?.matches('.rail-tile:not(.rail-me)')) return null
  if (t?.dataset.picker) return {name: t.dataset.picker, trigger: t}
  const label = t?.getAttribute('aria-label')?.split(', ')[0]
  if (!t || !label) return null
  const name = triggers[label]
  return name ? {name, trigger: t} : null
}

// `scene` is optional so the frame can pass it when it wants the pickers to follow the scene's
// voice settings; without it the Voice window opens on the oracle's captured pick.
// `onOpenChange` hears which overlay is shown (its name, or null when none), whether a scene holds
// it or a click opened it, so the frame can mark the trigger (aria-expanded, a pressed look).
// `onChoose` hears a pick in the Voice window (the frame owns the row it changes); the window stays open.
export function Overlay({name, scene, onOpenChange, onCreateBot, onChoose, look}: {name?: string; scene?: Scene; onOpenChange?: (name: string | null) => void; onCreateBot?: CreateBot; onChoose?: Choose; look?: Look}) {
  const [open, setOpen] = useState<Open | null>(null)
  const openNow = useRef<Open | null>(null)
  openNow.current = open
  const layer = useRef<HTMLDivElement>(null)
  const held = !!name
  const shownName = held ? name : (open?.name ?? null)
  const tell = useRef(onOpenChange)
  tell.current = onOpenChange
  useEffect(() => {
    tell.current?.(shownName ?? null)
  }, [shownName])
  // Where focus goes when the overlay closes: what had it when the first overlay opened, or the
  // trigger; null after an outside click (the oracle leaves focus on the page then).
  const back = useRef<HTMLElement | null>(null)
  // Focus as it was when the pointer went down, before the browser moved it to what was pressed.
  const prior = useRef<Element | null>(null)
  const returnFocus = useRef(true)
  const stay = useRef(false) // the focus goes back without a scroll
  const bound = useRef<Carried['to']>([]) // Carried's `to`, for the overlay that is open
  useLayoutEffect(() => {
    const from = carried
    carried = null
    if (from && onCreateBot && scene?.active && from.to.includes(scene.active)) setOpen({name: 'new-bot-dialog', back: openerHere(), carried: from})
    return () => {
      const el = layer.current
      if (!el || openNow.current?.name !== 'new-bot-dialog') return
      const on = document.activeElement
      const now: Carried = (carried = {
        to: bound.current,
        at: controls(el).indexOf(on as HTMLElement),
        caret: on instanceof HTMLInputElement ? [on.selectionStart, on.selectionEnd, on.selectionDirection ?? undefined] : null,
      })
      // Gone with no new page in its place (the bots could not be read): it does not open by itself with a later one.
      queueMicrotask(() => {
        if (carried === now) carried = null
      })
    }
  }, [])
  const close = (focusBack: boolean) => {
    returnFocus.current = focusBack
    setOpen(null)
  }
  useEffect(() => {
    if (held) return
    const onClick = (e: MouseEvent) => {
      const target = e.target as Element
      // The path as dispatched: a pick inside the layer may already have re-rendered it.
      if (layer.current && e.composedPath().includes(layer.current)) {
        if (target.classList.contains('scrim')) close(false)
        return
      }
      const next = triggered(target)
      if (next) {
        const had = document.activeElement as HTMLElement | null
        next.back = had && had !== document.body ? had : next.trigger
        // A key press (detail 0) moves no focus: what had it is what had it before.
        const was = (e.detail === 0 ? had : prior.current) as HTMLElement | null
        next.before = was && was !== document.body && was.isConnected ? was : null
        // Pressed by a key, it may be scrolled out of sight (a wheel closed its window, `away`): into view first.
        if (e.detail === 0) next.trigger?.scrollIntoView({block: 'nearest'})
      }
      prior.current = null
      setOpen((cur) => {
        // The Voice row is the same trigger whether its window has the Language list open or not.
        if (next && cur?.name !== next.name && !(cur && cur.trigger === next.trigger)) return next
        returnFocus.current = !!next // the trigger again: a toggle; anything else: outside
        return null
      })
    }
    // Escape closes what is open here and is taken, so what it opened from (the picture viewer)
    // stays open; with nothing open here it is left for the page. An Escape that ends an input
    // method's composition drops the candidate word only.
    // Command+comma opens Settings on General, as a Mac app's Settings… does; not while a dialog,
    // menu or list is open (here or elsewhere, the picture viewer; a bot's chat preview is none) or an
    // input method is composing.
    // Command+/ opens Keyboard shortcuts with the same guards; so does Shift+/ (a ?) when the focus
    // is not where words are typed, so a ? typed in Prompt stays in Prompt.
    // Close dialog or Escape gives focus back to what had it.
    const opens = (e: globalThis.KeyboardEvent) => {
      if (e.ctrlKey || e.altKey) return null
      if (e.key === ',' && e.metaKey && !e.shiftKey) return 'settings'
      // By the character, not the key's place: on some layouts the Slash place types a minus (zoom).
      if (e.key === '/' && e.metaKey && !e.shiftKey) return 'shortcuts'
      // Where a / is typed with Shift (over the 7 on a Norwegian or German keyboard) Shift is let through. Not on the keys that type it
      // by themselves (a US keyboard's, the number pad's), nor on the full stop's, where ⌘⇧ is Quote (QuoteSelection.tsx).
      if (e.key === '/' && e.metaKey && e.shiftKey && e.code !== 'Slash' && e.code !== 'NumpadDivide' && e.code !== 'Period') return 'shortcuts'
      // With ⌘ held a browser may give that key's 7 and not its /. Safari has ⌘⇧7 for its tab overview on a German
      // keyboard: Support in the account menu (Menus.tsx) opens the list with no key.
      if (e.key === '7' && e.code === 'Digit7' && e.metaKey && e.shiftKey) return 'shortcuts'
      const t = e.target as HTMLElement | null
      const typing = !!t?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable=false])')
      if (e.key === '?' && e.shiftKey && !e.metaKey && !typing) return 'shortcuts'
      return null
    }
    const onKey = (e: globalThis.KeyboardEvent) => {
      const which = opens(e)
      if (which) {
        if (e.isComposing || openNow.current || document.querySelector('[role=dialog]:not(.preview), [role=menu], [role=listbox]')) return
        e.preventDefault()
        const had = document.activeElement as HTMLElement | null
        const was = had && had !== document.body ? had : null
        setOpen({name: which, back: was, before: was})
        return
      }
      // A control that had the focus in a modal and went away or went off (Create while it creates, the switch a
      // browser's refusal takes) leaves it on the page, where the wrap below hears no key and the rest is inert:
      // Tab goes to the modal's first control, Shift+Tab to its last.
      if (e.key === 'Tab' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.defaultPrevented && openNow.current && modals.has(openNow.current.name) && document.activeElement === document.body) {
        const dialog = layer.current?.querySelector<HTMLElement>('[role=dialog]')
        const to = dialog && stops(dialog).at(e.shiftKey ? -1 : 0)
        if (!to) return
        e.preventDefault()
        to.focus()
        return
      }
      // An Escape a control in the overlay has taken (Connect apps' search emptying its words) is
      // left alone. React's own listener sits on this same document (the app hydrates the whole
      // document), so its stopPropagation does not keep the key from this one; defaultPrevented does.
      if (e.key !== 'Escape' || e.isComposing || e.defaultPrevented || !openNow.current) return
      e.preventDefault()
      close(true)
    }
    const onDown = () => (prior.current = document.activeElement)
    document.addEventListener('pointerdown', onDown, true)
    document.addEventListener('click', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown, true)
      document.removeEventListener('click', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [held])
  // A modal hides everything beside it with aria-hidden="true", as the oracle does (traces/2026-11-08-
  // new-bot.json: the rail, the main column, its header and the panel, the frame the dialog appears),
  // and makes it inert too: aria-hidden alone hides it from assistive tech only, while inert also
  // keeps focus and clicks out of it (the keys trace: Tab stays in the dialog). Each attribute is
  // taken back on close only where this set it.
  const modal = !!shownName && modals.has(shownName)
  useEffect(() => {
    const app = layer.current?.parentElement
    if (!modal || !app) return
    const rest = [...app.children].filter((c) => c !== layer.current)
    const inert = rest.filter((c) => !c.hasAttribute('inert'))
    const hidden = rest.filter((c) => c.getAttribute('aria-hidden') !== 'true')
    inert.forEach((c) => c.setAttribute('inert', ''))
    hidden.forEach((c) => c.setAttribute('aria-hidden', 'true'))
    return () => {
      inert.forEach((c) => c.removeAttribute('inert'))
      hidden.forEach((c) => c.removeAttribute('aria-hidden'))
    }
  }, [modal])
  const typed = useRef<{box: Element; text: string; at: number} | null>(null)
  // Focus on open and on close (see the top of this file).
  useEffect(() => {
    if (held) return
    const el = layer.current
    if (open && el) {
      if (open.back !== undefined) back.current = open.back
      returnFocus.current = true
      // The bot picked, or the one the address names already (Back, an alert); with none it is the first in the rail.
      bound.current = [scene?.active, new URLSearchParams(window.location.search).get('bot') ?? scene?.bots[0]?.id]
      if (open.carried) {
        const {at, caret} = open.carried, all = controls(el), to = all[at] ?? all[0]
        to?.focus()
        if (caret && to instanceof HTMLInputElement) to.setSelectionRange(...caret)
        return
      }
      if (el.contains(document.activeElement)) return
      // A non-modal dialog (the avatar editor) takes it on its picked shape, so its keys work at once:
      // it sits last in the page's order, and Tab would walk the whole panel to reach it.
      const first =
        el.querySelector<HTMLElement>('[role=dialog]') && modal
          ? el.querySelector<HTMLElement>('[role=dialog]')
          : (el.querySelector<HTMLElement>('[role=option][aria-selected=true], [role=radio][aria-checked=true]') ??
            el.querySelector<HTMLElement>('[role=dialog] .shape-btn[aria-pressed=true]') ??
            el.querySelector<HTMLElement>('[role=menu]'))
      first?.focus()
      return
    }
    if (!open) {
      typed.current = null
      const to = back.current
      back.current = null
      if (returnFocus.current && to?.isConnected) to.focus({preventScroll: stay.current})
      stay.current = false
    }
  }, [open, modal, held])
  // A pick taken back replaces the editor. Restore lost focus, but leave it on a tile pressed with Enter.
  const editorBot = !held && open?.name === 'edit-avatar' ? scene?.active : undefined
  useEffect(() => {
    if (!editorBot || !openNow.current || document.activeElement !== document.body) return
    layer.current?.querySelector<HTMLElement>('.shape-btn[aria-pressed=true]')?.focus()
  }, [editorBot])
  // Arrows walk the rows of a menu or list (no wrap); Home and End go to the first and last row; a
  // typed letter goes to the next row whose label starts with it; Space picks as Enter does. The
  // focused row carries data-highlighted.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const box = (e.target as Element).closest('[role=menu], [role=listbox]')
    // In a modal, Tab from its last control goes to its first and Shift+Tab from its first (or the
    // dialog itself) to its last: the rest of the window is inert, so Tab would leave for the
    // browser's own bar.
    if (!box && modal && e.key === 'Tab' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const dialog = (e.target as Element).closest<HTMLElement>('[role=dialog]')
      if (!dialog) return
      const all = stops(dialog)
      if (all.length === 0) return
      const at = e.target as HTMLElement
      if (e.shiftKey ? at === all[0] || at === dialog : at === all[all.length - 1]) {
        e.preventDefault()
        ;(e.shiftKey ? all[all.length - 1] : all[0]).focus()
      }
      return
    }
    if (!box) return
    // Tab and Shift+Tab are held in an open menu or list, as the oracle's Radix menus do: nothing
    // makes the page inert for these, so Tab would walk out and leave the menu open behind.
    if (e.key === 'Tab') {
      e.preventDefault()
      return
    }
    const items = [...box.querySelectorAll<HTMLElement>(rows)]
    const at = items.indexOf(e.target as HTMLElement)
    if (e.target !== box && at < 0) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const to = at < 0 ? (e.key === 'ArrowDown' ? 0 : items.length - 1) : Math.max(0, Math.min(items.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))
      items[to]?.focus()
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      items[e.key === 'Home' ? 0 : items.length - 1]?.focus()
    } else if ((e.key === 'Enter' || e.key === ' ') && at >= 0) {
      e.preventDefault()
      if (!e.repeat) items[at].click()
    } else if (e.key.length === 1 && e.key !== ' ' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.nativeEvent.isComposing) {
      // Letters typed in the same menu or list within 500 ms make one prefix. Search from the
      // focused row for a run, from the next row for a first or repeated letter, wrapping at the end.
      e.preventDefault()
      const now = Date.now()
      const prev = typed.current
      const run = prev && prev.box === box && now - prev.at < 500 ? prev.text + e.key.toLowerCase() : e.key.toLowerCase()
      typed.current = {box, text: run, at: now}
      const same = [...run].every((c) => c === run[0])
      const find = (prefix: string, from: number) => {
        for (let i = 0; i < items.length; i++) {
          const row = items[(from + i) % items.length]
          if ((row.textContent ?? '').trim().toLowerCase().startsWith(prefix)) return row
        }
        return undefined
      }
      const start = at < 0 ? 0 : at
      const hit = run.length > 1 ? (find(run, start) ?? (same ? find(run[0], start + 1) : undefined)) : find(run, start + 1)
      hit?.focus()
    }
  }
  const onFocus = (e: FocusEvent<HTMLDivElement>) => {
    const row = (e.target as Element).closest(rows)
    if (!row) return
    row.parentElement
      ?.closest('[role=menu], [role=listbox]')
      ?.querySelectorAll('[data-highlighted]')
      .forEach((r) => r.removeAttribute('data-highlighted'))
    row.setAttribute('data-highlighted', '')
  }
  const shown = held ? {name} : open
  const render = shown ? overlays[shown.name] : undefined
  if (!shown || !render) return null
  // Accent reads Bot color: the open bot's colour draws Settings' on switches and the Speed fill
  // (--accent); a bot with no colour, as every gate scene's, keeps the blue the styles fall back to.
  const own = scene?.bots.find((b) => b.id === scene.active)?.colour
  const accent = colourFill(own), knob = knobOn(accent)
  return (
    <div ref={layer} className="overlay" data-overlay={shown.name} data-knob={knob && 'own'} onKeyDown={onKeyDown} onFocus={onFocus} style={accent ? ({'--accent': accent, '--knob': knob} as CSSProperties) : undefined}>
      {render({
        scene,
        // Bound to the overlay it was rendered for: a Create that lands after its dialog was closed
        // (Escape or Cancel while it read Creating…) leaves whatever opened since alone.
        close: () => !held && openNow.current === shown && close(true),
        // Its trigger was scrolled out of sight: the focus goes back to it, and the scroll stays where the person took it.
        away: () => {
          if (held || openNow.current !== shown) return
          stay.current = true
          close(!!layer.current?.contains(document.activeElement)) // not from where the person took it: Shift+Tab out of Speed
        },
        change: (overlay: string, value: string | number) => onChoose?.(overlay, value),
        go: (n: string) => !held && setOpen((cur) => ({name: n, back: cur?.before ?? cur?.back})),
        turn: (n: string) => !held && setOpen((cur) => cur && {...cur, name: n}),
        create: onCreateBot,
        look,
        carried: !!open?.carried,
      })}
    </div>
  )
}
