// BarkBot in the terminal: a demo that plays the oracle's recorded turns, in the house's terminal hand.
//
// BarkBot is an AI agent with its own computer. You talk to it here; it works on a machine of
// its own and shows its work. This demo has no connection to anything: no chat host, no
// Barkpark, no token, no network. What it plays comes from the barkbot repo (data.ts says
// where): the prompts the oracle recipes sent, each turn's recorded timing, the cards, and the
// app's own words. The oracle's reply text is never kept, so replies are our words at the
// recorded length, and the screen says so.
//
// The look is Bark Code's (look6/code/bark-code, the owner's 2026-11-26 direction): the chat is
// the screen; under it one faint rule, the input, and a strip of bots, one line, at most three.
// No panel, no boxes. Motion only where something works: the knitted spinner and a working
// bot's mark. Where Bark Code and the overhaul's D1–D9 differ, D1–D9 wins: ink only (no yarn
// colours, no accent hue: the accent is bold ink), the BarkBot pose (the barking bust,
// mark-barkbot) with its one rose tongue stitch, #e5577a, and the knitted word kept for BARKPARK
// lockups only, so "BarkBot" is set in type. Red means Unreachable, nothing else.
import { pathToFileURL } from "node:url"
import {
  type AppOptions,
  createMarkdown,
  drawLines,
  type Frame,
  Input,
  type Key,
  type Line,
  Listbox,
  matchesShortcut,
  type Rect,
  runApp,
  ScrollArea,
  setCell,
  Table,
  Tabs,
  Textarea,
  type Theme,
  text,
  truncate,
  widthOf,
  wrap,
} from "tui"
import {
  APP_SECTIONS,
  CHOSEN,
  type Computer,
  COPY,
  CREATE,
  HISTORY,
  LANGUAGES,
  RECORDED,
  type Recorded,
  SETTINGS,
  SHORTCUTS,
  speedText,
  TEMPLATES,
  VOICES,
} from "./data.ts"

const TONGUE = "#e5577a"
const GREY = 8
const LETTERS = "ABCDEFGHIJ"
const SPINNER = "⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏"

const theme: Theme = {
  primary: { bold: true },
  success: { bold: true },
  destructive: { fg: 1, bold: true },
  muted: { dim: true },
  highlight: { inverse: true },
  selected: { bold: true },
  code: { bg: GREY },
  link: { underline: true },
  heading: { bold: true },
  border: { dim: true },
  match: { inverse: true },
}

// ---------------------------------------------------------------- the model

type Row =
  | { t: "time"; text: string }
  | { t: "system"; text: string }
  | { t: "file"; name: string; size: string; at: string }
  | { t: "pictures"; names: string[]; at: string }
  | { t: "user"; text: string; at: string }
  | { t: "assistant"; text: string }
  | { t: "answered"; question: string; letter: string; label: string }
  | { t: "decided"; allow: boolean; what: string; detail: string }

type Pending =
  | { kind: "approval"; what: string; detail: string; tool: string; rec: Recorded }
  | { kind: "question"; question: string; choices: string[] }

interface Step {
  at: number
  act: (b: Bot) => void
}

interface Run {
  base: number
  steps: Step[]
  next: number
  /** The row of the prompt that started it, for Turns. */
  row: number
  sent: number
  words: string
  trace: string
}

interface TurnLog {
  row: number
  when: string
  took: string
  words: string
}

interface Bot {
  id: string
  name: string
  main?: boolean
  rows: Row[]
  computer: Computer
  /** Whether its computer answers (Settings > Computer: Online now, or Unreachable). */
  online: boolean
  lastOpened: string
  run: Run | null
  pending: Pending | null
  /** The working line's words: none yet, the oracle's summary, or Typing…. */
  label: string | null
  working: boolean
  sending: boolean
  unread: boolean
  voice: string
  speed: number
  language: string
  suggestedHidden: boolean
  routineNoted: boolean
  turns: TurnLog[]
  status: string
  statusAt: number
  sentHistory: string[]
}

let now = 0
const clockStart = Date.now()

function clock(offset = 0) {
  const d = new Date(clockStart + now + offset)
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
}

function makeBot(id: string, name: string, extra: Partial<Bot> = {}): Bot {
  return {
    id,
    name,
    rows: [],
    computer: "Asleep",
    online: true,
    lastOpened: "",
    run: null,
    pending: null,
    label: null,
    working: false,
    sending: false,
    unread: false,
    voice: "Ara",
    speed: 1,
    language: "Auto-detect",
    suggestedHidden: false,
    routineNoted: false,
    turns: [],
    status: "",
    statusAt: 0,
    sentHistory: [],
    ...extra,
  }
}

function historyRows(): Row[] {
  const rows: Row[] = [{ t: "time", text: HISTORY.time }]
  for (const r of HISTORY.rows) {
    if (r.kind === "file") rows.push({ t: "file", name: r.name, size: r.size, at: HISTORY.time })
    else if (r.kind === "pictures") rows.push({ t: "pictures", names: r.names, at: HISTORY.time })
    else if (r.kind === "user") rows.push({ t: "user", text: r.text, at: HISTORY.time })
    else if (r.kind === "assistant") rows.push({ t: "assistant", text: r.text })
    else rows.push({ t: "answered", question: r.question, letter: r.letter, label: r.label })
  }
  return rows
}

// The baseline's two bots (gate/scenes/oracle.ts): Grookie, the main bot, and Oracle, open.
function makeBots(): Bot[] {
  const oracleRows = historyRows()
  const userRow = (text: string) => oracleRows.findIndex((r) => r.t === "user" && r.text.startsWith(text))
  return [
    makeBot("grookie", "Grookie", {
      main: true,
      computer: "Unreachable",
      online: false,
      lastOpened: "13 minutes ago",
      voice: "Ara",
    }),
    makeBot("oracle", "Oracle", {
      rows: oracleRows,
      voice: "Helix",
      // Each turn's time from its trace: file-2 7.8 s, pictures 3.7 s, ask-choice 3.4 s.
      turns: [
        { row: userRow("Before"), when: "Thu, Nov 19 11:31 PM", took: "replied in 3s", words: "Before you answer, ask me one…" },
        { row: userRow("Name"), when: "Thu, Nov 19 11:31 PM", took: "replied in 4s", words: "Name the colour of each square…" },
        { row: userRow("What"), when: "Thu, Nov 19 11:31 PM", took: "replied in 8s", words: "What does this file say?" },
      ],
    }),
  ]
}

let bots = makeBots()

const state = {
  active: "oracle",
  draft: "",
  manual: false,
  idle: 0,
  script: 0,
  view: "" as View,
  command: 0,
  query: "",
  section: "General",
  newName: "",
  newFirst: "",
  askAt: "",
  focusAsk: false,
  focus: "",
  libraryAt: "",
  note: "",
  noteAt: 0,
  chip: "",
  chipAt: 0,
  reveal: -1,
  revealAt: 0,
  starting: 0,
  nameDraft: "" as string | null,
}
let markdown: ReturnType<typeof createMarkdown> | null = null

function bot(id = state.active) {
  return bots.find((one) => one.id === id) ?? (bots[0] as Bot)
}

function note(message: string) {
  state.note = message
  state.noteAt = now
}

// ---------------------------------------------------------------- playing a recorded turn

/** Your words, sent to a bot: the closest recorded turn plays, or an honest demo reply. */
function send(b: Bot, words: string, rec?: Recorded) {
  if (b.run || b.pending) return
  b.sentHistory.push(words)
  if (!b.online) {
    // Nothing went, and its words stay in the Prompt (routes/index.tsx NO_COMPUTER).
    b.rows.push({ t: "system", text: COPY.noComputer })
    state.draft = words
    note("Its computer is Unreachable: Settings > Computer starts it (ctrl+g)")
    return
  }
  const match = rec ?? closest(words)
  play(b, words, match ?? demoTurn(words))
}

/** The recorded prompt closest to what you typed, by the words they share. */
function closest(words: string) {
  const mine = new Set(words.toLowerCase().match(/[a-z0-9.]+/g) ?? [])
  let best: Recorded | undefined
  let score = 0
  for (const rec of RECORDED) {
    const theirs = new Set(rec.prompt.toLowerCase().match(/[a-z0-9.]+/g) ?? [])
    let shared = 0
    for (const word of mine) if (theirs.has(word) && word.length > 2) shared++
    const s = shared / Math.max(3, Math.min(mine.size, theirs.size))
    if (s > score) {
      score = s
      best = rec
    }
  }
  return score >= 0.5 ? best : undefined
}

