// The message box. Enter sends and clears at once (oracle: 3 ms); Shift+Enter adds a line and
// sends nothing; focus stays in Prompt after a send. While there is a draft the voice-chat
// button turns into send (scale .5 -> 1, 200 ms, measured). What waits to go with the message
// sits inside the box above the words (Attachments.tsx; oracle 1.0.3, oracle-*-waiting).
import {useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode} from 'react'
import {Keys, Tooltip, useHover} from './tips'
import {useBoxMoves} from './useBoxMoves'
import {caretInSight} from './caretInSight'
import {pressGuard} from './underLines'
import {onlyRemoved} from './onlyRemoved'
import {putName, rowsFor, saidOf, type Said} from './shortName'
import {Attachments, type Arriving, type Picture, type Removed, type WaitingFile} from './Attachments'
import {DropZone} from './DropZone'
import {fileSize} from '../chat/useConversation'
import {needStream} from '../chat/stream-room'
import {shrink} from '../chat/shrink'
import {svgPicture} from '../chat/svg-picture'
import {QUOTE_EVENT, quoted} from './QuoteSelection'
import {finding, toFind} from './toFind'
import {addSent, sentList} from '../chat/sent-history'
import {taken} from '../chat/sent-notes'
import {dictated} from '../chat/dictation-words'
import {hush, listens} from '../chat/speak'
import {sendableName} from '../chat/composer-refusal'
import {addedAgain, asOne, noDoubt, withTabs, hadOf, holds, looks, mayHaveGone, unasked, newId, next, shownName, type Draft, type Had, type Held, type Piece} from '../chat/outbox'
import {type caretOf, earlyOf, given, justOf, leaves, leftIn, used} from '../chat/typing-on'

export type {Picture, WaitingFile} from './Attachments'
const PICTURE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']
// A text file or PDF. Barkpark reads the type from the bytes (UTF-8 text or a PDF), so a file the
// browser cannot name ('' or octet-stream) is let through for Barkpark to judge at the send.
const FILE_TYPES = /^(text\/.+|application\/(pdf|x-pdf|json|xml|javascript|x-yaml|yaml|toml|x-sh|sql|octet-stream)|)$/
// Source files the chooser offers and the box takes as text whatever type the browser guessed (a .ts
// arrives as video/mp2t, a .rs or .go often as ''): Barkpark still judges the bytes at the send.
const TEXT_EXTENSIONS = ['txt', 'md', 'csv', 'json', 'log', 'yaml', 'yml', 'toml', 'sh', 'sql', 'xml', 'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'py', 'go', 'rs', 'rb', 'java', 'kt', 'swift', 'c', 'h', 'cpp', 'hpp', 'cs', 'php', 'html', 'css', 'scss']
const isTextName = (name: string) => TEXT_EXTENSIONS.includes(/\.([^.]+)$/.exec(name)?.[1]?.toLowerCase() ?? '')
const MAX_ATTACHMENTS = 4 // Barkpark takes four a message, pictures and files together
const MAX_BYTES = 3_000_000 // and 3 MB each
const NAME_RULE = 'no / or \\, no control or invisible format characters, no line or paragraph separators, 255 bytes at most'
/** The composer menu's "Attach files" asks the composer to open its file chooser. */
export const ATTACH_EVENT = 'barkbot:attach'
/** Hands files to the conversation's composer (the viewer's Mark up, Done): they wait as a pick would.
 *  Cancelled means full. Only the box that queued the files sets taken. */
export const ATTACH_FILES_EVENT = 'barkbot:attach-files'
export type AttachFilesEvent = CustomEvent<File[]> & {botId?: string; taken?: boolean}

const FOUR_AT_MOST = 'A message takes four pictures and files at most'
// The picture viewer's box, given a picture or file by a drop or paste: it sends words alone.
const WORDS_ONLY = 'This box sends words about the open picture only'
// A file given while the last message waits to go, by a paste, a drop or "Attach files".
const ADD_LATER = 'The file was not added. Try again when your last message has gone'
// A paste of words longer than this waits as a text file, so a long log does not flood Prompt;
// Shift+Command+V pastes it as words anyway. Two such files read numbered (fileNumbers.ts).
const LONG_PASTE = 4000
const PASTED_NAME = 'Pasted text.txt'
const PASTED = 'The pasted text waits as a file'
// A long paste into a box already holding four cannot wait as a file: it goes in as words instead.
const PASTED_WORDS = 'The pasted text went in as words, as the message holds four pictures and files already'

// A picture pasted before the page was live, whose bytes the page cannot read (one of another site).
const PICTURE_UNREAD = 'The pasted picture could not be read'

// Start voice input dictates with the browser's own speech recognition: words heard so far show in
// Prompt as they come (interim), final ones stay. Each event carries every result of the session.
type Recognizer = {
  continuous: boolean
  interimResults: boolean
  lang: string
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: {results: ArrayLike<ArrayLike<{transcript: string}> & {isFinal?: boolean}>}) => void) | null
  onerror: ((e: {error: string}) => void) | null
  onend: (() => void) | null
}
const recognizerClass = () => {
  const w = window as unknown as {SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer}
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}
/** Heard words that stand together: those of the results from `from` on, but for `had`, the first words of them if they stand elsewhere.
 *  `spoken` has the first line of them, as written last (`put`), and `after` a paragraph for each line more. */
type Stretch = {from: number; had: string[]; spoken: Text; put: string; gap: string; after: HTMLElement[]; placed: boolean}
const wordsOf = (heard: string) => heard.split(/\s+/).filter(Boolean)
const NO_VOICE = 'Voice input is not available in this browser'
const VOICE_LATER = 'Voice input did not start. Try again when your last message has gone'
const VOICE_REFUSED = 'Voice input needs the microphone, and it was refused'
const VOICE_OFFLINE = 'Voice input could not reach the speech service'
const VOICE_SILENT = 'Voice input heard nothing'
// Nobody refused these two: there is no microphone to open, and the browser, or a setting of it, lets no page use speech recognition.
const VOICE_NO_MIC = 'Voice input could not open a microphone: connect one, or pick it in System Settings > Sound'
const VOICE_BARRED = 'Voice input is not allowed by this browser or its settings'
const VOICE_ENDED = 'Voice input stopped listening: press it again to go on'
// The language a recognizer was asked for, by its English name ('Danish'), else its tag as given.
const languageName = (tag: string) => {
  try {
    return new Intl.DisplayNames(['en'], {type: 'language'}).of(tag) ?? tag
  } catch {
    return tag
  }
}

/** Why a pick was not all taken: one sentence per reason, naming every file it refused, in the order
 *  first met, so no refusal of a pick hides another. */
