// The three panes: rail, conversation, details. Sizes and colours come from the captured
// oracle state fixtures/states/oracle-turn-1040.json (see styles.css). The bots' faces are
// plain stand-ins of the same size (O2): never the oracle's mascot art.
import {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject} from 'react'
import {flushSync} from 'react-dom'
import {Composer, Icon, placeholderFor, type ComposerStart} from './Composer'
import {Rail} from './Rail'
import {backToTile, drawerStart, leaveTile, leftDrawer, notePick, takePick} from './railDrawer'
import {Details, PANEL_WIDTH} from './Details'
import {FacePicture, OpenBot, type Looks} from './parts'
import {Overlay, type CreateBot} from './overlays'
import type {Prefs} from '../chat/settings'
import {Rich, Transcript, fromScene, type SceneRow} from './Transcript'
import {scenePicture} from './Cards'
import {OpenViewer, Viewer, type ViewerBot, type Viewing} from './Viewer'
import {lineFor, lookWords, type LookChange, type LookNote} from '../chat/look-again'
import type {Voice, VoiceField} from '../chat/voice'
import type {Bubble} from '../chat/useConversation'
import type {StoredWord} from '../chat/stored-known'
import type {AtWork, ToolUse} from '../chat/turns'
import {plainLine, previewCut} from '../chat/previews'
import {copyText, shareHtml, shareMarkdown, shareSheet, shareText} from '../chat/share'
import {Tooltip, focusQuietly} from './tips'
import {FleetNote} from './FleetNote'
import {Switcher} from './Switcher'
import {FindBar} from './FindBar'
import {BotPage, panelKey} from './BotPage'
import {askRename, canTakeFocus, takeRename} from './renameAsk'

/** A bot as the page knows it: by its id; the name is only its label, so two bots may share one.
 *  `shape` and `colour`: the looks it was made with, drawn on its tile, pill and avatar (parts.tsx Face). */
export type SceneBot = {id: string; name: string; main?: boolean; shape?: string; colour?: string; description?: string}
export type Avatar = {notes: Record<string, LookNote>; pick: (id: string, step: LookChange[]) => void; again: (id: string) => void}

export type Scene = {
  bots: SceneBot[]
  /** The open bot's id. */
  active?: string
  panelOpen: boolean
  computer?: string
  /** When Barkpark last heard from the bot's computer (its last_seen_at, ISO; null: never or no
   *  computer). Settings > Computer draws it as "Last opened ... ago". */
  seen?: string | null
  /** The bot's computer's name as Barkpark lists it, for Settings > Computer's device row (the live
   *  page; gate scenes give none and keep the captured placeholder). */
  computerName?: string | null
  /** A gate scene whose capture shows Settings > Computer's device line as "Computer · Online now"
   *  (gate/transcripts.ts devices): the redacted computer is drawn online. The live page reads it
   *  from computerName and computer instead. */
  online?: boolean
  /** Voice chat: the voice (the panel's one row), its speed and the language (in the Voice window). */
  voice?: {voice: string; speed: number; language: string}
  tab?: 'activity' | 'library'
  /** Each bot's last message by bot id, shown in its chat preview on hover. Placeholder text in scenes (O2). */
  previews?: Record<string, string>
  /** When each bot's preview line was written (ISO), by bot id: the card's "5 min ago". */
  previewTimes?: Record<string, string>
  /** The account menu's Weekly usage text. Placeholder text in scenes (O2). */
  usage?: string
  /** An open menu, picker or dialog, by name (components/overlays). */
  overlay?: string
  /** Create new Bot's opening pick, shape and colour, as its capture shows it (gate/transcripts.ts newBots). */
  newBot?: {shape: string; colour: string}
  /** The conversation on screen, as lengths (gate/transcripts.ts); `time` shows its time row, `lift` where its scroll was left. */
  transcript?: {bubbles: SceneRow[]; time?: string; lift?: number}
  /** The composer as captured: words typed, pictures or a file waiting (gate scenes). */
  composer?: ComposerStart
  /** Connect apps as captured: the day its Calendar tile shows (the live page shows today). */
  apps?: {today: string}
  /** The picture viewer as captured: open on the conversation's first message with pictures, at
   *  picture `at` (0 is the first; oracle-picture-viewer: 1, -rest: 2). */
  viewer?: {at: number}
  /** The account's kept Settings switches and how a flip saves one (the live page; chat/settings.ts). */
  prefs?: Prefs
  onPref?: (field: keyof Prefs, on: boolean) => void
  /** This page's own address (location.origin), which Get mobile draws as a QR code (the live
   *  page; gate scenes give none and keep the plain frame). */
  address?: string
  /** The mark the bots were read with (server/account.ts), if it is known, and where a new name is noted with the mark of the
   *  page it was typed on (the live page; chat/rename-again.ts). With none known no name is saved (Details.tsx BotName). */
  typedAs?: {account?: string; note: (id: string, name: string, account: string | null) => void}
}