/** No recording fits: the say-hi turn's timing, and words that say what this is. */
function demoTurn(words: string): Recorded {
  const hi = RECORDED[0] as Recorded
  const prompts = RECORDED.slice(0, 4).map((r) => `- *${r.prompt}*`)
  return {
    ...hi,
    id: "demo",
    prompt: words,
    label: { t: hi.label.t, text: "Mulling it over" },
    replies: [
      {
        t: hi.replies[0]?.t ?? 5559,
        len: 0,
        text: [
          "**Demo reply.** Nothing here reaches a model, so I can only play what the oracle recorded. These prompts have a recording (ctrl+p lists them all):",
          "",
          ...prompts,
        ].join("\n"),
      },
    ],
  }
}

function play(b: Bot, words: string, rec: Recorded) {
  const steps: Step[] = []
  const wasAsleep = b.computer === "Asleep"
  b.sending = true
  b.status = COPY.sending
  if (wasAsleep) b.computer = "Waking up…"
  steps.push({
    at: rec.own,
    act: (x) => {
      x.sending = false
      const last = [...x.rows].reverse().find((r) => r.t === "time")
      if (!last || last.text !== `Today ${clock()}`) x.rows.push({ t: "time", text: `Today ${clock()}` })
      if (rec.attach?.kind === "file") x.rows.push({ t: "file", name: rec.attach.name, size: rec.attach.size, at: `Today ${clock()}` })
      if (rec.attach?.kind === "pictures") x.rows.push({ t: "pictures", names: rec.attach.names, at: `Today ${clock()}` })
      x.rows.push({ t: "user", text: words, at: `Today ${clock()}` })
      if (x.run) x.run.row = x.rows.length - 1
      x.status = ""
    },
  })
  steps.push({
    at: rec.working,
    act: (x) => {
      x.working = true
      x.computer = "Working"
      x.status = COPY.working(x.name)
    },
  })
  steps.push({ at: rec.label.t, act: (x) => (x.label = rec.label.text) })
  if (rec.typing) steps.push({ at: rec.typing, act: (x) => (x.label = COPY.typing) })
  rec.replies.forEach((reply, index) => {
    const last = index === rec.replies.length - 1 && !rec.ask
    steps.push({ at: reply.t, act: (x) => land(x, reply.text, last) })
  })
  if (rec.ask) {
    const ask = rec.ask
    steps.push({
      at: ask.at,
      act: (x) => {
        x.label = null
        x.working = false
        x.computer = "Waiting for you"
        if (ask.kind === "approval") {
          x.pending = { kind: "approval", what: ask.what, detail: ask.detail, tool: ask.tool, rec }
          x.status = COPY.asks(x.name, ask.what)
          state.askAt = "deny"
        } else {
          x.pending = { kind: "question", question: ask.question, choices: ask.choices }
          x.status = COPY.asked(x.name, ask.question)
          state.askAt = ask.choices[0] ?? ""
        }
        x.run = null
        if (x.id === state.active) state.focusAsk = true
        else x.unread = true
      },
    })
  }
  b.run = { base: now, steps, next: 0, row: b.rows.length, sent: now, words, trace: rec.trace }
}

/** A reply bubble lands whole, as the oracle's do; the last one ends the turn. */
function land(b: Bot, words: string, last: boolean) {
  b.rows.push({ t: "assistant", text: words })
  if (!last) return
  b.label = null
  b.working = false
  replied(b)
  const run = b.run
  if (run) {
    const took = Math.max(1, Math.round((now - run.sent) / 1000))
    b.turns.unshift({ row: run.row, when: `Today ${clock()}`, took: `replied in ${took}s`, words: firstWords(run.words) })
  }
  // The computer goes back to sleep once the turn is over (routes/index.tsx: not working, Asleep).
  const done = now
  b.run = null
  later(b, 1100, (x) => {
    if (!x.run && !x.pending && now - done >= 1000 && x.online) x.computer = "Asleep"
  })
}

function replied(b: Bot) {
  b.status = COPY.replied(b.name)
  b.statusAt = now
  if (b.id !== state.active || state.view) b.unread = true
}

const timers: { at: number; bot: string; act: (b: Bot) => void }[] = []
function later(b: Bot, ms: number, act: (b: Bot) => void) {
  timers.push({ at: now + ms, bot: b.id, act })
}

function firstWords(words: string) {
  const cut = words.split(/\s+/).slice(0, 6).join(" ")
  return cut.length < words.length ? `${cut}…` : cut
}

/** Allow or Deny, or a choice: nothing happens until you press (J10). */
function answer(b: Bot, value: string) {
  const pending = b.pending
  if (!pending) return
  b.pending = null
  state.manual = true
  state.idle = now
  b.computer = "Working"
  if (pending.kind === "approval") {
    const allow = value === "allow"
    b.rows.push({ t: "decided", allow, what: pending.what, detail: pending.detail })
    const ask = pending.rec.ask
    const replies = allow && ask?.kind === "approval" ? ask.then : [{ t: 1200, len: 0, text: ask?.kind === "approval" ? ask.denied : "" }]
    b.working = true
    b.label = pending.rec.label.text
    b.status = COPY.working(b.name)
    const steps: Step[] = replies.map((reply, index) => ({
      at: reply.t,
      act: (x: Bot) => land(x, reply.text, index === replies.length - 1),
    }))
    b.run = { base: now, steps, next: 0, row: b.rows.length - 1, sent: now, words: pending.rec.prompt, trace: pending.rec.trace }
  } else {
    const at = pending.choices.indexOf(value)
    b.rows.push({ t: "answered", question: pending.question, letter: LETTERS[at] ?? "·", label: value })
    const steps: Step[] = [
      { at: CHOSEN.working, act: (x) => ((x.working = true), (x.status = COPY.working(x.name))) },
      { at: CHOSEN.label.t, act: (x) => (x.label = CHOSEN.label.text) },
      { at: CHOSEN.replies[0]?.t ?? 4115, act: (x) => land(x, CHOSEN.reply(value), true) },
    ]
    b.run = { base: now, steps, next: 0, row: b.rows.length - 1, sent: now, words: value, trace: CHOSEN.trace }
  }
}

/** ctrl+x. Not the oracle's (J05 is out of phase 1, decision 0012); Barkpark's interrupt is real. */
function stop(b: Bot) {
  if (!b.run && !b.sending) return false
  b.run = null
  b.sending = false
  b.label = null
  b.working = false
  b.status = ""
  b.rows.push({ t: "system", text: "Stopped (demo: the oracle has no Stop, decision 0012)" })
  later(b, 1100, (x) => {
    if (!x.run && !x.pending && x.online) x.computer = "Asleep"
  })
  return true
}

function tick() {
  for (let i = timers.length - 1; i >= 0; i--) {
    const timer = timers[i]
    if (timer && now >= timer.at) {
      timers.splice(i, 1)
      const b = bots.find((one) => one.id === timer.bot)
      if (b) timer.act(b)
    }
  }
  for (const b of bots) {
    const run = b.run
    if (!run) continue
    while (b.run === run && run.next < run.steps.length) {
      const step = run.steps[run.next]
      if (!step || now - run.base < step.at) break
      run.next++
      step.act(b)
    }
    if (b.run === run && run.next >= run.steps.length && !b.pending) b.run = null
  }
}

// The script, while nobody touches the keys: the recorded prompts in turn, typed into Oracle.
const SCRIPT = ["say-hi", "ask-choice", "ask-leave", "storage", "long-answer"]
const TYPE = 32
const REST = 2600

function autoplay() {
  const b = bot("oracle")
  if (state.active !== "oracle" || state.view) return
  if (b.pending && !state.manual) return autopress(b)
  if (b.run || b.sending || b.pending) {
    state.idle = now
    return
  }
  const waited = now - state.idle
  if (state.manual) {
    if (state.draft === "" && waited > 25000) {
      state.manual = false
      state.idle = now
    }
    return
  }
  if (state.script >= SCRIPT.length) return
  const lead = state.script === 0 ? 1200 : REST
  if (waited < lead) return
  const rec = RECORDED.find((r) => r.id === SCRIPT[state.script])
  if (!rec) return
  const typed = Math.floor(((waited - lead) * TYPE) / 1000)
  state.draft = rec.prompt.slice(0, Math.max(0, typed))
  if (typed > rec.prompt.length + 14) {
    state.draft = ""
    send(b, rec.prompt, rec)
    state.script++
    state.idle = now
  }
}

