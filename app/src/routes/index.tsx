import {createFileRoute, useNavigate, useRouter} from '@tanstack/react-router'
import {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react'
import {Shell, useUnread} from '../components/Shell'
import {Transcript} from '../components/Transcript'
import {Away} from '../components/Away'
import {ChatLoadFailure} from '../components/ChatLoadFailure'
import {ComposerSettings} from '../components/Viewer'
import {Composer, placeholderFor, type Box, type Held, type ComposerDraft, type ComposerStart, type Picture, type WaitingFile} from '../components/Composer'
import {computerOnline, createBot, loadChat, renameBot, startChat, type Chat} from '../chat/api'
import {refusalReason} from '../chat/composer-refusal'
import {CreateRetry} from '../chat/create-unsure'
import {saveLook} from '../chat/looks'
import {lineWords} from '../chat/describe-again'
import {shownLine, useDescribe} from '../chat/useDescribe'
import {lastMessage, plainLine} from '../chat/previews'
import {askToNotify, notifyAsk, notifyReply, notifyWaiting} from '../chat/notify'
import {isMuted} from '../chat/mute'
import {askWords, hush, speak, speaking} from '../chat/speak'
import {DEFAULT_PREFS, loadSettings, saveSetting, type Prefs} from '../chat/settings'
import {DEFAULT_VOICE, loadVoice, saveVoice, type Voice, type VoiceField} from '../chat/voice'
import {inOrder} from '../chat/in-order'
import {focusAfterSaved, renamer, renameWords, type RenameNote} from '../chat/rename-again'
import {checkForUpdate, updateWords} from '../chat/version'
import {setTabIcon} from '../chat/tab-icon'
import {keepWords, readWords} from '../chat/drafts'
import {keepWaiting, readWaiting} from '../chat/waiting-kept'
import * as outbox from '../chat/outbox'
import {useKeptUnread} from '../chat/unread-kept'
import {focusAfterVoiceSaved, voiceSaver, voiceWords, type VoiceNote} from '../chat/voice-again'
import {languageTags} from '../components/overlays/data'
import {barkpark, besideOthers, SAFE_AGAIN, spent, useConversation, type BotState, type Outgoing, type Transport} from '../chat/useConversation'
import {useFleet} from '../chat/useFleet'
import {endedFleetTurns} from '../chat/fleet-state'

// The channel a Settings flip is posted on, so the other open tabs apply it too.
const PREFS_CHANNEL = 'barkbot.settings'

// The bot, live: its computer and conversation come from Barkpark (loadChat). No made-up data:
// with no computer enrolled, the page says so (D11).
// ?bot=<id>: the open bot (a reload keeps it). Its id keys the page, so another bot's page starts fresh.
// Picking a tile goes to that bot's ?bot=. The page above it (Page) stays: it holds the one fleet
// stream, every bot's Working, and the unread dots, so they outlive a pick.
export const Route = createFileRoute('/')({
  validateSearch: (s: Record<string, unknown>): {bot?: string} => (typeof s.bot === 'string' ? {bot: s.bot} : {}),
  loaderDeps: ({search}) => ({bot: search.bot ?? null}),
  loader: ({deps}) => loadPage(deps.bot),
  errorComponent: function LoadFailed() {
    const router = useRouter()
    return <ChatLoadFailure failure="unavailable" onRetry={() => router.invalidate({sync: true})} />
  },
  component: function Page() {
    const data = Route.useLoaderData()
    const router = useRouter()
    // Capture focus just before the panel leaves, including any move during the request.
    const focusRemoved = useRef(false)
    const failurePanel = useCallback((panel: HTMLElement | null) => {
      if (!panel) return
      focusRemoved.current = false
      return () => {
        focusRemoved.current = panel.contains(document.activeElement)
      }
    }, [])
    const failed = 'loadFailure' in data
    const hasComputer = !failed && !!data.host
    useLayoutEffect(() => {
      if (failed || !focusRemoved.current) return
      focusRemoved.current = false
      if (document.activeElement === document.body) {
        document.querySelector<HTMLElement>(hasComputer ? '.convo .prompt' : '.load-empty-check')?.focus()
      }
    }, [failed, hasComputer])
    if (failed) {
      return <ChatLoadFailure failure={data.loadFailure} panelRef={failurePanel} onRetry={() => router.invalidate({sync: true})} />
    }
    return <LoadedPage data={data} />
  },
})

// Start the requested bot's voice and the account settings alongside the bot list.
// A voice that could not be read uses the defaults and carries its own note.
async function loadPage(asked: string | null) {
  // When this read began, by this page's own clock (useDescribe.ts); the server's read says none.
  const readAt = typeof window === 'undefined' ? null : performance.now()
  const unread = (e: Error) => ({...DEFAULT_VOICE, readFailed: e.message})
  const voiceRead = asked ? loadVoice({data: asked}).catch(unread) : null
  // A failed bot list can be shown while the settings read is still in flight.
  // A Settings transport failure uses the same retry view, even if the bot list was read.
  const settingsRead = loadSettings().catch(() => null)
  const chat = await loadChat({data: asked}).catch(() => ({loadFailure: 'unavailable' as const}))
  if ('loadFailure' in chat) return chat
  const settings = await settingsRead
  if (!settings) return {loadFailure: 'unavailable' as const}
  const {readFailed: voiceReadFailed, ...voice} = voiceRead && chat.botId === asked ? await voiceRead : await loadVoice({data: chat.botId}).catch(unread)
  return {...chat, settings, voice, voiceReadFailed, asked, readAt}
}

type PageData = Exclude<Awaited<ReturnType<typeof loadPage>>, {loadFailure: unknown}>

function LoadedPage({data}: {data: PageData}) {
  const {settings, voice, voiceReadFailed, asked, readAt, ...chat} = data
  // The switches as flipped on this page; each flip is saved for the account (a reload reads it back).
  // Flips of one switch are saved in order (chat/in-order.ts), so the last flip is the one kept.
  // A switch whose save fails, or switches that could not be read, say so in one line where a
  // Voice pick's does; only the newest flip's answer sets or clears it.
  const {readFailed, ...read} = settings
  const [prefs, setPrefs] = useState<Prefs>(read)
  const [prefsNote, setPrefsNote] = useState<string | null>(readFailed ? `${SETTINGS_NOT_READ}: ${readFailed}` : null)
  const flips = useRef(0)
  // Read by the turn-end preview reads, which may run from an older render's closure.
  const notifyOn = useRef(prefs.notify)
  notifyOn.current = prefs.notify
  // Each flip is also posted to the other open tabs (PREFS_CHANNEL), and this page applies the
  // flips it hears, so a switch turned off in one tab acts in all of them without a read of Barkpark.
  const shared = useRef<BroadcastChannel | null>(null)
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return
    const bc = (shared.current = new BroadcastChannel(PREFS_CHANNEL))
    bc.onmessage = (e: MessageEvent) => {
      const {field, on} = (e.data ?? {}) as {field?: unknown; on?: unknown}
      if (typeof field === 'string' && field in DEFAULT_PREFS && typeof on === 'boolean') setPrefs((p) => ({...p, [field as keyof Prefs]: on}))
    }
    return () => {
      bc.close()
      shared.current = null
    }
  }, [])
  const setPref = (field: keyof Prefs, on: boolean) => {
    const n = ++flips.current
    setPrefs((p) => ({...p, [field]: on}))
    shared.current?.postMessage({field, on})
    inOrder(`setting:${field}`, () => saveSetting({data: {field, on}})).then(
      () => void (flips.current === n && setPrefsNote(null)),
      (e: Error) => {
        console.warn(`barkbot: could not save a setting (${e.message})`)
        if (flips.current === n) setPrefsNote(`${SETTING_NOT_KEPT}: ${e.message}`)
      },
    )
  }
  const navigate = useNavigate()
  const fleet = useFleet()
  // A conversation opened on this page (the first message), by bot id, until a reload reads it back.
  const [opened, setOpened] = useState<Record<string, string>>({})
  // A first message given up on when a held pick went through: its words wait in that bot's box.
  const [kept, setKept] = useState<Record<string, ComposerStart>>({})
  // What each bot's box held when the page left it (Composer's onDraft): it waits there on return.
  // A given-up line wins over it. Its words are also kept in this browser (Home's stored words).
  const [drafts, setDrafts] = useState<Record<string, ComposerStart>>({})
  // A conversation opened on this page that could not be saved to its bot (startChat's kept:
  // false): picking away and back opens it again, for this page's life, unless the bot's record
  // names a conversation of its own (another tab saved one): the record wins. Only a reload,
  // which reads the record, may not open it (the line said so).
  const [unsaved, setUnsaved] = useState<Record<string, Started>>({})
  // Voice chat values picked on this page, by bot id: picking away and back shows them, saved or not.
  const [voices, setVoices] = useState<Record<string, Voice>>({})
  // Names given on this page, by bot id: the away card and the next bot's page say them at once,
  // before Barkpark's list is read again (a pick may show its cached read first).
  const [renamed, setRenamed] = useState<Record<string, string>>({})
  // The one-line descriptions given on this page and why one is not saved, by bot id (chat/useDescribe.ts).
  const described = useDescribe()
  const bots = chat.bots.map((b) => ({...b, name: renamed[b.id] ?? b.name, description: shownLine(described.lines[b.id], b.description, readAt)}))
  const sessions = {...chat.sessions, ...opened}
  const of = (id: string) => fleet(sessions[id] ?? null)
  const working = chat.bots.filter((b) => sessions[b.id] && of(b.id) === 'working').map((b) => b.id)
  const liveUnread = useUnread(working)
  const botId = chat.botId
  // The open bot's box (Composer's onBox), for a message whose answer comes when the page that sent it is gone.
  const openBox = useRef<{botId: string; box: Box} | null>(null)
  // Unsent words whose own box is gone, back to their bot: into its box if that bot is open again, else kept for it here and
  // in this browser, so its tile says Draft and its box has them, with the line, whenever it is opened. Several stand in the
  // order they were sent, whichever answer came first, before what was typed there since (`base`).
  const given = useRef<Record<string, {base: string; waiting: Promise<{pictures: Picture[]; files: WaitingFile[]} | null>; items: outbox.Left[]}>>({})
  const giveBack = (out: outbox.Out, held: Held, line: string) => {
    const id = out.botId
    if (openBox.current?.botId === id) {
      outbox.box(out, line)
      return openBox.current.box.put(held, line)
    }
    const g = (given.current[id] ??= {base: readWords(id) ?? '', waiting: readWaiting(id), items: []})
    g.items = [...g.items, {out, held, line}].sort((a, b) => a.out.at - b.out.at)
    const {items, base} = g
    const all = outbox.rejoin(items, {text: '', pictures: [], files: []}, besideOthers)
    outbox.box(out, line)
    keepWords(id, [all.held.text, base].filter(Boolean).join('\n'))
    setKept((k) => ({...k, [id]: asStart(all)}))
    void g.waiting.then(async (w) => {
      const pictures = [...all.held.pictures, ...(w?.pictures ?? [])], files = [...all.held.files, ...(w?.files ?? [])]
      if (pictures.length || files.length) await keepWaiting(id, pictures, files)
      // With other words or files beside it, the bot's draft has it now, whole.
      if (base || w || items.length > 1) for (const x of items) outbox.drop(x.out)
    })
  }
  // Words back in their bot's box while the answer was out, and now it is known why they were not sent.
  const known = (out: outbox.Out, line: string) => {
    const same = (h: Held) => outbox.holdsOut(out, h)
    if (openBox.current?.botId === out.botId) return openBox.current.box.say(same, line)
    setDrafts((d) => (d[out.botId] && same(asHeld(d[out.botId])) ? {...d, [out.botId]: {...d[out.botId], line}} : d))
  }
  // A message is not this browser tab's to show unsent any more: it leaves the open box, or what this page kept for its bot, if
  // that holds just it. Answers whether the open box had it.
  const leave = (out: outbox.Out): boolean => {
    const same = (h: Held) => outbox.holdsOut(out, h)
    if (openBox.current?.botId === out.botId) return openBox.current.box.take(same)
    const without = (all: Record<string, ComposerStart>) => (all[out.botId] && same(asHeld(all[out.botId])) ? Object.fromEntries(Object.entries(all).filter(([id]) => id !== out.botId)) : all)
    setKept(without)
    setDrafts(without)
    return false
  }
  // A message that had its words back in a box after all went: they do not stand there again, nor in what this browser keeps
  // for the bot, if that is just them: anything more (a picture added since, another tab's words) stays. Its key is spent.
  const went = (out: outbox.Out) => {
    const id = out.botId
    const forget = () => {
      if (out.text) keepWords(id, '')
      if (out.names.length) void keepWaiting(id, [], [])
    }
    if (leave(out)) forget()
    else if (openBox.current?.botId !== id) void readWaiting(id).then((w) => outbox.holdsOut(out, {text: readWords(id) ?? '', pictures: w?.pictures ?? [], files: w?.files ?? []}) && forget())
    if (out.session) spent(out.session, out.text)
    outbox.drop(out)
  }
  useEffect(() => {
    const on = (e: StorageEvent) => {
      const out = outbox.sentElsewhere(e)
      if (out) leave(out)
    }
    window.addEventListener('storage', on)
    return () => window.removeEventListener('storage', on)
  }, [])
  // Bots that are not open and halt to ask (the fleet stream says blocked: a question or an
  // Allow/Deny): their tiles say Waiting for you until they are idle or working again. The open
  // bot's own ask shows on its page (Home's notifyAsk), so it is never in this list.
  const waitingBots = chat.bots.filter((b) => b.id !== botId && sessions[b.id] && of(b.id) === 'blocked').map((b) => b.id)
  // Each bot's last message, for its tile's preview card: read once per page (a pick keeps them),
  // only for the conversations loadChat checked as the caller's own, a few at a time, and read again
  // for a bot whose turn ends (the fleet stream says working, then idle), so a reply made in the
  // background shows. A read that fails leaves that line as it was; only a bot's newest read lands.
  // The open bot's line is its newest bubble (Home), so a reply lands in it as it comes.
  // A turn-end read for a bot that is not open (tell) that brings a new line also shows a desktop
  // notification while BarkBot is away (chat/notify.ts: one per bot); a click opens that bot.
  const [previews, setPreviews] = useState<Record<string, string>>({})
  // When each line was written (its row's inserted_at), for the card's "5 min ago".
  const [previewTimes, setPreviewTimes] = useState<Record<string, string>>({})
  // A bot whose newest row came after it was last seen in this browser keeps its dot after a
  // reload (chat/unread-kept.ts), beside the dots this page marks itself.
  const keptUnread = useKeptUnread(botId, previewTimes, liveUnread)
  const unread = [...new Set([...liveUnread, ...keptUnread])]
  const previewReads = useRef<Record<string, number>>({})
  const lines = useRef<Record<string, string>>({})
  const readPreview = async (id: string, sessionId: string, tell = false) => {
    const n = (previewReads.current[id] = (previewReads.current[id] ?? 0) + 1)
    try {
      const {line, at} = await lastMessage({data: {id: sessionId}})
      if (previewReads.current[id] !== n || !line) return
      const before = lines.current[id]
      lines.current[id] = line
      setPreviews((p) => ({...p, [id]: line}))
      setPreviewTimes((t) => {
        const next = {...t}
        if (at) next[id] = at
        else delete next[id]
        return next
      })
      const name = chat.bots.find((b) => b.id === id)?.name
      if (tell && name && line !== before && notifyOn.current && !isMuted(id)) notifyReply(id, name, line, () => void navigate({to: '/', search: {bot: id}}))
    } catch {}
  }
  useEffect(() => {
    const todo = chat.bots.filter((b) => chat.sessions[b.id]).slice(0, PREVIEW_CAP)
    let next = 0
    const reader = async () => {
      while (next < todo.length) {
        const b = todo[next++]
        await readPreview(b.id, chat.sessions[b.id])
      }
    }
    for (let i = 0; i < PREVIEW_AT_ONCE; i++) void reader()
  }, [])
  const wasWorking = useRef(new Map<string, string>())
  useEffect(() => {
    for (const [id, session] of endedFleetTurns(wasWorking.current, sessions, fleet)) void readPreview(id, session, id !== botId)
    wasWorking.current = new Map(working.map((id) => [id, sessions[id]]))
  }, [fleet, chat.bots, chat.sessions, opened])
  // A bot that starts waiting raises one desktop alert while BarkBot is away ('<bot> is waiting
  // for you', chat/notify.ts); a click opens that bot. It alerts again only after it stopped waiting.
  const wasWaiting = useRef<string[]>([])
  useEffect(() => {
    for (const id of waitingBots) {
      const name = chat.bots.find((b) => b.id === id)?.name
      if (!wasWaiting.current.includes(id) && name && notifyOn.current && !isMuted(id)) notifyWaiting(id, name, () => void navigate({to: '/', search: {bot: id}}))
    }
    wasWaiting.current = waitingBots
  }, [waitingBots.join(' ')])
  // A ?bot= naming no bot in the rail opened the first one: the address is put right, in place
  // (no new history entry), so a reload or a copied link names the bot that is open.
  useEffect(() => {
    if (asked && chat.host && asked !== botId) navigate({to: '/', search: {bot: botId}, replace: true})
  }, [asked, botId])
  // Each bot with a conversation, as the fleet stream says now: the away card (Away.tsx) reads its flips.
  const states = Object.fromEntries(chat.bots.filter((b) => sessions[b.id]).map((b) => [b.id, fleet(sessions[b.id], 'unknown')]))
  return (
    <>
      <Away bots={bots} states={states} open={botId} previews={previews} onOpen={(id) => void navigate({to: '/', search: {bot: id}})} />
      <Home
        key={botId}
        chat={{...chat, bots, bot: renamed[botId] ?? chat.bot}}
        onRenamed={(id, name) => setRenamed((r) => ({...r, [id]: name}))}
        described={described}
        previews={previews}
        previewTimes={previewTimes}
        voice={voices[botId] ?? voice}
        voiceUnread={voices[botId] ? undefined : voiceReadFailed}
        onVoice={(id, v) => setVoices((m) => ({...m, [id]: v}))}
        prefs={prefs}
        onPref={setPref}
        prefsNote={prefsNote}
        state={of(botId)}
        working={working}
        waitingBots={waitingBots}
        unread={unread}
        onOpened={(made) => {
          setOpened((o) => ({...o, [botId]: made.sessionId}))
          if (!made.kept) setUnsaved((u) => ({...u, [botId]: {sessionId: made.sessionId, startedAt: made.startedAt}}))
        }}
        unsaved={unsaved[botId]}
        openBox={openBox}
        onReturn={giveBack}
        onWent={went}
        onKnown={known}
        kept={kept[botId]}
        onKeep={(id, start) => {
          if (!start) delete given.current[id]
          setKept(({[id]: _, ...k}) => (start ? {...k, [id]: start} : k))
        }}
        draft={drafts[botId]}
        onDraft={(id, start) => setDrafts(({[id]: _, ...d}) => (start ? {...d, [id]: start} : d))}
        onPick={(id) => navigate({to: '/', search: {bot: id}})}
      />
    </>
  )
}