function ViewerReply({text}: {text: string}) {
  // Before a focused Copy button goes with its reply, give focus to the region that stays.
  useLayoutEffect(() => () => document.activeElement?.closest<HTMLElement>('.viewer-all')?.focus({preventScroll: true}), [])
  return <Rich text={text} />
}

// The scene is where the page starts; what the person does from there (panel, tab, the bot they
// pick in the rail) is held here, so the live page and the gate share one behaviour.
// Bots are known by id everywhere: picking, renames, Working and Unread. The name is the label.
// `onPickBot` tells the page which bot (its id) is now active, so it can load that bot's conversation.
// `onRenameBot` tells it a bot's id and new name (for a composer the page passes in, and for saving it).
// `avatar` keeps the live picks and retry lines above this Shell. Gate scenes keep their own picks.
// `onVoice` hears a Voice chat pick for the open bot: which value, and the card as it now reads.
// The details panel stays open however narrow the window: 1.2.3 holds the conversation column at
// 424 and narrows the panel instead (208 at 720: oracle-main-720, -790). 0.79.3 closed it under 800.
// No state was captured under 720.
// Which Voice chat value each picker changes (the Voice dialog's slider says 'voice-speed').
const voiceRows: Record<string, keyof NonNullable<Scene['voice']>> = {'voice-picker': 'voice', 'voice-speed': 'speed', 'language-picker': 'language'}

// The details panel's open or closed choice made on this page (pill, Close, Escape); undefined until
// one is made, so a fresh load starts from the scene's value.
let keptPanel: boolean | undefined

// Rename on a bot tile's menu (TileMenu.tsx): the bot asked for, by id, until its Bot name field has
// the focus, is kept in renameAsk.ts across the remount of a pick, with whether the person went on
// elsewhere while that pick loaded.

// The bot open before the one open now: Go to bot opens on it (Switcher.tsx). Noted as the open bot changes, however
// it does: a pick, Back and Forward, a new bot, an alert or the away card. Kept here across the remount of a pick.
let lastBot: string | undefined
let openedBot: string | undefined

// The details panel's width (--details), dragged on its left edge (Details.tsx): 280 to 560, 320 at
// first. The live page (`keepWidth`) keeps it in this browser and reads it back on load; a gate
// scene keeps none, so every captured state stays 320. keptWidth carries it across a pick's remount.
const WIDTH_KEY = 'barkbot.details-width'
const fitWidth = (w: number) => Math.round(Math.min(PANEL_WIDTH.max, Math.max(PANEL_WIDTH.min, w)))
let keptWidth: number | undefined