let pendingSince = 0
function autopress(b: Bot) {
  if (!b.pending) return
  if (!pendingSince) pendingSince = now
  const waited = now - pendingSince
  const target = b.pending.kind === "approval" ? "allow" : "Cedar"
  if (waited > 1500) state.askAt = target
  if (waited > 2600) {
    pendingSince = 0
    state.chip = "enter"
    state.chipAt = now
    answer(b, target)
    state.manual = false
  }
}

// ---------------------------------------------------------------- drawing helpers


// ---------------------------------------------------------------- the house's hand

// mark-barkbot (look6 marks.js): BarkBot barks, a bust, the mascot's head, sixteen stitches square,
// facing right, with its one stitch of colour, the tongue (T), hanging below the jaw. Two rows a cell.
const MARK = [
  "................",
  "................",
  "....#.#.........",
  "....###.........",
  "...#####......#.",
  "...##.###...#..#",
  "...#######...#.#",
  "...######....#.#",
  "..#####.T....#.#",
  "..######....#..#",
  "..#######.....#.",
  "..########......",
  "..########......",
  "..########......",
  "..########......",
  "..########......",
]
const MARK_ROWS = MARK.length / 2

function drawMark(frame: Frame, x: number, y: number, clip: Rect) {
  const ink = frame.styles.style({})
  for (let row = 0; row < MARK_ROWS; row++) {
    if (y + row < clip.y || y + row >= clip.y + clip.rows) continue
    const top = MARK[row * 2] ?? ""
    const bottom = MARK[row * 2 + 1] ?? ""
    for (let column = 0; column < top.length; column++) {
      const up = top[column] ?? "."
      const down = bottom[column] ?? "."
      let glyph = 0x20
      let style = ink
      if (up === "T" || down === "T") {
        const other = up === "T" ? down : up
        glyph = up === "T" ? 0x2580 : 0x2584
        style = other === "#" ? frame.styles.style({ fg: TONGUE, bg: 15 }) : frame.styles.style({ fg: TONGUE })
      } else if (up === "#" && down === "#") glyph = 0x2588
      else if (up === "#") glyph = 0x2580
      else if (down === "#") glyph = 0x2584
      if (glyph !== 0x20) setCell(frame.cells, x + column, y + row, glyph, style)
    }
  }
}

/** Bark Code's spinner: a row being knitted, ▀▄▄▀ stitch by stitch, the newest one lit. */
function knitting(frame: Frame): Line[number][] {
  const s = frame.styles
  const n = 4 + (Math.floor(now / 140) % 9)
  const row = "▀▄▄▀".repeat(4).slice(0, n)
  return [
    { text: " ", style: s.style({}) },
    { text: row.slice(0, -1), style: s.style({ dim: true }) },
    { text: row.slice(-1), style: s.style({ bold: true }) },
    { text: " ".repeat(13 - n), style: s.style({}) },
  ]
}

/** A bot's mark in the strip; the mark is the state (Bark Code's strip, with the Computer's words). */
function markOf(b: Bot): { glyph: string; words: string; loud: boolean; red: boolean } {
  if (b.pending) return { glyph: "◇", words: "asks you", loud: true, red: false }
  if (b.computer === "Unreachable") return { glyph: "✗", words: "Unreachable", loud: false, red: true }
  if (b.run || b.sending || b.computer === "Working" || b.computer === "Waking up…") {
    const step = Math.floor(now / 300) % 2 ? "▚" : "▞"
    return { glyph: step, words: b.computer === "Waking up…" ? COPY.waking : b.label ?? "Working", loud: false, red: false }
  }
  if (b.unread) return { glyph: "◆", words: "replied", loud: true, red: false }
  return { glyph: "◌", words: b.computer, loud: false, red: false }
}

function rule(frame: Frame, x: number, y: number, columns: number) {
  text(frame, x, y, "─".repeat(Math.max(0, columns)), frame.styles.style({ dim: true }))
}

// ---------------------------------------------------------------- the chat

const NAME = 9

/** The conversation, as Bark Code writes it: every line has a speaker; `starts` gets each row's first line. */
function transcript(frame: Frame, b: Bot, columns: number, starts: number[]): Line[] {
  markdown ??= createMarkdown(frame.styles, frame.theme)
  const md = markdown
  const s = frame.styles
  const faint = s.style({ dim: true })
  const bold = s.style({ bold: true })
  const plain = s.style({})
  const lines: Line[] = []
  const pad = (n: number) => ({ text: " ".repeat(Math.max(0, n)), style: plain })
  const width = Math.min(columns, 96)

  // The welcome: BarkBot's dog, its name set in type, and the one way in.
  const markShown = columns >= 60
  const welcome: Line[] = [
    [{ text: "BarkBot", style: bold }, { text: "  a demo: no connection, the oracle's recorded turns", style: faint }],
    [{ text: "An AI agent with its own computer.", style: plain }],
    [],
    [{ text: `${b.name}${b.main ? " · Main Bot" : ""} · Bot's computer: ${b.computer}`, style: faint }],
    [{ text: "Replies are our words at the oracle's recorded length and timing.", style: faint }],
    [],
    [{ text: "Try: ", style: faint }, { text: RECORDED[0]?.prompt ?? "", style: plain }],
    [{ text: "/ commands · ? keys", style: faint }],
  ]
  const markTop = lines.length
  for (let i = 0; i < Math.max(MARK_ROWS, welcome.length); i++) {
    lines.push([pad(markShown ? 20 : 1), ...(welcome[i] ?? [])])
  }
  welcomeAt = markShown ? markTop : -1
  lines.push([])

  b.rows.forEach((row, index) => {
    const revealed = index === state.reveal && now - state.revealAt < 2500
    starts[index] = lines.length
    const prev = b.rows[index - 1]
    if (row.t === "time") {
      lines.push([], [pad(1), { text: "▀▄▀▄", style: faint }, { text: `  ${row.text}`, style: faint }])
    } else if (row.t === "system") {
      for (const one of wrap(row.text, width - 4)) lines.push([pad(1), { text: "· ", style: faint }, { text: one, style: faint }])
    } else if (row.t === "file" || row.t === "pictures") {
      // An attachment rides with your next line; drawn there.
    } else if (row.t === "user") {
      if (prev?.t !== "time") lines.push([])
      const parts = wrap(row.text, width - 3)
      parts.forEach((one, i) => lines.push([{ text: i === 0 ? (revealed ? "▸› " : " › ") : "   ", style: bold }, { text: one, style: plain }]))
      if (prev?.t === "file") lines.push([pad(3), { text: `╰ ▤ ${prev.name} · ${prev.size}`, style: faint }])
      if (prev?.t === "pictures") {
        const shown = prev.names.length > 2 ? `${prev.names.slice(0, 2).join(", ")}, +${prev.names.length - 2}` : prev.names.join(", ")
        lines.push([pad(3), { text: `╰ ▦ ${prev.names.length} pictures: ${shown}`, style: faint }])
      }
    } else if (row.t === "assistant") {
      const body = md.lines(row.text, width - NAME - 2)
      const first = prev?.t !== "assistant"
      if (first) lines.push([])
      body.forEach((one, i) => {
        const head = i === 0 && first ? `▸ ${b.name}`.padEnd(NAME).slice(0, NAME) : ""
        lines.push([{ text: head.padEnd(NAME + 1), style: i === 0 && first ? bold : plain }, ...one])
      })
    } else if (row.t === "answered") {
      lines.push([])
      lines.push([{ text: " ◇ ", style: bold }, { text: COPY.asked(b.name, row.question), style: plain }, { text: ` · you said ${row.letter}, ${row.label}`, style: faint }])
    } else if (row.t === "decided") {
      lines.push([])
      lines.push([{ text: " ◇ ", style: bold }, { text: COPY.decided(row.allow, row.what), style: plain }])
      lines.push([pad(3), { text: `╰ ${truncate(row.detail.split("\n")[0] ?? "", width - 6)}`, style: faint }])
    }
  })
  return lines
}

let welcomeAt = -1

