import {createFileRoute, useNavigate, useRouter} from '@tanstack/react-router'
import {flushSync} from 'react-dom'
import {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode} from 'react'
import {Shell, useUnread, type Avatar} from '../components/Shell'
import {Transcript} from '../components/Transcript'
import {Away, type AwayRead, type Preview} from '../components/Away'
import {ChatLoadFailure} from '../components/ChatLoadFailure'
import {ComposerSettings} from '../components/Viewer'
import {toBox} from '../components/toFind'
import {WaitBox} from '../components/WaitBox'
import {caretOf} from '../chat/typing-on'
import {type Lost, Composer, placeholderFor, promptHere, resumeBox, type Box, type ComposerDraft, type ComposerStart, type Picture, type WaitingFile} from '../components/Composer'
import {computerOnline, createBot, loadChat, renameBot, startChat, type Chat} from '../chat/api'
import {refusalReason} from '../chat/composer-refusal'
import {CreateRetry} from '../chat/create-unsure'
import {answered, heading, hearMade, madeHere, madeLine, madeSeen, pressed, wentOn, withMade} from '../chat/new-bot-made'
import {saveLook, type LookField} from '../chat/looks'
import {focusAfterSaved as focusAfterLookSaved, lineFor, lookSaver, lookWords} from '../chat/look-again'
import {holds as lineHolds, lineWords} from '../chat/describe-again'
import {shownLine, useDescribe, type HeldLine} from '../chat/useDescribe'
import {lastMessage, plainLine} from '../chat/previews'
import {askToNotify, closeWaiting, heardLive, hearsLive, hearsNoMore, notifyAsk, notifyReply, notifyWaiting, useFront} from '../chat/notify'
import {isMuted} from '../chat/mute'
import {RUN_FAILED} from '../chat/run-failure'
import {askWords, hush, plainWords, speak, speaking} from '../chat/speak'
import {needStream} from '../chat/stream-room'
import {DEFAULT_PREFS, loadSettings, saveSetting, type Prefs} from '../chat/settings'
import {mergeSettings, type Switches} from '../chat/settings-merge'
import {focusAfterSetting, settingNoted, settingWords, type SettingNotes} from '../chat/setting-again'
import {SwitchNotes} from '../components/overlays/SettingsParts'
import {DEFAULT_VOICE, loadVoice, saveVoice, type Voice, type VoiceField} from '../chat/voice'
import {inOrder} from '../chat/in-order'
import {accountOf, focusAfterSaved, noteTyped, renamers, renameWords, typedOn, type RenameNote} from '../chat/rename-again'
import {useNamesLeave} from '../chat/useNamesLeave'
import {ACCOUNT_META, otherAccount, place} from '../chat/account'
import {checkForUpdate, updateWords} from '../chat/version'
import {setTabIcon} from '../chat/tab-icon'
import {watchLeft} from '../chat/left-behind'
import * as draftKept from '../chat/draft-kept'
import * as outbox from '../chat/outbox'
import {heed, letNote, notKept, rowOf, rows} from '../chat/own-draft'
import {keepWords, readWords} from '../chat/drafts'
import type {Draft, Held} from '../chat/outbox'
import {prune, putIn, takenIn, took, tookJust} from '../chat/sent-notes'
import {pruneTries} from '../chat/waiting-kept'
import {botSeenAt, markBotSeen, useKeptUnread} from '../chat/unread-kept'
import {focusAfterVoiceSaved, voiceSavers, voiceWords, type VoiceNote} from '../chat/voice-again'
import {languageTags} from '../components/overlays/data'
import {barkpark, besideOthers, key, MAY_HAVE_GONE, MAYBE_NOT_GOT, useConversation, type BotState, type Bubble, type Outgoing, type Shown, type Transport} from '../chat/useConversation'
import {useFleet} from '../chat/useFleet'
import {heldBy} from '../chat/bot-busy'
import {fleetTurns} from '../chat/fleet-state'

/** A message with the ids its words were kept under, as they were written in the picture viewer: another tab may have them so. */
type KeptAs = outbox.Out & {kept?: string[]}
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
  // The account's mark, there before any of the page's code runs.
  head: ({loaderData}) => ({meta: loaderData && 'account' in loaderData && loaderData.account ? [{name: ACCOUNT_META, content: loaderData.account}] : []}),
  errorComponent: function LoadFailed() {
    const router = useRouter()
    return <ChatLoadFailure failure="unavailable" onRetry={() => router.invalidate({sync: true})} />
  },
  component: function Page() {
    const loaded = Route.useLoaderData()
    // A cached page can already be accepting words when the refresh answers. Do not let
    // a failed read choose another recipient or run LoadedPage's URL repair for that bot.
    const committed = useRef<PageData | null>(null)
    // Only an explicit address that we already drew can survive an outage. A refusal still closes it.
    const prior = loaded.asked && committed.current?.botId === loaded.asked ? committed.current : null
    const data = prior && 'loadFailure' in loaded && loaded.loadFailure === 'unavailable'
      ? prior.refreshFailed ? prior : {...prior, refreshFailed: true}
      : prior && !('loadFailure' in loaded) && loaded.requestedUnread && loaded.botId !== loaded.asked
        ? {...prior, notice: loaded.notice}
        : loaded
    const owner = useRef<{account?: string; failed: boolean; key: number}>({failed: false, key: 0})
    const key = owner.current.key + Number(owner.current.failed && !('loadFailure' in data) && (!data.account || data.account !== owner.current.account))
    useLayoutEffect(() => {
      committed.current = !('loadFailure' in data) && data.asked === data.botId ? data : null
      owner.current = 'loadFailure' in data ? {...owner.current, failed: true} : {account: data.account, failed: false, key}
    }, [data])
    const router = useRouter()
    // Only after the next pick does the router cache the page we left. Forget a
    // failed read there, before a return can put its substitute in the address.
    // A conversation may have started since we read a page with no session.
    // Forget that empty page so a return starts with the current conversation.
    useLayoutEffect(() => {
      router.clearCache({filter: (m) => m.routeId === '/' && !!m.loaderData &&
        ('loadFailure' in m.loaderData || ('requestedUnread' in m.loaderData && !!m.loaderData.requestedUnread) || ('sessionId' in m.loaderData && m.loaderData.sessionId === null))})
    }, [router, loaded])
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
        if (hasComputer) toBox(document.querySelector<HTMLElement>('.convo .prompt'))
        else document.querySelector<HTMLElement>('.load-empty-check')?.focus()
      }
    }, [failed, hasComputer])
    return <LoadedPage key={key} data={failed ? null : data} failure={failed && <ChatLoadFailure failure={data.loadFailure} panelRef={failurePanel} onRetry={() => router.invalidate({sync: true})} />} />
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
  if ('loadFailure' in chat) return {...chat, asked}
  // The account changed: this page is on its way to be loaded anew, and the new one draws.
  if (typeof window !== 'undefined' && otherAccount(chat.account)) await new Promise(() => {})
  const settings = await settingsRead
  if (!settings) return {loadFailure: 'unavailable' as const, asked}
  const {readFailed: voiceReadFailed, ...voice} = voiceRead && chat.botId === asked ? await voiceRead : await loadVoice({data: chat.botId}).catch(unread)
  return {...chat, settings, voice, voiceReadFailed, asked, readAt}
}

type Refresh = {refreshFailed?: boolean}
type PageData = Exclude<Awaited<ReturnType<typeof loadPage>>, {loadFailure: unknown}> & Refresh