// The conversation's own events and sends; the bot's state comes from the page's fleet stream.
const live: Transport = {...barkpark, fleet: undefined}

// How many bots' last messages are read at once, and at most, for the rail's preview cards.
const PREVIEW_AT_ONCE = 4
const PREVIEW_CAP = 50

// How long a pick waits for a first message still opening its conversation (Home's pick).
const PICK_HOLD_MS = 6000
// The line over the words of a first message given up on when a held pick went through.
const NOT_SENT = 'This message was not sent: its conversation did not open in time. Send it again when you are back.'
// How long a first message waits, with no pick held, for its conversation to open (task-252c44a41576121a).
const OPEN_MS = 10000
// The line over its words when that wait is over: it was never sent, and never will be on its own.
const NOT_OPENED = 'This message was not sent: its conversation did not open in time. Send it again.'
// The line when its conversation was already open but its stream is reconnecting: it exists, it is not listening now.
const NOT_LISTENING = 'This message was not sent: its conversation is not listening right now, while it reconnects. Send it again.'
// The line when a send finds no computer enrolled: nothing went, and its words stay.
const NO_COMPUTER = 'This message was not sent: the bot has no computer. Enroll one, then send it again.'
// The line when that stream has given up (useConversation's `stopped`): Listen again, on the conversation's line, or a reload hears it again.
const STOPPED_LISTENING = 'This message was not sent: its conversation stopped listening. Listen again or reload the page, then send it again.'
// Its key is kept (useConversation's unsent): sent again as it is, it runs at most once.
const MAYBE_SENT = `This message was on its way when you left and had no answer yet, so it may have been sent, but ${SAFE_AGAIN}`