// ---------------------------------------------------------------- the screen

function view(frame: Frame) {
  now = frame.time
  tick()
  autoplay()

  const s = frame.styles
  const faint = s.style({ dim: true })
  const bold = s.style({ bold: true })
  const plain = s.style({})
  const { columns, rows } = frame.rect
  const b = bot()
  if (b.unread && b.id === state.active && !state.view) b.unread = false

  const pending = b.pending
  const commands = state.draft.startsWith("/") ? matchCommands(state.draft) : []
  const stripRows = commands.length ? Math.min(7, commands.length) : stripHeight(columns)
  const askRows = pending ? (pending.kind === "approval" ? 4 + pending.detail.split("\n").length : 3 + pending.choices.length) : 0
  const working = !!(b.run || b.sending)
  const spinRows = working && !pending ? 1 : 0

  Textarea.Root(
    frame,
    {
      id: "message",
      label: "Prompt",
      value: state.draft,
      placeholder: pending?.kind === "question" ? COPY.answerPlaceholder : COPY.placeholder(b.name),
      onValueChange: (value) => {
        state.manual = true
        state.idle = now
        if (value === "?" && state.draft === "") return openView("keys")
        state.draft = value
        state.command = 0
      },
      onSubmit: (value) => submit(b, value),
    },
    (root) => {
      const inputRows = Math.min(4, Math.max(1, root.api.rows(Math.max(10, columns - 30))))
      const bottom = askRows + spinRows + 1 + inputRows + stripRows
      const chat = { x: 0, y: 0, columns, rows: Math.max(1, rows - bottom) }
      let y = chat.y + chat.rows

      // The input first: it has the focus when nothing else asks for it.
      const ruleY = y + askRows + spinRows
      const inputY = ruleY + 1
      text(frame, 1, inputY, "›", pending || working ? faint : bold)
      const hint = state.view ? "esc comes back" : pending ? (pending.kind === "approval" ? "←→ enter · nothing happens until you press" : "A B C, or ↑ ↓ and enter") : "/ commands · ? keys"
      const hintW = widthOf(hint) + 1
      Textarea.Field(root, { x: 3, y: inputY, columns: Math.max(8, columns - 4 - hintW - 1), rows: inputRows })
      text(frame, columns - hintW, inputY, hint, faint)

      // The chat, or the one view that took its place.
      if (state.view) drawView(frame, chat, b)
      else {
        const starts: number[] = []
        const lines = transcript(frame, b, chat.columns - 2, starts)
        // As in Bark Code, the chat sits on the input: a short conversation starts at the bottom.
        const lift = Math.max(0, chat.rows - lines.length)
        if (lift) {
          lines.unshift(...Array.from({ length: lift }, (): Line => []))
          for (let i = 0; i < starts.length; i++) if (starts[i] !== undefined) starts[i] = (starts[i] as number) + lift
          if (welcomeAt >= 0) welcomeAt += lift
        }
        ScrollArea.Root(
          frame,
          { id: `transcript-${b.id}`, label: "Conversation transcript", total: lines.length, stickToEnd: true },
          (area) => {
            if (state.reveal >= 0 && state.revealAt === -1) {
              area.api.scrollTo(Math.max(0, (starts[state.reveal] ?? 0) - 1))
              state.revealAt = now
            }
            ScrollArea.Viewport(area, { ...chat, x: 1, columns: chat.columns - 1 }, (viewport) => {
              const offset = viewport.api.offset()
              drawLines(frame, viewport.rect, lines, offset)
              // The mark is drawn whole or not at all: no stitch is left behind as it scrolls off.
              const markY = viewport.rect.y + welcomeAt - offset
              if (welcomeAt >= 0 && markY >= viewport.rect.y && markY + MARK_ROWS <= viewport.rect.y + viewport.rect.rows) drawMark(frame, 3, markY, viewport.rect)
            })
          },
        )
      }

      // The ask: plain lines over the rule, in place of nothing (J10, J11).
      if (pending) drawAsk(frame, { x: 1, y: y + 1, columns: columns - 2, rows: askRows - 1 }, b)
      y += askRows

      // The spinner: the knitted row and the bot's own words for the turn, only while it works.
      if (spinRows) {
        const words = b.sending ? COPY.sending : b.label ?? COPY.working(b.name)
        const secs = b.run ? Math.max(0, Math.floor((now - b.run.sent) / 1000)) : 0
        drawLines(frame, { x: 0, y, columns, rows: 1 }, [[...knitting(frame), { text: words.replace(/…$/, "") + "…", style: plain }, { text: ` (${secs}s · `, style: faint }, { text: "ctrl+x", style: bold }, { text: " stops, a demo)", style: faint }]], 0)
      }

      // The one rule, with a toast or a key chip at its right end.
      rule(frame, 0, ruleY, columns)
      const toast = toastOf(b)
      if (toast) {
        const t = ` ${toast.text} `
        text(frame, columns - widthOf(t) - 2, ruleY, t, toast.chip ? s.style({ inverse: true, bold: true }) : bold)
      }

      const stripY = inputY + inputRows
      if (commands.length) drawCommands(frame, { x: 1, y: stripY, columns: columns - 2, rows: stripRows }, commands)
      else drawStrip(frame, { x: 0, y: stripY, columns, rows: stripRows })
    },
  )

  if (state.focusAsk && b.pending && !state.view) {
    state.focusAsk = false
    state.focus = "ask/content"
  }
  if (state.focus) {
    frame.focused = state.focus
    state.focus = ""
    frame.redraw()
  }
  if (!state.view && !b.pending && frame.focused !== "message/field" && !frame.focused.startsWith("transcript")) {
    frame.focused = "message/field"
  }
  void bold
}

function toastOf(b: Bot): { text: string; chip?: boolean } | null {
  if (state.chip && now - state.chipAt < 1300) return { text: state.chip, chip: true }
  if (state.note && now - state.noteAt < 4000) return { text: state.note }
  if (b.pending) return { text: `◇ ${b.name} asks you` }
  if (b.status === COPY.replied(b.name) && now - b.statusAt < 4000) return { text: `✓ ${b.status}` }
  return null
}

function stripHeight(columns: number) {
  const per = Math.max(1, Math.min(4, Math.floor(columns / 19)))
  return Math.min(3, Math.ceil(bots.length / per))
}

/** The bots, under the input: one line, at most three; each a mark, a name and a few words. */
function drawStrip(frame: Frame, rect: Rect) {
  const s = frame.styles
  const faint = s.style({ dim: true })
  const per = Math.max(1, Math.min(4, bots.length, Math.floor(rect.columns / 19)))
  const slot = Math.min(40, Math.floor(rect.columns / per))
  bots.slice(0, per * rect.rows).forEach((one, index) => {
    const x = rect.x + (index % per) * slot
    const y = rect.y + Math.floor(index / per)
    const m = markOf(one)
    const current = one.id === state.active
    let at = text(frame, x, y, current ? "›" : " ", s.style({ bold: true }))
    at = text(frame, at, y, `${m.glyph} `, m.red ? s.style({ fg: 1 }) : m.loud ? s.style({ bold: true }) : faint)
    at = text(frame, at, y, one.name, current || m.loud ? s.style({ bold: true }) : s.style({}))
    const words = ` ${m.words}`
    text(frame, at, y, truncate(words, Math.max(0, x + slot - at - 1)), m.red ? s.style({ fg: 1 }) : faint)
  })
  if (bots.length > per * rect.rows) text(frame, rect.x + rect.columns - 12, rect.y + rect.rows - 1, `+${bots.length - per * rect.rows} more`, faint)
}