// `workingBots`: the ids of the bots whose run is in progress, from the chat stream (the same signal as the
// transcript's working row; both flip at the same ms in traces say-hi, say-hi-2, storage).
// `library`: the open conversation's bubbles and picture route, which the Library tab lists (the live
// page's; a gate scene gives none, so its Library stays empty as captured), and the tools its turns
// used while the page was open (Activity's Turns), and whether its turn still runs (the newest Turns row reads Working) or waits for you.
// `waitingBots`: ids of bots that are not open and halt to ask (the fleet stream says blocked).
// `unreadBots`: ids of bots the page itself marks unread; Shell adds its own by the oracle's rule
// (useUnread below).
// `onSendAbout`: sends words about the picture open in the viewer (its id and name); answers why
// not, as a send does. `onAboutLeft`: what that box held as the viewer closed; `onAboutHolds`: what it holds, each time that changes. Without `onSendAbout` (gate scenes) the viewer's box is drawn only, as captured.
export function Shell({scene: start, transcript, composer, onSendAbout, onAboutLeft, onAboutHolds, onPickBot, onRenameBot, onDescribeBot, lineNote, avatar, onVoice, onCreateBot, workingBots = [], waitingBots = [], unreadBots = [], picked: pageActive, library, keepWidth}: {scene: Scene; keepWidth?: boolean; library?: {bubbles: Bubble[]; stored?: StoredWord; sessionUnsure?: boolean; picture?: (id: string) => string | null; tools?: ToolUse[]; working?: AtWork}; transcript?: ReactNode; composer?: ReactNode; onSendAbout?: (text: string, id: string, name: string, at: {id: string; here: () => boolean}) => Promise<string | null>; onAboutLeft?: (left: ComposerStart | null, id: string, name: string) => void; onAboutHolds?: (words: string, line: string | undefined, id: string, name: string, message: string) => void; onPickBot?: (id: string) => void; picked?: string; onRenameBot?: (id: string, name: string) => void; onDescribeBot?: (id: string, line: string) => void; lineNote?: (id: string) => ReactNode; avatar?: Avatar & {editing: (open: boolean) => void}; onVoice?: (id: string, field: VoiceField, value: string | number, now: Voice) => void; onCreateBot?: CreateBot; workingBots?: string[]; waitingBots?: string[]; unreadBots?: string[]}) {
  // A pick remounts this Shell with the scene's panelOpen; the open or closed choice made on this
  // page wins over it until the page is loaded again (keptPanel, set wherever `wanted` changes).
  const [wanted, setWantedState] = useState(() => keptPanel ?? start.panelOpen)
  const setWanted = (open: boolean | ((o: boolean) => boolean)) => setWantedState((o) => (keptPanel = typeof open === 'function' ? open(o) : open))
  // Grok 1.3.0 (decision 0011): below 792 the panel is not drawn (oracle-main-720, -790: no panel;
  // measured open at 800..792, gone at 791), and it comes back at 792. A press on View
  // conversation details there still opens it, until the window is widened or narrowed again.
  const [narrowOpen, setNarrowOpen] = useState(false)
  // The window made narrower takes the panel away at once, with no slide: only a person's own close slides.
  // The panel goes with the focus in it, turned inert: noted here, and given to the name below.
  const leftPanel = useRef(false)
  const narrow = useNarrow(useCallback(() => {
    leftPanel.current = !!document.activeElement?.closest('aside.details')
    setNarrowOpen(false)
    if (isNarrow()) atOnce()
  }, []))
  const panelOpen = narrow ? narrowOpen : wanted
  // A press, a key and Rename go by the window as it is at that moment, not by `narrow`: the first drawing takes every
  // window for a wide one, and so does each new page of a pick. A press before that was put right turned the wide
  // window's choice over instead, and nothing opened.
  const openNow = () => (isNarrow() ? narrowOpen : wanted)
  // `sizing`: no width transition while the edge is dragged or the kept width is first put in, so
  // the panel follows the pointer; the open and close transition runs from whatever width it has.
  const [width, setWidthState] = useState(() => (keepWidth && keptWidth) || PANEL_WIDTH.start)
  const [sizing, setSizing] = useState(false)
  const atOnce = () => {
    setSizing(true)
    requestAnimationFrame(() => requestAnimationFrame(() => setSizing(false)))
  }
  const setWidth = useCallback((w: number) => {
    const fit = fitWidth(w)
    setWidthState(fit)
    if (!keepWidth) return
    keptWidth = fit
    try { localStorage.setItem(WIDTH_KEY, String(fit)) } catch {}
  }, [keepWidth])
  useEffect(() => {
    if (!keepWidth || keptWidth !== undefined) return
    let read = NaN
    try { read = parseFloat(localStorage.getItem(WIDTH_KEY) ?? '') } catch {}
    if (!Number.isFinite(read)) return
    keptWidth = fitWidth(read)
    setWidthState(keptWidth)
    atOnce() // not cancelled on cleanup: StrictMode's second run returns early, and must not leave it on
  }, [keepWidth])
  const setPanelOpen = (open: (o: boolean) => boolean) => (isNarrow() ? setNarrowOpen : setWanted)(open)
  // A close while the focus is in the panel (a tab, the Bot name field, Close) puts the focus on the
  // pill, where the panel opens again; the panel turns inert and would drop it on the body.
  const pillRef = useRef<HTMLButtonElement>(null)
  // On a phone (styles/phone.css, under 600) the rail is a drawer the Bots button opens; a pick, a
  // press on the backdrop or Escape closes it, and the focus goes back to the button. Opening puts the
  // focus on the rail's Tab stop; a Tab out of it into the conversation closes it; a pick's new page
  // puts the focus on its own Bots button (railDrawer.ts).
  const [railOpen, setRailOpen] = useState(false)
  const botsRef = useRef<HTMLButtonElement>(null)
  const pageBots = useRef<HTMLButtonElement>(null) // the same button on the bot's page, while that is open
  const closeRail = useCallback(() => {
    setRailOpen(false)
    // A backdrop press can blur the tile before click. Crossing the phone width also calls this with the drawer shut.
    const at = document.activeElement
    if (at?.closest('aside.rail') || (railOpen && at === document.body)) (pageBots.current ?? botsRef.current)?.focus()
  }, [railOpen])
  useEffect(() => {
    if (!railOpen || !matchMedia(PHONE).matches) return
    // The drawer is drawn now (its visibility flips at once on open), so its tiles take the focus.
    drawerStart(botsRef.current?.closest('.app')?.querySelector('aside.rail'))?.focus()
    // A press on empty rail space can blur the tile before typing moves focus to Prompt.
    // Watch where focus arrives, even when it comes from no control at all.
    const shut = (e: FocusEvent) => {
      if (matchMedia(PHONE).matches && leftDrawer(e.target as Element | null)) setRailOpen(false)
    }
    document.addEventListener('focusin', shut)
    return () => document.removeEventListener('focusin', shut)
  }, [railOpen])
  const closePanel = useCallback(() => {
    const inPanel = !!document.activeElement?.closest('aside.details')
    // Drawn at once: what a phone's sheet covered takes no focus till the sheet is gone (below).
    if (isNarrow()) flushSync(() => setNarrowOpen(false))
    else setWanted(false)
    if (inPanel) pillRef.current?.focus()
  }, [])
  // Under 600 the open panel is a sheet over the whole conversation (styles/mobile.css). So the conversation is inert under it, as
  // it is under the bot's page, and a focus it had, or none, goes to the sheet's Close: a second Enter shuts it again. Left on the
  // name, the keyboard and a screen reader went on through what is covered, and a letter typed there went into the message box. The
  // focus anywhere else (a field in the panel, the list of bots while it is open) stays. The list shut over the sheet: Bots is under
  // it and takes no focus, so Close does. Rename's own focus comes after this one.
  // The window made wider or narrower past that line (a phone turned) shuts the list of bots too: left open, it came back over the
  // conversation by itself at the next turn, whatever the person was at by then. The focus stays on its bot, or goes to Bots.
  const phone = useNarrow(closeRail, PHONE)
  const sheet = phone && narrow && narrowOpen
  useLayoutEffect(() => {
    const at = document.activeElement
    if (!sheet || (at && at !== document.body && !at.closest(railOpen ? 'main.convo' : 'main.convo, aside.rail'))) return
    document.querySelector<HTMLElement>('aside.details .close[aria-label="Close"]')?.focus()
  }, [sheet, railOpen])
  // The window made wider or narrower took the panel away with the focus in it: the name that opens it has it, as after Close.
  useLayoutEffect(() => {
    if (leftPanel.current && !panelOpen) pillRef.current?.focus({preventScroll: true})
    leftPanel.current = false
  }, [narrow, panelOpen])
  // The bot's own page (BotPage.tsx), opened by the panel's gear, stands over the conversation and the panel;
  // both stay drawn and are inert meanwhile. X or Escape closes it and the focus goes back to the gear, or to
  // the pill if the panel went (a window made narrow). A pick in the rail closes it for the bot picked.
  const [paged, setPaged] = useState(false)
  const gearRef = useRef<HTMLButtonElement>(null)
  const pageShare = useRef<HTMLButtonElement>(null)
  const leavePage = useCallback(() => {
    gearRef.current?.focus({preventScroll: true})
    if (document.activeElement !== gearRef.current) pillRef.current?.focus({preventScroll: true})
  }, [])
  const closePage = useCallback(() => {
    flushSync(() => setPaged(false))
    leavePage()
  }, [leavePage])
  // Escape closes the details panel as a press on the pill does (Grok 1.0.3; parity/items/C1.json),
  // wherever the focus is. An Escape something already took (a menu, picker or dialog, the picture
  // viewer, the Library search, the Bot name field) or an input method's Escape closes nothing more.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return
      // A bot's chat preview (the pointer on its rail tile) is a dialog that takes no keys.
      if (document.querySelector('[role=dialog]:not(.preview), [role=menu], [role=listbox]')) return
      // An open rail drawer is what Escape closes first.
      if (railOpen && matchMedia(PHONE).matches) return closeRail()
      if (paged) return closePage()
      closePanel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [closePanel, closeRail, closePage, railOpen, paged])
  // Command+\ (Ctrl+\ off a Mac) opens and closes the details panel as a press on the pill does,
  // wherever the focus is: so it opens again without Tabbing back to the pill. A close from inside
  // the panel puts the focus on the pill (closePanel); an open leaves the focus where it was, but for a phone's sheet.
  const togglePanel = useRef(() => {})
  togglePanel.current = () => (openNow() ? closePanel() : setPanelOpen(() => true))
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!panelKey(e) || e.defaultPrevented || e.isComposing) return
      if (document.querySelector('[role=dialog]:not(.preview), [role=menu], [role=listbox]')) return
      e.preventDefault()
      if (e.repeat) return
      togglePanel.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  // The Voice chat card's values as the person picked them (a pick in its picker changes the row).
  const [voice, setVoice] = useState(start.voice)
  const [picked, setPicked] = useState<string | undefined>(undefined)
  // The overlay that is up, whether the scene holds it or a click opened it (Overlay's
  // onOpenChange), so its trigger in the panel shows open (Pick's aria-expanded, the pencil).
  const [opened, setOpened] = useState<string | null>(null)
  // `picked` from the page, when it gives one, is the tile the rail shows as open (a pick it holds or takes back).
  // Only standalone scenes need a local face. The live list already includes every pick.
  const [looks, setLooks] = useState<Record<string, Looks>>({})
  const bots = avatar ? start.bots : start.bots.map((b) => (looks[b.id] ? {...b, ...looks[b.id]} : b))
  const scene: Scene = {...start, bots, panelOpen, voice, active: pageActive ?? picked ?? start.active}
  const talk = useMemo(() => (start.transcript ? fromScene(start.transcript.bubbles) : null), [start.transcript])
  const unread = useUnread(workingBots)
  const allUnread = [...new Set([...unreadBots, ...unread])]
  // The picture viewer, opened by a tile press (Cards.tsx PictureTiles) or open in the scene.
  const [viewing, setViewing] = useState<Viewing | null>(() => {
    const b = start.viewer && talk?.bubbles.find((x) => x.images?.length)
    return b && start.viewer ? {ids: b.images!, names: b.imageNames ?? [], at: start.viewer.at, picture: scenePicture} : null
  })
  // Closing gives focus back to the tile that opened it. The close is drawn first: a waiting
  // picture's thumbnail sits in the main composer, hidden while the viewer is open.
  const shownViewer = useRef(viewing)
  shownViewer.current = viewing
  // `toBox`: what was marked up waits in the message box, so a phone's sheet the picture was opened from (Library) goes too.
  const closeViewer = useCallback((toBox = false) => {
    const from = shownViewer.current?.from
    flushSync(() => {
      setViewing(null)
      if (toBox && matchMedia(PHONE).matches) setNarrowOpen(false)
    })
    from?.focus()
  }, [])
  const active = scene.active ?? ''
  // A pick the page is still loading: the panel shows the picked bot while the page still holds the
  // one it is leaving, so nothing typed in the panel can belong to either. The name field is read-only.
  const between = pageActive !== undefined && start.active !== undefined && pageActive !== start.active
  // A bot's name as the person renamed it in the details panel, by the bot's id. On Enter the header
  // pill, the rail tile's label and the composer's "Message <name>" all follow in the same frame
  // (traces/2026-11-09-rename.json and the lead's re-run on oracle/focus-bot-name).
  const [names, setNames] = useState<Record<string, string>>({})
  const openBot = scene.bots.find((b) => b.id === active)
  const shown = names[active] ?? openBot?.name ?? ''
  // The bot's last message with words, for the picture viewer's panel; none yet, and the panel has no line.
  const lastWords = (): ViewerBot | null => {
    const last = [...(library?.bubbles ?? talk?.bubbles ?? [])].reverse().find((b) => b.role === 'assistant' && !!b.text.trim())
    return last ? {name: shown, face: <FacePicture size={22} shape={openBot?.shape} colour={openBot?.colour} main={openBot?.main} />, line: previewCut(plainLine(last.text)), all: <ViewerReply key={last.key} text={last.text} />, placeholder: !library} : null
  }
  // The panel can already belong to the next bot while its conversation is still loading.
  const pickLook = (step: LookChange[]) => {
    if (avatar) return avatar.pick(active, step)
    const put = Object.fromEntries(step.map(({field, value}) => [field, value]))
    setLooks((m) => ({...m, [active]: {...m[active], ...put}}))
  }
  const lookNote = avatar && opened === 'edit-avatar' ? lineFor(avatar.notes, active) : null
  const lookLine = useMemo(() => lookNote ? {id: lookNote.id, text: lookWords(lookNote), trying: lookNote.trying, again: () => avatar!.again(lookNote.id)} : null, [lookNote])
  // Share: the open conversation as text, and as formatted text beside it, on the clipboard
  // (chat/share.ts; on a phone or tablet the system share sheet instead), and a short line under the button saying what happened, also read out by a screen reader. With no message yet nothing is copied.
  const [shareNote, setShareNote] = useState<{box: DOMRect; text: string} | null>(null)
  const shareTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(shareTimer.current), [])
  // Share's line hangs under the Share that was pressed: it goes when the bot's page opens or closes over it.
  useEffect(() => setShareNote(null), [paged])
  const sayUnder = (button: HTMLElement, note: string) => {
    clearTimeout(shareTimer.current)
    setShareNote({box: button.getBoundingClientRect(), text: note})
    shareTimer.current = setTimeout(() => setShareNote(null), 1500)
  }
  // While a pick loads the live transcript has no Library. Gate scenes have neither and keep their own rows.
  // For both exports use the stream's first quiet boundary, even if some rows are already on screen.
  const stored = between || (transcript != null && !library) ? 'waiting' : library?.stored
  // A check that could not tell us whether there is a conversation leaves no stream to wait for.
  const searchStored = !between && library?.sessionUnsure ? 'failed' : stored
  const forExport = (button: HTMLElement | null) => {
    if (stored === 'waiting' || stored === 'failed') {
      if (button) sayUnder(button, stored === 'failed' ? 'Could not load the conversation' : 'Conversation still loading')
      return null
    }
    return library?.bubbles ?? talk?.bubbles ?? []
  }
  // `words`: what the line says, by default the conversation's own Share's; the bot's page names what it shares.
  const share = (button: HTMLElement, words = {none: 'Nothing to share yet', done: 'Copied', failed: 'Could not copy'}) => {
    const said = forExport(button)
    if (!said) return
    const text = shareText(said, shown)
    const say = (note: string) => sayUnder(button, note)
    if (!text) return say(words.none)
    // On a phone or tablet the system share sheet takes the text, titled after the bot; a closed sheet
    // says nothing, and where there is no sheet (a computer) or it fails, Share copies.
    void shareSheet(text, shown || 'Bot').then(async (sheet) => {
      if (sheet !== 'none') return
      const ok = await copyText(text, shareHtml(said, shown))
      say(ok ? words.done : words.failed)
    })
  }
  // Command+S (Ctrl+S off a Mac) downloads the open conversation as '<bot> <YYYY-MM-DD>.md'
  // (chat/share.ts shareMarkdown) instead of the browser saving the page; with no message yet nothing
  // downloads and Share's line says so. A / \ or : in the bot's name is made - in the file's name.
  const shareRef = useRef<HTMLButtonElement>(null)
  const saveMarkdown = () => {
    const button = pageShare.current ?? shareRef.current // the bot's page, while open, has the Share in sight
    const said = forExport(button)
    if (!said) return
    const md = shareMarkdown(said, shown)
    if (!md) {
      if (button) sayUnder(button, 'Nothing to save yet')
      return
    }
    const d = new Date()
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const url = URL.createObjectURL(new Blob([md + '\n'], {type: 'text/markdown;charset=utf-8'}))
    const a = document.createElement('a')
    a.href = url
    a.download = `${(shown || 'Bot').replace(/[/\\:]/g, '-')} ${day}.md`
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
  }
  const saveRef = useRef(saveMarkdown)
  saveRef.current = saveMarkdown
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 's' || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.defaultPrevented || e.isComposing) return
      e.preventDefault()
      if (!e.repeat) saveRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const pick = (id: string) => {
    // The bot's page goes first, so what is under it can take the focus below. On a phone the panel it was opened
    // from is a sheet over the conversation, and goes with it: a pick ends in a conversation.
    const phone = matchMedia(PHONE).matches
    if (paged) flushSync(() => {
      setPaged(false)
      if (phone) setNarrowOpen(false)
    })
    // From the open drawer, the focus goes to Bots now and to the picked page's own Bots when it comes.
    const fromDrawer = railOpen && matchMedia(PHONE).matches && !!document.activeElement?.closest('aside.rail')
    notePick(id, fromDrawer && id !== active)
    if (fromDrawer) botsRef.current?.focus()
    // The open bot picked another way (⌘K) while its page had the focus, which went with it.
    else if (paged && id === active && !document.activeElement?.closest('aside.rail')) phone ? botsRef.current?.focus() : leavePage()
    setRailOpen(false)
    setPicked(id)
    onPickBot?.(id)
  }
  useEffect(() => {
    if (between || !active || active === openedBot) return
    lastBot = openedBot
    openedBot = active
  }, [active, between])
  // This page was opened by a pick in the drawer: its Bots button takes the focus the pick left.
  useEffect(() => {
    if (takePick(active) && matchMedia(PHONE).matches) botsRef.current?.focus()
  }, [])
  // Not when Go to bot was opened meanwhile and is open here too (Switcher.tsx): its field has the focus, and keeps it. Taken
  // before the effect above, the pick gives none: on Bots, under the open box, no key reached the box, not Escape either.
  useLayoutEffect(() => {
    if (document.activeElement?.closest('.switcher')) takePick(active)
  }, [])
  // The keyboard was on a bot's tile as the page before this one went: it is on that tile here too, with no card over the
  // conversation (railDrawer.ts leaveTile). The open bot's tile is brought into view by itself, and only the list moves (Rail.tsx).
  useLayoutEffect(() => {
    const tile = backToTile(botsRef.current?.closest('.app')?.querySelector('aside.rail'))
    if (tile && document.activeElement === document.body) focusQuietly(tile, {preventScroll: tile.getAttribute('aria-current') === 'page'})
    return () => leaveTile(document.activeElement)
  }, [])
  // Rename opens the bot (a pick, unless it is open) and the details panel, then puts the focus in
  // Bot name with its text selected, once the field is that bot's own: not while its pick loads.
  // A pick that ends on another bot drops the ask, and so does a key or press of the person's while
  // the pick loads (renameAsk.ts): the focus stays where they put it.
  const [renameAsked, setRenameAsked] = useState(0)
  const renameFrom = (id: string) => {
    setPaged(false)
    askRename(id, window)
    if (id === active) setRenameAsked((n) => n + 1)
    else pick(id)
  }
  useEffect(() => {
    const next = takeRename(active, between, openNow())
    if (next === 'open') setPanelOpen(() => true)
    if (next !== 'focus') return
    const field = document.querySelector<HTMLInputElement>('aside.details .who-name')
    if (!canTakeFocus(field)) return
    field?.focus()
    field?.select()
  }, [active, between, narrow, panelOpen, renameAsked])
  // The Bots button (a phone's only way to the rail): in the conversation's header, and on the bot's page over it.
  // The rail's marks are out of sight there, so it carries them: another bot that waits for you, hidden ones too, before unread.
  const botWaits = waitingBots.some((id) => id !== active)
  const botsButton = (ref: RefObject<HTMLButtonElement | null>) => (
    <button ref={ref} className="rail-toggle" aria-label={botWaits ? 'Bots, Waiting for you' : allUnread.length ? 'Bots, Unread activity' : 'Bots'} aria-expanded={railOpen} onClick={() => setRailOpen((o) => !o)}>
      <Icon d="M3 4.5h10M3 8h10M3 11.5h10" />
      {botWaits ? <span className="rail-waiting" /> : allUnread.length > 0 && <span className="bots-dot" />}
    </button>
  )
  return (
    <OpenViewer.Provider value={setViewing}>
      <div className="app" data-panel={panelOpen ? 'open' : 'closed'} data-narrow-open={narrow && narrowOpen ? '' : undefined} data-viewing={viewing ? '' : undefined} data-sizing={sizing ? '' : undefined} data-rail-open={railOpen ? '' : undefined} style={width === PANEL_WIDTH.start ? undefined : ({'--details': `${width}px`} as CSSProperties)}>
        <Rail scene={scene} onPick={pick} onRename={renameFrom} working={workingBots} openWorking={library?.working === true} waiting={waitingBots} unread={allUnread} names={names} />
        <div className="rail-scrim" onClick={closeRail} />

        {/* The transcript (Transcript.tsx) is the oracle's role=log, named "Conversation transcript" and
            focusable (tabindex 0); <main> is unnamed, as on the oracle (oracle-main-1280: main i46, log i64). */}
        <main className="convo" inert={paged || sheet || !!viewing}>
          <header className="convo-head">
            {botsButton(botsRef)}
            {active && (
              <button ref={pillRef} className="bot-pill" aria-label="View conversation details" aria-expanded={panelOpen} onClick={() => setPanelOpen((o) => !o)}>
                <FacePicture size={24} shape={openBot?.shape} colour={openBot?.colour} main={openBot?.main} />
                <span role="heading" aria-level={1} title={shown}>
                  {shown}
                </span>
              </button>
            )}
            <button ref={shareRef} className="share" data-stored={stored} aria-label="Share" onClick={(e) => share(e.currentTarget)}>
              <span className="share-label">Share</span>
              <span className="share-icon">
                <Icon d="M8 10V2.5M5 5.5l3-3 3 3M3 9v3.5h10V9" />
              </span>
            </button>
            {/* A line from Share or Command+S. Under the pointer Share says nothing of its own, as on 1.11.1. */}
            <Tooltip box={shareNote?.box ?? null} side="bottom">
              {shareNote?.text}
            </Tooltip>
            {/* The same words in a polite live region, so a screen reader says what Share did. */}
            <div className="share-status" role="status" aria-live="polite">
              {shareNote?.text}
            </div>
          </header>
          {/* ⌘F: Find in the conversation (FindBar.tsx); not drawn until opened. */}
          <FindBar stored={searchStored} between={between} />
          {/* Whose conversation this is, for its working line: the page's own bot, also while a pick is held. */}
          <OpenBot.Provider value={scene.bots.find((b) => b.id === (start.active ?? active))}>
          {transcript ??
            (talk ? (
              <Transcript bot={shown} startedAt={scene.transcript?.time ?? null} bubbles={talk.bubbles} working={null} error={null} ask={talk.ask} picture={scenePicture} lift={scene.transcript?.lift} />
            ) : (
              <div className="transcript" role="log" aria-label="Conversation transcript" tabIndex={0} />
            ))}
          </OpenBot.Provider>
          <FleetNote />
          {composer ?? <Composer placeholder={placeholderFor(shown, talk?.ask)} start={start.composer} />}
        </main>

        <Details scene={{...scene, overlay: opened ?? scene.overlay}} name={shown} between={between} onRename={(n) => {
          // While a pick loads the field belongs to no page yet: a change to it is not a rename.
          if (between) return
          setNames((m) => ({...m, [active]: n}))
          onRenameBot?.(active, n)
        }} onClose={closePanel} covered={paged} viewerOpen={!!viewing} gearRef={gearRef} onGear={openBot && (() => setPaged(true))} resize={{width, set: setWidth, drag: setSizing}} bubbles={library?.bubbles} stored={searchStored} tools={library?.tools} working={library?.working} picture={library?.picture} suggestedHidden={scene.prefs?.suggestedHidden} onHide={scene.onPref && (() => scene.onPref?.('suggestedHidden', true))} />
        {paged && openBot && <BotPage key={openBot.id} bot={openBot} onLine={onDescribeBot && ((line) => onDescribeBot(openBot.id, line))} lineNote={lineNote?.(openBot.id)} name={shown} bots={botsButton(pageBots)} said={shareNote?.text} shareRef={pageShare} onShare={(button) => share(button, {none: 'No conversation to share yet', done: 'Conversation copied', failed: 'Could not copy the conversation'})} onClose={closePage} />}
        <Overlay name={scene.overlay} scene={scene} onOpenChange={(name) => { setOpened(name); avatar?.editing(name === 'edit-avatar') }} onCreateBot={onCreateBot} look={{pick: pickLook, note: lookLine}} onChoose={(overlay, value) => {
          if (between) return // The voice still belongs to the bot we are leaving.
          const key = voiceRows[overlay]
          if (!key || !voice) return
          const now = {...voice, [key]: value}
          setVoice(now)
          if (active) onVoice?.(active, key, value, now)
        }} />
        {viewing && <Viewer key={`${viewing.ids.join()} ${viewing.at}`} viewing={viewing} botId={start.active} bot={viewing.waiting ? null : lastWords()} onClose={closeViewer} onSend={onSendAbout} onLeft={onAboutLeft} onHolds={onAboutHolds} />}
        {/* ⌘K: Go to bot, a pick by typed name (Switcher.tsx). */}
        <Switcher bots={scene.bots} names={names} waiting={waitingBots.filter((id) => id !== active)} last={() => between ? start.active : lastBot} onPick={pick} />
      </div>
    </OpenViewer.Provider>
  )
}