const asHeld = (d: ComposerDraft | null | undefined): Held & {line?: string} => ({text: d?.draft?.trim() ?? '', pictures: d?.pictures ?? [], files: d?.files ?? [], line: d?.line})
const asStart = ({held, line}: {held: Held; line?: string}): ComposerStart => ({draft: held.text || undefined, pictures: held.pictures, files: held.files, line})

type Started = {sessionId: string; startedAt: string}
type HomeProps = {openBox: {current: {botId: string; box: Box} | null}; onReturn: (out: outbox.Out, held: Held, line: string) => void; onWent: (out: outbox.Out) => void; onKnown: (out: outbox.Out, line: string) => void; chat: Chat; described: ReturnType<typeof useDescribe>; previews: Record<string, string>; previewTimes: Record<string, string>; state: BotState; working: string[]; waitingBots: string[]; unread: string[]; onOpened: (made: Started & {kept: boolean}) => void; unsaved?: Started; onPick: (id: string) => Promise<void>; kept?: ComposerStart; onKeep: (botId: string, start: ComposerStart | null) => void; draft?: ComposerStart; onDraft: (botId: string, start: ComposerStart | null) => void; prefs: Prefs; onPref: (field: keyof Prefs, on: boolean) => void; prefsNote: string | null; voice: Voice; voiceUnread?: string; onVoice: (botId: string, voice: Voice) => void; onRenamed: (botId: string, name: string) => void}