function drawAsk(frame: Frame, rect: Rect, b: Bot) {
  const pending = b.pending
  if (!pending) return
  const s = frame.styles
  const faint = s.style({ dim: true })
  const bold = s.style({ bold: true })
  const plain = s.style({})
  const head = pending.kind === "approval" ? COPY.asks(b.name, pending.what) : COPY.asked(b.name, pending.question)
  text(frame, rect.x, rect.y, "◇ ", bold)
  text(frame, rect.x + 2, rect.y, head, bold, rect)
  const items =
    pending.kind === "approval"
      ? [
          { value: "deny", label: "Deny" },
          { value: "allow", label: "Allow" },
        ]
      : pending.choices.map((one, index) => ({ value: one, label: `${LETTERS[index]} ${one}` }))
  let y = rect.y + 1
  if (pending.kind === "approval") {
    for (const line of pending.detail.split("\n")) text(frame, rect.x + 2, y++, `$ ${line}`, faint, rect)
  }
  const listY = y
  Listbox.Root(
    frame,
    {
      id: "ask",
      label: head,
      items,
      highlighted: state.askAt,
      onHighlight: (value) => {
        state.askAt = value
        state.manual = true
        state.idle = now
      },
      onValueChange: (value) => answer(b, value),
    },
    (listbox) =>
      Listbox.Content(listbox, { x: rect.x, y: listY, columns: rect.columns, rows: pending.kind === "approval" ? 1 : items.length }, (root) => {
        const lit = root.api.current()
        if (pending.kind === "approval") {
          let x = rect.x + 2
          for (const item of items) {
            const on = item.value === lit
            Listbox.Item(root, { x, y: listY, columns: item.label.length + 4, rows: 1 }, () => {}, item)
            text(frame, x, listY, on ? "› " : "  ", bold)
            text(frame, x + 2, listY, item.label, on ? bold : faint)
            x += item.label.length + 6
          }
        } else {
          pending.choices.forEach((choice, index) => {
            const item = items[index]
            if (!item) return
            const on = item.value === lit
            const yy = listY + index
            Listbox.Item(root, { x: rect.x, y: yy, columns: rect.columns, rows: 1 }, () => {}, item)
            text(frame, rect.x, yy, on ? " › " : "   ", bold)
            text(frame, rect.x + 3, yy, `${LETTERS[index]}. `, on ? plain : faint)
            text(frame, rect.x + 6, yy, choice, on ? bold : plain)
          })
        }
      }),
  )
  const help = pending.kind === "approval" ? "←→ and enter · esc means Deny" : "A B C, or ↑ ↓ and enter · or type your answer below"
  text(frame, rect.x + 2, rect.y + rect.rows - 1, help, faint, rect)
}

// ---------------------------------------------------------------- commands, one list under the input

interface Command {
  name: string
  does: string
  run: (b: Bot) => void
}

const COMMANDS: Command[] = [
  { name: "/prompts", does: "the oracle's recorded prompts; enter sends one", run: () => openView("prompts") },
  { name: "/activity", does: "Suggested, Computer, Voice chat and Turns", run: () => openView("activity") },
  { name: "/library", does: "what the bot saved or was sent, newest first", run: () => openView("library") },
  { name: "/bots", does: "every bot; enter opens one", run: () => openView("bots") },
  { name: "/new", does: "Create new Bot", run: () => openView("newbot") },
  { name: "/rename", does: "name this bot (a “Renamed to …” line marks it)", run: () => openView("rename") },
  { name: "/settings", does: "General, Computer, Permissions…", run: () => openView("settings") },
  { name: "/voice", does: "the voice and its speed", run: () => openView("voice") },
  { name: "/language", does: "the voice chat's language", run: () => openView("language") },
  { name: "/apps", does: "Connect apps, and bot templates", run: () => openView("apps") },
  { name: "/routine", does: "Create a routine", run: (b) => note(COPY.routineNote) },
  { name: "/stop", does: "stop the running reply (a demo: the oracle has none, 0012)", run: (b) => void stop(b) },
  { name: "/keys", does: "what every key does", run: () => openView("keys") },
]

function matchCommands(draft: string) {
  const q = draft.slice(1).toLowerCase().split(/\s/)[0] ?? ""
  return COMMANDS.filter((c) => c.name.slice(1).startsWith(q))
}

function drawCommands(frame: Frame, rect: Rect, list: Command[]) {
  const s = frame.styles
  const at = Math.min(state.command, list.length - 1)
  list.slice(0, rect.rows).forEach((c, i) => {
    const on = i === at
    text(frame, rect.x, rect.y + i, on ? "›" : " ", s.style({ bold: true }))
    text(frame, rect.x + 2, rect.y + i, c.name.padEnd(12), on ? s.style({ bold: true }) : s.style({}))
    text(frame, rect.x + 15, rect.y + i, truncate(c.does, rect.columns - 16), s.style({ dim: true }))
  })
}

function submit(b: Bot, value: string) {
  const words = value.trim()
  state.manual = true
  state.idle = now
  if (!words) return
  if (words.startsWith("/")) {
    const list = matchCommands(words)
    const c = list[Math.min(state.command, list.length - 1)]
    state.draft = ""
    if (c) c.run(b)
    else note(`No command ${words}`)
    return
  }
  if (b.pending?.kind === "question") {
    const at = LETTERS.indexOf(words.toUpperCase())
    const choice =
      (words.length === 1 && at >= 0 ? b.pending.choices[at] : undefined) ??
      b.pending.choices.find((one) => one.toLowerCase() === words.toLowerCase())
    if (choice) {
      state.draft = ""
      return answer(b, choice)
    }
  }
  if (b.run || b.pending || b.sending) return note(`${b.name} is busy`)
  state.draft = ""
  send(b, words)
}

// ---------------------------------------------------------------- views: one at a time, in the chat's place

type View = "" | "prompts" | "activity" | "library" | "bots" | "newbot" | "rename" | "settings" | "voice" | "language" | "apps" | "keys"

const FIRST: Record<string, string> = {
  prompts: "prompts/content",
  activity: "activity/content",
  library: "library/field",
  bots: "bots/content",
  newbot: "new-name/field",
  rename: "rename/field",
  settings: "settings-sections/content",
  voice: "voices/content",
  language: "languages/content",
  apps: "apps-search/field",
  keys: "message/field",
}

function openView(which: View) {
  state.view = which
  state.manual = true
  state.idle = now
  state.draft = ""
  state.query = ""
  if (which === "newbot") {
    state.newName = ""
    state.newFirst = ""
  }
  if (which === "rename") state.nameDraft = bot().name
  state.focus = FIRST[which] ?? ""
}

function closeView() {
  state.view = ""
  state.focus = "message/field"
}

const TITLES: Record<string, string> = {
  prompts: "Recorded prompts",
  activity: "Activity",
  library: "Library",
  bots: "Bots",
  newbot: COPY.newBot,
  rename: "Bot name",
  settings: "Settings",
  voice: "Voice",
  language: "Language",
  apps: "Connect apps",
  keys: "Keys",
}

function drawView(frame: Frame, rect: Rect, b: Bot) {
  const s = frame.styles
  const faint = s.style({ dim: true })
  const inner = { x: 3, y: rect.y + 3, columns: Math.min(rect.columns - 6, 100), rows: rect.rows - 4 }
  const x = text(frame, 1, rect.y + 1, "▸ ", s.style({ bold: true }))
  const end = text(frame, x, rect.y + 1, TITLES[state.view] ?? "", s.style({ bold: true }))
  text(frame, end + 2, rect.y + 1, `${b.name} · esc comes back`, faint)
  const v = state.view
  if (v === "prompts") drawPrompts(frame, inner, b)
  else if (v === "activity") drawActivity(frame, inner, b)
  else if (v === "library") drawLibrary(frame, inner, b)
  else if (v === "bots") drawBots(frame, inner)
  else if (v === "newbot") drawNewBot(frame, inner)
  else if (v === "rename") drawRename(frame, inner, b)
  else if (v === "settings") drawSettings(frame, inner, b)
  else if (v === "voice") drawVoice(frame, inner, b)
  else if (v === "language") drawLanguage(frame, inner, b)
  else if (v === "apps") drawApps(frame, inner)
  else if (v === "keys") drawKeys(frame, inner)
}

function row2(frame: Frame, rect: Rect, y: number, left: string, right: string, on: boolean, rightStyle?: number) {
  const s = frame.styles
  text(frame, rect.x - 2, y, on ? "›" : " ", s.style({ bold: true }))
  text(frame, rect.x, y, truncate(left, rect.columns - widthOf(right) - 2), on ? s.style({ bold: true }) : s.style({}))
  text(frame, rect.x + rect.columns - widthOf(right), y, right, rightStyle ?? s.style({ dim: true }))
}