// The unread dot, by the rule in traces/2026-11-09-unread.json (0.79.3): a reply that lands while
// the window does not have focus marks its bot unread, even the bot that is open; the window
// getting focus clears every dot at once, whatever is open (Settings was). A reply that lands
// in a focused window marks nothing (traces/2026-11-09-long-answer.json: no rail change).
// A reply landing is a bot leaving `workingBots`. The live page keeps its own too (routes/index.tsx),
// so a bot's dot outlives a pick, which opens a fresh Shell.
export function useUnread(working: string[]) {
  const [unread, setUnread] = useState<string[]>([])
  const was = useRef<string[]>([])
  const key = working.join('\n')
  useEffect(() => {
    const now = key ? key.split('\n') : []
    const replied = was.current.filter((b) => !now.includes(b))
    was.current = now
    if (replied.length && !document.hasFocus()) setUnread((u) => [...new Set([...u, ...replied])])
  }, [key])
  useEffect(() => {
    const clear = () => setUnread([])
    window.addEventListener('focus', clear)
    return () => window.removeEventListener('focus', clear)
  }, [])
  return unread
}

// The width below which Grok 1.3.0 draws no panel, measured on 1.3.0 stepping the window down by 1
// from 800 (task-5ead377f77510a2d, 2026-11-29): the panel is open at 800..792 and closes itself at
// 791. The panel's width rule (styles/base.css --panel) gives 280 at 792.
const NARROW = '(max-width: 791.98px)'
// The width below which the rail is a drawer (styles/phone.css).
const PHONE = '(max-width: 599.98px)'
const isNarrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches
/** Whether the window is under `line`. `crossed`: it was made narrower or wider past the line, on this page. */
function useNarrow(crossed?: () => void, line = NARROW) {
  // The first render is the server's, which has no window: the panel's look below 792 is the CSS
  // rule's (styles/details.css), and this only brings the open state (aria-expanded, inert) in line.
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    if (typeof matchMedia !== 'function') return
    const m = matchMedia(line)
    setNarrow(m.matches)
    const on = () => {
      setNarrow(m.matches)
      crossed?.()
    }
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [crossed, line])
  return narrow
}