// The line when a bot's kept voice, speed and language could not be read: the card shows the defaults.
const VOICE_NOT_READ = 'Your voice settings could not be read, so the defaults are shown'
// The lines when a Settings switch could not be saved, or the switches could not be read.
const SETTING_NOT_KEPT = 'The setting was not saved, so a reload will not keep it'
const SETTINGS_NOT_READ = 'Your settings could not be read, so the defaults are shown'

function Home({openBox, onReturn, onWent, onKnown, chat, described, previews, previewTimes, state, working, waitingBots, unread, onOpened, unsaved, onPick, kept, onKeep, draft, onDraft, prefs, onPref, prefsNote, voice, voiceUnread, onVoice, onRenamed}: HomeProps) {
  const router = useRouter()
  const navigate = useNavigate()
  // Picked another bot (`target`): its page is loading, and this one's rows are not shown under the
  // new name meanwhile. While a first message is still opening its conversation (`parked`), the pick
  // is held (task-f954370021fb60fb: the pick remounts Home, which dropped the parked message):
  // - the message goes once, to this bot; then the pick goes through
  // - it is refused or fails: the pick is taken back; this bot's page shows why, with the words
  // - its conversation is made but cannot be saved to this bot (startChat's kept: false): the pick
  //   is taken back, so this page shows that line; the message still goes once, to that conversation
  // - picking this bot again takes the pick back; the last pick wins
  // - after PICK_HOLD_MS the pick goes through, and the words wait in this bot's box with a line:
  //   not sent (the conversation never opened; they are never sent later on their own), or
  //   perhaps sent (the send was on its way and had no answer yet: its key stays with the words, so
  //   sending them again is safe)
  const [target, setTarget] = useState<string | null>(null)
  const leaving = target !== null
  // What the box starts with: what this page held for this bot (`kept`: words that came back while it was not open; `draft`),
  // and first any message whose own page went before its answer came. Those words are back with a line that they may have been
  // sent, and leave the box again if the answer says they were.
  const [begin] = useState(() => {
    if (kept?.send) return {start: kept, late: [] as outbox.Out[]}
    const late = outbox.onTheWay(chat.botId).map(({out, held}) => ({out, held, line: MAYBE_SENT}))
    const back = kept ? [...late, {held: asHeld(kept), line: kept.line ?? ''}] : late
    if (!back.length) return {start: draft, late: []}
    return {start: asStart(outbox.rejoin(back, asHeld(draft), besideOthers)), late: late.map((l) => l.out)}
  })
  // What this browser kept for this bot (the words, its waiting pictures and files, and messages an earlier page left with no
  // answer: chat/outbox.ts), read once after the page is up (the server has no storage), and put in the mounted box.
  const [stored, setStored] = useState<ComposerDraft>()
  // What the box holds, so all of it is kept for the bot when it is not the box itself that changed it.
  const keep = (h: Held) => {
    keepWords(chat.botId, h.text)
    void keepWaiting(chat.botId, h.pictures, h.files)
  }
  useEffect(() => {
    if (begin.start) {
      if ((kept && !kept.send) || begin.late.length) keep(asHeld(begin.start))
      for (const out of begin.late) outbox.box(out, MAYBE_SENT, false)
      return
    }
    let gone = false
    void Promise.all([readWaiting(chat.botId), outbox.left(chat.botId, MAYBE_SENT, besideOthers)]).then(([w, left]) => {
      if (gone) return
      const {held, line, only, joined} = outbox.rejoin(left, {text: readWords(chat.botId) ?? '', pictures: w?.pictures ?? [], files: w?.files ?? []}, besideOthers)
      if (joined) keep(held)
      for (const {out, theirs} of left) if (out !== only && !theirs) outbox.drop(out)
      if (only && line) outbox.box(only, line)
      if (held.text || held.pictures.length || held.files.length) setStored(asStart({held, line}))
    })
    return () => {
      gone = true
    }
  }, [])
  const boxHolds = useRef<Held>(asHeld(begin.start))
  const boxChanged = (h: Partial<Held>) => {
    boxHolds.current = {...boxHolds.current, ...h}
    // Words and what goes with them are told one after the other, also when they come back together: looked at once both are in.
    queueMicrotask(() => outbox.changed(chat.botId, boxHolds.current))
  }
  const pendingPick = useRef<string | null>(null)
  const parked = useRef(false)
  const sending = useRef(false)
  const gaveUp = useRef(false)
  const parkedOut = useRef<{out: outbox.Out; held: Held} | null>(null)
  // The parked message, by its own `done`: only that message may be sent, given back or failed. A
  // message given back is no longer it, so a send effect that runs late cannot send it, and the
  // same words sent again are a new message.
  const parkedMessage = useRef<((why: string | null) => void) | null>(null)
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const unhold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current)
    holdTimer.current = null
  }
  // The bound on a parked first message with no pick held (send's OPEN_MS).
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // A pick that goes (at once, or once its held message went) is `going`; the open bot picked again
  // before that page loads goes back to it, so the last click wins and the rail and the page agree
  // (task-4a719948e5ff5b80). After a give-up the words are already kept: that pick stays. Create's
  // own navigation needs none: its dialog is modal and stays open until the new bot's page is up.
  // But Create can be pressed while a first message is still opening: it leaves at once, as a
  // give-up does (task-37b324b9e0b5b768).
  const going = useRef(false)
  // The parked message is over: sent (why null), or not (why).
  const settle = (why: string | null) => {
    parked.current = false
    sending.current = false
    parkedOut.current = null
    parkedMessage.current = null
    unhold()
    if (openTimer.current) clearTimeout(openTimer.current)
    openTimer.current = null
    const id = pendingPick.current
    pendingPick.current = null
    if (!id) return
    if (why === null) {
      going.current = true
      return void onPick(id)
    }
    setTarget(null)
  }
  const pick = (id: string) => {
    if (id === chat.botId) {
      if (gaveUp.current) return
      pendingPick.current = null
      unhold()
      setTarget(null)
      if (going.current) {
        going.current = false
        void onPick(id)
      }
      return
    }
    setTarget(id)
    if (!parked.current) {
      going.current = true
      return void onPick(id)
    }
    pendingPick.current = id
    holdTimer.current ??= setTimeout(giveUp, PICK_HOLD_MS)
  }
  // The page leaves while a first message is parked. Not on its way, it never will be: its words go back to its bot with
  // that line. On its way, its answer is still coming (chat/outbox.ts has it till then).
  const keepParked = () => {
    gaveUp.current = true
    const mine = parkedOut.current
    parkedMessage.current = null
    parkedOut.current = null
    if (mine && !sending.current) onReturn(mine.out, mine.held, NOT_SENT)
    parked.current = false
  }
  // The same when the page goes some other way (the browser's Back). Not in StrictMode's trial run, which comes back at once.
  const up = useRef(true)
  useEffect(() => {
    up.current = true
    return () => {
      up.current = false
      queueMicrotask(() => {
        if (!up.current && parked.current) keepParked()
      })
    }
  }, [])
  // The hold is over and the message is not on its way: keep its words for this bot, then pick.
  const giveUp = () => {
    holdTimer.current = null
    if (!parked.current || !pendingPick.current) return
    keepParked()
    const id = pendingPick.current
    pendingPick.current = null
    void onPick(id)
  }
  useEffect(
    () => () => {
      unhold()
      if (openTimer.current) clearTimeout(openTimer.current)
    },
    [],
  )
  // Words kept from a given-up message are in the box now (Composer's start): the page forgets them.
  useEffect(() => {
    if (kept) onKeep(chat.botId, null)
  }, [])
  // Create in the New Bot dialog: the bot is made (its record, then its id in the list), and the
  // page opens it, with its empty conversation; the rail shows it at the end of the pinned bots.
  // A record write with no answer comes back as `retry`: the dialog keeps that id (CreateRetry).
  // A First message waits for the new bot's box, which sends it as it opens, as if typed there.
  const create = async ({first, ...b}: {name: string; shape: string; colour: string; retry?: string; first?: string}) => {
    const made = await createBot({data: b})
    if ('retry' in made) throw new CreateRetry(made.retry)
    const {id} = made
    if (parked.current) {
      keepParked()
      pendingPick.current = null
      unhold()
    }
    if (first?.trim()) onKeep(id, {draft: first, focus: true, send: true})
    await navigate({to: '/', search: {bot: id}})
  }
  // `started`: the conversation this page's own first message opened. Then the record's (the loader
  // reads it again after a cached page shows), and only when it names none, this bot's unsaved one.
  const [started, setStarted] = useState<Started | null>(null)
  const sessionId = started?.sessionId ?? chat.sessionId ?? unsaved?.sessionId ?? null
  const startedAt = started?.startedAt ?? (chat.sessionId ? chat.startedAt : (unsaved?.startedAt ?? chat.startedAt))
  const convo = useConversation(sessionId, live, state)
  const [opening, setOpening] = useState(false)
  const [waiting, setWaiting] = useState<{text: string; outgoing: Outgoing[]; done: (why: string | null) => void; out: outbox.Out; told: {why: string}} | null>(null)
  // A first message that failed to send, with no pick held: said until the next send, as convo.error is.
  const [failedLine, setFailedLine] = useState<string | null>(null)
  // The bot's name as renamed in the details panel: the composer and the transcript follow it at
  // once, and it is saved to Barkpark, so a reload shows it too (loadChat reads it back).
  const [name, setName] = useState(chat.bot)
  // The browser tab names the open bot, with how many other bots have a reply not yet read (the
  // rail's dots) or are waiting for you (the fleet says blocked), each bot once: '(2) Oracle · BarkBot',
  // so a bot stopped to ask shows from another tab. Its icon carries a dot while a reply is unread
  // (chat/tab-icon.ts). Leaving the page puts the plain title and icon back.
  const unreadOthers = unread.filter((id) => id !== chat.botId)
  const others = new Set([...unreadOthers, ...waitingBots.filter((id) => id !== chat.botId)]).size
  useEffect(() => {
    document.title = `${others ? `(${others}) ` : ''}${name} · BarkBot`
  }, [name, others])
  useEffect(() => {
    setTabIcon(unreadOthers.length > 0)
  }, [unreadOthers.length])
  useEffect(() => () => {
    document.title = 'BarkBot'
    setTabIcon(false)
  }, [])
  // Plain lines when the name or the conversation was not saved (the page goes on). Kept apart, so a
  // saved name clears only its own line; either is shown in the same place.
  // A name that was not saved says what a reload shows and offers Try again (chat/rename-again.ts).
  const [renameFailed, setRenameFailed] = useState<RenameNote | null>(null)
  // A Voice chat pick shows at once and is saved to the bot's own pref; only the newest pick's
  // failure says it was not kept (an older answer landing late says nothing). A pick saves the bot's
  // whole card as it then reads, one bot's saves in order (chat/in-order.ts), so the last is the one kept.
  // A voice that could not be read says so from the start, until a pick replaces it.
  // A pick that was not saved keeps its card (a card put back may not be what Barkpark holds), and
  // the line says sure or not and offers Try again (chat/voice-again.ts, numbered there). This page
  // remounts per bot (Home key={botId}): once it is gone its saver's answers set no line and move no
  // focus, and no answer shows a card: `onVoice` runs only at the pick. `voice` carries loadVoice's
  // `own`: only a card all of the bot's own record is named as what a reload shows (voice-again.ts).
  const [voiceUnreadNote, setVoiceUnreadNote] = useState<string | null>(voiceUnread ? `${VOICE_NOT_READ}: ${voiceUnread}` : null)
  const [voiceFailed, setVoiceFailed] = useState<VoiceNote | null>(null)
  const voiceSaves = useRef<ReturnType<typeof voiceSaver> | null>(null)
  voiceSaves.current ??= voiceSaver(
    (id, card) => inOrder(`voice:${id}`, () => saveVoice({data: {id, ...card}})),
    (id, card) => onVoice(id, card),
    (note) => {
      if (note && !note.trying) console.warn(`barkbot: could not save the voice pick (${note.why})`)
      if (!note) focusAfterVoiceSaved(document)
      setVoiceFailed(note)
    },
  )
  useEffect(() => voiceSaves.current!.mount(), [])
  const pickVoice = (id: string, _field: VoiceField, _value: string | number, now: Voice) => {
    setVoiceUnreadNote(null)
    void voiceSaves.current!.pick(id, now, id === chat.botId && !voiceUnread ? voice : null)
  }
  // One note per answer, so the transcript's pin does not run again on every render.
  const voiceNote = useMemo(() => voiceFailed ? (
    <>
      {voiceWords(voiceFailed)}
      <button type="button" className="chat-retry voice-again" aria-disabled={voiceFailed.trying || undefined} onClick={() => void voiceSaves.current!.again()}>Try again</button>
    </>
  ) : voiceUnreadNote, [voiceFailed, voiceUnreadNote])
  const [unsavedNote, setUnsavedNote] = useState<string | null>(null)
  // A name is saved only to the bot it was typed for: `id` is the bot whose name the panel shows.
  // While a pick loads that is the picked bot, not this page's, and nothing is written.
  // Renames can be in flight together: each is numbered, and only the newest one's answer sets or
  // clears the line, so an older answer landing late never speaks for the name now shown.
  // Numbered in chat/rename-again.ts (renamer).
  const renames = useRef<ReturnType<typeof renamer> | null>(null)
  renames.current ??= renamer(
    (id, name) => renameBot({data: {id, name}}),
    (note) => {
      // A Try again that saves takes its line away, button and all: the focus goes to Prompt first,
      // as Send again's does, not to the page (only while the button still has it).
      if (!note) focusAfterSaved(document)
      setRenameFailed(note)
    },
  )
  const rename = async (id: string, next: string) => {
    if (id !== chat.botId) return
    setName(next)
    onRenamed(id, next)
    await renames.current!.rename(id, next)
  }
  // One note per answer, so the transcript's pin does not run again on every render.
  const renameNote = useMemo(() => renameFailed && (
    <>
      {renameWords(renameFailed)}
      <button type="button" className="chat-retry rename-again" aria-disabled={renameFailed.trying || undefined} onClick={() => void renames.current!.again()}>Try again</button>
    </>
  ), [renameFailed])
  // A description that was not saved, by the bot it was typed for: under its field on that bot's page, and over the open
  // conversation. While a pick is held the page can be the picked bot's and the conversation still this one's.
  const lineNoteOf = (id: string) => {
    const note = described.notes[id]
    return note && (
      <>
        {lineWords(note)}
        {note.tries > 0 && <button type="button" className="chat-retry line-again" data-bot={id} aria-disabled={note.trying || undefined} onClick={() => described.again(id)}>Try again</button>}
      </>
    )
  }
  const lineNote = useMemo(() => lineNoteOf(chat.botId), [described.notes[chat.botId]])

  // Answers why nothing was sent, if so (the composer then keeps the draft). `stored`: pictures this
  // conversation already holds (the picture viewer's), named by id ahead of the rest.
  // The message is kept for this bot from here (chat/outbox.ts) until Barkpark has taken it, so it is in no moment in no
  // place: unsent, its words go back to the box they came from, or, when that is gone, to their bot. `here`: whether it is not.
  const send = async (text: string, pictures: Picture[] = [], files: WaitingFile[] = [], stored: Outgoing[] = [], here: () => boolean = () => true): Promise<string | null> => {
    if (!chat.host) return NO_COMPUTER
    const held = {text, pictures, files}
    const out = outbox.enter(chat.botId, held, Math.max(0, ...convo.bubbles.map((b) => b.seq ?? 0)))
    const told = {why: ''}
    const why = await sendIt(out, held, told, stored)
    if (why === null) {
      // Only words that were put back leave the box: the same ones typed again meanwhile are a new message.
      if (out.boxed) onWent(out)
      else outbox.drop(out)
      return null
    }
    const line = why || told.why
    const other = stored.length > 0 // the picture viewer's box: its words are not this bot's draft while it has them
    if (out.boxed) {
      // Its words were already back in a newer box of this bot, saying it may have gone. Now it is known.
      outbox.box(out, line)
      onKnown(out, line)
    } else if (!here()) onReturn(out, held, line)
    else if (other) outbox.drop(out)
    else outbox.box(out, line)
    return why
  }
  const sendIt = async (out: outbox.Out, held: Held, told: {why: string}, stored: Outgoing[]): Promise<string | null> => {
    if (!chat.host) return NO_COMPUTER
    const {text, pictures, files} = held
    if (prefs.notify) askToNotify()
    setFailedLine(null)
    const outgoing: Outgoing[] = [...stored, ...pictures.map((p) => ({data: p.data, name: p.name})), ...files.filter((f) => f.data).map((f) => ({data: f.data!, name: f.name, file: true}))]
    if (sessionId && convo.ready) {
      outbox.reached(out, 1, sessionId)
      return convo.send(text, outgoing, (why) => ((told.why = why), false), () => outbox.reached(out, 2))
    }
    // A stream that gave up never opens again: answer at once, not after OPEN_MS as if reconnecting.
    if (sessionId && convo.stopped) return STOPPED_LISTENING
    // The first message opens the conversation on the bot's computer, then goes once the
    // live stream is open, so its run is seen from the start.
    // With a sessionId the conversation exists and its stream is reconnecting (useConversation's onerror).
    const reconnecting = !!sessionId
    parked.current = true
    parkedOut.current = {out, held}
    let done!: (why: string | null) => void
    const sent = new Promise<string | null>((d) => {
      done = d
      setWaiting({text, outgoing, done: d, out, told})
    })
    const mine = done
    parkedMessage.current = mine
    // Its conversation has OPEN_MS to open. Then, if it is not on its way, the words come back to the
    // box with a line, and it is never sent on its own. A held pick has its own bound (giveUp): wait for it.
    const bound = () => {
      openTimer.current = null
      if (parkedMessage.current !== mine || sending.current || gaveUp.current) return
      if (pendingPick.current) return void (openTimer.current = setTimeout(bound, 1000))
      setWaiting(null)
      const why = reconnecting ? NOT_LISTENING : NOT_OPENED
      mine(why)
      settle(why)
    }
    openTimer.current = setTimeout(bound, OPEN_MS)
    // Opened beside the wait, not before it: `sent` answers when OPEN_MS is over, even while
    // Barkpark has not answered this yet. The box stays usable while it opens: words sent again
    // after a give-back park on this same opening, with their own bound.
    if (!sessionId && !opening) {
      const hostId = chat.host.id
      setOpening(true)
      void (async () => {
        try {
          const made = await startChat({data: {hostId, botId: chat.botId}})
          setStarted(made)
          onOpened(made)
          if (!made.kept) {
            setUnsavedNote('This conversation was not saved to the bot, so a reload may not open it again.')
            // The line is said here, on this bot's page, so a held pick is taken back (task-97a57c9b49a06691).
            if (pendingPick.current) {
              pendingPick.current = null
              unhold()
              setTarget(null)
            }
          }
        } catch (e) {
          // No conversation was made (botFolder refused, or Barkpark did): say why; the draft stays.
          // The words parked on it now (they may be sent again after a give-back) are told.
          const now = parkedMessage.current
          if (now) {
            setWaiting(null)
            const why = refusalReason(e)
            now(why)
            settle(why)
          }
        } finally {
          setOpening(false)
        }
      })()
    }
    return sent
  }
  useEffect(() => {
    if (waiting && convo.ready && !gaveUp.current && parkedMessage.current === waiting.done) {
      setWaiting(null)
      sending.current = true
      let failed: string | null = null
      outbox.reached(waiting.out, 1, sessionId ?? undefined)
      void convo.send(waiting.text, waiting.outgoing, (why) => void (failed = waiting.told.why = why), () => outbox.reached(waiting.out, 2)).then((why) => {
        const held = pendingPick.current !== null
        // A failed send while a pick is held: the words come back with the reason, as a refusal.
        if (failed && held) why = failed
        else if (failed) setFailedLine(failed)
        waiting.done(why)
        settle(why ?? failed)
      })
    }
  }, [waiting, convo.ready, convo.send])
  // Words in the box that may have been sent, whose own stored row is in the conversation: they went, and leave the box.
  useEffect(() => {
    // After the box is drawn with what this browser had kept: it is looked in to be emptied.
    const t = setTimeout(() => {
      for (const out of outbox.unsure(chat.botId)) {
        if (!convo.bubbles.some((b) => outbox.isRow(out, b))) continue
        onWent(out)
      }
    })
    return () => clearTimeout(t)
  }, [convo.bubbles, stored])
  // A reply heard live (no seq: not a stored row, not a replay) while the page is hidden shows a
  // desktop notification, once per bubble (chat/notify.ts); a click comes back to this bot.
  const told = useRef(new Set<string>())
  useEffect(() => {
    for (const b of convo.bubbles) {
      if (b.role !== 'assistant' || told.current.has(b.key)) continue
      told.current.add(b.key)
      if (b.seq === undefined && !b.answered && prefs.notify && !isMuted(chat.botId)) notifyReply(chat.botId, name, b.text, () => void navigate({to: '/', search: {bot: chat.botId}}))
    }
  }, [convo.bubbles])
  // An ask heard live (a question card or Allow/Deny: the bot halts until someone answers) while the
  // page is away (hidden, or its window lacks focus) says so once per ask; a stored one read on load never does.
  const toldAsks = useRef(new Set<string>())
  useEffect(() => {
    const a = convo.ask
    if (!a || a.stored || toldAsks.current.has(a.id)) return
    toldAsks.current.add(a.id)
    if (prefs.notify && !isMuted(chat.botId)) notifyAsk(chat.botId, name, a, () => void navigate({to: '/', search: {bot: chat.botId}}))
  }, [convo.ask])
  // Voice chat (Start voice chat, pressed): each reply heard live from then on is read aloud once,
  // in the bot's kept voice, speed and language (chat/speak.ts); stored rows and replays never are. A
  // second press, another bot (Home is keyed by bot) or a reload turns it off and stops the speaking;
  // Escape or Start voice input stops only the speaking.
  const [voiceChat, setVoiceChat] = useState(false)
  const heard = useRef<Set<string> | null>(null)
  useEffect(() => {
    const first = heard.current === null
    heard.current ??= new Set()
    for (const b of convo.bubbles) {
      if (b.role !== 'assistant' || heard.current.has(b.key)) continue
      heard.current.add(b.key)
      if (!first && voiceChat && b.seq === undefined && !b.answered) speak(b.text, voice.speed, languageTags[voice.language], voice.voice)
    }
  }, [convo.bubbles])
  // An ask heard live (a question card or Allow/Deny) is read once too, its question and choices
  // (askWords); a stored one read on load never is. Answering it, or the ask going, hushes it.
  const heardAsks = useRef(new Set<string>())
  const spokenAsk = useRef<string | null>(null)
  useEffect(() => {
    const a = convo.ask
    if (spokenAsk.current && (!a || a.id !== spokenAsk.current || a.answering)) {
      spokenAsk.current = null
      hush()
    }
    if (!a || a.stored || a.answering || heardAsks.current.has(a.id)) return
    heardAsks.current.add(a.id)
    if (!voiceChat) return
    spokenAsk.current = a.id
    speak(askWords(name, a), voice.speed, languageTags[voice.language], voice.voice)
  }, [convo.ask])
  useEffect(() => () => hush(), [])
  // Escape while a reply is read aloud stops it and leaves voice chat on for the next one. It is
  // taken first (capture), so it closes nothing else; a dialog, menu or list open, dictation
  // (its own Escape stops listening), a field's or an input method's Escape, or nothing speaking, leave it be.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || !speaking()) return
      if (e.target instanceof Element && e.target.closest('input, textarea, select')) return
      if (document.querySelector('[role=dialog]:not(.preview), [role=menu], [role=listbox], button[aria-label="Start voice input"][aria-pressed=true]')) return
      e.preventDefault()
      hush()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])
  const toggleVoiceChat = () => {
    if (voiceChat) hush()
    setVoiceChat(!voiceChat)
  }
  // Its stream gives up for good while the message waits: it can never go, so it is answered at once
  // with the stop line (as a send after the stop is), not after OPEN_MS as if still reconnecting.
  // A held pick is taken back, as for any other reason it was not sent: this page shows the line.
  useEffect(() => {
    if (!convo.stopped || !waiting || parkedMessage.current !== waiting.done || sending.current || gaveUp.current) return
    setWaiting(null)
    waiting.done(STOPPED_LISTENING)
    settle(STOPPED_LISTENING)
  }, [waiting, convo.stopped])

  // The computer can stop and come back while the page is open: ask again every few seconds, for
  // whether it is reachable and when Barkpark last heard from it (Settings > Computer's "Last opened").
  // A failed ask keeps the last answer (the page may be the thing that is offline). A read can take
  // longer than the 5 s between asks: each ask is numbered, and an answer older than one already
  // applied (or from a computer the page has left) is dropped, so a slow answer never sets it back.
  // A hidden tab does not ask (a call to Barkpark every 5 s for nobody); shown again it asks at once
  // and every 5 s from then, so Unreachable and Last opened are fresh on return.
  const [online, setOnline] = useState(chat.host?.online ?? false)
  const [seen, setSeen] = useState(chat.host?.lastSeenAt ?? null)
  useEffect(() => {
    if (!chat.host) return
    setOnline(chat.host.online)
    setSeen(chat.host.lastSeenAt ?? null)
    const hostId = chat.host.id
    let asked = 0
    let applied = 0
    let live = true
    const ask = () => {
      const n = ++asked
      void computerOnline({data: {hostId}}).then((h) => {
        if (!live || n <= applied) return
        applied = n
        setOnline(h.online)
        setSeen(h.lastSeenAt)
      }, () => {})
    }
    let t: ReturnType<typeof setInterval> | null = null
    const stop = () => { if (t !== null) clearInterval(t); t = null }
    const shown = () => {
      if (document.hidden) return stop()
      if (t !== null) return
      ask()
      t = setInterval(ask, 5000)
    }
    if (!document.hidden) t = setInterval(ask, 5000)
    document.addEventListener('visibilitychange', shown)
    return () => { live = false; stop(); document.removeEventListener('visibilitychange', shown) }
  }, [chat.host])
  // With Automatic updates on, a tab shown again asks the server which build it runs (chat/version.ts);
  // a newer one is said in the note line with Reload, so a tab left open does not run old code unsaid.
  // A check that fails keeps what the last one said.
  const [newer, setNewer] = useState<string | null>(null)
  useEffect(() => {
    if (!prefs.autoUpdates) {
      setNewer(null)
      return
    }
    let live = true
    const shown = () => {
      if (document.hidden) return
      void checkForUpdate().then((u) => { if (live && u.state !== 'failed') setNewer(u.state === 'newer' ? updateWords(u) : null) })
    }
    document.addEventListener('visibilitychange', shown)
    return () => { live = false; document.removeEventListener('visibilitychange', shown) }
  }, [prefs.autoUpdates])
  // One note per answer, so the transcript's pin does not run again on every render.
  const updateNote = useMemo(() => newer && (
    <>
      {newer}{' '}
      <button className="link" onClick={() => location.reload()}>Reload</button>
    </>
  ), [newer])
  const openLast = [...convo.bubbles].reverse().find((b) => plainLine(b.text))
  const openLine = plainLine(openLast?.text ?? '')
  const offline = chat.host && !online ? `${name}'s computer is unreachable. Only accepted messages wait until it is back. Start it with: npm run host` : null
  // While a pick loads, this page still holds the bot it is leaving, but the panel already names the
  // picked one: say nothing about a computer until the picked bot's own page knows its own.
  // While the open bot's turn runs (the fleet stream says working) the card reads Working; while it
  // stops on a question or Allow/Deny (blocked) it reads Waiting for you; an unreachable computer
  // reads Unreachable whatever the stream last said.
  const computer = leaving ? '' : !online ? 'Unreachable' : state === 'working' ? 'Working' : state === 'blocked' ? 'Waiting for you' : 'Asleep'
  // The picture viewer's box: its words go as one message with the open picture, by its id, through
  // the same send (and its lines); not while the main box could not send either.
  const sendAbout = !chat.host || waiting || leaving ? undefined : (text: string, id: string, called: string, here?: () => boolean) => send(text, [], [], [{data: '', name: called, id}], here)
  // The overlays (Settings' Bots in the rail, Create new Bot's same-name line) read the bots from the
  // scene, so the open bot carries the name it has now, not the one the page was read with.
  // The picture viewer's box (inside Shell) follows the same settings as Prompt below.
  return (
    <ComposerSettings.Provider value={{sendWithCmd: prefs.sendWithCmdEnter, spellCheck: prefs.spellCheck, lang: languageTags[voice.language]}}>
    <Shell
      scene={{bots: chat.bots.map((b) => (b.id === chat.botId ? {...b, name} : b)), active: chat.botId, panelOpen: true, computer, seen: chat.host ? seen : null, computerName: chat.host?.name ?? null, voice, previews: openLine ? {...previews, [chat.botId]: openLine} : previews, previewTimes: openLine && openLast?.at ? {...previewTimes, [chat.botId]: openLast.at} : previewTimes, prefs, onPref, address: typeof location === 'undefined' ? undefined : location.origin}}
      keepWidth
      onRenameBot={rename}
      onDescribeBot={described.describe}
      lineNote={lineNoteOf}
      onSaveLook={(id, field, value) => saveLook({data: {id, field, value}})}
      onVoice={pickVoice}
      onCreateBot={create}
      onPickBot={pick}
      picked={target ?? chat.botId}
      workingBots={working}
      waitingBots={waitingBots}
      unreadBots={unread}
      library={leaving ? undefined : {bubbles: convo.bubbles, picture: convo.picture, tools: convo.tools, working: !!convo.working && !convo.working.ended}}
      onSendAbout={sendAbout}
      transcript={
        leaving ? (
          <div className="transcript" />
        ) : chat.host ? (
          <Transcript bot={name} startedAt={startedAt} bubbles={convo.bubbles} working={convo.working} error={convo.error ?? failedLine ?? renameNote ?? lineNote ?? voiceNote ?? prefsNote ?? unsavedNote ?? chat.notice ?? offline ?? updateNote} advisory={convo.advisory} picture={convo.picture} ask={convo.ask} onAnswer={convo.answer} onChoose={convo.choose} onRetry={convo.ready ? convo.retry : undefined} onListen={convo.error ? convo.listen : undefined} listening={convo.trying} relistened={convo.relistened} of={{botId: chat.botId, hostId: chat.host.id}} place={sessionId ?? undefined} />
        ) : (
          <div className="transcript">
            <p className="chat-note">
              {name} has no computer yet: none named {chat.wants ?? 'BarkBot Mac'} is enrolled. Enroll one: <code>npm run host:enroll</code>, then <code>npm run host</code>.{' '}
              <button className="link load-empty-check" onClick={() => router.invalidate()}>Check again</button>
            </p>
          </div>
        )
      }
      composer={<Composer placeholder={placeholderFor(name, convo.ask)} onSend={(text, pictures, files, here) => send(text, pictures, files, [], here)} disabled={!chat.host || !!waiting || leaving} start={begin.start} restored={stored} onBox={(box) => (openBox.current = box && {botId: chat.botId, box: {...box, take: (same) => {
        const taken = box.take(same)
        if (taken) boxChanged({text: '', pictures: [], files: []})
        return taken
      }}})} onDraft={(d) => onDraft(chat.botId, d)} onWords={(w) => { keepWords(chat.botId, w); boxChanged({text: w}) }} onWaiting={(p, f) => { void keepWaiting(chat.botId, p, f); boxChanged({pictures: p, files: f}) }} historyKey={chat.botId} beside={besideOthers} sendWithCmd={prefs.sendWithCmdEnter} spellCheck={prefs.spellCheck} lang={languageTags[voice.language]} onVoiceChat={toggleVoiceChat} voiceChat={voiceChat} />}
    />
    </ComposerSettings.Provider>
  )
}