function drawPrompts(frame: Frame, rect: Rect, b: Bot) {
  const faint = frame.styles.style({ dim: true })
  text(frame, rect.x, rect.y, "Each plays its oracle trace at its recorded times; enter sends it to the open bot.", faint, rect)
  const area = { ...rect, y: rect.y + 2, rows: rect.rows - 2 }
  Listbox.Root(
    frame,
    {
      id: "prompts",
      label: "Recorded prompts",
      items: RECORDED.map((r) => ({ value: r.id, label: r.prompt })),
      onValueChange: (value) => {
        const rec = RECORDED.find((r) => r.id === value)
        closeView()
        if (!rec) return
        if (b.run || b.pending || b.sending) return note(`${b.name} is busy`)
        send(b, rec.prompt, rec)
      },
    },
    (listbox) =>
      Listbox.Content(listbox, area, (root) => {
        const lit = root.api.current()
        RECORDED.forEach((rec, i) => {
          const y = area.y + i
          if (y >= area.y + area.rows) return
          Listbox.Item(root, { x: area.x, y, columns: area.columns, rows: 1 }, () => {}, { value: rec.id, label: rec.prompt })
          const last = Math.max(...rec.replies.map((r) => r.t), rec.ask?.at ?? 0)
          row2(frame, area, y, rec.prompt, `${rec.version} · ${(last / 1000).toFixed(1)}s`, lit === rec.id)
        })
      }),
  )
}

function drawActivity(frame: Frame, rect: Rect, b: Bot) {
  const s = frame.styles
  const faint = s.style({ dim: true })
  type R = { value: string; head?: string; left: string; right: string; rightStyle?: number; sub?: string }
  const rows: R[] = []
  if (!b.suggestedHidden) {
    rows.push({ value: "routine", head: "Suggested", left: "◷ Create a routine", right: "" })
    rows.push({ value: "hide", left: "Hide", right: "" })
  }
  const busy = b.computer === "Working" || b.computer === "Waking up…"
  rows.push({
    value: "computer",
    head: "Computer",
    left: "Bot's computer",
    right: `${b.computer}${b.online || !b.lastOpened ? "" : ` · Last opened ${b.lastOpened}`}`,
    rightStyle: b.computer === "Unreachable" ? s.style({ fg: 1 }) : busy ? s.style({}) : faint,
  })
  rows.push({ value: "voice", head: "Voice chat", left: "Voice", right: `${b.voice} ${speedText(b.speed)}` })
  rows.push({ value: "language", left: "Language", right: b.language })
  b.turns.forEach((turn, i) => rows.push({ value: `turn:${i}`, head: i === 0 ? "Turns" : undefined, left: `${turn.when} · ${turn.took}`, right: "", sub: turn.words }))
  Listbox.Root(
    frame,
    {
      id: "activity",
      label: "Activity",
      items: rows.map((r) => ({ value: r.value, label: r.left })),
      onValueChange: (value) => activity(b, value),
    },
    (listbox) =>
      Listbox.Content(listbox, rect, (root) => {
        const lit = root.api.current()
        let y = rect.y
        for (const r of rows) {
          if (r.head) {
            if (y > rect.y) y++
            if (y >= rect.y + rect.rows) break
            text(frame, rect.x, y++, r.head, faint)
          }
          if (y >= rect.y + rect.rows) break
          Listbox.Item(root, { x: rect.x, y, columns: rect.columns, rows: r.sub ? 2 : 1 }, () => {}, { value: r.value, label: r.left })
          row2(frame, rect, y, r.left, r.right, lit === r.value, r.rightStyle)
          y++
          if (r.sub) text(frame, rect.x, y++, truncate(r.sub, rect.columns), faint)
          if (r.value === "routine" && b.routineNoted) text(frame, rect.x + 2, y++, COPY.routineNote, faint, rect)
        }
      }),
  )
}

function activity(b: Bot, value: string) {
  state.manual = true
  if (value === "routine") b.routineNoted = true
  else if (value === "hide") b.suggestedHidden = true
  else if (value === "computer") {
    state.section = "Computer"
    openView("settings")
  } else if (value === "voice") openView("voice")
  else if (value === "language") openView("language")
  else if (value.startsWith("turn:")) {
    const turn = b.turns[Number(value.slice(5))]
    if (turn) reveal(b, turn.row)
  }
}

/** Shows a message in the conversation, as a Turns row or a Library item does (reveal.ts). */
function reveal(b: Bot, row: number) {
  state.view = ""
  state.reveal = row
  state.revealAt = -1
  state.focus = `transcript-${b.id}/viewport`
}

interface LibraryItem {
  name: string
  kind: string
  when: string
  row: number
}

/** The Library: what the bot saved or was sent, newest first (J09). */
function libraryOf(b: Bot) {
  const items: LibraryItem[] = []
  b.rows.forEach((row, index) => {
    if (row.t === "file") items.push({ name: row.name, kind: "File", when: row.at, row: index })
    if (row.t === "pictures") for (const name of row.names) items.push({ name, kind: "Picture", when: row.at, row: index })
  })
  return items.reverse()
}

function drawLibrary(frame: Frame, rect: Rect, b: Bot) {
  const faint = frame.styles.style({ dim: true })
  const q = state.query.trim().toLowerCase()
  const all = libraryOf(b)
  const shown = all.filter((one) => !q || one.name.toLowerCase().includes(q))
  text(frame, rect.x, rect.y, `Library, ${all.length} ${all.length === 1 ? "item" : "items"}`, faint)
  text(frame, rect.x, rect.y + 1, "/", faint)
  Input.Root(
    frame,
    { id: "library", label: "Search", value: state.query, placeholder: "Search", onValueChange: (value) => (state.query = value) },
    (root) => Input.Field(root, { x: rect.x + 2, y: rect.y + 1, columns: Math.min(40, rect.columns - 2), rows: 1 }),
  )
  const list = { x: rect.x, y: rect.y + 3, columns: Math.min(rect.columns, 72), rows: rect.rows - 3 }
  if (shown.length === 0) {
    text(frame, rect.x, list.y, q ? COPY.noMatches(state.query.trim()) : COPY.libraryEmpty, faint, rect)
    return
  }
  Table.Root(
    frame,
    {
      id: "library-table",
      label: "Library",
      columns: [
        { label: "Name" },
        { label: "Kind", width: 8 },
        { label: "When", width: 14, align: "right" },
      ],
      rows: shown.map((one, index) => ({ value: `${index}`, cells: [one.name, one.kind, one.when.replace(/^Today /, "")] })),
      highlighted: state.libraryAt,
      onHighlight: (value) => (state.libraryAt = value),
      onValueChange: (value) => {
        const item = shown[Number(value)]
        if (item) reveal(b, item.row)
      },
    },
    (root) => Table.Content(root, { ...list, rows: Math.min(list.rows, shown.length + 1) }),
  )
  text(frame, rect.x, Math.min(rect.y + rect.rows - 1, list.y + shown.length + 2), "enter shows it in the conversation", faint)
}

function drawBots(frame: Frame, rect: Rect) {
  Listbox.Root(
    frame,
    {
      id: "bots",
      label: "Bots",
      items: bots.map((one) => ({ value: one.id, label: one.name })),
      onValueChange: (value) => {
        openBot(value)
        closeView()
      },
    },
    (listbox) =>
      Listbox.Content(listbox, rect, (root) => {
        const lit = root.api.current()
        bots.forEach((one, i) => {
          const y = rect.y + i
          if (y >= rect.y + rect.rows) return
          Listbox.Item(root, { x: rect.x, y, columns: rect.columns, rows: 1 }, () => {}, { value: one.id, label: one.name })
          const m = markOf(one)
          row2(frame, rect, y, `${m.glyph} ${one.name}${one.main ? " · Main Bot" : ""}`, `${m.words}${i < 9 ? `   alt+${i + 1}` : ""}`, lit === one.id, m.red ? frame.styles.style({ fg: 1 }) : undefined)
        })
      }),
  )
}

function openBot(id: string) {
  state.active = id
  state.reveal = -1
  state.query = ""
  bot(id).unread = false
}