function LoadedPage({data, failure}: {data: PageData | null; failure?: ReactNode}) {
  const {settings, readAt} = data ?? {settings: {...DEFAULT_PREFS, readFailed: undefined}, readAt: null}
  // Take the account's switches on a fresh pick, before Home draws or acts on them.
  // Flips of one switch are saved in order (chat/in-order.ts), so the last flip is the one kept.
  // A switch whose save fails says so under it in Settings and in one line where a Voice pick's does, with Try again
  // (chat/setting-again.ts); only that switch's newest flip sets or clears it. Switches that could not be read say so there too.
  const {readFailed, ...read} = settings
  const [switches, setSwitches] = useState<Switches>({prefs: read, readAt, readFailed, savedAt: {}})
  const next = readAt === switches.readAt ? switches : mergeSettings(switches, {readAt, settings})
  if (next !== switches) setSwitches(next)
  const notes = useState<SettingNotes>({notes: {}, shown: null})
  const flips = useRef<ReturnType<typeof renamers> | null>(null)
  // Each flip is also posted to the other open tabs (PREFS_CHANNEL), and this page applies the
  // flips it hears, so a switch turned off in one tab acts in all of them without a read of Barkpark.
  const shared = useRef<BroadcastChannel | null>(null)
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined' || !flips.current) return // a failed first load has no switches yet
    const bc = (shared.current = new BroadcastChannel(PREFS_CHANNEL))
    bc.onmessage = (e: MessageEvent) => {
      const {field, on} = (e.data ?? {}) as {field?: unknown; on?: unknown}
      if (typeof field !== 'string' || !Object.hasOwn(DEFAULT_PREFS, field) || typeof on !== 'boolean') return
      setSwitches((had) => mergeSettings(had, {field: field as keyof Prefs, on}))
      flips.current!(field).forget() // that tab tells of its own save, and Try again here would save the older flip over it
    }
    return () => {
      bc.close()
      shared.current = null
    }
  }, [])
  return data ? <ReadyPage data={data} next={next} setSwitches={setSwitches} notes={notes} flips={flips} shared={shared} /> : failure
}
function ReadyPage({data, next, setSwitches, notes: [{notes: flipNotes, shown: flipShown}, setFlipNotes], flips, shared}: {data: PageData; next: Switches; setSwitches: React.Dispatch<React.SetStateAction<Switches>>; notes: [SettingNotes, React.Dispatch<React.SetStateAction<SettingNotes>>]; flips: React.RefObject<ReturnType<typeof renamers> | null>; shared: React.RefObject<BroadcastChannel | null>}) {
  const {settings, voice, voiceReadFailed, asked, readAt, ...chat} = data
  // A bot made while its person was at another one is in the rail at once, and stays there through a line that drops (chat/new-bot-made.ts).
  const made = useSyncExternalStore(hearMade, madeHere, () => null)
  chat.bots = useMemo(() => (made ? withMade(data.bots, made, readAt) : data.bots), [data, made])
  const {prefs} = next
  const prefsUnread = next.readFailed ? `${SETTINGS_NOT_READ}: ${next.readFailed}` : null
  // With Automatic updates on, a tab shown again asks the server which build it runs (chat/version.ts);
  // a newer one is said in the note line with Reload, so a tab left open does not run old code unsaid.
  // A check that fails keeps what the last one said. A pick keeps even a check still in flight.
  const [newer, setNewer] = useState<string | null>(null)
  useEffect(() => {
    if (!prefs.autoUpdates) {
      setNewer(null)
      return
    }
    let live = true
    // A failed check leaves earlier checks in play. Only an answer we used can supersede them.
    let started = 0, applied = 0
    const shown = () => {
      if (document.hidden) return
      const check = ++started
      void checkForUpdate().then((u) => {
        if (!live || u.state === 'failed' || check < applied) return
        applied = check
        setNewer(u.state === 'newer' ? updateWords(u) : null)
      })
    }
    document.addEventListener('visibilitychange', shown)
    return () => { live = false; document.removeEventListener('visibilitychange', shown) }
  }, [prefs.autoUpdates])
  flips.current ??= renamers(
    (field, to, still) => inOrder(`setting:${field}`, async () => still() ? saveSetting({data: {field, on: to === 'on'}}) : undefined).then(
      () => {
        if (!still()) return
        const savedAt = performance.now()
        setSwitches((had) => mergeSettings(had, {field: field as keyof Prefs, savedAt}))
      },
      (e: Error) => {
        console.warn(`barkbot: could not save a setting (${e.message})`)
        throw e
      },
    ),
    (field, note) => {
      if (!note) focusAfterSetting(document, field)
      setFlipNotes((had) => settingNoted(had, field, note))
    },
  )
  // One line at a time in the conversation. A Try again keeps its place while it runs, and after (settingNoted).
  // The switches that could not be read have a line of their own (prefsUnread), as it can stand long and would hide the others.
  const prefsNote = useMemo(() => {
    const note = flipShown ? flipNotes[flipShown] : undefined
    return note ? (
      <>
        {settingWords(note)}
        <button key={note.id} type="button" className="chat-retry setting-again" data-field={note.id} aria-disabled={note.trying || undefined} onClick={() => void flips.current!(note.id).again()}>Try again</button>
      </>
    ) : null
  }, [flipNotes, flipShown])
  const switchNotes = useMemo(() => Object.fromEntries(Object.values(flipNotes).map((n) => [n.id, {says: settingWords(n), trying: n.trying, again: () => void flips.current!(n.id).again()}])), [flipNotes])
  // Read by the turn-end preview reads, which may run from an older render's closure.
  const notifyOn = useRef(prefs.notify)
  notifyOn.current = prefs.notify
  const setPref = (field: keyof Prefs, on: boolean) => {
    setSwitches((had) => mergeSettings(had, {field, on}))
    shared.current?.postMessage({field, on})
    void flips.current!(field).rename(field, on ? 'on' : 'off')
  }
  const navigate = useNavigate()
  const fleet = useFleet()
  useFront(chat.botId)
  // A pick can read the bot before an earlier visit finishes saving its first conversation.
  // A read begun after the save wins, even when the conversation is gone.
  const [openings, setOpenings] = useState<Record<string, Started & {savedAt: number | null}>>({})
  const opened = useMemo(() => Object.fromEntries(Object.entries(openings)
    .filter(([, o]) => o.savedAt === null || readAt === null || readAt <= o.savedAt)
    .map(([id, o]) => [id, o.sessionId])), [openings, readAt])
  // Words that came with a new bot's Create, for its box to open with, unsent.
  const [kept, setKept] = useState<Record<string, ComposerStart>>({})
  // What each bot's box held when the page left it (Composer's onDraft): it waits there on return.
  // It is also kept in this browser (chat/draft-kept.ts).
  const [drafts, setDrafts] = useState<Record<string, ComposerStart>>({})
  // A conversation opened on this page that could not be saved to its bot (startChat's kept:
  // false): picking away and back opens it again, for this page's life, unless the bot's record
  // names a conversation of its own (another tab saved one): the record wins. Only a reload,
  // which reads the record, may not open it (the line said so).
  const first = openings[chat.botId]
  const unsaved = first?.savedAt === null ? first : undefined
  if (first && !unsaved && opened[chat.botId] && !chat.sessionId && !('existing' in first)) {
    chat.sessionId = first.sessionId
    chat.startedAt = first.startedAt
  }
  // Voice chat values picked on this page, by bot id: picking away and back shows them, saved or not.
  const [voices, setVoices] = useState<Record<string, Voice>>({})
  // Why a pick is not saved, by bot id, kept here as the picks are: said also when another bot was opened before the answer
  // came, and still there with its Try again when its own bot is opened again (chat/voice-again.ts). `voices` changes only at a pick.
  const [voiceNotes, setVoiceNotes] = useState<Record<string, VoiceNote>>({})
  const voiceSaves = useRef<ReturnType<typeof voiceSavers> | null>(null)
  voiceSaves.current ??= voiceSavers(
    (id, card) => inOrder(`voice:${id}`, () => saveVoice({data: {id, ...card}})),
    (id, card) => setVoices((m) => ({...m, [id]: card})),
    (id, note) => {
      if (note && !note.trying) console.warn(`barkbot: could not save the voice pick (${note.why})`)
      if (!note) focusAfterVoiceSaved(document, id)
      setVoiceNotes(({[id]: _, ...rest}) => (note ? {...rest, [id]: note} : rest))
    },
  )
  // Show a name given here until a read begun after its save brings back the bot's name.
  // A pick can show a cached list first, and another tab can have renamed the bot since.
  const [renamed, setRenamed] = useState<Record<string, HeldLine>>({})
  // Why a name is not saved, by bot id, kept here as the names are: said also when another bot was opened before the answer
  // came, and still there with its Try again when its own bot is opened again (chat/rename-again.ts).
  const [renameNotes, setRenameNotes] = useState<Record<string, RenameNote>>({})
  const renames = useRef<ReturnType<typeof renamers> | null>(null)
  renames.current ??= renamers(
    async (id, name) => {
      await renameBot({data: {id, name, account: typedOn(id, name)}})
      const savedAt = performance.now()
      setRenamed((r) => (r[id]?.line === name ? {...r, [id]: {line: name, savedAt}} : r))
    },
    (id, note) => {
      // A Try again that saves takes its line away, button and all: the focus goes to Prompt first,
      // as Send again's does, not to the page (only while the button still has it).
      if (!note) focusAfterSaved(document, id)
      setRenameNotes(({[id]: _, ...rest}) => (note ? {...rest, [id]: note} : rest))
    },
    true, // two quick names are not sent in order
  )
  // Closing or reloading asks first over a name that is not saved, as over a description (chat/useNamesLeave.ts).
  useNamesLeave((ids) => renames.current!.unsaved(ids), chat.bots.map((b) => b.id))
  // The one-line descriptions given on this page and why one is not saved, by bot id (chat/useDescribe.ts).
  const described = useDescribe(chat.bots.map((b) => b.id), readAt)
  // A pick, including an empty Reset, outlives its editor and Home. Only a read begun after
  // that field's own save may replace it. The other field follows the list independently.
  const [looks, setLooks] = useState<Record<string, Partial<Record<LookField, HeldLine>>>>({})
  const [lookNotes, setLookNotes] = useState<Avatar['notes']>({})
  const lookSaves = useRef<ReturnType<typeof lookSaver> | null>(null)
  const pickLook: Avatar['pick'] = (id, step) => {
    const bot = chat.bots.find((b) => b.id === id)
    if (!bot) return
    lookSaves.current ??= lookSaver(
      (id, field, value) => inOrder(`look:${id}:${field}`, () => saveLook({data: {id, field, value}})),
      (id, put, savedAt) => {
        const fields = Object.fromEntries(Object.entries(put).map(([field, line]) => [field, {line, savedAt}]))
        setLooks((m) => ({...m, [id]: {...m[id], ...fields}}))
      },
      (note, id) => {
        if (note && !note.trying) console.warn(`barkbot: could not save the avatar look (${note.why})`)
        setLookNotes(({[id]: _, ...rest}) => note ? {...rest, [id]: note} : rest)
      },
      (id) => focusAfterLookSaved(document, id, promptHere()),
    )
    void lookSaves.current.pick(id, bot, step)
  }
  useLayoutEffect(() => {
    lookSaves.current?.revive()
    return () => lookSaves.current?.drop()
  }, [])
  const bots = chat.bots.map((b) => ({
    ...b, name: shownLine(renamed[b.id], b.name, readAt) ?? b.name, description: shownLine(described.lines[b.id], b.description, readAt),
    shape: shownLine(looks[b.id]?.shape, b.shape, readAt), colour: shownLine(looks[b.id]?.colour, b.colour, readAt),
  }))
  useLayoutEffect(() => {
    for (const b of bots) lookSaves.current?.read(b.id, b)
  }, [chat.bots, looks, readAt])
  // A preview may finish after a rename. Use the rail's latest name, except when
  // it keeps a failed edit for Try again: then use the name we read for that bot.
  const alertName = useRef<(id: string) => string | undefined>(() => undefined)
  useLayoutEffect(() => {
    alertName.current = (id) => (renameNotes[id] ? chat.bots : bots).find((b) => b.id === id)?.name
    return () => { alertName.current = () => undefined }
  })
  const sessions = {...chat.sessions, ...opened}
  const fleetSessions = useMemo(() => Object.fromEntries(chat.bots.filter((b) => sessions[b.id]).map((b) => [b.id, sessions[b.id]])), [chat.bots, chat.sessions, opened])
  const of = (id: string) => fleet(sessions[id] ?? null)
  const working = chat.bots.filter((b) => sessions[b.id] && of(b.id) === 'working').map((b) => b.id)
  const liveUnread = useUnread(working)
  const botId = chat.botId
  // The open bot's box (Composer's onBox), for a message whose answer comes when the page that sent it is gone.
  const openBox = useRef<{botId: string; box: Box} | null>(null)
  // A message that was not sent and whose own box is gone, back to its bot: into its box if that bot is open, else it is kept
  // for it (chat/outbox.ts), so its tile says Draft and its box has it, with the line, when it is opened.
  // `away`: the page with that box is on its way out, and would take them with it.
  const giveBack = (out: outbox.Out, held: Held, line: string, away = false) => {
    if (!away && openBox.current?.botId === out.botId) {
      outbox.box(out, line)
      if (openBox.current.box.put({...held, id: out.id}, line, out.at)) return
    }
    outbox.back(out, line)
    draftKept.returned(out.botId)
  }
  // A message that is not to stand unsent here any more, as it went or another tab has it: it leaves the open box, or what
  // this page kept for its bot, if that holds just it. Answers whether the open box had it.
  const leave = (id: string): boolean => {
    outbox.letGo(id)
    draftKept.letGo(id)
    setDrafts((all) => (Object.values(all).some((d) => d.id === id) ? Object.fromEntries(Object.entries(all).filter(([, d]) => d.id !== id)) : all))
    return !!openBox.current?.box.take(id)
  }
  useEffect(() => {
    prune()
    const on = (e: StorageEvent) => {
      const id = outbox.goingIn(e) ?? takenIn(e)
      if (!id) return
      if (outbox.noLocks() && takenIn(e)) wentHere(id)
      leave(id)
      partFiles(openBox.current)
      const others = draftKept.wentAway(openBox.current?.botId ?? '', LINES)
      if (others.length) setDrafts((all) => Object.fromEntries([...Object.entries(all), ...others.map(([bot, d]) => [bot, asStart(d)] as const)].filter(([, d]) => d.draft || d.pictures?.length || d.files?.length)))
    }
    window.addEventListener('storage', on)
    return () => window.removeEventListener('storage', on)
  }, [])
  useEffect(() => watchLeft(botId), [botId])
  // Bots that are not open and halt to ask (the fleet stream says blocked: a question or an
  // Allow/Deny): their tiles say Waiting for you until they are idle or working again. The open
  // bot's own ask shows on its page (Home's notifyAsk), so it is never in this list.
  const waitingBots = chat.bots.filter((b) => b.id !== botId && sessions[b.id] && of(b.id) === 'blocked').map((b) => b.id)
  // Each bot's last message, for its tile's preview card: read once per page (a pick keeps them),
  // only for the conversations loadChat checked as the caller's own, a few at a time, and read again
  // for a bot whose turn ends (the fleet stream says working, then idle), so a reply made in the
  // background shows. A read that fails leaves that line as it was; only a bot's newest read lands.
  // The open bot's line is its newest bubble (Home), so a reply lands in it as it comes.
  // A turn-end read (tell) that brings a new message of the bot's, not told live by its own open page (heardLive), also shows a desktop
  // notification while BarkBot is away (chat/notify.ts: one per bot); a click opens that bot. New by its row's number:
  // "Done." said again is a new reply. Your own message is none: it is the last one there when the bot ended with no words, or
  // when its answer is not stored yet, so then, and when the read fails, it is read once more 2 s later.
  const [previewRows, setPreviewRows] = useState<Record<string, Preview>>({})
  // Keep the line and its identity together, including on the first read.
  const previews = useMemo(() => Object.fromEntries(Object.entries(previewRows).map(([id, row]) => [id, row.line])), [previewRows])
  const previewTimes = useMemo(() => {
    const times: Record<string, string> = {}
    for (const [id, row] of Object.entries(previewRows)) if (row.at) times[id] = row.at
    return times
  }, [previewRows])
  const awayReads = useRef(new Map<string, AwayRead>())
  // A bot whose newest reply came after it was last seen in this browser keeps its dot after a
  // reload (chat/unread-kept.ts), beside the dots this page marks itself.
  // A newer read can confirm this page's opening. Its first preview is still live.
  const liveOpenings = useMemo(() => Object.fromEntries(Object.entries(fleetSessions)
    .filter(([id, session]) => openings[id]?.sessionId === session)), [fleetSessions, openings])
  const keptUnread = useKeptUnread(botId, previewRows, liveUnread, liveOpenings)
  const unread = [...new Set([...liveUnread, ...keptUnread])]
  const previewReads = useRef<Record<string, number>>({})
  // A wait silences earlier reads for this bot, even after work resumes. Their previews still land.
  const readsBeforeWait = useRef(new Map<string, number>())
  const toldBeforePause = useRef<Record<string, number>>({})
  const lines = useRef<Record<string, string>>({})
  const deferredReply = useRef(new Map<string, {session: string; seq: number; seen: boolean}>())
  const onRows = useCallback((session: string, rows: Bubble[]) => {
    const held = deferredReply.current.get(botId)
    if (held && !held.seen && held.session === session && !document.hidden && document.hasFocus()) {
      held.seen = rows.some((b) => b.role === 'assistant' && !b.answered && b.seq === held.seq)
    }
  }, [botId])
  const currentSessions = useRef(fleetSessions)
  useLayoutEffect(() => {
    for (const [id, session] of Object.entries(currentSessions.current)) {
      if (fleetSessions[id] === session) continue
      previewReads.current[id] = (previewReads.current[id] ?? 0) + 1
      delete lines.current[id]
    }
    currentSessions.current = fleetSessions
  }, [fleetSessions])
  const readPreview = async (id: string, sessionId: string, tell = false, again = false, away?: AwayRead) => {
    if (currentSessions.current[id] !== sessionId || (!tell && previewReads.current[id])) return
    const n = (previewReads.current[id] = (previewReads.current[id] ?? 0) + 1)
    if (again && toldBeforePause.current[id] === n - 1) toldBeforePause.current[id] = n
    const onceMore = () => {
      if (previewReads.current[id] !== n) return
      if (tell && !again) setTimeout(() => void (previewReads.current[id] === n && readPreview(id, sessionId, true, true, away)), 2000)
      else away?.receive(null)
    }
    try {
      const row = {...await lastMessage({data: {id: sessionId}}), session: sessionId}
      const {line, seq, yours} = row
      if (previewReads.current[id] !== n) return
      if (!line) return away?.receive(null)
      const before = lines.current[id]
      const now = (lines.current[id] = `${seq} ${line}`)
      setPreviewRows((p) => ({...p, [id]: row}))
      if (yours) return onceMore()
      away?.receive(row)
      // The rail can have this reply before its own turn ends. Only the transcript counts as a visit.
      const held = deferredReply.current.get(id)
      deferredReply.current.delete(id)
      if (held?.seen && held.session === sessionId && held.seq === seq) return
      const name = alertName.current(id)
      const firstRead = again ? n - 1 : n // the one retry belongs to the same turn
      const mayAlert = () => firstRead > (readsBeforeWait.current.get(id) ?? 0)
      if (tell && name && now !== before && !heardLive(id) && toldBeforePause.current[id] !== n && notifyOn.current && !isMuted(id)) {
        if (mayAlert()) notifyReply(id, name, line, () => void navigate({to: '/', search: {bot: id}}), mayAlert)
        // An older read can already see the next turn's answer. Leave it for that turn's end.
        else if ((openBox.current?.botId ?? botId) !== id) {
          lines.current[id] = before
          if (seq !== undefined) deferredReply.current.set(id, {session: sessionId, seq, seen: false})
        }
      }
    } catch {
      onceMore()
    }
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
    const turns = fleetTurns(wasWorking.current, fleetSessions, fleet)
    wasWorking.current = turns.working
    // Bind this end (including its one retry) to the return that witnessed it.
    for (const [id, session] of turns.ended) void readPreview(id, session, true, false, awayReads.current.get(id))
  }, [fleet, fleetSessions])
  // A bot that starts waiting raises one desktop alert while BarkBot is away ('<bot> is waiting
  // for you', chat/notify.ts); a click opens that bot. It alerts again only after it stopped waiting.
  const wasWaiting = useRef(new Map<string, string>())
  useEffect(() => {
    // Picking a bot or losing its state is no answer. Wait for this conversation to resume or end.
    for (const [id, session] of wasWaiting.current) {
      const now = fleet(session, null)
      if (sessions[id] === session && now !== 'working' && now !== 'idle') continue
      wasWaiting.current.delete(id)
      if (sessions[id] === session) closeWaiting(id, id === botId)
    }
    for (const id of waitingBots) {
      if (wasWaiting.current.has(id)) continue
      wasWaiting.current.set(id, sessions[id])
      readsBeforeWait.current.set(id, previewReads.current[id] ?? 0)
      const name = alertName.current(id)
      if (name && notifyOn.current && !isMuted(id)) notifyWaiting(id, name, () => void navigate({to: '/', search: {bot: id}}))
    }
  }, [fleet, botId, chat.bots, chat.sessions, opened])
  // A ?bot= naming no bot in the rail opened the first one: the address is put right, in place
  // (no new history entry), so a reload or a copied link names the bot that is open.
  useEffect(() => {
    if (asked && chat.host && asked !== botId) navigate({to: '/', search: {bot: botId}, replace: true})
  }, [asked, botId])
  // The open bot's page made anew (Home's onAnew): taken away first, so what its box held is kept as when another bot is picked.
  const [between, setBetween] = useState(false)
  useLayoutEffect(() => {
    if (between) setBetween(false)
  }, [between])
  return (
    <>
      <Away bots={bots} sessions={fleetSessions} fleet={fleet} open={botId} previews={previewRows} reads={awayReads.current} onOpen={(id) => void navigate({to: '/', search: {bot: id}})} />
      {!between && <SwitchNotes.Provider value={switchNotes}><Home
        newer={newer}
        opened={opened[botId]}
        onRows={onRows}
        onPause={() => { if (heardLive(botId)) toldBeforePause.current[botId] = previewReads.current[botId] }}
        key={botId}
        chat={{...chat, bots, bot: shownLine(renamed[botId], chat.bot, readAt) ?? chat.bot}}
        onRenamed={(id, name) => {
          setRenamed((r) => ({...r, [id]: {line: name, savedAt: null}}))
          return renames.current!(id).rename(id, name)
        }}
        renameNote={renameNotes[botId]}
        renameElsewhere={chat.bots.map((b) => renameNotes[b.id]).find((n) => n && n.id !== botId)}
        onRenameAgain={(id) => void renames.current!(id).again()}
        described={described}
        avatar={{notes: lookNotes, pick: pickLook, again: (id) => void lookSaves.current!.again(id)}}
        previews={previews}
        previewTimes={previewTimes}
        voice={voices[botId] ?? voice}
        voiceUnread={voices[botId] ? undefined : voiceReadFailed}
        onVoice={(id, now, before) => void voiceSaves.current!(id).pick(id, now, before)}
        voiceNote={voiceNotes[botId]}
        voiceElsewhere={chat.bots.map((b) => voiceNotes[b.id]).find((n) => n && n.id !== botId)}
        onVoiceAgain={(id) => void voiceSaves.current!(id).again()}
        prefs={prefs}
        onPref={setPref}
        prefsNote={prefsNote}
        prefsUnread={prefsUnread}
        state={of(botId)}
        working={working}
        waitingBots={waitingBots}
        unread={unread}
        onOpened={(made) => {
          // A new conversation had no preview on load. Its server time precedes the first send.
          if (!('existing' in made) && botSeenAt(botId) === null) markBotSeen(botId, Date.parse(made.startedAt))
          const savedAt = made.kept ? performance.now() : null
          setOpenings((o) => ({...o, [botId]: {...made, savedAt}}))
        }}
        unsaved={unsaved}
        openBox={openBox}
        onReturn={giveBack}
        kept={kept[botId]}
        onKeep={(id, start) => setKept(({[id]: _, ...k}) => (start ? {...k, [id]: start} : k))}
        draft={drafts[botId]}
        onDraft={(id, start) => setDrafts(({[id]: _, ...d}) => (start ? {...d, [id]: start} : d))}
        onPick={(id) => navigate({to: '/', search: {bot: id}})}
        onAnew={() => setBetween(true)}
      /></SwitchNotes.Provider>}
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
const NOT_SAVED = 'This conversation was not saved to the bot, so a reload may not open it again.'
// A first message may answer from an older render. Read the picked bot's own
// waiting box now, including the last key, before deciding to take a pick back.
const writingTo = (id: string) => {
  const el = promptHere()
  return el?.dataset.bot === id && !el.barkbotTaken && !!el.innerText.trim()
}
// The line over the words of a first message given up on when a held pick went through.
const NOT_SENT = 'This message was not sent: its conversation did not open in time. Send it again when you are back.'
// How long a first message waits, with no pick held, for its conversation to open (task-252c44a41576121a).
const OPEN_MS = 10000
// The line over its words when that wait is over: it was never sent, and never will be on its own.
const NOT_OPENED = 'This message was not sent: its conversation did not open in time. Send it again.'
// How long the page waits for the server to answer that the conversation is made. A line that died without a word would else hold
// every later first message for as long as the browser keeps the call. Past it the call is let go, and the next Enter asks anew.
const OPENING_MS = 30_000
// Under what name this page asks for a bot's first conversation, till it has one: a call that was lost may have made it, and asked
// for again by the same name it is that one (chat/api.ts startChat). By bot, as its page can be left and opened again meanwhile.
const openingKeys = new Map<string, string>()
const openingKey = (botId: string): string => {
  const key = openingKeys.get(botId) ?? outbox.newId()
  openingKeys.set(botId, key)
  return key
}
// When the cached page still shows no conversation, only one this page created can take the first Enter.
// `opened` also includes conversations found elsewhere, even if their answer came after the person left.
const createdHere = new Map<string, string>()
// The line when its conversation was already open but its stream is reconnecting: it exists, it is not listening now.
const NOT_LISTENING = 'This message was not sent: its conversation is not listening right now, while it reconnects. Send it again.'
// The line when a send finds no computer enrolled: nothing went, and its words stay.
const NO_COMPUTER = 'This message was not sent: the bot has no computer. Enroll one, then send it again.'
// The line when that stream has given up (useConversation's `stopped`): Listen again, on the conversation's line, or a reload hears it again.
const STOPPED_LISTENING = 'This message was not sent: its conversation stopped listening. Listen again or reload the page, then send it again.'
// Its key is kept with it (chat/outbox.ts), but what became of it nobody heard: Barkpark may have failed after taking it,
// and then it does not know the key.
const MAYBE_SENT = `This message was on its way when you left and had no answer yet, so ${MAY_HAVE_GONE}`
const QUIET_MS = 10_000 // from a box that is filled to the clean-up of what is noted of old messages
// A draft changed here is no more what was read: what is said of other tabs' words is said till then.
const beside = (why: string) => outbox.asWritten(besideOthers(why))
const LINES: outbox.Lines = {maybe: MAYBE_SENT, beside}
/** The draft the tabs share (drafts.ts) can be just a message that went: left there, a later tab would read it as new words. The other tab may stand at another bot, and not write it. */
const sharedGoes = (botId: string, x: {id: string; text: string}) => {
  try {
    if (readWords(botId) === x.text && JSON.parse(window.localStorage.getItem(`barkbot${place}.draftid.${botId}`) ?? '{}').id === x.id) keepWords(botId, '')
  } catch {}
}
/** Without locks: just this message stands in a box of this page, and another tab, that had it in the picture viewer before, wrote on and sent it all. That tab has no word of
 *  the files, which this box put in the store: they would stand there alone, as unsent. So they are let go of as those of any message that was taken (outbox.ts drop): only
 *  noted, and the next page that opens the bot takes them out of the store. Not one that another box or message names. */
const wentHere = (id: string) => {
  for (const {botId, text, items} of rows().filter((o) => o.id === id && o.page === outbox.thisPage())) {
    const named = new Set([...rows(botId), ...outbox.messages(botId)].flatMap((o) => (o.id === id ? [] : o.items.map((i) => i.id))))
    for (const i of items) if (!named.has(i.id)) letNote(botId, i.id)
    sharedGoes(botId, {id, text}) // with no picture they would be other words to that page, and unsent
  }
}
/** Files that another tab's message took with it leave the open box, where they only stood while it was on its way (draft-kept.ts wentWith). */
const partFiles = (open: {botId: string; box: Box} | null) => {
  const its = open && draftKept.wentWith(open.botId)
  if (its) open.box.part(its.files, its.line)
}
// The conversation's line while a message sent before this bot was left and opened again has no answer yet.
const STILL_OUT = 'A message you sent here is still on its way. If it does not go, its words come back to the box.'

// Said when Enter is pressed while the message before is still waiting to go.
const ONE_AT_A_TIME = 'Your last message has not gone yet. Press Enter again when it has.'
// The same message sent from another tab, and what became of that one is not known.
const OTHER_TAB = `This message was on its way from another tab as well, and what came of it is not known here, so ${MAY_HAVE_GONE}`
// This page cannot read what other tabs have noted of their sends, and one is open.
const UNSEEN_TABS = `This message was not sent now: BarkBot is open in another tab, and this one cannot see what was sent there. From there ${MAY_HAVE_GONE}`
// Said after why a message did not go this time, when an earlier try of it may have.
const EARLIER = `An earlier try had no answer, so ${MAY_HAVE_GONE}`
/** A message that waits for its conversation's stream. `done` answers the box that sent it. */
type Parked = {outgoing: Outgoing[]; done: (why: string | null) => void; out: outbox.Out; held: Held; told: {why: string}; shown: Shown}

/** Whether the storage all tabs share has room for so many letters more. */
function room(letters: number): boolean {
  try {
    putIn('barkbot.room', ' '.repeat(letters))
    window.localStorage.removeItem('barkbot.room')
    return true
  } catch {
    return false
  }
}
const asDraft = (d: ComposerDraft): Draft => ({id: d.id ?? '', text: d.draft?.trim() ?? '', pictures: d.pictures ?? [], files: d.files ?? [], line: d.line})
const asStart = ({id, text, pictures, files, line, pieces}: Draft): ComposerDraft => ({id, draft: text || undefined, pictures, files, line, pieces})

type Started = {sessionId: string; startedAt: string}
/** `opened`: the conversation this bot's first message created or found, which `chat` may not say yet. */
type HomeProps = {newer: string | null; opened?: string; onPause: () => void; openBox: {current: {botId: string; box: Box} | null}; onReturn: (out: outbox.Out, held: Held, line: string, away?: boolean) => void; chat: Chat & Refresh; avatar: Avatar; described: ReturnType<typeof useDescribe>; previews: Record<string, string>; previewTimes: Record<string, string>; state: BotState; working: string[]; waitingBots: string[]; unread: string[]; onOpened: (made: Started & {kept: boolean}) => void; unsaved?: Started; onPick: (id: string) => Promise<void>; kept?: ComposerStart; onKeep: (botId: string, start: ComposerStart | null) => void; draft?: ComposerStart; onDraft: (botId: string, start: ComposerStart | null) => void; prefs: Prefs; onPref: (field: keyof Prefs, on: boolean) => void; prefsNote: ReactNode; prefsUnread: string | null; voice: Voice; voiceUnread?: string; onVoice: (botId: string, now: Voice, before: Voice | null) => void; voiceNote?: VoiceNote; voiceElsewhere?: VoiceNote; onVoiceAgain: (botId: string) => void; onRenamed: (botId: string, name: string) => Promise<unknown>; renameNote?: RenameNote; renameElsewhere?: RenameNote; onRenameAgain: (botId: string) => void; onAnew: () => void}

// The line when a bot's kept voice, speed and language could not be read: the card shows the defaults.
const VOICE_NOT_READ = 'Your voice settings could not be read, so the defaults are shown'
// The line when the Settings switches could not be read. One that could not be saved: chat/setting-again.ts.
const SETTINGS_NOT_READ = 'Your settings could not be read, so the defaults are shown'

function Home({newer, opened, onRows, onPause, openBox, onReturn, chat, avatar, described, previews, previewTimes, state, working, waitingBots, unread, onOpened, unsaved, onPick, kept, onKeep, draft, onDraft, prefs, onPref, prefsNote, prefsUnread, voice, voiceUnread, onVoice, voiceNote: ownVoice, voiceElsewhere, onVoiceAgain, onRenamed, renameNote: ownName, renameElsewhere, onRenameAgain, onAnew}: HomeProps & {onRows?: (session: string, rows: Bubble[]) => void}) {
  const router = useRouter()
  const navigate = useNavigate()
  // Picked another bot (`target`): its page is loading, and this one's rows are not shown under the
  // new name meanwhile. While a first message is still opening its conversation (`parked`), the pick
  // is held (task-f954370021fb60fb: the pick remounts Home, which dropped the parked message):
  // - the message goes once, to this bot; then the pick goes through
  // - it is refused or fails: this bot gets the words back with the reason. Take the pick back
  //   only if the person has written nothing for the picked bot. Otherwise keep going to it.
  // - its conversation is made but cannot be saved: the same rule for the pick. The message
  //   still goes once to that conversation, and the line stays with this bot on return.
  // - picking this bot again takes the pick back; the last pick wins
  // - after PICK_HOLD_MS the pick goes through, and the words wait in this bot's box with a line:
  //   not sent (the conversation never opened; they are never sent later on their own), or
  //   perhaps sent (the send was on its way and got no answer, or not one that says)
  const [target, setTarget] = useState<string | null>(null)
  const leaving = target !== null
  const openingName = chat.bots.find((b) => b.id === target)?.name ?? ''
  // The first pick remembers where to come back to. A second pick changes only who
  // gets the focus next. The waiting box updates that decision as it leaves.
  const focus = useRef(false)
  const resume = useRef<(() => void) | null>(null)
  useLayoutEffect(() => {
    if (leaving) return
    if (focus.current) resume.current?.()
    resume.current = null
  }, [leaving])
  const leftOpening = (id: string, text: string) => {
    const held = {id: outbox.newId(), text, pictures: [], files: []}
    const out = outbox.enter(id, held, 0, true)
    if (out !== 'taken') onReturn(out, held, `You wrote this while ${openingName} was opening, so it was not sent and is ready to edit.`, true)
  }
  // What the box starts with: words that came with Create, or what it held when this page left the bot. The rest comes once the
  // page is up (the server has no storage): what this browser kept for the bot, and messages that came back unsent.
  const [start] = useState(() => kept ?? draft)
  const [stored, setStored] = useState<ComposerDraft>()
  const [looked, setLooked] = useState(false) // what was kept is found, or there was none
  const holdsId = useRef(start?.id ?? '')
  useEffect(() => {
    let gone = false
    let quiet: ReturnType<typeof setTimeout> | undefined
    void draftKept.load(chat.botId, chat.sessionId ?? opened ?? unsaved?.sessionId ?? null, start ? asDraft(start) : undefined, LINES, () => !gone).catch(() => null).then((found) => {
      if (gone) return
      if (found) {
        holdsId.current = found.id
        setStored(asStart(found))
      }
      setLooked(true)
      draftKept.placed(chat.botId, LINES)
      // Last, and after a while: a box that opens with unsent messages reads their notes, and a read waits for a write before it.
      quiet = setTimeout(() => void pruneTries(), QUIET_MS)
    })
    return () => {
      gone = true
      clearTimeout(quiet)
    }
  }, [])
  // Taken while it was read and drawn.
  useEffect(() => partFiles(openBox.current), [stored, looked])
  const holds = (d: Draft) => {
    holdsId.current = d.id
    outbox.changed(chat.botId, d.id, draftKept.hold(chat.botId, d, LINES))
  }
  // Messages sent before this page of the bot was up, whose answers are still coming.
  const [since] = useState(outbox.mark)
  const stillOut = useSyncExternalStore(outbox.listen, () => outbox.going(chat.botId, since) > 0, () => false)
  useSyncExternalStore(outbox.listen, () => outbox.partHere(chat.botId), () => false) // the line over the box is drawn again once what it says is so no more, or is
  const pendingPick = useRef<string | null>(null)
  const gaveUp = useRef(false)
  // The messages that had to wait, until each is over. One of them at most waits still (`next`): only that one may be sent,
  // given back or failed, so a send effect that runs late cannot send one given back, and the same words sent again are a
  // new message. The others are on their way (the stream dropped again before their answer came), and each is over by itself.
  const parked = useRef(new Set<Parked>())
  const next = useRef<Parked | null>(null)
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
  // own navigation needs none: it goes only for a person who is there still (`create`).
  // But Create can be pressed while a first message is still opening: it leaves at once, as a
  // give-up does (task-37b324b9e0b5b768).
  const going = useRef(false)
  // It waits no more.
  const unwait = () => {
    next.current = null
    setWaiting(null)
    if (openTimer.current) clearTimeout(openTimer.current)
    openTimer.current = null
  }
  // This one is over: sent (why null), or not (why). A held pick goes when no other is left, or is taken back.
  const settle = (one: Parked, why: string | null) => {
    if (!parked.current.delete(one)) return
    if (next.current === one) unwait()
    if (why === null && parked.current.size) return
    unhold()
    const id = pendingPick.current
    pendingPick.current = null
    if (!id) return
    if (why === null || writingTo(id)) {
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
      flushSync(() => setTarget(null))
      if (going.current) {
        going.current = false
        void onPick(id)
      }
      return
    }
    const prompt = promptHere()
    focus.current = !!prompt && document.activeElement === prompt
    if (prompt && !leaving) {
      const caret = caretOf(prompt)
      resume.current = () => resumeBox(prompt, caret)
    }
    // Before navigation (even to a cached page) and before the next key.
    flushSync(() => setTarget(id))
    if (!parked.current.size) {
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
    const one = next.current
    next.current = null
    parked.current.clear()
    if (one) onReturn(one.out, one.held, NOT_SENT, true)
  }
  // The same when the page goes some other way (the browser's Back). Not in StrictMode's trial run, which comes back at once.
  const up = useRef(true)
  useEffect(() => {
    up.current = true
    return () => {
      up.current = false
      queueMicrotask(() => {
        if (!up.current && parked.current.size) keepParked()
      })
    }
  }, [])
  // The hold is over and the message is not on its way: keep its words for this bot, then pick.
  const giveUp = () => {
    holdTimer.current = null
    if (!parked.current.size || !pendingPick.current) return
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
  // The page has come to rest and still shows this bot: Back was pressed while the picked bot's page was loading, or the
  // picked bot could not be read and this one was opened in its place. The pick is over, as when this bot is picked again;
  // before, the conversation stayed empty and the box shut. A pick that is held has not gone yet, and stays. After a
  // give-up this page can send no more and its words are kept (keepParked): it is made anew, and has them in its box.
  // In a layout effect: a page that another bot's has taken the place of hears nothing.
  useLayoutEffect(
    () =>
      router.subscribe?.('onRendered', () => {
        if (pendingPick.current) return
        if (gaveUp.current) return onAnew()
        going.current = false
        setTarget(null)
      }),
    [router],
  )
  // Words that came with Create are in the box now (Composer's start): the page forgets them.
  useEffect(() => {
    if (kept) onKeep(chat.botId, null)
  }, [])
  // Create in the New Bot dialog: the bot is made (its record, then its id in the list), and the
  // page opens it, with its empty conversation; the rail shows it at the end of the pinned bots.
  // A record write with no answer comes back as `retry`: the dialog keeps that id (CreateRetry).
  // Words that came with it (`first`) lie unsent in the new bot's box, for its person to send. They are kept in this browser
  // before the page goes there, so a reload on the way finds them in that box.
  // Closed meanwhile, and its person gone on to another bot: they stay there, and are told (chat/new-bot-made.ts).
  useLayoutEffect(() => heading(chat.botId, target), [target])
  const madeNote = useSyncExternalStore(hearMade, () => madeLine(chat.botId), () => null)
  const create = async ({first, ...b}: {name: string; shape: string; colour: string; retry?: string; first?: string}) => {
    const press = pressed(chat.bots[0].id)
    const made = await createBot({data: b}).finally(() => answered(press))
    if ('retry' in made) throw new CreateRetry(made.retry)
    const {id} = made
    const stays = wentOn(press, chat.bots[0].id, {id, name: b.name, shape: b.shape, colour: b.colour})
    if (!stays && parked.current.size) {
      keepParked()
      pendingPick.current = null
      unhold()
    }
    if (first?.trim()) {
      const words = {id: outbox.newId(), draft: first, focus: !stays}
      void draftKept.hold(id, asDraft(words), LINES)
      onKeep(id, words)
    }
    if (!stays) await navigate({to: '/', search: {bot: id}})
  }
  // `started`: the conversation a first message created or found. Then the record's (the loader
  // reads it again after a cached page shows), and only when it names none, this bot's unsaved one.
  const [started, setStarted] = useState<Started | null>(null)
  // The parent can echo the id and clear started before the new session commits.
  const justMade = useRef<string | null>(null)
  // Once the page above has it, this visit's copy must not hide a later read.
  if (started && started.sessionId === chat.sessionId) setStarted(null)
  // A cached page can refresh while the first message waits. Its new stream must not
  // take that message before startChat has said whose conversation it is.
  const [opening, setOpening] = useState(false)
  const sessionId = opening ? null : started?.sessionId ?? chat.sessionId ?? unsaved?.sessionId ?? null
  const startedAt = started?.startedAt ?? (chat.sessionId ? chat.startedAt : (unsaved?.startedAt ?? chat.startedAt))
  // Even one created here on an earlier visit can have rows to read when found again.
  const existing = !!sessionId && sessionId !== justMade.current
  useLayoutEffect(() => { if (sessionId) justMade.current = null }, [sessionId])
  const convo = useConversation(sessionId, live, state, existing)
  const [waiting, setWaiting] = useState<Parked | null>(null)
  // Your messages from Enter until they are over. One is the same bubble all the way, by its key: it stands here while its files
  // are stored or its stream is waited for, then in the conversation: `resting` while the bot finishes, and among the bubbles
  // from when it goes. Last, so what the bot says meanwhile stands above it.
  // One sent again whose earlier try has its row on the page (outbox.sure) is that row: it is not drawn on its way beside it.
  const [standing, setStanding] = useState<{b: Bubble; out: outbox.Out}[]>([])
  const [drawn, onItsWay] = useMemo(() => {
    const has = convo.resting ? [...convo.bubbles, convo.resting] : convo.bubbles
    const left = standing.filter(({b}) => !has.some((x) => x.key === b.key)).map(({b}) => b)
    const all = left.length ? [...has, ...left] : has
    const went = new Set(standing.filter(({out}) => outbox.sure(out, convo.bubbles, sessionId)).map(({b}) => b.key))
    // `onItsWay`: Barkpark has not taken one of them yet, so a line of the conversation's is of an earlier one.
    return [went.size ? all.filter((b) => !(b.sending && went.has(b.key))) : all, all.some((b) => b.sending)] as const
  }, [convo.bubbles, convo.resting, standing, sessionId])
  // On a session change useConversation clears the old rows in an effect, after this first drawing.
  const rowsOf = useRef(sessionId)
  useLayoutEffect(() => {
    const sameSession = rowsOf.current === sessionId
    rowsOf.current = sessionId
    if (!sameSession || !sessionId || !chat.host || leaving || !onRows) return
    // Stored rows can land in the background. Coming back need not draw them again.
    const look = () => onRows(sessionId, drawn)
    look()
    window.addEventListener('focus', look)
    document.addEventListener('visibilitychange', look)
    return () => {
      window.removeEventListener('focus', look)
      document.removeEventListener('visibilitychange', look)
    }
  }, [sessionId, chat.host, leaving, drawn, onRows])
  // Closing or reloading while a message waits asks first, as while one is on its way (useConversation.ts).
  useEffect(() => {
    const stay = (e: BeforeUnloadEvent) => {
      if (!parked.current.size) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', stay)
    return () => window.removeEventListener('beforeunload', stay)
  }, [])
  const retryId = JSON.stringify([chat.botId, sessionId])
  const retry = useSyncExternalStore(outbox.listen, () => outbox.retryOf(retryId), () => undefined)
  // Once this conversation is shown, its own line takes over, even while reconnecting.
  useLayoutEffect(() => {
    if (!retry?.line || !chat.host || leaving) return
    convo.setError(retry.line)
    outbox.setRetry(retryId)
  }, [retry, retryId, chat.host, leaving, convo.setError])
  // A first message that failed to send, with no pick held: said until the next send, as convo.error is.
  const [failedLine, setFailedLine] = useState<string | null>(null)
  // Why a message did not go, as the conversation says it. Where it may have gone all the same, the line over the box says to look first, and this
  // one asks for nothing to be sent (outbox.ts ADVICE): from when it is told (`goes`), or from when the box says so for another reason (`look`: another
  // tab sent a later version). What a line has left out does not come back with it, whatever stood in its place meanwhile (the connection away, a run
  // that failed) and also when the box is emptied: only that a message is refused with that line, not in doubt, or Send again, lets it ask again.
  // `maybeGot`: Send again was pressed by the line that the bot may not have got one, so it may have: till the next send, a refusal is told so too.
  const [look, setLook] = useState(false)
  const without = useRef(new Set<string>())
  const maybeGot = useRef(false)
  const refusal = convo.error ?? failedLine
  if ((look || maybeGot.current) && refusal) without.current.add(refusal)
  // LoadedPage holds both a name just typed and the latest read, also while this bot stays open.
  const name = chat.bot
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
  // A name that was not saved says what a reload shows and offers Try again (chat/rename-again.ts); the page above holds it.
  // A Voice chat pick shows at once and is saved to the bot's own pref; only the newest pick's
  // failure says it was not kept (an older answer landing late says nothing). A pick saves the bot's
  // whole card as it then reads, one bot's saves in order (chat/in-order.ts), so the last is the one kept.
  // A voice that could not be read says so from the start, until a pick replaces it.
  // A pick that was not saved keeps its card (a card put back may not be what Barkpark holds), and
  // the line says sure or not and offers Try again (chat/voice-again.ts, numbered there), one saver for
  // each bot, above this page (LoadedPage), which holds the line too. `voice` carries loadVoice's
  // `own`: only a card all of the bot's own record is named as what a reload shows (voice-again.ts).
  const [voiceUnreadNote, setVoiceUnreadNote] = useState<string | null>(voiceUnread ? `${VOICE_NOT_READ}: ${voiceUnread}` : null)
  const pickVoice = (id: string, _field: VoiceField, _value: string | number, now: Voice) => {
    setVoiceUnreadNote(null)
    onVoice(id, now, id === chat.botId && !voiceUnread ? voice : null)
  }
  // `of`: the bot's name, when it is not the open one.
  const voiceLine = (note?: VoiceNote, of?: string) => note && (
    <>
      {voiceWords(note, of)}
      <button key={note.id} type="button" className="chat-retry voice-again" data-bot={note.id} aria-disabled={note.trying || undefined} onClick={() => onVoiceAgain(note.id)}>Try again</button>
    </>
  )
  // One note per answer, so the transcript's pin does not run again on every render.
  const voiceNote = useMemo(() => voiceLine(ownVoice) ?? voiceUnreadNote, [ownVoice, voiceUnreadNote])
  const voiceOf = voiceElsewhere && chat.bots.find((b) => b.id === voiceElsewhere.id)?.name
  const unsavedNote = sessionId === unsaved?.sessionId && sessionId !== chat.sessionId ? NOT_SAVED : null
  // A name is saved only to the bot it was typed for: `id` is the bot whose name the panel shows.
  // While a pick loads that is the picked bot, not this page's, and nothing is written.
  // Renames can be in flight together: each is numbered, and only the newest one's answer sets or
  // clears the line, so an older answer landing late never speaks for the name now shown.
  // Numbered in chat/rename-again.ts (renamer), one for each bot, above this page (LoadedPage).
  const rename = async (id: string, next: string) => {
    if (id !== chat.botId) return
    await onRenamed(id, next)
  }
  const renameLine = (note?: RenameNote) => note && (
    <>
      {renameWords(note)}
      <button key={note.id} type="button" className="chat-retry rename-again" data-bot={note.id} aria-disabled={note.trying || undefined} onClick={() => onRenameAgain(note.id)}>Try again</button>
    </>
  )
  // One note per answer, so the transcript's pin does not run again on every render.
  const renameNote = useMemo(() => renameLine(ownName), [ownName])
  // Another bot's name that was not saved, after all that is this bot's own. The line says the name itself.
  const elsewhereNote = useMemo(() => renameLine(renameElsewhere), [renameElsewhere])
  // Another bot's voice that was not saved: after what is told of this bot's own computer, too.
  const voiceAway = useMemo(() => voiceLine(voiceElsewhere, voiceOf), [voiceElsewhere, voiceOf])
  // A description that was not saved, by the bot it was typed for: under its field on that bot's page, and over the open
  // conversation. While a pick is held the page can be the picked bot's and the conversation still this one's.
  const lineNoteOf = (id: string) => {
    const note = described.notes[id]
    return note && (
      <>
        {lineWords(note)}
        {note.tries > 0 && lineHolds(note) && <button type="button" className="chat-retry line-again" data-bot={id} aria-disabled={note.trying || undefined} onClick={() => described.again(id)}>Try again</button>}
      </>
    )
  }
  const lineNote = useMemo(() => lineNoteOf(chat.botId), [described.notes[chat.botId]])
  // Keep this alert separate from the send controls. While editing, only the editor announces it.
  const [editingLook, setEditingLook] = useState(false)
  const lookNote = avatar && lineFor(avatar.notes, chat.botId)
  const lookAlert = useMemo(() => lookNote && !editingLook && (
    <p className="chat-error" role="alert">
      {lookWords(lookNote)}
      <button type="button" className="chat-retry look-again" data-bot={lookNote.id} aria-disabled={lookNote.trying || undefined} onClick={() => avatar.again(lookNote.id)}>Try again</button>
    </p>
  ), [lookNote, editingLook])

  // Why nothing is sent for now, if so: a card on the page waits for an answer (as long as it stands there: the bot is silent
  // meanwhile), the bot works, or the last message is on its way (chat/bot-busy.ts). `after`: what to do then.
  const card = useRef(convo.ask)
  card.current = convo.ask
  const held = (after: 'Send this after.' | 'Press Send again after.'): string | null => {
    const its = heldBy({...convo.turn(), going: false})
    // (Called unknown, its turn may be over for good, and nobody says so: then it holds as a bot at work does.)
    if (card.current && !card.current.answering && (convo.botState !== 'unknown' || its)) return `${name} is waiting for your answer in the conversation.${after === 'Press Send again after.' ? '' : ' Your message stays here.'}`
    const by = heldBy({...convo.turn(), ...((outbox.going(chat.botId, outbox.mark()) > 0 || outbox.retryOf(retryId)?.line === '') && {going: true})})
    return by && `${by === 'bot' ? `${name} is still answering.` : 'Your last message is on its way.'} ${after}`
  }
  // '': nothing holds it, but the conversation has stopped listening, so a send would only come back.
  const stays = () => held('Send this after.') ?? (convo.stopped ? '' : null)
  const lost: Lost = (now, drafts) => {
    const how = outbox.lost(chat.botId, sessionId, now, drafts)
    return how && {line: EARLIER, kept: how === 'here'}
  }
  const sendAgain = () => {
    const why = () => held('Press Send again after.')
    if (why()) return openBox.current?.box.say(why)
    // A send as any other: what stood of an earlier one is over, and this is a new message.
    setFailedLine(null)
    without.current.clear()
    maybeGot.current = convo.error === MAYBE_NOT_GOT
    if (!convo.retry) return
    outbox.setRetry(retryId, '')
    // The box it was pressed at. Another bot's may be open by the time it is stopped, and this reason is not for that one.
    const owner = openBox.current
    let line: string | undefined
    void convo.retry((reason) => { line = reason }).finally(() => outbox.setRetry(retryId, line)).then((stopped) => { if (stopped && owner === openBox.current) owner?.box.say(why) })
  }
  // Answers why nothing was sent, if so (the composer then keeps the draft).
  // The message is kept for this bot from here (chat/outbox.ts) until Barkpark has taken it, so it is in no moment in no
  // place: unsent, its words go back to the box they came from (`at`; `apart`: the picture viewer's), or, when that is gone,
  // to their bot. Its bubble stands in the conversation meanwhile, and leaves it in the drawing in which the words are back.
  const send = async (held: Held, at: {id: string; here: () => boolean; line?: string}, apart = false): Promise<string | null> => {
    if (!chat.host) return NO_COMPUTER
    // A restored file can have its name and size but no bytes. Keep the whole message in the box.
    const missing = held.files.filter((f) => !f.data).map((f) => f.name)
    if (missing.length) return outbox.asOne([at.line, 'Remove any old copies from this message first.', outbox.notKept('', missing)]) ?? ''
    if (apart) writtenAbout.current = false
    const out = outbox.enter(chat.botId, held, Math.max(0, ...convo.bubbles.map((b) => b.seq ?? 0)), apart, at.line)
    if (out === 'taken') return null
    at.id = out.id
    if (apart) cameAbout.current = cameAbout.current.filter((x) => x.out.id !== out.id)
    // Written with its row as it goes, where there is room: they are never to cost it its words.
    const its = justAbout(held).map((x) => x.id)
    if (its.length && room(2 * JSON.stringify(out).length + 2000)) (out as KeptAs).kept = its
    if (out.items.length && !apart) draftKept.moving(chat.botId)
    const told = {why: ''}
    const {pictures, files} = held
    // The box's own pictures go with it: they are there at once, and stay when the stored ones are.
    const shown: Shown = {key: key(), at: new Date().toISOString(), ...(pictures.length && {srcs: pictures.map((p) => p.src)})}
    const stand = () => setStanding((all) => [...all, {out, b: {...shown, role: 'user', text: held.text, sending: true, ...(pictures.length && {images: pictures.map((p, i) => p.ref ?? `unsent-${i}`), imageNames: pictures.map((p) => p.name)}), ...(files.length && {files: files.map((f) => ({name: f.name, size: f.size}))})}}])
    const gone = () => setStanding((all) => all.filter(({b}) => b.key !== shown.key))
    // Clearing new words while this send is out must leave its earlier pictures for a refusal.
    const carried = apart ? cameAbout.current : []
    for (const row of carried) row.sending = out
    let why: string | null
    try {
      why = outbox.doubted(out, await sendIt(out, held, told, shown, stand), EARLIER, besideOthers)
    } finally {
      for (const row of carried) if (row.sending === out) delete row.sending
    }
    if (why === null) {
      gone()
      const only = outbox.unkept(chat.botId).some((m) => m.out === out) // its words are in the kept draft still
      outbox.drop(out)
      wentAbout(out, held)
      if (only) draftKept.again(chat.botId, LINES)
      return null
    }
    const line = why || told.why
    // In one drawing with its words coming back to the box (Composer's putBack, right after this): never both, never neither.
    flushSync(gone)
    if (at.here()) outbox.box(out, line, apart), apart && cameAbout.current.push({out, held})
    else onReturn(out, held, line)
    return why
  }
  // One try, when no other tab is at the same message.
  const goes = (out: outbox.Out, outgoing: Outgoing[], shown: Shown, failed: (why: string) => void | false) =>
    outbox.turn(out, sessionId!, (go) => convo.send(out.text, outgoing, (why) => (without.current[outbox.doubtful(out) ? 'add' : 'delete'](why), failed(why)), out, () => outbox.save(out), go, shown), {other: OTHER_TAB, earlier: EARLIER, blind: UNSEEN_TABS})
  const sendIt = async (out: outbox.Out, held: Held, told: {why: string}, shown: Shown, stand: () => void): Promise<string | null> => {
    if (!chat.host) return NO_COMPUTER
    const {pictures, files} = held
    if (prefs.notify) askToNotify()
    madeSeen()
    setFailedLine(null)
    maybeGot.current = false
    const outgoing: Outgoing[] = [...pictures.map((p) => ({data: p.data, name: p.name, ...(p.ref && {id: p.ref})})), ...files.map((f) => ({data: f.data!, name: f.name, file: true}))]
    if (sessionId && convo.ready) return stand(), goes(out, outgoing, shown, (why) => ((told.why = why), false))
    // A stream that gave up never opens again: answer at once, not after OPEN_MS as if reconnecting.
    if (sessionId && convo.stopped) return STOPPED_LISTENING
    // The first message opens the conversation on the bot's computer, then goes once the
    // live stream is open, so its run is seen from the start.
    // With a sessionId the conversation exists and its stream is reconnecting (useConversation's onerror).
    if (next.current) return ONE_AT_A_TIME
    const reconnecting = !!sessionId
    let done!: (why: string | null) => void
    const sent = new Promise<string | null>((d) => (done = d))
    const one: Parked = {outgoing, done, out, held, told, shown}
    stand()
    parked.current.add(one)
    next.current = one
    setWaiting(one)
    // Its conversation has OPEN_MS to open. Then, if it is not on its way, the words come back to the
    // box with a line, and it is never sent on its own. A held pick has its own bound (giveUp): wait for it.
    const bound = () => {
      openTimer.current = null
      if (next.current !== one || gaveUp.current) return
      if (pendingPick.current) return void (openTimer.current = setTimeout(bound, 1000))
      const why = reconnecting ? NOT_LISTENING : NOT_OPENED
      done(why)
      settle(one, why)
    }
    openTimer.current = setTimeout(bound, OPEN_MS)
    // Opened beside the wait, not before it: `sent` answers when OPEN_MS is over, even while
    // Barkpark has not answered this yet. The box stays usable while it opens: words sent again
    // after a give-back park on this same opening, with their own bound.
    if (!sessionId && !opening) {
      const hostId = chat.host.id
      setOpening(true)
      void (async () => {
        const call = new AbortController()
        let late: ReturnType<typeof setTimeout> | undefined
        const over = new Promise<never>((_, no) => {
          late = setTimeout(() => {
            no(new Error(NOT_OPENED))
            call.abort()
          }, OPENING_MS)
        })
        try {
          const made = await Promise.race([startChat({data: {hostId, botId: chat.botId, key: openingKey(chat.botId)}, signal: call.signal}), over])
          openingKeys.delete(chat.botId)
          // Give back whatever is waiting now, including a second try after the first timed out.
          // Clear next before the stream can open. Composer puts the draft beside any newer words.
          const now = next.current
          if (!('existing' in made)) createdHere.set(chat.botId, made.sessionId)
          else if (made.existing && made.sessionId !== createdHere.get(chat.botId)) {
            if (!now) return onOpened(made)
            const why = 'This conversation started elsewhere, so your message was not sent.'
            now.done(why)
            settle(now, why)
          }
          justMade.current = 'existing' in made ? null : made.sessionId
          setStarted(made)
          // Publish the result before another Enter can ask with a fresh key.
          flushSync(() => onOpened(made))
          if (!made.kept) {
            // With words for the next bot, keep the hold until the message settles or the six seconds run out.
            if (pendingPick.current && !writingTo(pendingPick.current)) {
              pendingPick.current = null
              unhold()
              setTarget(null)
            }
          }
        } catch (e) {
          // No conversation was made (botFolder refused, or Barkpark did), or no answer came: say why; the draft stays.
          // The words parked on it now (they may be sent again after a give-back) are told.
          const now = next.current
          if (now) {
            const why = refusalReason(e)
            now.done(why)
            settle(now, why)
          }
        } finally {
          clearTimeout(late)
          setOpening(false)
        }
      })()
    }
    return sent
  }
  useEffect(() => {
    if (waiting && convo.ready && !gaveUp.current && next.current === waiting) {
      unwait()
      let failed: string | null = null
      void goes(waiting.out, waiting.outgoing, waiting.shown, (why) => void (failed = waiting.told.why = why)).then((why) => {
        const held = pendingPick.current !== null
        // A failed send while a pick is held: the words come back with the reason, as a refusal.
        if (failed && held) why = failed
        else if (failed) setFailedLine(failed)
        waiting.done(why)
        settle(waiting, why ?? failed)
      })
    }
  }, [waiting, convo.ready, convo.send])
  // The message in the box may have been sent, and its own stored row is in the conversation: it went, and leaves the box.
  useEffect(() => {
    // After the box is drawn with what this browser had kept: it is looked in to be emptied.
    const t = setTimeout(() => {
      const {out, held} = outbox.find(holdsId.current) ?? {}
      if (!out || !held || out.state !== 'box' || !outbox.sure(out, convo.bubbles, sessionId) || !openBox.current?.box.take(out.id)) return
      took(out.id)
      outbox.drop(out)
      wentAbout(out, held)
      holds(outbox.EMPTY)
    })
    return () => clearTimeout(t)
  }, [convo.bubbles, stored])
  // A reply heard live (no seq: not a stored row, not a replay) while the page is hidden shows a
  // desktop notification, once per bubble (chat/notify.ts); a click comes back to this bot.
  const told = useRef(new Set<string>())
  // Keep just this reply's outstanding preview quiet, even if it lands in the next turn.
  useLayoutEffect(() => { if (convo.paused) onPause() }, [convo.paused])
  useEffect(() => () => hearsNoMore(chat.botId), [convo.ready])
  useEffect(() => {
    for (const b of convo.bubbles) {
      if (b.role !== 'assistant' || told.current.has(b.key)) continue
      told.current.add(b.key)
      if (b.seq === undefined && !b.answered) hearsLive(chat.botId)
      if (b.seq === undefined && !b.answered && prefs.notify && !isMuted(chat.botId)) notifyReply(chat.botId, name, b.text, () => void navigate({to: '/', search: {bot: chat.botId}}))
    }
  }, [convo.bubbles])
  // An ask heard live (a question card or Allow/Deny: the bot halts until someone answers) while the
  // page is away says so once. A new row recovered after a drop tells too, only once confirmed blocked.
  const toldAsks = useRef(new Set<string>())
  const lastAskId = useRef<string | undefined>(undefined)
  useEffect(() => {
    const a = convo.ask
    if (lastAskId.current !== undefined && lastAskId.current !== a?.id) closeWaiting(chat.botId), toldAsks.current.delete(lastAskId.current) // told again if it comes back
    if (lastAskId.current !== undefined && !a) clearTimeout(waitingAlert.current) // the question is over, though the fleet may still say blocked
    lastAskId.current = a?.id
    if (!a || (a.stored && (!a.recovered || convo.botState !== 'blocked')) || toldAsks.current.has(a.id)) return
    toldAsks.current.add(a.id)
    if (prefs.notify && !isMuted(chat.botId)) notifyAsk(chat.botId, name, a, () => void navigate({to: '/', search: {bot: chat.botId}}))
  }, [convo.ask, convo.botState])
  // Give the conversation longer than its longest retry (16 s). A fleet gap leaves the clock running.
  const lastSure = useRef<BotState>(null)
  const waitingAlert = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const notifyOn = useRef(prefs.notify)
  notifyOn.current = prefs.notify
  useEffect(() => () => clearTimeout(waitingAlert.current), [])
  useEffect(() => {
    const now = convo.botState, before = lastSure.current
    if (!now || now === 'unknown') return
    lastSure.current = now
    if (now !== 'blocked') {
      clearTimeout(waitingAlert.current)
      return closeWaiting(chat.botId, true)
    }
    if (before !== 'working' && before !== 'idle') return
    waitingAlert.current = setTimeout(() => {
      const a = card.current
      if (a && (a.answering || toldAsks.current.has(a.id))) return
      if (!notifyOn.current || isMuted(chat.botId)) return
      const open = () => void navigate({to: '/', search: {bot: chat.botId}})
      if (!a) return notifyWaiting(chat.botId, name, open)
      toldAsks.current.add(a.id)
      notifyAsk(chat.botId, name, a, open)
    }, 20_000)
  }, [convo.botState])
  // Voice chat (Start voice chat, pressed): each reply heard live from then on is read aloud once,
  // in the bot's kept voice, speed and language (chat/speak.ts); stored rows and replays never are. A
  // second press, another bot (Home is keyed by bot) or a reload turns it off and stops the speaking;
  // Escape or Start voice input stops only the speaking.
  const [voiceChat, setVoiceChat] = useState(false)
  const needsStream = !!(voiceChat || !looked || stillOut || waiting || standing.length || look || outbox.mayHaveGone(refusal) || (opened && opened !== sessionId))
  useLayoutEffect(() => needsStream ? needStream() : undefined, [needsStream])
  // A failure can take an ask away. Hush the ask before queuing the last words and the reason.
  const spokenAsk = useRef<string | null>(null)
  useEffect(() => {
    const a = convo.ask
    if (spokenAsk.current && (!a || a.id !== spokenAsk.current || a.answering)) {
      spokenAsk.current = null
      hush()
    }
  }, [convo.ask])
  const heard = useRef<Set<string> | null>(null)
  useEffect(() => {
    const first = heard.current === null
    heard.current ??= new Set()
    const seen = heard.current
    // Several reports in one drawing use the last line shown. Consume the turn
    // even while off, before any later turn's reply in the same drawing.
    const pending = new Map<number, string>()
    for (const f of convo.liveFailures ?? []) if (f.sessionId === sessionId) pending.set(f.turn, f.line)
    const failuresBefore = (turn: number) => {
      for (const [of, line] of pending) {
        if (of >= turn) break
        pending.delete(of)
        const key = `failure-${sessionId}-${of}`
        if (seen.has(key)) continue
        seen.add(key)
        if (voiceChat) speak(/[\p{L}\p{N}]/u.test(plainWords(line)) ? line : RUN_FAILED, voice.speed, languageTags[voice.language], voice.voice)
      }
    }
    for (const b of convo.bubbles) {
      if (b.role !== 'assistant' || heard.current.has(b.key)) continue
      heard.current.add(b.key)
      if (b.turn !== undefined) failuresBefore(b.turn)
      if (!first && voiceChat && b.seq === undefined && !b.answered) speak(b.text, voice.speed, languageTags[voice.language], voice.voice)
    }
    failuresBefore(Infinity)
  }, [convo.bubbles, convo.liveFailures])
  // An ask heard live (a question card or Allow/Deny) is read once too, its question and choices
  // (askWords); a stored one read on load never is. Answering it, or the ask going, hushes it.
  const heardAsks = useRef(new Set<string>())
  useEffect(() => {
    const a = convo.ask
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
  // As for any refusal, the pick is taken back only while its box is empty.
  useEffect(() => {
    if (!convo.stopped || !waiting || next.current !== waiting || gaveUp.current) return
    waiting.done(STOPPED_LISTENING)
    settle(waiting, STOPPED_LISTENING)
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
        otherAccount(h.account)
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
  // Another notice may cover the warning and uncover it while the same read is running.
  const refreshing = useRef(false)
  const [checking, setChecking] = useState(false)
  const checkAgain = useCallback(async () => {
    if (refreshing.current) return
    refreshing.current = true
    setChecking(true)
    // The router restores the places at the press, even on this same address. Read
    // them just before it does, then put them back on the original nodes only.
    const log = document.querySelector<HTMLElement>('.convo [role="log"]')
    const prompt = promptHere()
    let logTop: number | undefined
    let promptTop: number | undefined
    let atEnd = false
    const resolved = router.subscribe('onResolved', () => {
      if (log?.isConnected) {
        logTop = log.scrollTop
        atEnd = Math.abs(log.scrollHeight - log.clientHeight - logTop) < 2 // as in followEnd
      }
      if (prompt?.isConnected) promptTop = prompt.scrollTop
    })
    const rendered = router.subscribe('onRendered', ({hrefChanged}) => {
      if (hrefChanged) return
      if (log?.isConnected && logTop !== undefined) log.scrollTop = atEnd ? log.scrollHeight : logTop
      if (prompt?.isConnected && promptTop !== undefined) prompt.scrollTop = promptTop
    })
    try {
      await router.invalidate({sync: true})
    } catch {
      // The last read still stands, with its warning.
    } finally {
      resolved()
      rendered()
      refreshing.current = false
      setChecking(false)
    }
  }, [router])
  // Only replace focus lost with this button. After the commit, Enter belongs to
  // the conversation, where a second press cannot send the draft.
  const refreshButton = useCallback((button: HTMLButtonElement | null) => {
    if (!button) return
    return () => {
      if (document.activeElement !== button) return
      queueMicrotask(() => {
        if (document.activeElement !== document.body) return
        const next = document.querySelector<HTMLElement>('.convo [role="log"], .load-empty-check')
          ?? document.querySelector<HTMLElement>('.convo .bot-pill') // another pick is still loading
        next?.focus({preventScroll: true})
      })
    }
  }, [])
  // The refresh warning comes last, even after Reload. Keep its text node through another failure.
  const updateNote = useMemo(() => newer ? (
    <>
      {newer}{' '}
      <button className="link" onClick={() => location.reload()}>Reload</button>
    </>
  ) : chat.refreshFailed ? (
    <>
      Barkpark could not be read just now, so this may not be the latest.{' '}
      <button
        key="refresh"
        ref={refreshButton}
        type="button"
        className="refresh-check"
        aria-label="Check again"
        aria-disabled={checking}
        onMouseDown={(e) => { if (document.activeElement === promptHere()) e.preventDefault() }}
        onClick={() => void checkAgain()}
      >
        {checking ? 'Checking…' : 'Check again'}
      </button>
    </>
  ) : null, [newer, chat.refreshFailed, checking, checkAgain, refreshButton])
  const openLast = [...convo.bubbles].reverse().find((b) => plainLine(b.text))
  const openLine = plainLine(openLast?.text ?? '')
  const offline = chat.host && !online ? `${name}'s computer is unreachable. Only accepted messages wait until it is back. Start it with: npm run host` : null
  // While a pick loads, this page still holds the bot it is leaving, but the panel already names the
  // picked one: say nothing about a computer until the picked bot's own page knows its own.
  // While the open bot's turn runs (the fleet stream says working) the card reads Working; while it
  // stops on a question or Allow/Deny (blocked) it reads Waiting for you; an unreachable computer
  // reads Unreachable whatever the stream last said.
  // A turn nothing was heard of is only the stream's word, so with the computer unreachable its line is not drawn either.
  const line = convo.working || online ? convo.line : null
  // A bot is called unknown when its turn failed, but also when a message came while it worked and got no turn: that turn goes on
  // (bot-busy.ts). So then the card goes by the conversation, as Turns does: its card, or its line, says that the bot is not asleep.
  const does = state !== 'unknown' ? state : convo.ask ? 'blocked' : line && !line.ended ? 'working' : null
  const computer = leaving ? '' : !online ? 'Unreachable' : does === 'working' ? 'Working' : does === 'blocked' ? 'Waiting for you' : 'Asleep'
  // The picture viewer's box: its words go as one message with the open picture, by its id, through
  // the same send (and its lines); not while the main box could not send either.
  const about = (id: string, called: string): Picture => ({id: outbox.newId(), name: called, data: '', ref: id, of: sessionId ?? undefined, src: convo.picture(id) ?? undefined})
  // What stands in that box is kept as it is written, as one more message of it that was not sent, so a page that is loaded again, where nothing closes,
  // finds just what closing the viewer gives (`aboutLeft`). Only for that: sending and closing go as if it was never there (`instead`).
  const keptAbout = useRef<string | null>(null) // its id, which nothing is ever sent under
  const cameAbout = useRef<{out: outbox.Out; held: Held; sending?: outbox.Out}[]>([]) // returns in the viewer or sent on from it
  const writtenAbout = useRef(false) // words in the viewer, even when the store was full
  // Without locks another tab can have taken what was kept, under its id, as this one was quiet. Once just those words went with just that picture, it is told
  // that they did, as it is of a message of the bot's own box: it lets go of them, if it has not changed them since.
  // `on`: written on after a pause, before it was heard whether another tab has it: that tab is told as well if what went has all of those words.
  const wereAbout = useRef<{id: string; text: string; of: string; on?: boolean}[]>([])
  const refs = (all: {id?: string; ref?: string}[]) => String(all.map((x) => x.ref ?? x.id))
  const justAbout = ({text, pictures, files}: Held) => wereAbout.current.filter((x) => (x.text === text || (x.on && text.includes(x.text))) && x.of === refs([...pictures, ...files]))
  /** `kept`: those that a page before this one knew of, as it sent the message and it did not go. */
  const wentAbout = (out: KeptAs, held: Held) => {
    const its = justAbout(held)
    for (const x of [...its, ...(out.kept ?? []).map((id) => ({id, text: held.text}))]) took(x.id), sharedGoes(chat.botId, x)
    wereAbout.current = wereAbout.current.filter((x) => !its.includes(x))
  }
  // The other way round: the other tab sends them first. What stands in the viewer's box, as the message it is there (another one with each change), and
  // every id it was kept under as that. Once one of those was taken, with just these words and this picture, they leave the box; the picture stays open.
  const aboutBox = useRef<Box | null>(null)
  const standsAbout = useRef<{message: string; ids: string[]; text: string; of: string} | null>(null)
  const goesAbout = () => {
    const its = standsAbout.current
    if (!its || !outbox.noLocks() || !its.ids.some((id) => tookJust(id, its.text, [its.of]))) return
    // The box looks itself whether it holds just that message still, and else keeps what stands there. It does not tell that it is empty (Composer.tsx take).
    if (aboutBox.current?.take(its.message)) {
      writtenAbout.current = false
      aboutHolds('', undefined, its.of, '', '')
      wereAbout.current = []
    }
  }
  useEffect(() => {
    const heard = (e: StorageEvent) => { if (takenIn(e)) goesAbout() }
    window.addEventListener('storage', heard)
    window.addEventListener('pageshow', goesAbout) // left and shown again, it was told nothing meanwhile
    return () => { window.removeEventListener('storage', heard); window.removeEventListener('pageshow', goesAbout) }
  }, [])
  /** `f` writes what takes its place, and then it goes. With no room for both it goes first: what comes is no longer than it was. */
  const instead = <T,>(f: () => T): T => {
    const its = keptAbout.current ? outbox.find(keptAbout.current)?.out : undefined
    keptAbout.current = null
    if (!its) return f()
    if (outbox.noLocks()) wereAbout.current.push({id: its.id, text: its.text, of: refs(its.items)})
    // Without locks a page that was quiet can lose it to another tab: then it is that tab's.
    // One this page marked as it was left (`was`), and was then shown again, is its own still.
    const row = outbox.storedOne(its), mine = !row || (row.was ?? row.page) === its.page, both = room(JSON.stringify(its).length + 1000)
    if (mine && !both) outbox.drop(its)
    else outbox.letGo(its.id)
    const got = f()
    if (mine && both) outbox.drop(its)
    return got
  }
  const inViewer = ({out, held}: (typeof cameAbout.current)[number]) =>
    out.botId === chat.botId && out.apart && out.state === 'box' && outbox.find(out.id)?.out === out &&
    (!out.session || out.session === sessionId) && !outbox.elsewhere(held.pictures, sessionId).length
  /** The rows of those that came back go, if they stand there still: what is written there now is kept, or it is empty. In doubt one stays, and is said twice. */
  const cameGo = (line?: string) => {
    for (const {out} of cameAbout.current) if (outbox.find(out.id)?.out === out && out.state === 'box' && out.apart && (line === undefined || outbox.mayHaveGone(line) || !(outbox.doubtful(out) || outbox.mayHaveGone(out.line)))) outbox.wroteOn(out)
  }
  const keepAbout = (text: string, said: string | undefined, id: string, called: string, message: string) => {
    const came = cameAbout.current
    if (!text) {
      instead(cameGo)
      // A send or another tab taking the message already cleared writtenAbout. Only a manual clear starts a new draft.
      if (writtenAbout.current) {
        const erased = standsAbout.current?.text
        const returned = came.filter((row) => row.sending?.state !== 'going' && inViewer(row))
        for (const {out} of returned) outbox.letGo(out.id)
        cameAbout.current = came.filter((row) => row.sending?.state === 'going')
        wereAbout.current = []
        standsAbout.current = null
        writtenAbout.current = false
        if (returned.length > 1 && returned.some(({held}) => held.pictures.some((p) => p.ref !== id))) {
          aboutBox.current?.say(() => !standsAbout.current || standsAbout.current.text === erased ? 'Earlier pictures removed. Undo restores only the text.' : null)
        }
      }
      return
    }
    writtenAbout.current = true
    if (came.some(({out}) => out.id === message)) return instead(() => {}) // just one that came back: it is kept already
    const bare = (t: string) => t.replace(/\s+/g, ''), lines = [said, ...came.filter(({out}) => bare(text).includes(bare(out.text))).map(({out}) => out.line)].filter((l) => !!l) as string[]
    const line = besideOthers(lines.find(outbox.mayHaveGone) ?? lines[0] ?? ''), of = (p: Picture) => p.ref ?? p.id
    const pictures = [...(came.length > 1 ? came.flatMap(({held}) => held.pictures) : []), about(id, called)].filter((p, i, all) => all.findIndex((x) => of(x) === of(p)) === i)
    const its = keptAbout.current ? outbox.find(keptAbout.current) : undefined
    // The bot's own box may be written anew with these words in it, beside the rows there are: they never cost it its own.
    const own = rowOf(chat.botId, outbox.thisPage()), fits = () => room(2 * (own ? JSON.stringify(own).length : 0) + 4 * JSON.stringify(text).length + 2000)
    // The same row as long as it is about the same picture: a letter more is one write, and none to the store of files. Not after a pause without locks: another tab
    // may have it, and send it and let go of it, before this one hears of that. With no room for a row beside it, it is that one still.
    const last = its && String(its.held.pictures.map(of)) === String(pictures.map(of)) && outbox.storedOne(its.out)?.page === outbox.thisPage() ? its : undefined
    const on = last && outbox.mayBeTaken(last.out) && fits() ? undefined : last
    if (!(on && text.length <= on.held.text.length) && !fits()) return pictures
    if (on) {
      on.held.text = text
      Object.assign(on.out, {text, line, at: outbox.next()})
      outbox.save(on.out)
    } else {
      const were = wereAbout.current.length
      // Room can run out after the probe. Keep the old row until the new one stands beside it.
      const out = outbox.enter(chat.botId, {id: outbox.newId(), text, pictures, files: []}, 0, true)
      if (out === 'taken') return pictures
      outbox.box(out, line, true)
      if (its && !outbox.find(out.id)?.words) {
        outbox.drop(out)
        return pictures
      }
      keptAbout.current = instead(() => out.id)
      if (last && wereAbout.current[were]) wereAbout.current[were].on = true
    }
    if (outbox.find(keptAbout.current ?? '')?.words) cameGo(line)
    return pictures
  }
  const [aboutUnkept, setAboutUnkept] = useState(false)
  const aboutHolds = (...now: Parameters<typeof keepAbout>) => {
    const [text, , id, , message] = now
    const pictures = keepAbout(...now)
    const out = cameAbout.current.find((x) => x.out.id === message)?.out ?? outbox.find(keptAbout.current ?? '')?.out
    const saved = out && outbox.storedOne(out)
    setAboutUnkept(!!text && (saved?.text !== text || refs(saved.items) !== (pictures ? refs(pictures) : id)))
  }
  const holdsAbout = (...now: Parameters<typeof aboutHolds>) => {
    aboutHolds(...now)
    const [text, , of, , message] = now
    if (!text) return // sent, it can come back as the same message
    if (standsAbout.current?.message !== message) standsAbout.current = {message, ids: [message], text, of}
    if (keptAbout.current) standsAbout.current.ids.push(keptAbout.current)
    goesAbout() // it came back, and meanwhile the other tab's was taken
  }
  const sendAbout = !chat.host || waiting || leaving ? undefined : (text: string, id: string, called: string, at: {id: string; here: () => boolean}) =>
    instead(() => send({id: at.id, text, pictures: [about(id, called)], files: []}, at, true))
  // The viewer closed with a message in its box that was not sent: it goes to the bot's own box, with its picture.
  const aboutLeft = (left: ComposerDraft | null, id: string, called: string) => {
    writtenAbout.current = false
    cameAbout.current = []
    const now = instead(() => outbox.viewerLeft(chat.botId, left && asDraft(left), about(id, called), besideOthers))
    if (now) onReturn(now.out, now.held, now.out.line ?? left?.line ?? '')
  }
  // The overlays (Settings' Bots in the rail, Create new Bot's same-name line) read the bots from the
  // scene, so the open bot carries the name it has now, not the one the page was read with.
  // The picture viewer's box (inside Shell) follows the same settings as Prompt below.
  const waits = waiting ? ONE_AT_A_TIME : undefined
  const unkept = useSyncExternalStore(heed, () => notKept(chat.botId), () => false)
  return (
    <ComposerSettings.Provider value={{sendWithCmd: prefs.sendWithCmdEnter, spellCheck: prefs.spellCheck, lang: languageTags[voice.language], voiceChat, onVoiceChat: toggleVoiceChat, waits, stays, lost, unkept: aboutUnkept, onBox: (box) => void (aboutBox.current = box)}}>
    <Shell
      scene={{bots: chat.bots.map((b) => (b.id === chat.botId ? {...b, name} : b)), active: chat.botId, panelOpen: true, computer, seen: chat.host ? seen : null, computerName: chat.host?.name ?? null, voice, previews: openLine ? {...previews, [chat.botId]: openLine} : previews, previewTimes: openLine && openLast?.at ? {...previewTimes, [chat.botId]: openLast.at} : previewTimes, prefs, onPref, address: typeof location === 'undefined' ? undefined : location.origin, typedAs: {account: accountOf(chat), note: noteTyped}}}
      keepWidth
      onRenameBot={rename}
      onDescribeBot={described.describe}
      lineNote={lineNoteOf}
      avatar={{...avatar, editing: setEditingLook}}
      onVoice={pickVoice}
      onCreateBot={create}
      onPickBot={pick}
      picked={target ?? chat.botId}
      workingBots={working}
      waitingBots={waitingBots}
      unreadBots={unread}
      library={leaving ? undefined : {bubbles: convo.bubbles, stored: convo.stored, sessionUnsure: sessionId === null && chat.sessionUnsure, picture: convo.picture, tools: convo.tools, working: convo.ask ? 'waiting' : !!line && !line.ended}}
      onSendAbout={sendAbout}
      onAboutLeft={aboutLeft}
      onAboutHolds={holdsAbout}
      transcript={
        leaving ? (
          <div className="transcript" />
        ) : chat.host ? (
          <Transcript bot={name} startedAt={startedAt} bubbles={drawn} working={line} awaited={convo.awaited} prefsUnread={prefsUnread} lookAlert={lookAlert} error={(convo.error === MAYBE_NOT_GOT ? `${name} was busy and may not have got ${onItsWay ? 'an earlier message' : 'this one'}. Look in the conversation first.` : refusal && without.current.has(refusal) ? outbox.unasked(refusal) : refusal) ?? (stillOut ? STILL_OUT : null) ?? renameNote ?? lineNote ?? voiceNote ?? prefsNote ?? elsewhereNote ?? chat.notice ?? offline ?? voiceAway ?? updateNote} advisory={convo.advisory ?? madeNote} picture={convo.picture} ask={convo.ask} onAnswer={convo.answer} onChoose={convo.choose} onRetry={convo.ready && convo.retry && !onItsWay ? sendAgain : undefined} onDismiss={convo.dismiss} onListen={convo.error ? convo.listen : undefined} listening={convo.trying} relistened={convo.relistened} of={{botId: chat.botId, hostId: chat.host.id}} place={sessionId ?? undefined} unsavedNote={unsavedNote} openingSettled={convo.stored === 'known'} />
        ) : (
          <div className="transcript">
            <p className="chat-note">
              {name} has no computer yet: none named {chat.wants ?? 'BarkBot Mac'} is enrolled. Enroll one: <code>npm run host:enroll</code>, then <code>npm run host</code>.{' '}
              <button className="link load-empty-check" onClick={() => router.invalidate()}>Check again</button>
            </p>
            {lookAlert}
          </div>
        )
      }
      composer={<>
        {target && <WaitBox key={target} target={target} name={openingName} focus={focus} sendWithCmd={prefs.sendWithCmdEnter} spellCheck={prefs.spellCheck} onLeft={(text) => leftOpening(target, text)} />}
        <Composer aside={leaving || !chat.host} stays={stays} lost={lost} unkept={unkept} sentToo={(id, line) => outbox.sentToo(chat.botId, id, line)} placeholder={placeholderFor(name, convo.ask)} onSend={(text, pictures, files, at) => send({id: at.id, text, pictures, files}, at)} disabled={!chat.host || !!waiting || leaving} waits={waits} start={start} restored={stored} onRestored={() => draftKept.drawn(chat.botId)} looked={looked} onBox={(box) => (openBox.current = box && {botId: chat.botId, box})} onDraft={(d) => onDraft(chat.botId, d)} onHolds={holds} onLook={setLook} historyKey={chat.botId} beside={beside} sendWithCmd={prefs.sendWithCmdEnter} spellCheck={prefs.spellCheck} lang={languageTags[voice.language]} onVoiceChat={toggleVoiceChat} voiceChat={voiceChat} />
      </>}
    />
    </ComposerSettings.Provider>
  )
}