const REASONS = {
  kind: ['is not a picture, a text file or a PDF', 'are not pictures, text files or PDFs'],
  // A HEIC (or an SVG that cannot be drawn) is a picture, just not one BarkBot sends: said so, never "not a picture".
  picture: ['is a picture BarkBot cannot send: PNG, JPEG, GIF or WebP only', 'are pictures BarkBot cannot send: PNG, JPEG, GIF or WebP only'],
  big: ['is over 3 MB', 'are over 3 MB'],
  // Not a refusal: a picture over 3 MB redrawn smaller (chat/shrink.ts) that waits.
  smaller: ['was over 3 MB and was made smaller to fit', 'were over 3 MB and were made smaller to fit'],
  empty: ['is empty', 'are empty'],
  unread: ['could not be read', 'could not be read'],
  twice: ['is in this message already', 'are in this message already'],
  name: ['has a name that cannot be sent: ' + NAME_RULE, 'have names that cannot be sent: ' + NAME_RULE],
} as const
type Reason = keyof typeof REASONS | 'four' | 'pasted'
const listed = (n: readonly string[]) => (n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n.at(-1)}` : n[0])
/** One refused: as the line names it (each name once), and the file as it was picked. */
type Refused = {name: string; of: File}
const sameFile = (a: File, b: File) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified
const noteOf = (refused: Map<Reason, Refused[]>) => [...refused].map(([r, all]) => [r, [...new Set(all.map((x) => x.name))]] as const).map(([r, n]) => (r === 'four' ? FOUR_AT_MOST : r === 'pasted' ? PASTED : `${listed(n)} ${REASONS[r][n.length > 1 ? 1 : 0]}`)).join('. ')

const base64 = (f: File) =>
  new Promise<string>((ok, no) => {
    const r = new FileReader()
    r.onload = () => ok(String(r.result).split(',')[1] ?? '')
    r.onerror = () => no(r.error)
    r.readAsDataURL(f)
  })

/** Can the picture be drawn at all? One that cannot is refused, never left to shimmer. */
const draws = (src: string) =>
  new Promise<boolean>((ok) => {
    if (typeof Image === 'undefined') return ok(true)
    const img = new Image()
    img.onload = () => ok(true)
    img.onerror = () => ok(false)
    img.src = src
  })
/** Is it shown while it is read? A picture or a file is, unless it is refused before that. */
const pictureRead = (f: File) => f.size > 0 && (f.type === 'image/svg+xml' || (PICTURE_TYPES.includes(f.type) && (f.size <= MAX_BYTES || f.type !== 'image/gif')))
const fileRead = (f: File) => f.size > 0 && f.size <= MAX_BYTES && !f.type.startsWith('image/') && (FILE_TYPES.test(f.type) || isTextName(f.name)) && sendableName(f.name)
/** What stands in the box for it till then. */
const placeOf = (f: File): Arriving | null => (pictureRead(f) ? {id: newId(), name: f.name, data: ''} : fileRead(f) ? {id: newId(), name: f.name, size: fileSize(f.size), data: ''} : null)
/** Where a picture or file goes among those of its kind that wait: before the first that was added after it and read sooner, else at `at`
 *  (where an Undo's stood; left out: last), but after those added before it. `order`: their ids as they were added. */
const placeIn = (now: {id?: string}[], id: string | undefined, order: string[], at = now.length) => {
  const n = order.indexOf(id ?? ''), added = now.map((x) => order.indexOf(x.id ?? ''))
  if (n < 0) return at
  const before = added.reduce((to, x, i) => (x >= 0 && x < n ? i + 1 : to), 0), after = added.findIndex((x) => x > n)
  return after < 0 ? Math.max(before, at) : Math.min(Math.max(before, at), after)
}

/** What the empty box says: while the bot waits on a question, where that is answered; else whom you write to. Not the oracle's
 *  words, on purpose: "Type your answer, or talk about something else" (1.0.3) is not true here, as Barkpark takes only an offered
 *  choice as the answer. */
export const placeholderFor = (bot: string, ask?: {questions?: unknown[]; answering?: string | null} | null) =>
  ask?.questions?.length && !ask.answering ? 'Choose an answer above' : bot ? `Message ${bot}` : 'Message'

/** `id`: which message this is (chat/outbox.ts); left out, it gets one. */
export type ComposerDraft = {id?: string; draft?: string; pictures?: Picture[]; files?: WaitingFile[]; line?: string; pieces?: Piece[]}

/** Where a gate scene's composer starts: words typed, and what waits to go with them.
 *  `focus`: the box takes focus with the caret after the words (unsent words read back after a reload).
 *  `send`: the words go at once, once, as if Enter were pressed (Create new Bot's First message). */
export type ComposerStart = ComposerDraft & {line?: string; focus?: boolean; send?: boolean}

/** Sends what the box holds. It may answer why nothing was sent (a file refused, a computer that cannot take
 *  files): the box then shows that in a plain line and gets its draft back. An empty answer ('') says nothing
 *  was sent and the reason is already said elsewhere (the conversation's line): the draft comes back alone.
 *  `at.id`: the message's id, which the page may set anew: the draft comes back under it. `at.here`: whether this box is
 *  still on the page, to take the draft back. */
export type OnSend = (text: string, pictures: Picture[], files: WaitingFile[], at: {id: string; here: () => boolean; line?: string}) => Promise<string | null | void> | void

// The server draws the box too, so it can be written in before the page is live. To React it is then not the box it drew: it would
// throw it away, with the letters in it, and draw an empty one. Told that its inside is its own, it leaves the box and them alone.
const OWN_INSIDE = {__html: ''}
// Only a server box or a waiting box is ever offered. Look during render, take in layout:
// it can be written in, or given back to its bot, between the two.
export type Prompt = HTMLElement & {barkbotTaken?: true; barkbotWait?: {focused: boolean; caret: ReturnType<typeof caretOf>; enter: boolean; missingFile: boolean; composing: boolean}}
export const promptHere = () => typeof document === 'undefined' ? null : document.querySelector<Prompt>('.convo > .composer-wrap .prompt')
function serversBox(bot: string, there = promptHere()) {
  return there && !there.barkbotTaken && (there.dataset.bot ?? '') === bot ? there : null
}
export function takeBox(el: Prompt) {
  if (el.barkbotTaken) return false
  el.barkbotTaken = true
  return true
}

// A sheet includes a picture of the copied cells. Keep the words in either box.
// Finder and Copy Image may supply just the file names or the image address.
export function filesOnly(files: File[], text: string) {
  if (!files.length) return false
  const names = files.map((f) => f.name.normalize('NFC'))
  const matches = (line: string) => names.some((n) => line === n || line.endsWith(`/${n}`))
  const justNames = text.split(/\r\n|\r|\n/).every((raw) => {
    const line = raw.normalize('NFC'), trimmed = line.trim()
    if (trimmed.includes('\t')) return false // Two cells, even when the last one ends in /image.png.
    return !trimmed || matches(line) || (trimmed !== line && matches(trimmed))
  })
  const justAddress = files.every((f) => f.type.startsWith('image/')) && /^https?:\/\/\S+$/.test(text.trim())
  return justNames || justAddress
}

export function fileReminder(enter: boolean, name?: string) {
  const line = name === undefined ? 'Add the file again.' : `${name} is still opening. Add the file again then.`
  return enter ? `${line} Your message was not sent.` : line
}

/** The quiet line once what held the message is over. */
const SEND_NOW = 'You can send this now.'

// Barkpark's ChatController takes at most 65,536 UTF-8 bytes of content. Each UTF-16 unit costs at most three.
function tooLong(text: string) {
  const limit = 65_536
  if (text.length * 3 <= limit) return null
  const {read} = new TextEncoder().encodeInto(text, new Uint8Array(limit))
  if (read === text.length) return null
  // Count from the first character that does not fit in full, even when the cut falls inside a family emoji.
  let n = 0
  for (const {index, segment} of new Intl.Segmenter().segment(text)) if (index + segment.length > read) n++
  return `This message is too long. Remove ${n} character${n === 1 ? '' : 's'} from the end.`
}

/** What a page may do with the open box from outside it (`onBox`); each answers whether it was done. Put unsent words back
 *  in it, where their time (`at`, as a send's) puts them, as a send of its own that failed does. Empty it, if it holds just the message `id`, which went or is another
 *  tab's now (the page keeps the browser's copy in step itself, so nothing is told). Take out the files that came from another tab with a message
 *  that was taken (`doubt`: and say no more that they may have gone); all else stays. */
export type Box = {put: (held: Held, line: string, at: number) => boolean; take: (id: string) => boolean; part: (files: string[], doubt: boolean) => void; say: Says}
/** A quiet line above the box, for as long as it answers one. */
export type Says = (line: () => string | null) => void

const idsOf = (pictures: Picture[], files: WaitingFile[]) => JSON.stringify([...pictures, ...files].map((x) => x.id ?? x.name))

/** Words as the box holds them: one paragraph, a line break (as Shift+Enter puts in) between lines, so
 *  innerText reads the same words back and an empty line stays a line. A div: around a p innerText has a blank line of its own. textContent alone shows them as spaces. */
const paragraph = (text: string) => {
  const p = document.createElement('div')
  text.split('\n').forEach((line, i) => p.append(...(i ? [document.createElement('br')] : []), line))
  return p
}

function fillPrompt(el: HTMLElement, text: string, focus: boolean) {
  el.replaceChildren(paragraph(text))
  if (focus) toEnd(el)
}
/** The box takes focus, with the caret after what it holds. */
function toEnd(el: HTMLElement) {
  if (document.activeElement !== el) el.focus()
  const sel = window.getSelection()
  sel?.selectAllChildren(el)
  sel?.collapseToEnd()
}
/** The caret in the last line itself, not beside it: it stays there also when words are put in before that line. */
function inLastLine(el: HTMLElement) {
  let at: Node = el
  while (at.lastChild && at.lastChild.nodeName !== 'BR') at = at.lastChild
  // Shift+Enter makes a "\n" here, not a BR (composer.css white-space): the last one, too, only holds its line open.
  window.getSelection()?.collapse(at, at instanceof Text ? at.length - (at.data.endsWith('\n') ? 1 : 0) : Math.max(0, at.childNodes.length - 1))
}
/** Whether the box is being written in with the caret after all its words. */
function caretLast(el: HTMLElement) {
  const sel = document.activeElement === el ? window.getSelection() : null, at = sel?.focusNode
  if (!sel?.isCollapsed || !at || !el.contains(at)) return false
  const rest = document.createRange()
  rest.selectNodeContents(el)
  rest.setStart(at, sel.focusOffset)
  return !rest.toString().trim()
}

/** The box had the focus just before it was replaced or put aside. */
export function resumeBox(el: HTMLElement, caret: ReturnType<typeof caretOf>, into = el) {
  if (document.activeElement !== document.body && document.activeElement !== el) return
  if (el.closest('[inert]')) return
  el.focus()
  if (!caret?.(into)) toEnd(el), inLastLine(el)
  caretInSight(el)
}

export function useTypeToBox(box: {current: HTMLElement | null}, typing: boolean) {
  // A letter typed while no field has the focus (the page, the transcript, a button) starts writing
  // here: the focus comes to Prompt, caret at its end, and the key, left alone, lands in it. Space,
  // Enter, arrows and Escape keep their own work; ⌘, Control or Option, a field, an open dialog, menu
  // or list, and an inert box (a modal over it) do nothing. Only the main box does this, including while its bot opens.
  // With Find open the letter goes to Find's field instead: Enter after it finds, and sends nothing.
  useLayoutEffect(() => {
    if (!typing) return
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing || e.defaultPrevented) return
      if ([...e.key].length !== 1 || e.key === ' ') return
      const el = box.current
      const at = e.target instanceof Element ? e.target : null
      if (!el || !el.isConnected || el.closest('[inert]') || document.activeElement === el) return
      if (at?.closest('input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=textbox], [role=combobox], [role=dialog], [role=menu], [role=listbox]')) return
      if (document.querySelector('[role=dialog]:not(.preview), [role=menu], [role=listbox]')) return
      if (toFind()) return
      el.focus()
      const r = document.createRange()
      r.selectNodeContents(el)
      r.collapse(false)
      const sel = window.getSelection()
      sel?.removeAllRanges()
      sel?.addRange(r)
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [typing])
}

/** How long an Enter waits for the kept draft of a box that was being written in, should that never come. */
const DRAFT_MS = 2000
const bare = (t: string) => t.replace(/\s+/g, '') // words as a box and what it was filled with are compared
/** Whether `now` is `was` with something taken out of it. */
const rubbed = (was: string, now: string) => {
  let same = 0
  while (same < now.length && was[same] === now[same]) same++
  return now.length <= was.length && was.endsWith(now.slice(same))
}
/** Pictures and files picked together. `at`: the one being read now; those before it are in the box, or were refused. */
type Picking = {files: File[]; tiles: (Arriving | null)[]; pasted: boolean; at: number}
// A read interrupted by Remove has no bytes yet. Restoring earlier picks can move its slot before Undo.
type Removal = Removed | {file: File; pasted: boolean; id: string}
/** What was still being read as a box went (another bot was picked), by its bot: it is in no draft, so the bot's next box reads it again. */
const unread = new Map<string, {picks: Omit<Picking, 'at'>[]; order: string[]; picked: Map<string, File>}>()
const pastedWords = new WeakMap<WaitingFile, string>() // the words of a long paste, which wait as a file: `bare`, so that they are stripped once and not at each key
/** Whether what the box holds may have gone before (outbox.ts lost), or holds one of `drafts`: the line then; `kept`: with the draft, as only this page knows it. */
export type Lost = (now: Had, drafts: Had[]) => {line: string; kept: boolean} | null
const otherTabs = (f: () => void) => (window.addEventListener('storage', f), () => window.removeEventListener('storage', f))
const CANT_KEEP = "This browser can't keep what you write."
const SEND_FIRST = 'Send it before you load the page again.'
/** `unkept`: the words that stand here are not in the browser's storage.
 *  `sentToo`: the line with what other tabs have sent of the message `id`, which stands here still (outbox.ts).
 *  `onRestored`: what the browser had kept (`restored`) is in the box now, and not before.
 *  `beside`: the line a send's line becomes while the box holds anything but what that send was
 *  (its words, pictures and files, exactly): Enter would then send something else.
 *  `onDraft`: told what the box holds when it goes (another bot picked), or null if it is empty.
 *  `onHolds`: told all it holds, with its id and line, each time that changes (id '' once sent or emptied).
 *  `onLook`: told whether the line over the box, as it is drawn, says to look in the conversation first; no other line of the page asks for its words to be sent then.
 *  `about`: what else its message is about (the picture open in the viewer): about another, it is another message. */
// `sendWithCmd` (Settings > General, Send with ⌘↵): Enter adds a line and Command+Enter sends.
// `spellCheck` false (Check spelling while typing off): Prompt is not spell checked.
// `waits`: why it sends nothing now (`disabled`), said when Enter is pressed and gone when that is over.
// `stays`: asked at Enter: why what is in it stays there for now, if so (chat/bot-busy.ts); '' when nothing holds it and it would not go all the same.
// `wordsOnly` (the picture viewer's box): it sends words alone, so it takes no picture or file.
export function Composer({placeholder, onSend, disabled, aside, waits, wordsOnly, unkept, lost, sentToo, start, restored, onRestored, looked, beside, about, onBox, onDraft, onHolds, onLook, stays, sendWithCmd, spellCheck, lang, onVoiceChat, voiceChat, historyKey = ''}: {placeholder: string; onSend?: OnSend; disabled?: boolean; aside?: boolean; waits?: string; wordsOnly?: boolean; unkept?: boolean; lost?: Lost; sentToo?: (id: string, line: string | null) => string | null; start?: ComposerStart; restored?: ComposerDraft; onRestored?: () => void; looked?: boolean; beside?: (why: string) => string; about?: string; onBox?: (box: Box | null) => void; onDraft?: (draft: ComposerStart | null) => void; stays?: () => string | null; onHolds?: (held: Draft) => void; onLook?: (look: boolean) => void; sendWithCmd?: boolean; spellCheck?: boolean; lang?: string; onVoiceChat?: () => void; voiceChat?: boolean; historyKey?: string}) {
  const box = useRef<HTMLDivElement>(null)
  const chooser = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState(!!start?.draft)
  const [pictures, drawPictures] = useState<Picture[]>(start?.pictures ?? [])
  const [files, drawFiles] = useState<WaitingFile[]>(start?.files ?? [])
  // What waits in the box has changed since it was drawn: `pictures` and `files` are then not all it holds, and nothing is sent of them.
  const undrawn = useRef(false)
  undrawn.current = false
  const setPictures: typeof drawPictures = (next) => ((undrawn.current = true), drawPictures(next))
  const setFiles: typeof drawFiles = (next) => ((undrawn.current = true), drawFiles(next))
  // How many wait in the box: as last drawn, plus any read that landed since (add counts it at once).
  const held = useRef(0)
  held.current = pictures.length + files.length
  // Pictures and files being read: shown at once, but not in the message yet (`held` counts none of them, no draft has them).
  const [arriving, drawArriving] = useState<Arriving[]>([])
  const stillRead = useRef<Arriving[]>([])
  const setArriving = (next: Arriving[]) => drawArriving((stillRead.current = next))
  const order = useRef<string[]>([]) // the pictures and files, by id, as they were added: one stands in the same spot before and after it is read
  const pickedAs = useRef(new WeakMap<Arriving, File>()) // a later pick can finish first, then be refused by its own name
  // One of them taken out by its person: its read is waited for no more (take), however long it goes on.
  const letGo = useRef(new WeakMap<Arriving, () => void>())
  // The Enter that waited as one was taken out, with none landed since: it is over once all is read, in whichever pick the others were, and
  // what is written stays till the next Enter. One refused is nothing to send for.
  const over = useRef<object | null>(null)
  // The Enter that waited as one was taken out, and as one that stood there was refused: with both, it is over also if others landed.
  const lessOne = useRef<object | null>(null)
  const failed = useRef<object | null>(null)
  const takeOut = (gone: Arriving) => {
    if (enter.current) over.current = lessOne.current = enter.current
    setRemoved(null) // Even a read that just failed ends the previous Undo.
    if (!stillRead.current.includes(gone)) return takeLanded(gone)
    for (const pick of picks.current) {
      const i = pick.tiles.indexOf(gone)
      if (i >= 0) undoable({file: pick.files[i], pasted: pick.pasted, id: gone.id!})
    }
    setArriving(stillRead.current.filter((x) => x !== gone))
    letGo.current.get(gone)?.()
  }
  // It was read just before its Remove was pressed, and is not drawn so yet: it is in the box, and goes from there. An Enter that waited
  // for it sends nothing by itself then either.
  const takeLanded = (gone: Arriving) => {
    if (!reading.current) setSendAfterReads(null)
    const {pictures: p = [], files: f = []} = holding.current
    const file = f.findIndex((x) => x.id === gone.id), picture = p.findIndex((x) => x.id === gone.id)
    if (file >= 0) undoable({file: f[file], at: file})
    if (picture >= 0) undoable({picture: p[picture], at: picture})
    removeHeld((x) => x.id === gone.id)
  }
  const removeHeld = (gone: (x: Arriving) => boolean) => {
    const {draft, pictures: p = [], files: f = []} = holding.current, rest = <T extends Arriving>(now: T[]) => now.filter((x) => !gone(x))
    const left = {pictures: rest(p), files: rest(f)}, n = left.pictures.length + left.files.length
    if (n === p.length + f.length) return
    held.current -= p.length + f.length - n
    holding.current = {...holding.current, id: draft || n ? newId() : '', ...left}
    setPictures(rest)
    setFiles(rest)
  }
  const [refused, setRefused] = useState<string | null>(start?.line ?? null)
  // The box's words as a send takes them.
  const [words, updateWords] = useState(start?.draft?.trim() ?? '')
  // A waiting box took no file. Keep its reminder through edits and failed picks, apart from the draft saved for this bot.
  const [reminder, setReminder] = useState<string | null>(null)
  // Which message the box holds. Any change, by any path (typing, a paste, a picture or file added or taken out, another
  // send's words coming back), makes it another one with an id of its own, also when it is changed back; what is put
  // back whole in an empty box keeps its id (`coming`: the id, and the words and files it is for, which may be drawn later).
  const ids = idsOf(pictures, files) + (about ?? '')
  const empty = !words && !pictures.length && !files.length
  const coming = useRef<{id: string; words: string; ids: string} | null>(null)
  const comes = (id: string, words: string, pictures: Picture[], files: WaitingFile[]) => (coming.current = {id, words: bare(words), ids: idsOf(pictures, files) + (about ?? '')})
  const message = useRef<{id: string; words: string; ids: string} | null>(null)
  if (message.current?.words !== words || message.current.ids !== ids) {
    const own = !message.current ? start?.id : coming.current?.words === bare(words) && coming.current.ids === ids ? coming.current.id : undefined
    message.current = {id: empty ? '' : (own ?? newId()), words, ids}
    coming.current = null
  }
  const id = message.current.id
  // The message a send's line is about. The line is shown as it is only while the box holds just that; else `beside` of
  // it. Another line (a file refused) is about none.
  const [lineOf, setLineOf] = useState<string | null>(start?.line ? id : null)
  const saying = useRef<string | null>(null) // a send's line, also one not drawn yet
  const say = (line: string | null, of: string | null = null) => {
    saying.current = of && line
    setRefused(line)
    setLineOf(line ? of : null)
  }
  const read = (el: HTMLElement) => el.innerText.replace(/\n+$/, '').trim()
  // What the box holds now, for onDraft when it goes: a sent or emptied box tells null.
  const holding = useRef<ComposerStart>({})
  holding.current = {id, draft: words, pictures, files}
  const tell = useRef(onDraft)
  tell.current = onDraft
  // A file read, or a send, since it was drawn: what it holds then is in `holding`, and not told yet (onHolds).
  const untold = useRef(false)
  untold.current = false
  useEffect(
    () => () => {
      const {id = '', draft: d, pictures: p = [], files: f = [], line} = holding.current
      // It goes before a change is drawn: that is told as it would have been then.
      if (untold.current) tellHolds.current?.({id, text: d ?? '', pictures: p, files: f, line})
      tell.current?.(d || p.length || f.length ? {id, draft: d || undefined, pictures: p, files: f, line} : null)
    },
    [],
  )
  const own = refused && lineOf && beside && lineOf !== id ? beside(refused) : refused
  saying.current = lineOf && own
  // What is known of the words that stand there (`lost`), beside a send's line that does not say it.
  const [found, setFound] = useState<ReturnType<Lost>>(null)
  const withFound = (own: string | null, its = found) => (!mayHaveGone(own) && its ? asOne([own, its.line]) : own) || null
  // What it holds with these words, as `lost` is asked of it.
  const long = files.flatMap((f) => pastedWords.get(f) ?? [])
  const hadWith = (words: string) => hadOf([words, ...long].join('\n'), [...pictures, ...files])
  const said = withFound(own)
  const drawn = useSyncExternalStore(otherTabs, () => (sentToo ? sentToo(id, said) : said), () => said)
  const look = looks(drawn), beneath = (line?: string | null) => (line && (look || reminder) ? unasked(line) : line) || null
  // In the same drawing for its person: the page's own line is drawn again before the browser shows this one.
  useLayoutEffect(() => { onLook?.(look) }, [look])
  // A send's line goes with the words when the box goes, and is there again with them.
  const line = (!empty && (found?.kept ? said : saying.current)) || undefined
  holding.current.line = line
  // Each change of what it holds, all at once, never the start's own: a box that starts empty tells nothing.
  const toldOf = (id: string, line?: string) => `${id} ${line ?? ''}`
  const told = useRef(toldOf(id, line))
  const tellHolds = useRef(onHolds)
  tellHolds.current = onHolds
  useEffect(() => {
    const now = toldOf(id, line)
    if (now === told.current) return
    told.current = now
    tellHolds.current?.({id, text: words, pictures, files, line})
  }, [id, line])
  // A send's line is of its message: emptied of all its words and files, the box says it no more. But as long as what stands there
  // is a message that may have gone, or holds its words, a file or a picture of it, the box says to look first, however it
  // got there: typed too, as those very words may have gone (outbox.ts lost). That is asked again at each change.
  // `whole`: the draft a send's own such line was over, as it stood before any of it was rubbed out, and what was left of it last,
  // if more than a word: put back, it says so too. Not if other words were pasted over the whole of it, or a
  // message came back with such a line, before that: then those are the draft.
  const whole = useRef<Had[]>([])
  const went = useRef(new Set<string>()) // files that left with another tab's message (`part`): an Undo puts one back with that doubt
  const [asks, setAsks] = useState(0) // asked again with nothing changed: a line that said it is gone
  const stood = useRef<Had | null>(null)
  useLayoutEffect(() => {
    const was = stood.current, unsure = mayHaveGone(saying.current)
    const now = (stood.current = empty ? null : hadWith(words))
    const its = now && !unsure ? lost?.(now, whole.current) : null
    setFound(its ? {...its, kept: its.kept || !!long.length} : null)
    if (!now) return void (lineOf && say(null))
    if (unsure) whole.current = [was && whole.current[0] && rubbed(was.text, now.text) ? whole.current[0] : now, ...(/\s/.test(words) ? [now] : [])]
  }, [id, asks])
  // Why the last pick was not all taken (a file refused, four at most). It is said beside a send's
  // line, never in its place: after a send with no answer that line is the only word that it may have
  // gone (task-e1fc137f265fbe22).
  const [note, setNote] = useState<string | null>(null)
  // `waits`, once Enter was pressed and sent nothing for it. Of its own, beside the note: neither is written over the other.
  const [heldUp, setHeldUp] = useState<string | null>(null)
  const waitLine = disabled && heldUp === waits && (!empty || arriving.length) ? heldUp : null
  useLayoutEffect(() => { if (heldUp && !waitLine) setHeldUp(null) }, [heldUp, waitLine])
  // Dictation: the recognizer listening now, and why it could not listen (no recognizer, no microphone).
  const recognizer = useRef<Recognizer | null>(null)
  const sends = useRef(0) // how many messages this box has sent: a word heard for one of them comes into no later one
  const [listening, setListening] = useState(false)
  const [voiceLine, setVoiceLine] = useState<string | null>(null)
  // The refusals the note names, kept across picks still being read: a late refusal of an earlier
  // pick joins the later pick's, never writes over it, and a pick that starts while another is read
  // keeps what that one refused already. `reading`: how many picks are being read now.
  const refusals = useRef(new Map<Reason, Refused[]>())
  const reading = useRef(0)
  // The same count, drawn: a send pressed while a pick is still read waits (`sendAfterReads`, the Send
  // button busy) and goes once the last read lands, with what it added. Before, the words went alone
  // and the file landed after in the emptied box.
  const [reads, setReads] = useState(0)
  // A new one each time, so one that has to wait once more is answered too. `over`: the line that `stayed` till then, if one did: of the message before.
  // A removed or refused file can leave the press in lessOne or failed long after the send.
  type WaitingSend = {over: string | null; words: string; reading: boolean; from: WeakRef<Element> | null}
  const [sendAfterReads, drawEnter] = useState<WaitingSend | null>(null)
  const needsStream = !!(listening || reads || sendAfterReads || look || mayHaveGone(drawn))
  useLayoutEffect(() => needsStream ? needStream() : undefined, [needsStream])
  const stands = useRef(new WeakSet<Arriving>()) // being read as an Undo or a message that came back took the last room: each is kept all the same, as what comes back unsent is
  const enter = useRef<WaitingSend | null>(null) // a press or an edit can come before the last one is drawn
  const setSendAfterReads = (next: WaitingSend | null) => drawEnter((enter.current = next))
  // Even a space or a new line at the end is an edit. The file landing changes the draft id, but not these words.
  const changed = () => {
    if (!enter.current || enter.current.words === box.current?.innerText) return false
    return cancelForChange()
  }
  const cancelForChange = () => {
    setSendAfterReads(null)
    setQuiet({line: 'Your message changed, so it was not sent. Send it again.'})
    return true
  }
  const drawWords = (text: string) => {
    if (reminder && !text && !empty) setReminder(null) // erased or sent
    updateWords(text)
  }
  const setWords = (text: string, fromSend = false) => {
    if (!fromSend || enter.current?.reading) changed()
    drawWords(text)
  }
  // The browser can have changed the words before an input event tells us to keep them.
  const checkWords = () => {
    const el = box.current
    if (!el || !changed()) return false
    const text = read(el)
    setDraft(!!text)
    drawWords(text)
    return true
  }
  const stayed = useRef<string | null>(null) // the line of a file that did not go with the message sent just now: said till its person writes, adds or sends
  const unsay = () => {
    stayed.current = null
    refusals.current = new Map()
    setNote(null)
  }
  // New words by any way (typed, a quote, dictated, Up) take that line away, and no other that is said since. Why voice input could not
  // listen goes too, as with a picture or file added (add) and a message sent (submit): its person has gone on another way.
  const hand = useRef(0) // how many times that was: voice input asks whether something was written since it last did
  const wrote = () => {
    hand.current++
    setVoiceLine(null)
    const line = stayed.current
    if (!line) return
    stayed.current = null
    refusals.current = new Map()
    setNote((now) => (now === line ? null : now))
  }
  // The waiting item last taken out: 'Removed <name>' with an Undo for 5 s, until a send or another
  // remove (which takes its place). Undo, or Command+Z in Prompt with no typing since the remove, puts
  // it back where it was; a box filled meanwhile refuses it with the four-at-most line.
  const [removed, setRemoved] = useState<Removal | null>(null)
  const typedSince = useRef(false)
  useEffect(() => {
    if (!removed) return
    const t = setTimeout(() => setRemoved(null), 5000)
    return () => clearTimeout(t)
  }, [removed])
  // Its name is cut to the room there is (shortName.ts), again when the conversation or the window has another size.
  const goneName = useRef<HTMLSpanElement>(null)
  const goneWhole = useRef<HTMLSpanElement>(null) // the whole of a name that is cut, for a screen reader alone
  const goneSaid = useRef<Said | null>(null)
  const removedName = !removed ? '' : 'picture' in removed ? shownName(removed.picture.name) : removed.file.name
  useLayoutEffect(() => {
    const el = goneName.current, heard = goneWhole.current, row = el?.closest<HTMLElement>('.composer-undo'), its = wrap.current
    if (!removed || !el || !heard || !row || !its) return
    const name = removedName
    const {more} = (goneSaid.current = saidOf(goneSaid.current, removed, el, name))
    let last = ''
    const fit = () => {
      const rows = rowsFor(window.innerHeight), now = `${its.clientWidth} ${rows}`
      if (now !== last) putName(el, row, name, rows, heard, more) // not written again as it is: a screen reader would say it again
      last = now
    }
    fit()
    const watch = new ResizeObserver(fit) // the box's row, whose size the lines over it do not change
    watch.observe(its)
    window.addEventListener('resize', fit)
    return () => {
      watch.disconnect()
      window.removeEventListener('resize', fit)
    }
  }, [removed, removedName])
  const undoable = (r: Removal) => {
    typedSince.current = false
    lessOne.current = enter.current
    // The one a second copy was refused for may be this one: that line goes, and what else was refused stays.
    const was = noteOf(refusals.current), twice = refusals.current.delete('twice'), now = noteOf(refusals.current) || null
    if (twice) setNote((line) => (line === was ? now : line))
    setRemoved(r)
  }
  const undoRemove = () => {
    const r = removed
    if (!r) return
    setRemoved(null)
    if (document.activeElement?.closest('.composer-undo')) box.current?.focus()
    if ('pasted' in r) return void add([r.file], r.pasted, undefined, undefined, order.current.indexOf(r.id))
    if (held.current >= MAX_ATTACHMENTS) return wrote(), setNote(FOUR_AT_MOST)
    // A replacement may have landed since Remove, even before it is drawn. Undo leaves it in place.
    const item = 'picture' in r ? r.picture : r.file
    const {name, data} = item
    if (data && [...(holding.current.pictures ?? []), ...(holding.current.files ?? [])].some((x) => x.data === data)) {
      if (!reading.current) unsay()
      wrote()
      // A restored draft has no original File. Only its name is needed for the refusal.
      const of = pickedAs.current.get(item) ?? new File([], name)
      refusals.current.set('twice', [...(refusals.current.get('twice') ?? []), {name, of}])
      return setNote(noteOf(refusals.current))
    }
    if (enter.current?.reading) cancelForChange()
    held.current++
    if (held.current + stillRead.current.length > MAX_ATTACHMENTS) for (const x of stillRead.current) stands.current.add(x)
    if (went.current.has(item.id ?? '')) whole.current = [...whole.current, hadOf('', [item])]
    const put = <T extends {id?: string}>(now: T[], x: T) => {
      const at = placeIn(now, x.id, order.current, r.at) // one added before it may have been read since
      return [...now.slice(0, at), x, ...now.slice(at)]
    }
    if ('picture' in r) setPictures((now) => put(now, r.picture))
    else setFiles((now) => put(now, r.file))
  }
  // A send that comes back unsent puts its pictures and files back beside any added meanwhile, so the
  // box can hold more than four (task-724aa2a5a9b5e5cf). None is dropped: the line says a message takes
  // four at most, still saying what it said before, and Enter sends nothing until some are taken out.
  const tooMany = pictures.length + files.length + arriving.filter((x) => stands.current.has(x)).length > MAX_ATTACHMENTS
  // Leave the note whole for Undo. Filter by reason so even a file name containing the sentence stays intact.
  const pickNote = !long.length && note && refusals.current.has('pasted') && note === noteOf(refusals.current)
    ? noteOf(new Map([...refusals.current].filter(([reason]) => reason !== 'pasted')))
    : note
  // Four at most (once, if the note does not say it already), then the pick's note, why it can't send now, then the send's line.
  const others = [tooMany && !pickNote?.includes(FOUR_AT_MOST) ? FOUR_AT_MOST : null, voiceLine, beneath(pickNote), beneath(waitLine), reminder && drawn ? unasked(drawn) : drawn].filter(Boolean).join('. ') || null
  // Last, that the words would go with the page. It asks for them to be sent only if no other line says to look first.
  const details = unkept && words ? [others && (/[.!?…]$/.test(others) ? others : `${others}.`), CANT_KEEP, !look && !reminder && SEND_FIRST].filter(Boolean).join(' ') : others
  const shown = reminder ? [reminder, details].filter(Boolean).join(' ') : details
  // Each send's number is its time (outbox.ts). What comes back unsent goes after what came back from an earlier send and
  // before what came back from a later one, so two sends on their way at once read back in the order
  // they were sent, whichever answer comes first; what was typed or attached since stays after them.
  // Where Up and Down stand in the sent messages (sent-history.ts): the place shown, or null when the
  // box shows none of them.
  const place = useRef<number | null>(null)
  const recalledWords = useRef('')
  useEffect(() => {
    place.current = null
  }, [historyKey])
  const unsentFrom = useRef(new WeakMap<object, number>())
  const back = <T extends object>(now: T[], sent: T[], n: number): T[] => {
    sent.forEach((x) => unsentFrom.current.set(x, n))
    let at = 0
    now.forEach((x, i) => {
      const m = unsentFrom.current.get(x)
      if (m !== undefined && m < n) at = i + 1
    })
    return [...now.slice(0, at), ...sent, ...now.slice(at)]
  }
  const ready = draft || pictures.length > 0 || files.length > 0 || arriving.length > 0
  // A scene's words, as the oracle's editor holds them: a paragraph in the box. Once: StrictMode runs
  // this again after a start that says send has emptied the box, which put the sent words back.
  const filled = useRef(false)
  useLayoutEffect(() => {
    const el = box.current
    if (!el || !start?.draft || filled.current) return
    filled.current = true
    fillPrompt(el, start.draft, !!start.focus && !finding())
  }, [])
  // What was put in it before the page was live counts as typed now: kept, and after the words this browser had (`restored`). Nothing goes
  // by itself: an Enter pressed that early made a line, as the browser does. Of a paste its plain words stay, as below (onPaste), and a
  // picture waits with the message.
  const [was] = useState(() => (wordsOnly ? null : serversBox(historyKey)))
  // The box was being written in as this tab's page went (typing-on.ts): it is written on in, in the same word.
  const [writing] = useState(() => (wordsOnly || start ? null : leftIn(historyKey)))
  const awaits = useRef(!!writing?.just) // its kept draft is not in it yet: what is typed is the end of that, and is not sent alone
  const carried = useRef(false)
  const unfinished = useRef(false)
  useLayoutEffect(() => {
    const el = box.current
    if (!el || carried.current) return
    carried.current = true
    takeBox(el)
    const from = was === el ? null : serversBox(historyKey, was)
    const waiting = from && from.barkbotWait
    const early = wordsOnly ? '' : earlyOf(historyKey)
    if (early && (!was || waiting)) el.append(paragraph(early))
    else if (start?.draft && !waiting) return
    // Move the actual children, including the space after the last word. When the box already
    // has a draft the new words go in one paragraph of their own, with the caret inside it.
    let into: HTMLElement = el
    const moved = from && takeBox(from) && !!from.firstChild
    if (moved) {
      if (el.firstChild) el.append(into = document.createElement('div'))
      into.append(...from.childNodes)
    }
    if (waiting) {
      unfinished.current = waiting.composing
      if (waiting.focused) resumeBox(el, moved ? waiting.caret : null, into)
      if (waiting.missingFile) setReminder(fileReminder(waiting.enter))
      else if (waiting.enter) sayStays()
      if (moved || waiting.missingFile) startSent.current = true // never send on handover, even beside a Create draft
    }
    if (!el.firstChild) return
    const text = read(el), styled = !waiting && [...el.querySelectorAll('*')].some((x) => x.attributes.length || !/^(DIV|BR)$/.test(x.tagName))
    const focused = !waiting && (document.activeElement === el || (moved && document.activeElement === document.body && !finding()))
    const pasted = [...el.querySelectorAll('img')].map((x) => x.src).filter((src) => !text || /^(data|blob):/.test(src))
    if (!text) awaits.current || (waiting && el.textContent) || el.replaceChildren() // a space may be the one after the draft's last word
    else if (styled) el.replaceChildren(paragraph(text))
    if (focused && (moved || styled)) toEnd(el), inLastLine(el)
    setDraft(!!text)
    setWords(text)
    if (pasted.length) void Promise.all(pasted.map(async (src) => (await fetch(src)).blob())).then((all) => add(all.map((b) => new File([b], 'image.png', {type: b.type}))), () => setNote(PICTURE_UNREAD))
  }, [])
  // Browser storage answers after the box mounts. Keep the editor and any controls already in use.
  useLayoutEffect(() => {
    if (!restored) return
    awaits.current = false
    onRestored?.()
    const parts = restored.pieces ?? []
    for (const x of [...(restored.pictures ?? []), ...(restored.files ?? [])]) {
      const at = parts.find((p) => p.items.includes(x.id ?? x.name))?.at
      if (at) unsentFrom.current.set(x, at)
    }
    const nextPictures = restored.pictures?.length ? [...restored.pictures, ...pictures] : pictures
    const nextFiles = restored.files?.length ? [...restored.files, ...files] : files
    setPictures(nextPictures)
    setFiles(nextFiles)

    const el = box.current
    if (el && !el.innerText.trim() && !held.current && (restored.draft?.trim() || nextPictures.length || nextFiles.length)) {
      // An untouched restore is already in storage.
      const as = comes(restored.id ?? newId(), restored.draft ?? '', nextPictures, nextFiles).id
      told.current = toldOf(as, restored.line)
      if (restored.line) say(restored.line, as)
    } else if (restored.line && (!el || !restored.draft)) sayBeside(restored.line)
    if (!el || !restored.draft) return
    // What stands there now is one draft, with a line of its own: it is said as it is till that is changed.
    const saySo = (text: string) => {
      const still = saying.current, both = restored.line && asOne([restored.line, still]), line = both && withTabs(beside?.(both) ?? both, [restored.line])
      if (line) say(line, comes(newId(), text, nextPictures, nextFiles).id)
    }
    // Each message in it keeps its time, so one that comes back later stands where it was sent, before what was typed since.
    const made = (some: Piece[]) => some.filter((p) => p.text).map((p) => {
      const words = paragraph(p.text)
      if (p.at) unsentFrom.current.set(words, p.at)
      return words
    })
    // Just the draft that was being written, as one: with the space or empty line its person had come to, and what is typed since goes on in it.
    const on = writing && parts.length < 2 && justOf(restored.draft) === writing.just ? writing : null
    const all = parts.length > 1 || parts[0]?.at ? made(parts) : [paragraph(restored.draft)]
    if (on && el.firstChild) {
      // Put in before the first letter, which stays where it is, and the caret with it.
      const line = el.firstChild.nodeName === 'DIV' ? (el.firstChild as HTMLElement) : el, letters = !!read(el)
      line.prepend(...paragraph(restored.draft + on.tail.replaceAll('\u00a0', ' ')).childNodes)
      if (!letters && document.activeElement === el) toEnd(el), inLastLine(el)
      if (letters || held.current) saySo(read(el)) // with nothing typed it is still the same message, with its own id: sent again it goes once
      setDraft(true)
      return setWords(read(el))
    }
    if (on?.tail) {
      all[0].append(...paragraph(on.tail).childNodes, ...(on.tail.endsWith('\n') ? [document.createElement('br')] : [])) // an empty last line shows only with one more
      all[0].normalize()
    }
    if (el.innerText.trim()) {
      // In the order they were written; what is typed since it was asked for is the last.
      const later = bare(read(el)) === bare(start?.draft ?? '') ? parts.filter((p) => p.after) : []
      el.prepend(...(later.length ? made(parts.filter((p) => !p.after)) : all))
      el.append(...made(later))
      saySo(read(el))
      return setWords(read(el))
    }
    el.replaceChildren(...all)
    if (held.current) saySo(read(el))
    if (document.activeElement === el || idle()) toEnd(el)
    if (on?.tail && document.activeElement === el) inLastLine(el)
    const text = all.length > 1 ? read(el) : restored.draft.trim()
    cameBack.current = text
    setDraft(!!text)
    setWords(text)
  }, [restored])
  // Looked for, and there was none.
  useLayoutEffect(() => { if (looked) awaits.current = false }, [looked])
  // A restored paragraph split by an edit inside it (a typed or pasted line break, a pasted paragraph)
  // gives the paragraphs that edit makes its send's number, so the words that came back from one send
  // stay together and a later send's come after them, not between them. A paragraph pasted into no
  // numbered paragraph carries no number, whatever marks its HTML has.
  useEffect(() => {
    const el = box.current
    if (!el) return
    let split: {was: Set<Element>; n: number} | null = null
    const before = () => {
      split = null
      const sel = window.getSelection(), at = sel?.anchorNode
      // A caret put beside the paragraphs, not in one (as after words came back), is in the one before it.
      const p = at === el ? [...el.children].filter((c) => [...el.childNodes].indexOf(c) < sel!.anchorOffset).at(-1) ?? el.children[0] : at ? [...el.children].find((c) => c.contains(at)) : undefined
      const n = p ? unsentFrom.current.get(p) : undefined
      if (n !== undefined) split = {was: new Set(el.children), n}
    }
    const after = () => {
      if (split) for (const c of el.children) if (!split.was.has(c) && !unsentFrom.current.has(c)) unsentFrom.current.set(c, split.n)
      split = null
    }
    el.addEventListener('beforeinput', before)
    el.addEventListener('input', after)
    return () => {
      el.removeEventListener('beforeinput', before)
      el.removeEventListener('input', after)
    }
  }, [])
  // `disabled` for the last message alone, which waits to go: the box takes words then, and no file.
  const onlyWaits = !!disabled && !!waits && !aside && !wordsOnly
  useLayoutEffect(() => { if (!onlyWaits && voiceLine === VOICE_LATER) setVoiceLine(null) }, [onlyWaits, voiceLine])
  useLayoutEffect(() => {
    if (!onlyWaits) return
    const later = () => setNote(ADD_LATER)
    window.addEventListener(ATTACH_EVENT, later)
    return () => window.removeEventListener(ATTACH_EVENT, later)
  }, [onlyWaits])
  // Done can finish between a render and the passive effects. Retire the listener as the box closes.
  useLayoutEffect(() => {
    if (disabled || wordsOnly) return
    const open = () => chooser.current?.click()
    const given = (e: Event) => {
      const copy = e as AttachFilesEvent, files = copy.detail
      if (copy.botId && historyKey && copy.botId !== historyKey) return
      if (copy.taken || e.defaultPrevented || !Array.isArray(files) || !files.length || !files.every((f) => f instanceof File)) return
      // Mark up's copy into a box already holding four would be refused and lost: the sender keeps it.
      if (e.cancelable && held.current + stillRead.current.length + files.length > MAX_ATTACHMENTS) return e.preventDefault()
      dropped.current(files, copy)
    }
    window.addEventListener(ATTACH_EVENT, open)
    window.addEventListener(ATTACH_FILES_EVENT, given)
    return () => {
      window.removeEventListener(ATTACH_EVENT, open)
      window.removeEventListener(ATTACH_FILES_EVENT, given)
    }
  }, [disabled, wordsOnly, historyKey])
  // A file dropped anywhere on the conversation (main.convo: transcript, header) waits here as one
  // dropped on the box does, with the same refusals. Elsewhere (rail, details panel, picture viewer)
  // it is ignored: the browser would otherwise open it in the tab and leave the page, losing the
  // draft and the open conversation. The box's own drop (React, at the document) runs first and
  // marks the event taken, so a drop on the box is added once.
  const wrap = useRef<HTMLDivElement>(null)
  // What the lines over the box hide in the conversation is not pressed through them.
  useEffect(() => {
    const its = wordsOnly ? null : wrap.current, convo = its?.closest<HTMLElement>('main.convo')
    return its && convo ? pressGuard(convo, its) : undefined
  }, [wordsOnly])
  const picks = useRef(new Set<Picking>())
  useEffect(() => () => {
    // One taken out by its person is not read again.
    const left = [...picks.current].map(({files, tiles, pasted, at}) => {
      const keep = (_: unknown, i: number) => i >= at && (!tiles[i] || stillRead.current.includes(tiles[i]))
      return {pasted, files: files.filter(keep), tiles: tiles.filter(keep)}
    }).filter(({files}) => files.length)
    if (!left.length || !historyKey || wordsOnly) return
    // Keep each place among those already read into the draft, even when a later pick finished first.
    const was = unread.get(historyKey), {pictures = [], files = []} = holding.current
    const here = [...pictures, ...files, ...stillRead.current].map((x) => x.id)
    // A later pick can already be in the draft. Its card may be a new object when this bot opens again.
    const picked = new Map(was?.picked)
    for (const card of [...pictures, ...files]) {
      const file = pickedAs.current.get(card)
      if (card.id && file) picked.set(card.id, file)
    }
    unread.set(historyKey, {picks: [...(was?.picks ?? []), ...left], order: [...(was?.order ?? []), ...order.current.filter((id) => here.includes(id))], picked})
  }, [])
  useEffect(() => {
    // Not before the draft it stood beside is here (`looked`), nor while the box takes none.
    if (!looked || disabled || wordsOnly || !onSend) return
    const its = unread.get(historyKey)
    if (!its) return
    unread.delete(historyKey)
    order.current = [...its.order, ...order.current]
    for (const card of [...pictures, ...files, ...(restored?.pictures ?? []), ...(restored?.files ?? [])]) {
      const file = card.id && its.picked.get(card.id)
      if (file) pickedAs.current.set(card, file)
    }
    for (const {files, pasted, tiles} of its.picks) void add(files, pasted, undefined, tiles)
    // Undo can restart the first file in a later pick. Order only the cards, keeping each pick's tiles beside its files.
    const rank = (tile: Arriving) => order.current.indexOf(tile.id ?? '')
    if (stillRead.current.length > 1) setArriving([...stillRead.current].sort((a, b) => rank(a) - rank(b)))
  }, [looked, disabled])
  // Closing or reloading while a picture or file is being read asks first, as while a message is on its way (useConversation.ts): it is in
  // no draft yet, and is gone with the page. So is one that waits for another bot's box (`unread`). Read, refused or taken out, nothing asks.
  useEffect(() => {
    if (wordsOnly) return
    const stay = (e: BeforeUnloadEvent) => {
      if (!stillRead.current.length && !unread.size) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', stay)
    return () => window.removeEventListener('beforeunload', stay)
  }, [wordsOnly])
  const dropped = useRef<(files: File[], copy?: AttachFilesEvent) => void>(() => {})
  dropped.current = (files, copy) => void add(files, false, copy)
  useEffect(() => {
    const ignore = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault() }
    const drop = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return
      const taken = e.defaultPrevented
      e.preventDefault()
      const convo = wrap.current?.closest('main.convo')
      if (taken || !convo || !(e.target instanceof Node) || !convo.contains(e.target)) return
      const files = [...e.dataTransfer.files]
      if (files.length) dropped.current(files)
    }
    window.addEventListener('dragover', ignore)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', ignore)
      window.removeEventListener('drop', drop)
    }
  }, [])
  // Pictures, text files and PDFs: what Barkpark stores for a conversation. Anything else is
  // refused here, with the reason, instead of failing after the send.
  // `pasted`: a long paste of words made a file; once it waits, the line says so.
  const add = async (picked: File[], pasted = false, copy?: AttachFilesEvent, saved?: Picking['tiles'], at?: number) => {
    // A box that cannot send files (the picture viewer's) takes none from a drop or paste either, as
    // it takes no Attach files: a chip there could never be sent. The event is still stopped, so the
    // line says why nothing was added (cleared by the next keystroke).
    if (wordsOnly && !disabled && picked.length) return setNote(WORDS_ONLY)
    if (disabled && waits && !wordsOnly && !copy && picked.length) return setNote(ADD_LATER)
    if (disabled || wordsOnly || !onSend) return
    // A send's line stays, and turns (the box changes); a refusal from an earlier pick goes, once
    // no pick is still being read.
    if (!reading.current) unsay()
    setVoiceLine(null)
    setReads(++reading.current)
    let room = MAX_ATTACHMENTS - held.current - stillRead.current.length
    const tiles = picked.map((f, i) => {
      const its = room > 0 ? saved?.[i] ?? placeOf(f) : null
      if (its) room--
      return its
    })
    // A new pick with room changes a message waiting on a read, even when a long paste leaves the words alone.
    if (enter.current?.reading && tiles.some(Boolean)) cancelForChange()
    shows(tiles, at)
    const pick: Picking = {files: picked, tiles, pasted, at: 0}
    picks.current.add(pick)
    if (copy) copy.taken = true
    try {
      // A read resumed from the previous visit predates the waiting box's refusal.
      await take(pick, !!saved)
    } finally {
      picks.current.delete(pick)
      if (tiles.some(Boolean)) setArriving(stillRead.current.filter((x) => !tiles.includes(x)))
      setReads(--reading.current)
      const its = enter.current
      if (!reading.current && its && (over.current === its || (lessOne.current === its && failed.current === its))) setSendAfterReads(null)
    }
  }
  const shows = (tiles: (Arriving | null)[], at?: number) => {
    const some = tiles.filter((x) => x !== null)
    // A restarted read has a fresh tile and id, in the old slot even among other pending reads.
    if (at !== undefined && at >= 0 && some[0]?.id) {
      order.current[at] = some[0].id
      const now = stillRead.current, i = placeIn(now, some[0].id, order.current)
      return setArriving([...now.slice(0, i), ...some, ...now.slice(i)])
    }
    order.current.push(...some.flatMap((x) => x.id && !order.current.includes(x.id) ? x.id : []))
    if (some.length) setArriving([...stillRead.current, ...some])
  }
  const take = async (pick: Picking, resumed: boolean) => {
    const {files: picked, tiles, pasted} = pick
    // Each file is added when it is read, to what the box holds then, never to a copy taken before
    // (that would put back a picture that went meanwhile: task-9b801b838c6f4078). The four-at-most
    // limit is counted then too, as a message may have come back to the box meanwhile.
    const full = () => held.current >= MAX_ATTACHMENTS && !(tile && stands.current.has(tile))
    // What was refused already as these were picked, and the one of them that is taken now, as it was picked.
    const known = new Set([...refusals.current.values()].flat())
    let of: File
    // `tried`: it was read, and refused all the same.
    const refuse = (r: Reason, name: string, tried = false) => {
      // The very same file refused before for another reason: this one takes the place of that. But "four at most" is said before a file
      // is read: what was found in reading it, or its name, is then as true as it was. And it stays itself while the box is full.
      const still = (was: Reason) => was === r || was === 'smaller' || was === 'pasted' || (was === 'four' ? held.current >= MAX_ATTACHMENTS : r === 'four' && !tried && (was === 'unread' || was === 'name' || was === 'picture' || was === 'big'))
      if (r !== 'smaller' && r !== 'pasted') refusals.current = new Map([...refusals.current].map(([was, n]) => [was, still(was) ? n : n.filter((x) => !sameFile(x.of, of))] as const).filter(([, n]) => n.length))
      if (tile && r !== 'smaller' && r !== 'pasted') failed.current = enter.current
      // The same file picked again while the first pick is still read is named once (task-efe912c50389b7a0): noteOf.
      refusals.current.set(r, [...(refusals.current.get(r) ?? []), {name, of}])
      undrawn.current = true // the line is not there to be read yet
      setNote(noteOf(refusals.current))
    }
    // It was refused, picked again, and is in the box now: the line is not of it any more. Another file of its name keeps its line:
    // one refused since this pick, and all of them if it can't be told which of them this is.
    const landed = () => {
      if (!resumed) setReminder(null)
      const all = [...refusals.current].flatMap(([r, n]) => (r === 'pasted' || r === 'smaller' ? [] : n)).filter((x) => known.has(x) && x.of.name === of.name)
      const its = all.every((x) => sameFile(x.of, all[0].of)) ? all : all.filter((x) => sameFile(x.of, of))
      if (!its.length) return
      const was = noteOf(refusals.current)
      refusals.current = new Map([...refusals.current].map(([r, n]) => [r, n.filter((x) => !its.includes(x))] as const).filter(([, n]) => n.length))
      const now = noteOf(refusals.current) || null
      setNote((line) => (line === was ? now : line))
    }
    // Each place in the box goes in the same drawing as its picture or file comes, or as why it did not. Taken out meanwhile by its
    // person, it is neither added nor spoken of.
    let tile: Arriving | null = null
    const done = () => { if (tile) setArriving(stillRead.current.filter((x) => x !== tile)) }
    // Nor is anything, once the box has gone: its bot's next one reads it (`unread`).
    const out = () => !alive.current || (!!tile && !stillRead.current.includes(tile))
    for (let [i, f] of picked.entries()) {
      pick.at = i
      done()
      // One there was no room to show as it was picked, and there is now, is shown from here on.
      const hadPlace = !!tiles[i]
      if (!hadPlace && held.current + stillRead.current.length < MAX_ATTACHMENTS) shows([(tiles[i] = placeOf(f))])
      tile = tiles[i]
      if (out()) continue
      if (!hadPlace && tile && enter.current) cancelForChange()
      of = f
      // Four stand there, read or not: a fifth is refused before it is read, so it takes no one's place and holds no Enter unseen.
      if (!tile && (pictureRead(f) || fileRead(f))) {
        refuse('four', f.name)
        continue
      }
      // Nothing here is waited for longer than its place is there: `null` then.
      const its = tile, taken = its && new Promise<null>((ok) => letGo.current.set(its, () => ok(null)))
      const unlessOut = <T,>(work: Promise<T>) => (taken ? Promise.race([work, taken]) : work)
      // An SVG waits as a PNG drawing of it (chat/svg-picture.ts); one that cannot be drawn is refused below.
      const drawn = f.type === 'image/svg+xml' ? await unlessOut(svgPicture(f)) : null
      if (drawn) f = drawn
      const picture = PICTURE_TYPES.includes(f.type)
      // A PNG, JPEG or WebP over 3 MB is redrawn smaller to fit; a GIF, or one that cannot be drawn, is still refused.
      const smaller = picture && f.size > MAX_BYTES ? await unlessOut(shrink(f, MAX_BYTES)) : null
      if (smaller) f = smaller
      if (out()) continue
      if (!picture && f.type.startsWith('image/')) refuse('picture', f.name)
      else if (!picture && !FILE_TYPES.test(f.type) && !isTextName(f.name)) refuse('kind', f.name)
      else if (f.size > MAX_BYTES) refuse('big', f.name)
      else if (!f.size) refuse('empty', f.name)
      else if (full()) refuse('four', f.name)
      else if (!picture && !sendableName(f.name)) refuse('name', f.name)
      else {
        // A read that fails (the file went, or cannot be opened) is said by name, with the pick's other
        // refusals; the rest of the pick is still added (task-f50dffe109dfda73).
        let data = '', long = ''
        try {
          data = (await unlessOut(base64(f))) ?? ''
          if (pasted) long = (await unlessOut(f.text())) ?? ''
          if (picture && !out() && (await unlessOut(draws(`data:${f.type};base64,${data}`))) === false) throw new Error('not a picture that can be drawn')
        } catch {
          if (!out()) refuse('unread', f.name)
          continue
        }
        if (out()) continue
        if (full()) {
          refuse('four', f.name, true)
          continue
        }
        // The same bytes, whatever the name: Barkpark has one id for both, and takes no message that names an id twice.
        const alike = [...(holding.current.pictures ?? []), ...(holding.current.files ?? [])].filter((x) => x.data === data)
        const at = order.current.indexOf(tile?.id ?? '')
        if (alike.some((x) => at < 0 || order.current.indexOf(x.id ?? '') <= at || !pickedAs.current.has(x))) {
          refuse('twice', f.name, true)
          continue
        }
        for (const copy of alike) {
          removeHeld((x) => x === copy)
          of = pickedAs.current.get(copy)!
          refuse('twice', copy.name, true)
          of = picked[i]
        }
        over.current = null
        held.current++ // counted now: another read landing before the box is drawn again sees it
        // The line may ask for it, as one that was not kept: it is here now.
        const asks = addedAgain(saying.current, f.name)
        if (asks !== (saying.current || undefined)) say(asks ?? null, 'beside')
        // What the box tells of when it goes before it is drawn again: another message than it was, with this in it.
        const {pictures: p = [], files: fs = [], line: its} = holding.current, still = addedAgain(its, f.name)
        const put = <T extends {id?: string}>(now: T[], x: T) => {
          const at = placeIn(now, x.id, order.current)
          return [...now.slice(0, at), x, ...now.slice(at)]
        }
        const holds = (more: ComposerStart) => ((untold.current = true), holding.current = {...holding.current, id: newId(), line: still && (beside?.(still) ?? still), ...more})
        if (picture) {
          const one: Picture = {id: tile?.id ?? newId(), name: f.name, data, src: `data:${f.type};base64,${data}`}
          pickedAs.current.set(one, of)
          holds({pictures: put(p, one)})
          setPictures((now) => put(now, one))
        } else {
          const file: WaitingFile = {id: tile?.id ?? newId(), name: f.name, size: fileSize(f.size), data}
          pickedAs.current.set(file, of)
          if (long) pastedWords.set(file, bare(long))
          holds({files: put(fs, file)})
          setFiles((now) => put(now, file))
        }
        landed()
        if (smaller) refuse('smaller', f.name)
        if (pasted) refuse('pasted', f.name)
      }
    }
    pick.at = picked.length
    done()
  }
  const voiceHold = useRef<{started: Recognizer; since: number} | null>(null)
  // A second press or leaving Prompt stops listening and keeps what was heard (late final words still
  // land); Enter or a send aborts it, so nothing heard after lands in the emptied box.
  const stopVoice = (how: 'stop' | 'abort' = 'stop') => {
    const r = recognizer.current
    if (!r) return
    voiceHold.current = null
    recognizer.current = null
    setListening(false)
    r[how]()
  }
  useEffect(() => () => recognizer.current?.abort(), [])
  // A reply that comes while it listens is read aloud after, never into the microphone (chat/speak.ts).
  useEffect(() => (listening ? listens() : undefined), [listening])
  // ⌘D does what a press on Start voice input does; held past half a second it listens until let go
  // (push to talk). Repeats, an input method's keys, an open dialog, menu or list, and a box that
  // cannot send do nothing; an inert box starts nothing. A Mac sends no D keyup while ⌘ is down, so letting go of ⌘ ends it too.
  const voiceKeys = useRef<{startVoice: () => void; stopVoice: () => void; can: boolean}>({startVoice: () => {}, stopVoice: () => {}, can: false})
  voiceKeys.current = {startVoice: () => startVoice(), stopVoice: () => stopVoice(), can: !!onSend && !disabled}
  useEffect(() => {
    const isD = (e: KeyboardEvent) => e.code === 'KeyD' || e.key.toLowerCase() === 'd'
    const down = (e: KeyboardEvent) => {
      if (!e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.isComposing || e.defaultPrevented || !isD(e)) return
      const v = voiceKeys.current
      if (!v.can || document.querySelector('[role=dialog]:not(.preview), [role=menu], [role=listbox]')) return
      e.preventDefault() // the browser's bookmark shortcut never runs
      if (e.repeat) return
      if (recognizer.current) return v.stopVoice()
      // Under the bot's own page, or a phone's open panel, the box and its button are out of sight and take no focus: listening
      // there would not be seen, nor end as the focus goes. One that listens already is stopped, above.
      if (box.current?.closest('[inert]')) return
      v.startVoice()
      if (recognizer.current) voiceHold.current = {started: recognizer.current, since: performance.now()}
    }
    const up = (e: KeyboardEvent) => {
      const hold = voiceHold.current
      if (!hold || !(isD(e) || e.key === 'Meta')) return
      voiceHold.current = null
      if (hold.started === recognizer.current && performance.now() - hold.since > 500) voiceKeys.current.stopVoice()
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])
  useTypeToBox(box, !!onSend && !disabled && !wordsOnly)
  // A Quote press on a reply's words (QuoteSelection.tsx): they go after what is typed as a paragraph
  // of '> ' lines, then an empty paragraph with the caret in it, and the focus comes here to answer.
  // Only the box that sends takes them (never the picture viewer's), also while the last message waits to go, as it takes letters then.
  const quoting = !!onSend && (!disabled || onlyWaits) && !wordsOnly
  useEffect(() => {
    if (!quoting) return
    const take = (e: Event) => {
      const el = box.current
      const lines = quoted(String((e as CustomEvent).detail ?? ''))
      if (!el || !lines.length) return
      const quote = document.createElement('p')
      lines.forEach((l, i) => quote.append(...(i ? [document.createElement('br')] : []), l))
      const answer = document.createElement('p')
      answer.append(document.createElement('br'))
      if (el.innerText.trim()) el.append(quote, answer)
      else el.replaceChildren(quote, answer)
      wrote()
      setDraft(true)
      setWords(read(el))
      el.focus()
      window.getSelection()?.collapse(answer, 0)
      el.scrollTop = el.scrollHeight
    }
    window.addEventListener(QUOTE_EVENT, take)
    return () => window.removeEventListener(QUOTE_EVENT, take)
  }, [quoting])
  const startVoice = () => {
    if (onlyWaits) return setVoiceLine(VOICE_LATER)
    const el = box.current
    if (!el || !onSend || disabled) return
    const Rec = recognizerClass()
    if (!Rec) return setVoiceLine(NO_VOICE)
    setVoiceLine(null)
    // A reply being read aloud stops first, so the microphone never types the bot's own words.
    hush()
    // What its person writes or takes out while it listens is theirs. Words heard before that are not written again, and the next
    // ones go after it all, in a stretch of their own (`now`). Only what was still being heard just then goes on where it stands
    // (`still`), till that result (`at`) is final, if they left it as it was.
    const stretch = (from: number, had: string[] = []): Stretch => ({from, had, spoken: document.createTextNode(''), put: '', gap: '', after: [], placed: false})
    let now = stretch(0), still: {words: Stretch; at: number} | null = null
    let heard: string[] = [], sure = 0 // the results as they came last, and how many of them are final
    let hands = hand.current
    const begun = sends.current
    const theirs = () => {
      const s = still?.words ?? now, hearing = sure < heard.length
      if (hearing && s.placed && el.contains(s.spoken) && !s.after.length && s.spoken.data.replaceAll('\u00a0', ' ').startsWith(s.put)) {
        if (s.spoken.data.length > s.put.length) s.spoken.splitText(s.put.length) // what was written on after them
        if (!still) still = {words: s, at: sure}, now = stretch(sure + 1)
      } else {
        still = null
        now = stretch(sure, wordsOf(heard.slice(sure).join('')))
      }
    }
    const write = (s: Stretch, words: string) => {
      if (s.had.length) {
        const all = wordsOf(words), other = all.findIndex((w, i) => w.toLowerCase() !== s.had[i]?.toLowerCase())
        words = other < 0 ? '' : all.slice(other).join(' ')
      }
      if (!s.placed) {
        // Heard words go after what is typed: at the end of the last paragraph, or in a new one in an
        // empty box (put in at the first word, so the placeholder stays until then).
        if (!words) return
        s.placed = true
        const end = el.lastChild, into = el.innerText.trim() ? (end instanceof HTMLElement && /^(P|DIV)$/.test(end.tagName) ? end : el) : null
        if (into) {
          // The break that ends an empty last line only holds that line open: the words take its place. A BR, or Shift+Enter's "\n".
          const hold = into.lastChild
          if (hold?.nodeName === 'BR' || hold?.nodeValue === '\n') hold.remove()
          else if (hold?.nodeValue?.endsWith('\n')) (hold as Text).deleteData(hold.nodeValue.length - 1, 1)
          s.gap = into.lastChild?.nodeName === 'BR' || (into !== el && !into.lastChild) || /\s$/.test(into.textContent ?? '') ? '' : ' '
          into.appendChild(s.spoken)
        } else {
          const fresh = document.createElement('p')
          fresh.appendChild(s.spoken)
          el.replaceChildren(fresh)
        }
      }
      // Spoken marks in English (dictation-words.ts); each line break is one more paragraph after it.
      const [first, ...more] = dictated(words, r.lang, s.gap), {spoken, after} = s
      s.put = first
      if (spoken.data !== s.put) {
        // Only in a box being written in: a caret set here takes the focus back from the button its person has gone on to.
        const sel = document.activeElement === el ? window.getSelection() : null, at = sel?.isCollapsed && sel.focusNode === spoken ? sel.focusOffset : null
        spoken.data = s.put
        if (at !== null) sel?.collapse(spoken, Math.min(at, s.put.length)) // a caret among them stays where it was
      }
      more.forEach((line, i) => {
        let p = after[i]
        if (!p) {
          p = after[i] = document.createElement('p')
          const before = after[i - 1] ?? (spoken.parentNode === el ? null : (spoken.parentNode as HTMLElement | null))
          if (before) before.after(p)
          else el.append(p)
        }
        if (line) p.textContent = line
        else p.replaceChildren(document.createElement('br'))
      })
      after.splice(more.length).forEach((p) => p.remove())
    }
    const r = new Rec()
    r.continuous = true
    r.interimResults = true
    // The open bot's Voice chat language (its BCP-47 tag); none (Auto-detect) keeps the browser's.
    r.lang = lang || navigator.language
    r.onresult = (e) => {
      if (sends.current !== begun) return // its message has gone, also when nothing had been heard till then
      const gone = [still?.words, now].some((s) => s?.placed && !el.contains(s.spoken))
      // Stopped, and the words were taken out since: what is still heard late does not come into the empty box.
      if (recognizer.current !== r && (gone || (heard.some((w) => w.trim()) && !el.innerText.trim()))) return
      if (gone || hand.current !== hands) theirs()
      heard = Array.from(e.results, (x) => x[0]?.transcript ?? '')
      const open = Array.from(e.results).findIndex((x) => !x.isFinal)
      sure = open < 0 ? heard.length : open
      // The box keeps white space: what the recognizer puts between words is one space, as it was read before.
      const text = (from: number, to?: number) => heard.slice(from, to).join('').replace(/[ \t\r\n]+/g, ' ').trim(), last = caretLast(el)
      if (still) {
        const over = sure > still.at
        write(still.words, text(still.words.from, over ? still.at + 1 : undefined))
        if (over) still = null
      }
      if (!still) write(now, text(now.from))
      if (text(0)) {
        wrote()
        // The caret stood before the words, and what was typed next came in front of them. At the end it stays at the end, in sight.
        if (last) inLastLine(el), caretInSight(el)
      }
      hands = hand.current
      setDraft(!!el.innerText.trim())
      setWords(read(el))
    }
    let explained = false // why it ends has been said, or is a stop we asked for
    r.onerror = (e) => {
      // Each reason the browser gives says why listening ended; 'aborted' is a stop we asked for.
      explained = true
      if (e.error === 'not-allowed') setVoiceLine(VOICE_REFUSED)
      else if (e.error === 'service-not-allowed') setVoiceLine(VOICE_BARRED)
      else if (e.error === 'audio-capture') setVoiceLine(VOICE_NO_MIC)
      else if (e.error === 'network') setVoiceLine(VOICE_OFFLINE)
      else if (e.error === 'no-speech') setVoiceLine(heard.some((w) => w.trim()) ? VOICE_ENDED : VOICE_SILENT)
      else if (e.error === 'language-not-supported') setVoiceLine(`Voice input cannot listen in ${languageName(r.lang)} in this browser`)
      else explained = e.error === 'aborted'
    }
    r.onend = () => {
      if (recognizer.current !== r) return
      voiceHold.current = null
      recognizer.current = null
      setListening(false)
      // The browser ended it by itself (a long silence, a limit of its own): its person may be talking still.
      if (!explained) setVoiceLine(VOICE_ENDED)
    }
    try {
      r.start()
    } catch {
      return setVoiceLine(NO_VOICE)
    }
    recognizer.current = r
    setListening(true)
    // Listening follows Prompt: the caret goes to its end, so leaving Prompt stops it.
    el.focus()
    const sel = window.getSelection()
    sel?.selectAllChildren(el)
    sel?.collapseToEnd()
  }
  // A line about words now beside others: what the box says of those stays, and what may have gone is said for as long as they are there.
  // `before`: what the line said as these words were sent.
  const sayBeside = (why: string, before?: string | null) => {
    say(asOne([saying.current, why, mayHaveGone(before) && before]) ?? null, 'beside')
  }
  const cameBack = useRef<string | null>('') // what stood there as the last of them came back; null: with words of their own
  const putBack = ({id: was, text, pictures: pics, files: fs}: Held, n: number, why: string, before?: string | null, recalled = false): boolean => {
    const el = box.current
    if (!el) return false
    if (!recalled && (el.innerText.trim() || held.current)) {
      coming.current = null // it is a message of its own now, also when what stands there came back in this same moment
      sayBeside(why, before)
    } else {
      comes(was, text, pics, fs)
      say(why || null, was)
    }
    held.current += pics.length + fs.length // before it is drawn: another send's may come back in the same moment
    if (held.current + stillRead.current.length > MAX_ATTACHMENTS) for (const x of stillRead.current) stands.current.add(x)
    if (pics.length) setPictures((now) => back(now, pics, n))
    if (fs.length) setFiles((now) => back(now, fs, n))
    // What the box tells of when it goes before it is drawn again, with the line as it would be drawn.
    const line = () => (saying.current && beside && !coming.current ? beside(saying.current) : saying.current) ?? undefined
    const holds = () => (holding.current = {id: coming.current?.id ?? newId(), draft: read(el), pictures: [...(holding.current.pictures ?? []), ...pics], files: [...(holding.current.files ?? []), ...fs], line: line()})
    if (!text) return holds(), true
    // Up already put these words in the box. Keep its paragraph and the person's selection in it.
    if (recalled) {
      if (el.children[0]) unsentFrom.current.set(el.children[0], n)
      cameBack.current = text
      return holds(), true
    }
    const p = paragraph(text)
    // Its send's number is kept off the page (task-fad2c995507a70a3): a mark on the paragraph rides a
    // copy and paste, and a paragraph pasted back with it would move where a later restore lands.
    unsentFrom.current.set(p, n)
    const untouched = !read(el) || read(el) === cameBack.current
    if (!read(el)) el.replaceChildren(p)
    else {
      const earlier = [...el.children].filter((c) => (unsentFrom.current.get(c) ?? Infinity) < n).at(-1)
      if (earlier) earlier.after(p)
      else el.prepend(p)
    }
    cameBack.current = untouched ? read(el) : null // once they have written there, it is theirs till it is empty
    // Its person is in the box still, and has written nothing there since: what they type next goes after all that came back.
    if (untouched && document.activeElement === el) toEnd(el)
    setDraft(true)
    setWords(read(el), true) // a send that comes back joins one waiting only for a drawing
    holds()
    return true
  }
  // Whether the person has done anything on the page since this bot was opened.
  const busy = useRef(false)
  useEffect(() => {
    const did = () => void (busy.current = true)
    const kinds = ['keydown', 'pointerdown', 'wheel']
    for (const k of kinds) window.addEventListener(k, did, {capture: true, passive: true})
    return () => {
      for (const k of kinds) window.removeEventListener(k, did, {capture: true})
    }
  }, [])
  const idle = () => !busy.current && !finding() && document.hasFocus() && document.activeElement === document.body && window.getSelection()?.isCollapsed !== false && !window.matchMedia('(pointer: coarse)').matches
  // The document's own script gave the box the focus back already, if the window was in front (typing-on.ts). If not, it comes as the window does.
  const returns = useRef(false)
  useLayoutEffect(() => {
    const el = box.current
    if (!el || !writing || document.activeElement === el || given(el)) return
    const back = () => {
      returns.current = false
      if (el.closest('[inert]') || document.querySelector('[role=dialog]:not(.preview), [role=menu], [role=listbox]')) return
      if (!idle()) return
      toEnd(el)
      if (writing.tail) inLastLine(el)
    }
    if (document.hasFocus()) return back()
    returns.current = true
    window.addEventListener('focus', back, {once: true})
    return () => window.removeEventListener('focus', back)
  }, [])
  useEffect(() => {
    if (wordsOnly || !historyKey) return
    // Loaded again before its draft was in it: what the page before left holds still.
    const went = () => void (awaits.current || leaves(historyKey, box.current && (document.activeElement === box.current || returns.current) ? box.current.innerText : null))
    window.addEventListener('pagehide', went)
    const over = setTimeout(() => {
      awaits.current = false
      used()
    }, DRAFT_MS)
    return () => {
      window.removeEventListener('pagehide', went)
      clearTimeout(over)
    }
  }, [])
  // Why Enter sent nothing, while it is so; and then, if all in the box is as it was, that it can go now: nothing goes by itself.
  // An empty line: it would not go yet, and the line waits for that.
  const [quiet, setQuiet] = useState<{line: string | null; now?: () => string | null; check?: string; whileEmpty?: boolean; text?: string} | null>(null)
  // The retry button's advice is separate from the draft's in unasked().
  const quietLine = reminder ? quiet?.line?.replace(/ Press Send again after\.$/, '') : quiet?.line
  const sayQuiet: Says = (now) => setQuiet({line: now(), now})
  const asked = useRef(stays)
  asked.current = stays
  const off = useRef(disabled)
  off.current = disabled
  // Drop an invitation or length warning as soon as the words change, before the next half-second check.
  useLayoutEffect(() => {
    if (quiet?.text === undefined || quiet.text === words) return
    if (quiet.now ? quiet.now() === null : box.current && read(box.current) !== quiet.text) setQuiet(null)
  }, [words, quiet])
  // An edit needs no clock. Its line stays until the next press or the last word or attachment goes.
  useLayoutEffect(() => {
    if (!quiet || quiet.now) return
    if (quiet.check) {
      // A stored row is marked sent just after take returns. Another tab may only have started sending.
      const line = taken(quiet.check) ? 'That message was already sent.' : 'Another tab started sending that message.'
      setQuiet({line: ready ? `${line} What you added is still here.` : line, whileEmpty: !ready})
    } else if (quiet.whileEmpty ? ready : !ready) setQuiet(null)
  }, [ready, quiet])
  useEffect(() => {
    if (!quiet?.now) return
    const t = setInterval(() => setQuiet((q) => { if (!q?.now) return q; const line = q.now(); return line === q.line ? q : line === null ? null : {...q, line} }), 500)
    return () => clearInterval(t)
  }, [quiet])
  // The box as the page may reach it from outside (Box).
  const outside = useRef<Box>({put: () => false, take: () => false, part: () => {}, say: () => {}})
  outside.current = {
    say: sayQuiet,
    put: (held, line, at) => {
      if (!putBack(held, at, line)) return false
      // As a kept draft read back does: Enter sends what came back. Only with nothing done on the page since the bot was
      // opened: the answer can come long after, and a person may be in Find, on a message, reading by keyboard, or in another window. Not on
      // a phone, where the focus brings the keyboard up.
      if (idle()) toEnd(box.current!)
      return true
    },
    take: (which) => {
      if (!box.current || !which || which !== id || which !== holding.current.id) return false
      // More has come to the box since it was drawn: it is that message no more, and what stands there stays.
      if ((coming.current && coming.current.id !== which) || held.current !== pictures.length + files.length || bare(read(box.current)) !== bare(words)) return false
      told.current = toldOf('')
      whole.current = []
      box.current.replaceChildren()
      setDraft(false)
      setPictures([])
      setFiles([])
      held.current = 0
      holding.current = {} // a read may land and the box go before it is drawn again
      if (enter.current) {
        setSendAfterReads(null)
        setQuiet({line: null, check: which})
      }
      setWords('')
      say(null)
      return true
    },
    part: (gone, doubt) => {
      gone.forEach((x) => went.current.add(x))
      removeHeld((x) => gone.includes(x.id ?? ''))
      setPictures((now) => now.filter((x) => !gone.includes(x.id ?? '')))
      setFiles((now) => now.filter((x) => !gone.includes(x.id ?? '')))
      if (!doubt) return
      setAsks((n) => n + 1)
      whole.current = []
      if (saying.current) say(noDoubt(saying.current) ?? null, 'beside')
    },
  }
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    onBox?.({put: (h, l, at) => outside.current.put(h, l, at), take: (which) => outside.current.take(which), part: (files, doubt) => outside.current.part(files, doubt), say: (line) => outside.current.say(line)})
    return () => {
      alive.current = false
      onBox?.(null)
    }
  }, [])
  const attachmentCount = () => held.current + stillRead.current.length
  const sayStays = () => {
    const all = () => (box.current && (read(box.current) || attachmentCount()) ? `${attachmentCount()} ${read(box.current)}` : null), was = all()
    const text = box.current ? read(box.current) : '', after = tooLong(text) ?? SEND_NOW
    const now = () => all() && (asked.current?.() ?? (all() !== was ? null : off.current || held.current > MAX_ATTACHMENTS ? '' : after))
    setQuiet({line: now(), now, text})
  }
  // `waited`: pressed before, while a file was read or not drawn yet, and sent now that it is.
  const submit = async (waited?: WaitingSend) => {
    const el = box.current
    if (enter.current && (waited || !disabled)) setSendAfterReads(null)
    if (!waited) setQuiet((q) => q?.now ? q : null)
    if (awaits.current) return // the first half of it is not here yet
    if (el && onSend && !disabled && (read(el) || attachmentCount()) && stays?.()) return sayStays()
    stopVoice('abort')
    if (disabled && waits && el && (read(el) || attachmentCount())) {
      wrote() // of the message before, and read: this Enter is the next one's
      setHeldUp(waits)
    }
    if (!el || !onSend || disabled) return
    // Read, but not drawn yet, is as being read: what is drawn next has it, or why it was refused.
    if (reading.current || undrawn.current) {
      const from = waited ? waited.from : document.activeElement && new WeakRef(document.activeElement)
      return setSendAfterReads({over: stayed.current, words: el.innerText, reading: !!reading.current || !!waited?.reading, from})
    }
    const text = read(el)
    if (!text && !pictures.length && !files.length) return
    if (pictures.length + files.length > MAX_ATTACHMENTS) return // the line already says why
    const warning = tooLong(text)
    if (warning) return setQuiet({line: warning, text})
    setQuiet(null)
    sends.current++
    el.replaceChildren()
    setDraft(false)
    const sent = {pictures, files}
    // Asked of what really goes: a file read, or a letter typed, since the box was drawn is not in `found`.
    const now = hadWith(text), its = mayHaveGone(saying.current) ? null : (lost?.(now, whole.current) ?? null)
    const n = next(), before = withFound(saying.current, its)
    if (whole.current.some((d) => holds(now, d))) whole.current = [] // its doubt goes with it, and is back with it
    const at = {id: text === message.current?.words ? message.current.id : newId(), here: () => alive.current, line: before ?? undefined}
    addSent(historyKey, text)
    place.current = null
    setPictures([])
    setFiles([])
    held.current = 0 // an answer can come before the box is drawn again
    untold.current = true
    holding.current = {} // and the box can go before that: this is sent, and no draft of it any more
    setWords('')
    say(null)
    // Why a file did not go with it was not there to be read as Enter was pressed: it stays. What is said of one that went is over,
    // and what was there to be read then: of the message before.
    if (waited && !(waited.over && waited.over === stayed.current)) {
      for (const went of ['pasted', 'smaller', 'twice'] as const) refusals.current.delete(went)
      setNote((stayed.current = noteOf(refusals.current) || null))
    } else unsay()
    setVoiceLine(null)
    setRemoved(null)
    // Send prevents mousedown, so focus can still be on the transcript where it started.
    // Leave a new field such as Go to bot alone. Undo belongs to this box even though it sits above it.
    const onPage = !document.activeElement || document.activeElement === document.body
    const back = !waited || onPage || waited.from?.deref() === document.activeElement || el.closest('.composer-wrap')?.contains(document.activeElement)
    if ((back && !finding()) || el.closest('.composer')?.contains(document.activeElement)) el.focus()
    const why = await onSend(text, sent.pictures, sent.files, at)
    if (why === null || why === undefined || !alive.current) return
    const recalled = place.current !== null && !held.current && el.innerText === text && recalledWords.current === text
    if (recalled) {
      place.current = null
      // The words stay the same. Draw again even without a line, taking the returned message's id from putBack.
      message.current = {id: '', words: '', ids: ''}
      setAsks((n) => n + 1)
    }
    // Nothing went (or it may have): the words and what waited with them come back, and the line says
    // why (if it is not said elsewhere). Words typed meanwhile stay, after them, as pictures and files do.
    putBack({id: at.id, text, pictures: sent.pictures, files: sent.files}, n, why, before, recalled)
    if (!why && asked.current?.()) sayStays()
  }
  useEffect(() => {
    if (!sendAfterReads || reads || enter.current !== sendAfterReads) return
    if (sendAfterReads.reading && checkWords()) return
    void submit(sendAfterReads)
  }, [sendAfterReads, reads])
  // A start that says send: its words go through the same submit as Enter, once (StrictMode runs
  // this twice), so a send that fails puts them back in the box with its line.
  const startSent = useRef(false)
  useEffect(() => {
    if (!start?.send || !start.draft || startSent.current) return
    startSent.current = true
    void submit()
  }, [])
  const waiting = pictures.length > 0 || files.length > 0 || arriving.length > 0
  // The words stand beside the buttons or over them, and the box moves to its new height; the picture viewer's is there at once.
  const outer = useRef<HTMLDivElement>(null)
  useBoxMoves(outer, box, !wordsOnly)
  // Where the red or the quiet line and "Removed" have no room for both, "Removed" is seen alone, then the other.
  useLayoutEffect(() => {
    const row = goneName.current?.closest<HTMLElement>('.composer-undo'), its = wrap.current
    return removed && (shown || quiet?.line) && row && its ? onlyRemoved(row, its) : undefined
  }, [removed, shown, quiet?.line])
  // When Shift+Command+V was pressed in Prompt (the paste it makes follows its keydown), else null.
  const plainPaste = useRef<number | null>(null)
  const enterHere = useRef(false) // the Enter that is down was pressed in this box
  return (
    <div className={aside ? 'composer-wrap composer-aside' : 'composer-wrap'} inert={aside || undefined} ref={wrap}>
      {/* Only a box that takes files says a drop on the conversation will be taken. */}
      {!disabled && !wordsOnly && onSend && <DropZone held={pictures.length + files.length + arriving.length} max={MAX_ATTACHMENTS} />}
      {(shown || removed || onSend) && (
        // Above the box, so the box itself never moves.
        <div className="composer-lines">
          {shown && (
            // Why a file was not taken.
            <div className="composer-refused">
              <span className="picture-refused" role="alert">{shown}</span>
            </div>
          )}
          {/* Always there, empty: a screen reader says words that come into it. */}
          {onSend && <div className="composer-quiet" role="status">{beneath(quietLine)}</div>}
          {removed && (
            // Its own place in the column, so the line above reads as it did.
            <div className="composer-undo">
              <span role="status">
                Removed <span ref={goneName}>{removedName}</span><span ref={goneWhole} className="sr-only" />{' '}
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={undoRemove}>Undo</button>
              </span>
            </div>
          )}
        </div>
      )}
      <input ref={chooser} type="file" accept={[...PICTURE_TYPES, 'image/svg+xml', 'text/*', 'application/pdf', '.pdf', ...TEXT_EXTENSIONS.map((x) => `.${x}`)].join(',')} multiple hidden onChange={(e) => { void add([...(e.target.files ?? [])]); e.target.value = '' }} />
      <div
        ref={outer}
        className={`composer${waiting ? ' waiting' : ''}`}
        // A picture or file dropped on the box waits as a picked one does.
        onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault() }}
        onDrop={(e) => {
          const dropped = [...e.dataTransfer.files]
          if (dropped.length) { e.preventDefault(); void add(dropped) }
        }}
      >
        {waiting && <Attachments pictures={pictures} arriving={arriving} files={files} place={(id, among = files) => placeIn(among, id, order.current)} onRemoveArriving={(i) => takeOut(arriving[i])} onRemovePicture={(i) => removeHeld((x) => x === pictures[i])} onRemoveFile={(i) => removeHeld((x) => x === files[i])} onUndoable={undoable} />}
        <Round label="Composer actions" area="act" popup="menu">
          <Icon d="M8 2v12M2 8h12" />
        </Round>
        <div
          ref={box}
          className="prompt"
          role="textbox"
          aria-label="Prompt"
          aria-multiline="true"
          // Typed Arabic runs right to left from the right edge; English stays left to right.
          dir="auto"
          contentEditable
          suppressContentEditableWarning
          dangerouslySetInnerHTML={OWN_INSIDE}
          suppressHydrationWarning
          spellCheck={spellCheck === false ? false : undefined}
          data-bot={historyKey || undefined}
          data-placeholder={placeholder}
          onInput={(e) => {
            const el = e.currentTarget
            // An emptied box keeps a stray <br>: clear it so the placeholder comes back.
            if (!el.innerText.trim() && !awaits.current) el.replaceChildren()
            typedSince.current = true
            wrote()
            setDraft(!!el.innerText.trim())
            setWords(read(el))
          }}
          onBlur={() => {
            enterHere.current = false
            stopVoice()
          }}
          onKeyUp={(e) => {
            if (e.key === 'Enter') enterHere.current = false
          }}
          onPaste={(e) => {
            // A pasted picture or file is attached; pasted words go in as plain words at the caret, never
            // with the copied page's fonts, colours, links or pictures, so the box shows what is sent.
            e.preventDefault()
            const files = [...e.clipboardData.files]
            // As words its lines end in "\n" alone, or the box would keep a Windows "\r". As a file it stays as it came.
            const pasted = e.clipboardData.getData('text/plain'), text = pasted.replace(/\r\n?/g, '\n')
            if (filesOnly(files, text)) { void add(files); return }
            // Words longer than LONG_PASTE wait as a text file, with the usual refusals, unless the paste
            // came from Shift+Command+V just now; a box that takes no files keeps them as words.
            const asWords = plainPaste.current !== null && performance.now() - plainPaste.current < 1000
            plainPaste.current = null
            if (pasted.length > LONG_PASTE && !asWords && !disabled && !wordsOnly && onSend) {
              // A box already holding four would refuse the file and lose the words: they go in as words.
              if (held.current + stillRead.current.length >= MAX_ATTACHMENTS) {
                document.execCommand('insertText', false, text)
                caretInSight(e.currentTarget)
                checkWords()
                return setNote(PASTED_WORDS)
              }
              void add([new File([pasted], PASTED_NAME, {type: 'text/plain'})], true)
              return
            }
            if (!text) return
            document.execCommand('insertText', false, text)
            caretInSight(e.currentTarget)
            checkWords()
          }}
          onKeyDown={(e) => {
            // The first Enter may have been meant to finish a word in the old box.
            // Leave enterHere false so holding that key cannot send on a repeat.
            const sendKey = e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && (!sendWithCmd || e.metaKey)
            if (unfinished.current && (e.key === 'Enter' || /^[^\s\d]$/u.test(e.key))) {
              unfinished.current = false
              if (e.key === 'Enter') {
                if (sendKey) e.preventDefault()
                return sayStays()
              }
            }
            // An Enter held since before the box got the focus is the button's that gave it (Jump to latest, Send again, a
            // question's Send): its repeats send nothing here, and put no line in what is written.
            if (e.key === 'Enter' && !e.repeat) enterHere.current = true
            else if (e.key === 'Enter' && !enterHere.current) return e.preventDefault()
            plainPaste.current = (e.metaKey || e.ctrlKey) && e.shiftKey && !e.altKey && (e.code === 'KeyV' || e.key.toLowerCase() === 'v') ? performance.now() : null
            if (wordsOnly && note === WORDS_ONLY) setNote(null)
            // Escape while dictating stops listening as a second press does (the words stay) and is
            // taken, so Shell's Escape leaves the details panel open.
            if (e.key === 'Escape' && !e.nativeEvent.isComposing && recognizer.current) {
              e.preventDefault()
              stopVoice()
              return
            }
            if (removed && !typedSince.current && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              undoRemove()
              return
            }
            // Shift+Enter always adds a line; with Send with ⌘↵ on, so does a plain Enter.
            if (sendKey) {
              e.preventDefault()
              if (!e.repeat) submit()
            }
            // Up in an empty box with nothing waiting brings back the last sent words, caret at the end;
            // Up again goes to the one sent before, Down to a newer one and past the newest to an empty
            // box, as a shell's history does. A box holding other words moves the caret as before. What is being read waits too.
            if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && !e.nativeEvent.isComposing && !recognizer.current && !awaits.current &&
              !pictures.length && !files.length && !held.current && !stillRead.current.length) {
              const el = e.currentTarget
              const list = sentList(historyKey)
              // Another tab can shift a full list to the left. Stay at this copy or the nearest one before it.
              const at = place.current !== null && el.innerText === recalledWords.current
                ? list.lastIndexOf(recalledWords.current, place.current) : -1
              const walking = at >= 0
              const up = e.key === 'ArrowUp'
              if (!walking && (!up || !list.length || el.innerText.trim())) return
              e.preventDefault()
              const next = walking ? at + (up ? -1 : 1) : list.length - 1
              if (next < 0) return
              wrote()
              place.current = next < list.length ? next : null
              recalledWords.current = list[next] ?? ''
              if (place.current === null) el.replaceChildren()
              else {
                el.replaceChildren(paragraph(list[next]))
              }
              setDraft(place.current !== null)
              setWords(read(el))
              const sel = window.getSelection()
              sel?.selectAllChildren(el)
              sel?.collapseToEnd()
            }
          }}
        />
        <Round
          label="Start voice input"
          area="mic"
          pressed={listening || undefined}
          onClick={() => (recognizer.current ? stopVoice() : startVoice())}
          tip={listening ? 'Stop dictation' : onlyWaits ? 'Dictate when your last message has gone' : wordsOnly ? 'Click to dictate' : (
            <>
              Click or hold <Keys keys={['⌘', 'D']} /> to dictate
            </>
          )}
        >
          <Icon solid="M8 1.3a2.3 2.3 0 0 1 2.3 2.3v3.6a2.3 2.3 0 0 1-4.6 0V3.6A2.3 2.3 0 0 1 8 1.3z" d="M3.6 6.45v.65a4.4 4.4 0 0 0 8.8 0v-.65M8 11.5v2.55" />
        </Round>
        {/* "Send message" while there is something to send (0.79.3 traces: the label flips at 35 ms; 1.0.3 the same).
            Start voice chat (`onVoiceChat`) turns reading the bot's replies aloud on and off; `voiceChat`: on. */}
        <Round label={ready ? 'Send message' : 'Start voice chat'} area="send" tip={ready ? undefined : voiceChat ? 'Stop voice chat' : 'Start voice chat'} voice pressed={!ready && voiceChat ? true : undefined} busy={!!sendAfterReads} onClick={ready ? () => void submit() : onVoiceChat}>
          <span className={`swap${ready ? ' on' : ''}`}>
            <Icon className="voice-waves" d="M1.5 6v4M4.75 2v12M8 5v6M11.25 2v12M14.5 6v4" />
            <Icon className="send-arrow" d="M8 13V3M3.5 7.5L8 3l4.5 4.5" />
          </span>
        </Round>
      </div>
    </div>
  )
}

function Round({label, area, tip, voice, popup, pressed, busy, onClick, children}: {label: string; area: string; tip?: ReactNode; voice?: boolean; popup?: 'menu'; pressed?: boolean; busy?: boolean; onClick?: () => void; children: ReactNode}) {
  const h = useHover({focus: true})
  const firstAction = useRef<string | null>(null)
  // Start and Stop share a label. The same button can become Send before the press ends.
  const action = pressed ? 'stop' : label
  const pointer = useRef<{id: number; button: HTMLButtonElement; action: string} | null>(null)
  const space = useRef<string | null>(null)
  useEffect(() => {
    if (area !== 'send') return
    const release = (e: PointerEvent) => {
      const down = pointer.current
      if (down?.id === e.pointerId && (e.type === 'pointercancel' || !e.composedPath().includes(down.button))) pointer.current = null
    }
    const leave = () => {
      pointer.current = null
      space.current = null
    }
    window.addEventListener('pointerup', release, true)
    window.addEventListener('pointercancel', release, true)
    window.addEventListener('blur', leave)
    return () => {
      window.removeEventListener('pointerup', release, true)
      window.removeEventListener('pointercancel', release, true)
      window.removeEventListener('blur', leave)
    }
  }, [area])
  // Voice chat turned into Send while its hint showed or waited: gone for good, not back with the button.
  const hinted = !!tip
  useEffect(() => {
    if (!hinted) h.hide()
  }, [hinted])
  return (
    <>
      <button className={`round round-${area}${voice ? ' voice' : ''}`} aria-label={label} aria-haspopup={popup} aria-pressed={pressed} aria-busy={busy || undefined} onMouseDown={(e) => e.preventDefault()}
        onPointerDownCapture={area === 'send' ? (e) => {
          if (e.button === 0 && e.isPrimary) pointer.current = {id: e.pointerId, button: e.currentTarget, action}
        } : undefined}
        onKeyDown={area === 'send' ? (e) => {
          if (e.key === 'Enter' && e.repeat) e.preventDefault()
          if (e.key === ' ' && !e.repeat) space.current = action
        } : undefined}
        onBlurCapture={area === 'send' ? () => { space.current = null } : undefined}
        onKeyUp={area === 'send' ? (e) => {
          if (e.key !== ' ') return
          // Space clicks by default on release. Leave Enter and clicks without a press alone.
          if (space.current !== action) e.preventDefault()
          space.current = null
        } : undefined}
        onClick={area === 'send' ? (e) => {
          const down = e.detail > 0 ? pointer.current : null
          if (down) pointer.current = null
          // A double click on Send can finish on voice chat. A fresh click or keyboard press stands on its own.
          if (e.detail === 1) firstAction.current = label
          if (down && down.action !== action) return
          if (e.detail > 1 && firstAction.current !== null && firstAction.current !== label) return
          onClick?.()
        } : onClick} {...(hinted && h.on)}>
        {children}
      </button>
      {tip && <Tooltip box={h.box}>{tip}</Tooltip>}
    </>
  )
}

// `solid`: the part of a drawing that is filled, not drawn as a line.
export function Icon({d, solid, className}: {d: string; solid?: string; className?: string}) {
  return (
    <svg className={className ? `icon ${className}` : 'icon'} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path d={d} />
      {solid && <path d={solid} fill="currentColor" stroke="none" />}
    </svg>
  )
}