function drawNewBot(frame: Frame, rect: Rect) {
  const faint = frame.styles.style({ dim: true })
  text(frame, rect.x, rect.y, "Bot name", faint)
  Input.Root(
    frame,
    { id: "new-name", label: "Bot name", value: state.newName, placeholder: "Bot", onValueChange: (v) => (state.newName = v), onSubmit: () => (state.focus = "new-first/field") } as Parameters<typeof Input.Root>[1],
    (root) => Input.Field(root, { x: rect.x, y: rect.y + 1, columns: Math.min(40, rect.columns), rows: 1 }),
  )
  text(frame, rect.x, rect.y + 3, "First message", faint)
  Input.Root(
    frame,
    {
      id: "new-first",
      label: "First message",
      value: state.newFirst,
      placeholder: COPY.firstMessage,
      onValueChange: (v) => (state.newFirst = v),
      onSubmit: () => {
        createBot(state.newName.trim() || "Bot", state.newFirst.trim())
        closeView()
      },
    } as Parameters<typeof Input.Root>[1],
    (root) => Input.Field(root, { x: rect.x, y: rect.y + 4, columns: Math.min(72, rect.columns), rows: 1 }),
  )
  text(frame, rect.x, rect.y + 6, "enter on the first message creates it · tab moves", faint, rect)
}

/** Create (create-oracle trace): Creating…, the bot opens, it greets you; or your first message goes. */
function createBot(name: string, first: string) {
  const b = makeBot(`bot-${bots.length}-${Math.floor(now)}`, name, { status: COPY.creating, computer: "Asleep" })
  bots.push(b)
  note(COPY.creating)
  later(b, CREATE.opens - CREATE.creating, (x) => {
    openBot(x.id)
    x.status = ""
    x.rows.push({ t: "time", text: `Today ${clock()}` })
    if (first) send(x, first)
  })
  if (!first) {
    later(b, CREATE.greets - CREATE.creating, (x) => {
      x.rows.push({ t: "assistant", text: CREATE.greeting.text })
      replied(x)
    })
  }
}

function drawRename(frame: Frame, rect: Rect, b: Bot) {
  const faint = frame.styles.style({ dim: true })
  Input.Root(
    frame,
    {
      id: "rename",
      label: "Bot name",
      value: state.nameDraft ?? b.name,
      onValueChange: (v) => (state.nameDraft = v),
      onSubmit: (value: string) => {
        rename(b, value)
        closeView()
      },
    } as Parameters<typeof Input.Root>[1],
    (root) => Input.Field(root, { x: rect.x, y: rect.y, columns: Math.min(40, rect.columns), rows: 1 }),
  )
  text(frame, rect.x, rect.y + 2, "enter saves · esc puts the old name back", faint, rect)
}

function rename(b: Bot, value: string) {
  const next = value.trim()
  state.nameDraft = null
  if (!next || next === b.name) return
  b.name = next
  b.rows.push({ t: "system", text: COPY.renamed(next) })
}

function drawSettings(frame: Frame, rect: Rect, b: Bot) {
  const s = frame.styles
  const faint = s.style({ dim: true })
  const bold = s.style({ bold: true })
  const plain = s.style({})
  const sections = Object.keys(SETTINGS)
  const left = { x: rect.x, y: rect.y, columns: 20, rows: sections.length }
  Listbox.Root(
    frame,
    {
      id: "settings-sections",
      label: "Settings sections",
      items: sections.map((one) => ({ value: one, label: one })),
      value: state.section,
      highlighted: state.section,
      activation: "automatic",
      onHighlight: (v) => (state.section = v),
      onValueChange: (v) => (state.section = v),
    },
    (listbox) =>
      Listbox.Content(listbox, left, (root) => {
        sections.forEach((one, i) => {
          Listbox.Item(root, { x: left.x, y: left.y + i, columns: left.columns, rows: 1 }, () => {}, { value: one, label: one })
          const on = one === state.section
          text(frame, left.x - 2, left.y + i, on && root.focused ? "›" : " ", bold)
          text(frame, left.x, left.y + i, one, on ? bold : faint)
        })
      }),
  )
  const right = { x: rect.x + 24, y: rect.y, columns: Math.min(rect.columns - 24, 70), rows: rect.rows }
  let y = right.y
  if (state.section === "Computer") {
    const starting = state.starting && now - state.starting < 1500
    const word = b.online ? "Online now" : starting ? "Checking…" : `Unreachable${b.lastOpened ? ` · Last opened ${b.lastOpened}` : ""}`
    text(frame, right.x, y, "Bot's computer", plain)
    if (widthOf(word) + 16 > right.columns) y++
    text(frame, right.x + right.columns - widthOf(word), y, word, b.online ? plain : starting ? plain : s.style({ fg: 1 }))
    y++
    if (!b.online) {
      Listbox.Root(
        frame,
        {
          id: "start-host",
          label: "Start the computer",
          items: [{ value: "start", label: COPY.hostHint }],
          onValueChange: () => {
            state.starting = now
            later(b, 1500, (x) => {
              x.online = true
              x.lastOpened = ""
              x.computer = "Asleep"
              note(`✓ ${x.name}'s computer is Online now`)
            })
          },
        },
        (listbox) =>
          Listbox.Content(listbox, { x: right.x, y, columns: right.columns, rows: 1 }, (root) => {
            Listbox.Item(root, { x: right.x, y, columns: right.columns, rows: 1 }, () => {}, { value: "start", label: COPY.hostHint })
            text(frame, right.x - 2, y, root.focused ? "›" : " ", bold)
            text(frame, right.x, y, COPY.hostHint, root.focused ? bold : plain)
            text(frame, right.x + widthOf(COPY.hostHint) + 2, y, "(a demo: enter starts it)", faint)
          }),
      )
      y++
    }
    y++
  }
  for (const group of SETTINGS[state.section] ?? []) {
    if (y >= right.y + right.rows) break
    if (group.group) text(frame, right.x, y++, group.group, faint)
    for (const [k, v] of group.rows) {
      if (y >= right.y + right.rows) break
      text(frame, right.x, y, truncate(k, right.columns - widthOf(v) - 2), plain)
      text(frame, right.x + right.columns - widthOf(v), y, v, faint)
      y++
    }
    y++
  }
  if (state.section === "Vault" || state.section === "Usage & billing") text(frame, right.x, Math.min(y, right.y + right.rows - 1), "A demo: nothing behind this page.", faint)
  text(frame, rect.x, rect.y + sections.length + 1, "↑ ↓ sections · tab moves", faint)
}

function drawVoice(frame: Frame, rect: Rect, b: Bot) {
  const s = frame.styles
  const faint = s.style({ dim: true })
  const bold = s.style({ bold: true })
  const track = Math.min(32, rect.columns - 20)
  const steps = Array.from({ length: 16 }, (_, i) => (0.5 + i / 10).toFixed(1))
  text(frame, rect.x, rect.y, "Speed", faint)
  Tabs.Root(
    frame,
    {
      id: "speed",
      label: "Speed",
      items: steps.map((v) => ({ value: v, label: `${v}x` })),
      value: b.speed.toFixed(1),
      loop: false,
      onValueChange: (value) => (b.speed = Number(value)),
    },
    (root) =>
      Tabs.List(root, { x: rect.x + 7, y: rect.y, columns: track, rows: 1 }, (list) => {
        const at = Math.round(((b.speed - 0.5) / 1.5) * (track - 1))
        // The slider as a knitted row: done stitches ▀▄, the rest a faint line.
        for (let i = 0; i < track; i++) {
          const glyph = i === at ? "●" : i < at ? (i % 2 ? "▄" : "▀") : "─"
          text(frame, rect.x + 7 + i, rect.y, glyph, i <= at ? (list.focused ? bold : s.style({})) : faint)
        }
      }),
  )
  text(frame, rect.x + 8 + track, rect.y, speedText(b.speed), bold)
  text(frame, rect.x, rect.y + 1, "←→ the speed · tab · ↑ ↓ a voice · enter picks it", faint)
  const area = { x: rect.x, y: rect.y + 3, columns: Math.min(rect.columns, 60), rows: rect.rows - 3 }
  Listbox.Root(
    frame,
    {
      id: "voices",
      label: "Voice",
      items: VOICES.map(([name]) => ({ value: name, label: name })),
      value: b.voice,
      defaultHighlighted: b.voice,
      onValueChange: (value) => {
        b.voice = value
        note(`Voice: ${value} ${speedText(b.speed)}`)
        closeView()
      },
    },
    (listbox) =>
      Listbox.Content(listbox, area, (root) => {
        const lit = root.api.current()
        const index = Math.max(0, VOICES.findIndex(([name]) => name === lit))
        const offset = Math.max(0, Math.min(index - Math.floor(area.rows / 2), VOICES.length - area.rows))
        VOICES.slice(offset, offset + area.rows).forEach(([name, line], i) => {
          const y = area.y + i
          Listbox.Item(root, { x: area.x, y, columns: area.columns, rows: 1 }, () => {}, { value: name, label: name })
          text(frame, area.x - 2, y, name === lit && root.focused ? "›" : " ", bold)
          text(frame, area.x, y, `${name === b.voice ? "◆" : "◌"} ${name.padEnd(9)}`, name === b.voice || name === lit ? bold : s.style({}))
          text(frame, area.x + 13, y, line, faint)
        })
      }),
  )
}

function drawLanguage(frame: Frame, rect: Rect, b: Bot) {
  const area = { ...rect, columns: Math.min(rect.columns, 40) }
  Listbox.Root(
    frame,
    {
      id: "languages",
      label: "Language",
      items: LANGUAGES.map((one) => ({ value: one, label: one })),
      value: b.language,
      defaultHighlighted: b.language,
      onValueChange: (value) => {
        b.language = value
        closeView()
      },
    },
    (listbox) =>
      Listbox.Content(listbox, area, (root) => {
        const lit = root.api.current()
        const index = Math.max(0, LANGUAGES.indexOf(lit))
        const offset = Math.max(0, Math.min(index - Math.floor(area.rows / 2), LANGUAGES.length - area.rows))
        LANGUAGES.slice(offset, offset + area.rows).forEach((one, i) => {
          const y = area.y + i
          Listbox.Item(root, { x: area.x, y, columns: area.columns, rows: 1 }, () => {}, { value: one, label: one })
          row2(frame, area, y, one, one === b.language ? "✓" : "", one === lit)
        })
      }),
  )
}

function drawApps(frame: Frame, rect: Rect) {
  const s = frame.styles
  const faint = s.style({ dim: true })
  text(frame, rect.x, rect.y, "/", faint)
  Input.Root(
    frame,
    { id: "apps-search", label: "Search across apps and skills", value: state.query, placeholder: "Search across apps and skills", onValueChange: (v) => (state.query = v) },
    (root) => Input.Field(root, { x: rect.x + 2, y: rect.y, columns: Math.min(50, rect.columns - 2), rows: 1 }),
  )
  const words = state.query.toLowerCase().split(/\s+/).filter(Boolean)
  const holds = (texts: string[]) => words.every((w) => texts.some((t) => t.toLowerCase().includes(w)))
  type Entry = { value: string; label: string; head?: string; desc: string }
  const entries: Entry[] = []
  for (const section of APP_SECTIONS) {
    section.apps.filter((a) => holds([a.name, a.desc ?? "", a.category])).forEach((a, i) => entries.push({ value: `app:${a.name}`, label: a.name, desc: a.desc ?? a.category, head: i === 0 ? section.title : undefined }))
  }
  TEMPLATES.filter((t) => holds([t.name, t.does])).forEach((t, i) => entries.push({ value: `bot:${t.name}`, label: t.name, desc: t.does, head: i === 0 ? "Bot templates" : undefined }))
  const area = { x: rect.x, y: rect.y + 2, columns: Math.min(rect.columns, 80), rows: rect.rows - 2 }
  if (!entries.length) return void text(frame, area.x, area.y, COPY.noMatches(state.query.trim()), faint)
  const layout: { entry: Entry; y: number }[] = []
  let y = 0
  for (const entry of entries) {
    if (entry.head) y += y ? 2 : 1
    layout.push({ entry, y })
    y++
  }
  Listbox.Root(
    frame,
    {
      id: "apps",
      label: "Connect apps",
      items: entries.map((e) => ({ value: e.value, label: e.label })),
      onValueChange: (value) => {
        if (value.startsWith("bot:")) {
          const template = TEMPLATES.find((t) => `bot:${t.name}` === value)
          closeView()
          if (template) createBot(template.name, template.first)
        } else note(`${value.slice(4)}: app connectors wait for their own decision (0004)`)
      },
    },
    (listbox) =>
      Listbox.Content(listbox, area, (root) => {
        const lit = root.api.current()
        const at = layout.find((one) => one.entry.value === lit)?.y ?? 0
        const offset = Math.max(0, at - area.rows + 2)
        for (const { entry, y: row } of layout) {
          const top = area.y + row - offset
          if (entry.head && top - 1 >= area.y && top - 1 < area.y + area.rows) text(frame, area.x, top - 1, entry.head, faint)
          if (top < area.y || top >= area.y + area.rows) continue
          Listbox.Item(root, { x: area.x, y: top, columns: area.columns, rows: 1 }, () => {}, { value: entry.value, label: entry.label })
          row2(frame, area, top, `${entry.label}  `, entry.value.startsWith("bot:") ? "Create" : "Connect", lit === entry.value && root.focused)
          text(frame, area.x + widthOf(entry.label) + 2, top, truncate(entry.desc, area.columns - widthOf(entry.label) - 12), faint)
        }
      }),
  )
}

function drawKeys(frame: Frame, rect: Rect) {
  const s = frame.styles
  const faint = s.style({ dim: true })
  let y = rect.y
  text(frame, rect.x, y, "Here", faint)
  text(frame, rect.x + 14, y, "The oracle", faint)
  y += 2
  for (const group of SHORTCUTS) {
    if (y >= rect.y + rect.rows) break
    text(frame, rect.x, y++, truncate(group.group, rect.columns), s.style({ bold: true }))
    for (const [oracle, here, what] of group.rows) {
      if (y >= rect.y + rect.rows) break
      text(frame, rect.x, y, here, s.style({}))
      text(frame, rect.x + 14, y, oracle, faint)
      text(frame, rect.x + 26, y, truncate(what, rect.columns - 26), faint)
      y++
    }
    y++
  }
}

// ---------------------------------------------------------------- keys

function keys(key: Key, frame: Frame) {
  const b = bot()
  state.manual = true
  state.idle = now
  const commands = state.draft.startsWith("/") ? matchCommands(state.draft) : []
  if (commands.length && frame.focused === "message/field") {
    if (matchesShortcut(key, "down")) return (state.command = (state.command + 1) % commands.length), true
    if (matchesShortcut(key, "up")) return (state.command = (state.command - 1 + commands.length) % commands.length), true
    if (matchesShortcut(key, "escape")) return (state.draft = ""), true
  }
  if (matchesShortcut(key, "escape")) {
    if (state.view) return closeView(), true
    if (b.pending?.kind === "approval") return answer(b, "deny"), true
    if (frame.focused !== "message/field") return (state.focus = "message/field"), true
    return false
  }
  if (matchesShortcut(key, "ctrl+x")) return stop(b)
  if (matchesShortcut(key, "ctrl+p")) return openView("prompts"), true
  if (matchesShortcut(key, "ctrl+g")) return openView("settings"), true
  if (matchesShortcut(key, "ctrl+o")) return openView(state.view === "activity" ? "" : "activity"), true
  if (matchesShortcut(key, "ctrl+b")) return openView("bots"), true
  if (matchesShortcut(key, "ctrl+n")) return openView("newbot"), true
  if (matchesShortcut(key, "ctrl+t")) return openView("apps"), true
  if ((key.ctrl && ["", "\x7f", "/", "_", "7"].includes(key.base)) || matchesShortcut(key, "f1")) return openView("keys"), true
  if (key.alt && /^[1-9]$/.test(key.base ?? key.name)) {
    const target = bots[Number(key.base ?? key.name) - 1]
    if (target) {
      openBot(target.id)
      closeView()
    }
    return true
  }
  if (frame.focused.startsWith("ask/") && b.pending?.kind === "approval" && (matchesShortcut(key, "left") || matchesShortcut(key, "right"))) {
    state.askAt = state.askAt === "allow" ? "deny" : "allow"
    return true
  }
  // ↓ from an empty Prompt goes to the next bot in the strip, ↑ brings back the last message.
  if (frame.focused === "message/field" && state.draft === "" && !state.view) {
    if (matchesShortcut(key, "up")) {
      const last = b.sentHistory[b.sentHistory.length - 1]
      if (last) state.draft = last
      return true
    }
  }
  return false
}

export const options: AppOptions = { view, keys, theme, mouse: true, fps: 30 }

/** For the snapshots: start again from the top. */
export function reset() {
  bots = makeBots()
  Object.assign(state, { active: "oracle", draft: "", manual: false, idle: 0, script: 0, view: "", command: 0 })
  timers.length = 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runApp(options)
}
