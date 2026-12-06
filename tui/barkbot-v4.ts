// BarkBot in the terminal: a demo that plays the oracle's recorded turns, in the house's terminal hand.
//
// BarkBot is an AI agent with its own computer. You talk to it here; it works on a machine of
// its own and shows its work. This demo has no connection to anything: no chat host, no
// Barkpark, no token, no network. What it plays comes from the barkbot repo (data.ts says
// where): the prompts the oracle recipes sent, each turn's recorded timing, the cards, and the
// app's own words. The oracle's reply text is never kept, so replies are our words at the
// recorded length, and the screen says so.
//
//
// The look: the real app's layout (the rail of bots, the conversation in bubbles, the composer, the
// details panel), set in the house's hand: ink first, the knit's stepped corners on bubbles, cards and
// panels, BarkBot's own dog (mark-barkbot) with its one rose tongue stitch, a type hierarchy of weight
// and dim in place of borders, and the supervision panel's craft for figures and charts. From Bark Code
// only its knitted spinner, its state marks and a quiet key line. `--look code` runs the Bark Code pass.
import { pathToFileURL } from "node:url"
import {
  type AppOptions,
  center,
  createMarkdown,
  createSpring,
  Dialog,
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
  split,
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
  primary: { fg: "#5a5a5a" },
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
  sentHistory: string[]
  activity: number[]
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
    sentHistory: [],
    activity: Array.from({ length: 120 }, () => 0),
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
  panel: null as boolean | null,
  tab: "activity",
  query: "",
  overlay: "" as "" | "settings" | "apps" | "voice" | "language" | "newbot" | "goto" | "shortcuts" | "prompts",
  section: "Computer",
  settingsQuery: "",
  appsQuery: "",
  gotoQuery: "",
  newName: "",
  newFirst: "",
  askAt: "",
  focusAsk: false,
  focus: "",
  activityAt: "",
  rail: "oracle",
  libraryAt: "",
  note: "",
  noteAt: 0,
  reveal: -1,
  revealAt: 0,
  starting: 0,
  history: -1,
  nameDraft: "" as string | null,
  lastSample: 0,
}
const panelOpen = createSpring(0, { stiffness: 260, damping: 28 })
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
  b.status = COPY.replied(b.name)
  if (b.id !== state.active) b.unread = true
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
  if (state.active !== "oracle" || state.overlay) return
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
    answer(b, target)
    state.manual = false
  }
}

// ---------------------------------------------------------------- drawing helpers


/** The computer's activity, a sample a quarter second: busy while it works, a little while waking, flat asleep. */
function sample(b: Bot) {
  const last = b.activity[b.activity.length - 1] ?? 0
  const goal =
    b.computer === "Working" ? (b.run ? 0.45 + Math.random() * 0.5 : 0.2) : b.computer === "Waking up…" ? 0.3 + Math.random() * 0.15 : b.computer === "Waiting for you" ? 0.08 : 0.02 * Math.random()
  b.activity.push(last + (goal - last) * 0.5)
  b.activity.shift()
}


// ---------------------------------------------------------------- the house's hand
// Chrome is ink: greys on the ground, the panel's ladder (barkpark-supervision panel, panel-tui).
// Colour means a state (red Unreachable) and nothing else; the one rose cell is the dog's tongue.
const INK = "#ededed"
const MUTED = "#a1a1a1"
const FAINT = "#6e6e6e"
const LINE = "#2a2a2a"
const PANEL = "#111111"
const RAISED = "#1a1a1a"
const USER = "#2c2c2c"
const BOT = "#161616"
const RED = "#ff6166"

// mark-barkbot (look6 marks.js, the overhaul's D1–D2): BarkBot barks, a bust with the mascot's head,
// sixteen stitches square, facing right, its one stitch of colour the rose tongue (T).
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
/** The same chart, a stitch from each block of `w` by `h` that holds at least `min` of ink; the tongue keeps its stitch. */
function shrink(w: number, h: number, min: number) {
  return Array.from({ length: 16 / h }, (_, y) =>
    Array.from({ length: 16 / w }, (_, x) => {
      const cells: string[] = []
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) cells.push(MARK[y * h + j]?.[x * w + i] ?? ".")
      return cells.includes("T") ? "T" : cells.filter((c) => c === "#").length >= min ? "#" : "."
    }).join(""),
  )
}
const MARK_SMALL = shrink(2, 2, 2)
// Two rows for the top line, drawn by hand from mark-barkbot: the head with its ears, the jaw with the
// tongue, and one arc of the bark.
const MARK_MINI = ["...#.#.....", "..#####..#.", "..####T.#.#", "..####...#."]

/** Draws a chart in half blocks, whole or not at all: no stitch is left behind at an edge. */
function drawMark(frame: Frame, chart: string[], x: number, y: number, clip: Rect, ground?: string) {
  const rows = chart.length / 2
  const width = chart[0]?.length ?? 0
  if (y < clip.y || y + rows > clip.y + clip.rows || x < clip.x || x + width > clip.x + clip.columns) return false
  const s = frame.styles
  const ink = s.style({ fg: INK, ...(ground ? { bg: ground } : {}) })
  for (let row = 0; row < rows; row++) {
    const top = chart[row * 2] ?? ""
    const bottom = chart[row * 2 + 1] ?? ""
    for (let column = 0; column < top.length; column++) {
      const up = top[column] ?? "."
      const down = bottom[column] ?? "."
      let glyph = 0x20
      let style = ink
      if (up === "T" || down === "T") {
        const other = up === "T" ? down : up
        glyph = up === "T" ? 0x2580 : 0x2584
        style = s.style({ fg: TONGUE, ...(other === "#" ? { bg: INK } : ground ? { bg: ground } : {}) })
      } else if (up === "#" && down === "#") glyph = 0x2588
      else if (up === "#") glyph = 0x2580
      else if (down === "#") glyph = 0x2584
      if (glyph !== 0x20) setCell(frame.cells, x + column, y + row, glyph, style)
    }
  }
  return true
}

/** A raised panel with the knit's stepped corners: each corner cell keeps only its inner half. */
function panel(frame: Frame, r: Rect, ground = PANEL) {
  if (r.columns < 2 || r.rows < 1) return
  const s = frame.styles
  const fill = s.style({ bg: ground })
  for (let y = r.y; y < r.y + r.rows; y++) text(frame, r.x, y, " ".repeat(r.columns), fill)
  const top = s.style({ fg: ground })
  text(frame, r.x, r.y, "▄", top)
  text(frame, r.x + r.columns - 1, r.y, "▄", top)
  text(frame, r.x, r.y + r.rows - 1, "▀", top)
  text(frame, r.x + r.columns - 1, r.y + r.rows - 1, "▀", top)
}

/** Text on a ground: a style in the ladder's words. */
function ink(frame: Frame, tone: "ink" | "muted" | "faint" | "red", ground?: string, extra: Record<string, unknown> = {}) {
  const fg = tone === "ink" ? INK : tone === "muted" ? MUTED : tone === "faint" ? FAINT : RED
  return frame.styles.style({ fg, ...(ground ? { bg: ground } : {}), ...extra })
}

/** Bark Code's spinner: a row being knitted, ▀▄▄▀ stitch by stitch, the newest one lit. */
function knitting(frame: Frame, ground?: string): Line[number][] {
  const n = 4 + (Math.floor(now / 140) % 9)
  const row = "▀▄▄▀".repeat(4).slice(0, n)
  return [
    { text: row.slice(0, -1), style: ink(frame, "faint", ground) },
    { text: row.slice(-1), style: ink(frame, "ink", ground, { bold: true }) },
    { text: " ".repeat(14 - n), style: ink(frame, "faint", ground) },
  ]
}

// Digits three pixels across and five down, a row of each in three bits; drawn two pixels a cell.
const DIGITS: Record<string, number[]> = {
  "0": [7, 5, 5, 5, 7],
  "1": [2, 6, 2, 2, 7],
  "2": [7, 1, 7, 4, 7],
  "3": [7, 1, 7, 1, 7],
  "4": [5, 5, 7, 1, 1],
  "5": [7, 4, 7, 1, 7],
  "6": [7, 4, 7, 5, 7],
  "7": [7, 1, 1, 2, 2],
  "8": [7, 5, 7, 5, 7],
  "9": [7, 5, 7, 1, 7],
  ".": [0, 0, 0, 0, 2],
  "–": [0, 0, 7, 0, 0],
}
/** A big pixel number, as the panel sets its figures; returns its width in cells. */
function bigNumber(frame: Frame, x: number, y: number, value: string, ground: string) {
  const s = frame.styles
  const style = s.style({ fg: INK, bg: ground })
  let at = x
  for (const ch of value) {
    const g = DIGITS[ch]
    if (!g) continue
    const w = ch === "." ? 1 : 3
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < w; col++) {
        const bit = ch === "." ? 2 : 4 >> col
        const up = row * 2 < 5 && ((g[row * 2] ?? 0) & bit) !== 0
        const down = row * 2 + 1 < 5 && ((g[row * 2 + 1] ?? 0) & bit) !== 0
        const glyph = up && down ? 0x2588 : up ? 0x2580 : down ? 0x2584 : 0x20
        setCell(frame.cells, at + col, y + row, glyph, style)
      }
    }
    at += w + 1
  }
  return at - x - 1
}

/** A pixel area chart of the computer's activity, the newest at the right: two pixels a cell, the edge lit. */
function areaChart(frame: Frame, r: Rect, values: number[], ground: string) {
  const s = frame.styles
  const shown = values.slice(-r.columns)
  const px = r.rows * 2
  for (let i = 0; i < r.columns; i++) {
    const v = shown[i - (r.columns - shown.length)] ?? 0
    const h = Math.round(Math.max(0, Math.min(1, v)) * px)
    for (let row = 0; row < r.rows; row++) {
      const bottomPx = (r.rows - row - 1) * 2
      const lower = h > bottomPx
      const upper = h > bottomPx + 1
      const edge = h === bottomPx + 1 || h === bottomPx + 2
      const tone = edge ? MUTED : "#3a3a3a"
      const glyph = upper ? 0x2588 : lower ? 0x2584 : row === r.rows - 1 ? 0x2581 : 0x20
      const style = glyph === 0x2581 ? s.style({ fg: LINE, bg: ground }) : s.style({ fg: tone, bg: ground })
      setCell(frame.cells, r.x + i, r.y + row, glyph, style)
    }
  }
}

function spin(offset = 0) {
  return SPINNER[Math.floor(now / 80 + offset) % SPINNER.length] ?? "⠋"
}

/** The state's mark, as Bark Code and bp set them: ◌ asleep, a spinner working, ◇ asks you, ✗ unreachable. */
function stateMark(b: Bot) {
  if (b.pending) return "◇"
  if (b.computer === "Unreachable") return "✗"
  if (b.computer === "Working" || b.computer === "Waking up…") return spin()
  return "◌"
}

function stateTone(b: Bot): "ink" | "muted" | "faint" | "red" {
  if (b.computer === "Unreachable") return "red"
  if (b.pending || b.computer === "Working" || b.computer === "Waking up…") return "ink"
  return "muted"
}

// ---------------------------------------------------------------- the conversation

/** A bubble with the knit's stepped corners, padded, its text inside. */
function bubble(frame: Frame, lines: Line[], body: Line[], max: number, columns: number, right: boolean, ground: string, ids: Map<number, Record<string, unknown>>) {
  const s = frame.styles
  const plain = s.style({})
  const fill = s.style({ bg: ground })
  const cap = s.style({ fg: ground })
  const inner = Math.max(1, ...body.map((l) => l.reduce((n, span) => n + widthOf(span.text), 0)))
  const w = Math.min(max, inner + 4)
  const pad = (n: number) => ({ text: " ".repeat(Math.max(0, n)), style: plain })
  const lead = right ? columns - w : 0
  lines.push([pad(lead), { text: "▄".repeat(w), style: cap }])
  for (const line of body) {
    const used = line.reduce((n, span) => n + widthOf(span.text), 0)
    lines.push([pad(lead), { text: "  ", style: fill }, ...line.map((span) => ({ text: span.text, style: s.style({ fg: INK, bg: ground, ...(ids.get(span.style) ?? {}) }) })), { text: " ".repeat(Math.max(0, w - 2 - used)), style: fill }])
  }
  lines.push([pad(lead), { text: "▀".repeat(w), style: cap }])
  // The knit: the corner cells keep only their inner half.
  const top = lines[lines.length - body.length - 2]
  const bottom = lines[lines.length - 1]
  if (top && bottom) {
    top[1] = { text: `▗${"▄".repeat(Math.max(0, w - 2))}▖`, style: cap }
    bottom[1] = { text: `▝${"▀".repeat(Math.max(0, w - 2))}▘`, style: cap }
  }
}

// Markdown draws with style ids; a bubble sets them on its own ground, so the inputs are kept by id.
let mdStyles: Map<number, Record<string, unknown>> | null = null

function markdownFor(frame: Frame) {
  if (!markdown) {
    const theme = { ...frame.theme, code: { bold: true }, heading: { bold: true }, link: { underline: true }, muted: { fg: FAINT } }
    markdown = createMarkdown(frame.styles, theme)
    mdStyles = new Map()
    for (const role of Object.values(theme)) mdStyles.set(frame.styles.style(role), role as Record<string, unknown>)
    mdStyles.set(frame.styles.style({}), {})
    mdStyles.set(frame.styles.style({ bold: true }), { bold: true })
    mdStyles.set(frame.styles.style({ italic: true }), { italic: true })
    mdStyles.set(frame.styles.style({ bold: true, italic: true }), { bold: true, italic: true })
  }
  return markdown
}

/** The conversation as the app lays it out: a time row, your bubbles right, the bot's left, its cards. */
function transcript(frame: Frame, b: Bot, columns: number, starts: number[]): Line[] {
  const md = markdownFor(frame)
  const ids = mdStyles ?? new Map()
  const s = frame.styles
  const faint = ink(frame, "faint")
  const plain = s.style({})
  const lines: Line[] = []
  const pad = (n: number) => ({ text: " ".repeat(Math.max(0, n)), style: plain })
  const centre = (value: string, style: number): Line => [pad(Math.floor((columns - widthOf(value)) / 2)), { text: value, style }]
  const max = Math.max(16, Math.min(columns - 4, Math.floor(columns * 0.8)))
  const bold = s.style({ fg: INK, bold: true })
  ids.set(bold, { bold: true })
  ids.set(faint, { fg: FAINT })
  b.rows.forEach((row, index) => {
    starts[index] = lines.length
    const prev = b.rows[index - 1]
    if (row.t === "time") {
      lines.push([], centre(row.text, faint))
    } else if (row.t === "system") {
      lines.push([])
      for (const one of wrap(row.text, columns - 8)) lines.push(centre(one, faint))
    } else if (row.t === "file") {
      lines.push([])
      bubble(frame, lines, [[{ text: "▤  ", style: faint }, { text: row.name, style: bold }], [{ text: "   ", style: plain }, { text: row.size, style: faint }]], max, columns, true, RAISED, ids)
    } else if (row.t === "pictures") {
      // Square tiles, three at most, the third dimmed with +N (Cards.tsx PictureTiles).
      lines.push([])
      const more = row.names.length - 2
      const tile = 8
      for (let r = 0; r < 3; r++) {
        const line: Line = [pad(columns - (tile * 3 + 2))]
        for (let i = 0; i < 3; i++) {
          const rest = i === 2 && row.names.length > 3
          const ground = rest ? "#1f1f1f" : ["#3a3a3a", "#333333", "#2c2c2c"][i] ?? "#333333"
          const label = rest && r === 1 ? `+${more}`.padStart(5).padEnd(tile) : " ".repeat(tile)
          line.push({ text: label, style: s.style({ fg: INK, bg: ground, bold: true }) })
          if (i < 2) line.push({ text: " ", style: plain })
        }
        lines.push(line)
      }
    } else if (row.t === "user") {
      if (prev?.t !== "file" && prev?.t !== "pictures") lines.push([])
      bubble(frame, lines, wrap(row.text, max - 4).map((one): Line => [{ text: one, style: plain }]), max, columns, true, USER, ids)
    } else if (row.t === "assistant") {
      lines.push([])
      bubble(frame, lines, md.lines(row.text, max - 4), max, columns, false, BOT, ids)
    } else if (row.t === "answered") {
      lines.push([])
      const letter = s.style({ fg: "#0a0a0a", bg: INK, bold: true })
      ids.set(letter, { fg: "#0a0a0a", bg: INK, bold: true })
      bubble(frame, lines, [[{ text: row.question, style: faint }], [], [{ text: ` ${row.letter} `, style: letter }, { text: `  ${row.label}`, style: bold }]], max, columns, false, RAISED, ids)
    } else if (row.t === "decided") {
      lines.push([])
      bubble(frame, lines, [[{ text: `${row.allow ? "✓" : "✗"}  `, style: bold }, { text: COPY.decided(row.allow, row.what), style: plain }], [{ text: `   ${truncate(row.detail.split("\n")[0] ?? "", max - 8)}`, style: faint }]], max, columns, false, RAISED, ids)
    }
  })
  // The working line: the bot's own words for the turn, on Bark Code's knitted row (J01).
  if (b.working || b.sending || (b.run && b.label)) {
    const words = b.sending ? COPY.sending : b.label ?? ""
    lines.push([], [...knitting(frame), { text: words, style: ink(frame, "muted") }])
  }
  if (b.rows.length === 0 && !b.run) {
    lines.push([], centre(b.online ? `Say hi to ${b.name}.` : `${b.name}'s computer is Unreachable.`, b.online ? faint : ink(frame, "red")))
    if (!b.online) lines.push(centre("Settings › Computer starts it (ctrl+g)", faint))
  }
  return lines
}

// ---------------------------------------------------------------- the screen

function view(frame: Frame) {
  now = frame.time
  tick()
  autoplay()
  if (now - state.lastSample > 250) {
    state.lastSample = now
    for (const one of bots) sample(one)
  }

  const s = frame.styles
  const { columns, rows } = frame.rect
  const b = bot()
  if (b.unread && b.id === state.active) b.unread = false

  // The app: the rail of bots, the conversation, the details panel; below 800 px the app draws no
  // panel (1.3.0), so under 110 columns it comes over the conversation on ctrl+o.
  const docks = columns >= 110
  if (state.panel === null) {
    state.panel = docks
    panelOpen.set(docks ? 1 : 0)
  }
  panelOpen.to(state.panel ? 1 : 0)
  const open = panelOpen.update(frame)
  const railWidth = columns >= 160 ? 20 : columns >= 110 ? 18 : 8
  const panelWidth = columns >= 160 ? 46 : 38
  const docked = docks ? Math.round(panelWidth * open) : 0

  const pending = b.pending
  const askRows = pending ? (pending.kind === "approval" ? 7 + pending.detail.split("\n").length : 6 + pending.choices.length) : 0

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
        if (value === "?" && state.draft === "") return openOverlay("shortcuts")
        state.draft = value
      },
      onSubmit: (value) => submit(b, value),
    },
    (root) => {
      const top = { x: 0, y: 0, columns, rows: 2 }
      const body = { x: 0, y: 3, columns, rows: rows - 4 }
      const foot = { x: 0, y: rows - 1, columns, rows: 1 }
      const rail = { x: 0, y: body.y, columns: railWidth, rows: body.rows }
      const side = { x: columns - docked, y: body.y, columns: docked, rows: body.rows }
      const main = { x: railWidth + 1, y: body.y, columns: columns - railWidth - docked - 2, rows: body.rows }
      // The conversation's column: 600 px of 1280 in the app, centred.
      const width = Math.min(main.columns - 2, Math.max(56, Math.floor(main.columns * 0.78)), 100)
      const col = { x: main.x + Math.floor((main.columns - width) / 2), y: main.y, columns: width, rows: main.rows }
      const inputRows = Math.min(4, Math.max(1, root.api.rows(Math.max(10, col.columns - 10))))
      const composer = { x: col.x, y: col.y + col.rows - inputRows - 2, columns: col.columns, rows: inputRows + 2 }
      const ask = { x: col.x, y: composer.y - askRows, columns: col.columns, rows: askRows }
      const chat = { x: col.x, y: col.y, columns: col.columns, rows: Math.max(1, ask.y - col.y) }

      // The composer first: it has the focus when nothing else asks for it. A raised field with the knit's
      // corners, + at its left, the voice chat button at its right (Send once there are words).
      panel(frame, composer, RAISED)
      text(frame, composer.x + 2, composer.y + 1, "+", ink(frame, b.run || pending ? "faint" : "muted", RAISED))
      text(frame, composer.x + composer.columns - 4, composer.y + 1, state.draft ? "↑" : "◉", ink(frame, state.draft ? "ink" : "faint", RAISED, { bold: !!state.draft }))
      Textarea.Field(root, { x: composer.x + 5, y: composer.y + 1, columns: composer.columns - 11, rows: inputRows })
      for (let y = composer.y + 1; y < composer.y + 1 + inputRows; y++) recolour(frame, composer.x + 5, y, composer.columns - 11, RAISED)

      drawTop(frame, top, b)

      const starts: number[] = []
      const lines = transcript(frame, b, chat.columns - 1, starts)
      const lift = Math.max(0, chat.rows - lines.length)
      if (lift) {
        lines.unshift(...Array.from({ length: lift }, (): Line => []))
        for (let i = 0; i < starts.length; i++) if (starts[i] !== undefined) starts[i] = (starts[i] as number) + lift
      }
      ScrollArea.Root(
        frame,
        { id: `transcript-${b.id}`, label: "Conversation transcript", total: lines.length, stickToEnd: true },
        (area) => {
          if (state.reveal >= 0 && state.revealAt === -1) {
            area.api.scrollTo(Math.max(0, (starts[state.reveal] ?? 0) - 1))
            state.revealAt = now
          }
          ScrollArea.Viewport(area, chat, (viewport) => drawLines(frame, viewport.rect, lines, viewport.api.offset()))
        },
      )

      if (pending) drawAsk(frame, ask, b)
      drawRail(frame, rail)
      if (docks && docked > 2) drawPanel(frame, side, b, open > 0.98)
      else if (!docks && open > 0.01) {
        const w = Math.min(panelWidth, columns - 10)
        const shown = Math.round(w * open)
        drawPanel(frame, { x: columns - shown, y: body.y, columns: w, rows: body.rows }, b, open > 0.98)
      }
      drawFoot(frame, foot, b)
    },
  )

  drawOverlay(frame, b)

  if (state.focusAsk && b.pending && !state.overlay) {
    state.focusAsk = false
    frame.focused = "ask/content"
    frame.redraw()
  }
  if (state.focus) {
    frame.focused = state.focus
    state.focus = ""
    frame.redraw()
  }
}

/** Gives cells already drawn a ground, keeping their glyphs: the Prompt's text on the field's grey. */
function recolour(frame: Frame, x: number, y: number, columns: number, ground: string) {
  const cells = frame.cells
  for (let i = 0; i < columns; i++) {
    const at = y * cells.columns + x + i
    if (at < 0 || at >= cells.styles.length) continue
    const id = cells.styles[at] ?? 0
    const known = recolourCache.get(`${id}:${ground}`)
    if (known !== undefined) {
      cells.styles[at] = known
      continue
    }
    const fresh = frame.styles.style({ ...styleInput(frame, id), bg: ground })
    recolourCache.set(`${id}:${ground}`, fresh)
    cells.styles[at] = fresh
  }
}
const recolourCache = new Map<string, number>()
function styleInput(frame: Frame, id: number): Record<string, unknown> {
  const st = frame.styles as unknown as { foregrounds?: number[]; attributes?: number[] }
  const attrs = st.attributes?.[id] ?? 0
  const placeholder = (attrs & 2) !== 0 // dim
  return placeholder ? { fg: FAINT } : { fg: INK, ...((attrs & 1) !== 0 ? { bold: true } : {}), ...((attrs & 16) !== 0 ? { inverse: true } : {}) }
}

/** The top line: the dog and the product, the open bot and its computer's state, as the panel heads its page. */
function drawTop(frame: Frame, r: Rect, b: Bot) {
  drawMark(frame, MARK_MINI, 1, r.y, r)
  let x = text(frame, 15, r.y, "barkbot", ink(frame, "ink", undefined, { bold: true }))
  x = text(frame, x, r.y, " / ", ink(frame, "faint"))
  text(frame, x, r.y, b.name, ink(frame, "ink"))
  text(frame, 15, r.y + 1, r.columns > 90 ? "a demo · the oracle's recorded turns, at their recorded times" : "a demo · recorded turns", ink(frame, "faint"))
  const word = `${stateMark(b)} ${b.pending ? "Waiting for you" : b.computer}`
  text(frame, r.columns - widthOf(word) - 2, r.y, word, ink(frame, stateTone(b), undefined, { bold: b.computer !== "Asleep" }))
  const who = "Bot's computer"
  text(frame, r.columns - widthOf(who) - 2, r.y + 1, who, ink(frame, "faint"))
}

/** One quiet line at the foot: a note when there is one, the few keys, and "? keys" for the rest. */
function drawFoot(frame: Frame, r: Rect, b: Bot) {
  let x = 1
  if (state.note && now - state.noteAt < 4500) x = text(frame, x, r.y, state.note, ink(frame, "ink", undefined, { bold: true }), r) + 3
  else if (b.pending) x = text(frame, x, r.y, `◇ ${b.pending.kind === "approval" ? COPY.asks(b.name, b.pending.what) : COPY.asked(b.name, b.pending.question)}`, ink(frame, "ink", undefined, { bold: true }), r) + 3
  const focus = frame.focused
  let keys: string
  if (state.overlay) keys = "↑ ↓ choose · enter · tab moves · esc closes"
  else if (focus.startsWith("ask/")) keys = b.pending?.kind === "approval" ? "← → Deny or Allow · enter presses · ? keys" : "↑ ↓ or a letter · enter answers · ? keys"
  else keys = "enter sends · tab moves · ctrl+o details · ctrl+p prompts · ? keys"
  const shown = truncate(keys, Math.max(0, r.columns - x - 1))
  text(frame, r.columns - widthOf(shown) - 1, r.y, shown, ink(frame, "faint"))
}

function submit(b: Bot, value: string) {
  const words = value.trim()
  state.manual = true
  state.idle = now
  if (!words) return
  if (b.pending?.kind === "question") {
    const at = LETTERS.indexOf(words.toUpperCase())
    const choice = (words.length === 1 && at >= 0 ? b.pending.choices[at] : undefined) ?? b.pending.choices.find((one) => one.toLowerCase() === words.toLowerCase())
    if (choice) {
      state.draft = ""
      return answer(b, choice)
    }
  }
  if (b.run || b.pending || b.sending) return note(`${b.name} is busy: wait for the reply`)
  state.draft = ""
  send(b, words)
}

/** The ask, as the app's card: who asks and for what, the detail, then Deny and Allow (J10), or lettered choices (J11). */
function drawAsk(frame: Frame, rect: Rect, b: Bot) {
  const pending = b.pending
  if (!pending) return
  const s = frame.styles
  const card = { x: rect.x, y: rect.y + 1, columns: Math.min(rect.columns, 72), rows: rect.rows - 2 }
  panel(frame, card, RAISED)
  const inner = { x: card.x + 3, y: card.y + 1, columns: card.columns - 6, rows: card.rows - 2 }
  const head = pending.kind === "approval" ? COPY.asks(b.name, pending.what) : pending.question
  text(frame, inner.x, inner.y, truncate(head, inner.columns), ink(frame, "ink", RAISED, { bold: true }))
  const items =
    pending.kind === "approval"
      ? [
          { value: "deny", label: "Deny" },
          { value: "allow", label: "Allow" },
        ]
      : pending.choices.map((one, index) => ({ value: one, label: `${LETTERS[index]} ${one}` }))
  let y = inner.y + 1
  if (pending.kind === "approval") {
    for (const line of pending.detail.split("\n")) {
      text(frame, inner.x, y, ` ${truncate(line, inner.columns - 2)} `.padEnd(inner.columns), s.style({ fg: MUTED, bg: "#0e0e0e" }))
      y++
    }
  }
  const listY = y + 1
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
      Listbox.Content(listbox, { x: inner.x, y: listY, columns: inner.columns, rows: pending.kind === "approval" ? 1 : items.length }, (root) => {
        const lit = root.api.current()
        const focused = root.focused
        if (pending.kind === "approval") {
          // Two pills at the right: Deny on a grey, Allow in ink (transcript.css .ask-deny, .ask-allow).
          const deny = "  Deny  "
          const allow = "  Allow  "
          let x = inner.x + inner.columns - deny.length - allow.length - 2
          for (const [item, label] of [
            [items[0], deny],
            [items[1], allow],
          ] as const) {
            if (!item) continue
            const on = item.value === lit
            Listbox.Item(root, { x, y: listY, columns: label.length, rows: 1 }, () => {}, item)
            const style = item.value === "allow" ? s.style({ fg: "#0a0a0a", bg: on ? "#ffffff" : INK, bold: true }) : s.style({ fg: INK, bg: on ? "#3a3a3a" : "#2a2a2a", bold: on })
            text(frame, x, listY, label, style)
            text(frame, x - 1, listY, on && focused ? "›" : " ", ink(frame, "ink", RAISED, { bold: true }))
            x += label.length + 2
          }
          text(frame, inner.x, listY, "Nothing happens until you press", ink(frame, "faint", RAISED))
        } else {
          pending.choices.forEach((choice, index) => {
            const item = items[index]
            if (!item) return
            const yy = listY + index
            const on = item.value === lit
            Listbox.Item(root, { x: inner.x, y: yy, columns: inner.columns, rows: 1 }, () => {}, item)
            const letter = on && focused ? s.style({ fg: "#0a0a0a", bg: INK, bold: true }) : s.style({ fg: on ? INK : MUTED, bg: "#2a2a2a" })
            text(frame, inner.x, yy, ` ${LETTERS[index]} `, letter)
            text(frame, inner.x + 5, yy, choice, ink(frame, on ? "ink" : "muted", RAISED, { bold: on }))
          })
        }
      }),
  )
}

/** The rail (Rail.tsx): the main bot over a rule, the pinned bots, then New Bot, Connect apps, you. */
function drawRail(frame: Frame, rect: Rect) {
  const s = frame.styles
  panel(frame, rect, PANEL)
  const wide = rect.columns >= 12
  const inner = { x: rect.x + 1, y: rect.y + 1, columns: rect.columns - 2, rows: rect.rows - 2 }
  if (wide) text(frame, inner.x + 1, inner.y, "Bots", ink(frame, "faint", PANEL))
  const main = bots.find((one) => one.main)
  const order = [...(main ? [main] : []), ...bots.filter((one) => !one.main)]
  Listbox.Root(
    frame,
    {
      id: "rail",
      label: "Bots",
      items: [...order.map((one) => ({ value: one.id, label: one.name })), { value: "+new", label: "New Bot" }, { value: "+apps", label: "Connect apps" }],
      highlighted: state.rail,
      onHighlight: (value) => (state.rail = value),
      onValueChange: (value) => {
        state.manual = true
        if (value === "+new") return openOverlay("newbot")
        if (value === "+apps") return openOverlay("apps")
        openBot(value)
      },
    },
    (listbox) =>
      Listbox.Content(listbox, inner, (root) => {
        const lit = root.api.current()
        const focused = root.focused
        let y = inner.y + (wide ? 2 : 1)
        order.forEach((one, index) => {
          if (y + 2 > inner.y + inner.rows - 4) return
          const current = one.id === state.active
          const ground = current ? INK : focused && lit === one.id ? RAISED : PANEL
          const on = current
          Listbox.Item(root, { x: inner.x, y, columns: inner.columns, rows: 2 }, () => {}, { value: one.id, label: one.name })
          for (let r = 0; r < 2; r++) text(frame, inner.x, y + r, " ".repeat(inner.columns), s.style({ bg: ground }))
          const fg = on ? "#0a0a0a" : INK
          // The face, round; the main bot's badge; unread's dot; the state's mark.
          text(frame, inner.x + 1, y, "▗█▖", s.style({ fg: one.computer === "Unreachable" && !on ? FAINT : fg, bg: ground }))
          text(frame, inner.x + 1, y + 1, "▝█▘", s.style({ fg: one.computer === "Unreachable" && !on ? FAINT : fg, bg: ground }))
          if (one.main) text(frame, inner.x + 3, y + 1, "●", s.style({ fg: on ? "#0a0a0a" : INK, bg: ground, bold: true }))
          if (wide) {
            text(frame, inner.x + 5, y, truncate(one.name, inner.columns - 6), s.style({ fg, bg: ground, bold: true }))
            const line = one.pending ? "Waiting for you" : one.working ? "Working" : one.unread ? "Unread activity" : one.computer
            const tone = one.computer === "Unreachable" && !on ? RED : on ? "#3a3a3a" : MUTED
            text(frame, inner.x + 5, y + 1, truncate(line, inner.columns - 5), s.style({ fg: tone, bg: ground }))
            if (one.unread) text(frame, inner.x + inner.columns - 1, y, "•", s.style({ fg, bg: ground, bold: true }))
          } else {
            const mark = one.unread ? "•" : stateMark(one)
            text(frame, inner.x + 4, y, mark, s.style({ fg: one.computer === "Unreachable" && !on ? RED : fg, bg: ground }))
          }
          y += 3
          if (one.main && index === 0) {
            text(frame, inner.x + 1, y - 1, "─".repeat(inner.columns - 2), s.style({ fg: LINE, bg: PANEL }))
            y += 1
          }
        })
        const foot = inner.y + inner.rows - 4
        ;[
          { value: "+new", label: wide ? "+  New Bot" : " +" },
          { value: "+apps", label: wide ? "⊞  Connect apps" : " ⊞" },
        ].forEach((item, index) => {
          const yy = foot + index
          Listbox.Item(root, { x: inner.x, y: yy, columns: inner.columns, rows: 1 }, () => {}, item)
          const on = focused && lit === item.value
          text(frame, inner.x, yy, ` ${item.label}`.padEnd(inner.columns), on ? s.style({ fg: "#0a0a0a", bg: INK }) : ink(frame, "muted", PANEL))
        })
        text(frame, inner.x, foot + 3, truncate(wide ? " ◯  You" : " ◯", inner.columns), ink(frame, "faint", PANEL))
      }),
  )
}

function openBot(id: string) {
  state.active = id
  state.rail = id
  state.reveal = -1
  state.query = ""
  bot(id).unread = false
  state.nameDraft = null
}

/** A section's head in the panel: its title, and a faint knit stitch row under it. */
function head(frame: Frame, x: number, y: number, width: number, title: string, aside?: string) {
  const end = text(frame, x, y, title, ink(frame, "ink", PANEL, { bold: true }))
  // The knit: a short seam of stitches after the title, in the line's grey.
  text(frame, end + 1, y, "▄▀▄▀", frame.styles.style({ fg: "#333333", bg: PANEL }))
  if (aside) text(frame, x + width - widthOf(aside), y, aside, ink(frame, "faint", PANEL))
}

/** The details panel (Details.tsx): the bot's face and name, Activity and Library, its cards. */
function drawPanel(frame: Frame, rect: Rect, b: Bot, live: boolean) {
  const s = frame.styles
  panel(frame, rect, PANEL)
  const inner = { x: rect.x + 3, y: rect.y + 1, columns: rect.columns - 6, rows: rect.rows - 2 }
  text(frame, inner.x + inner.columns - 1, inner.y, "✕", ink(frame, "faint", PANEL))
  let y = inner.y

  // The face: BarkBot's dog, whole or not at all; the small one when the panel is short.
  const chart = inner.rows >= 38 ? MARK : MARK_SMALL
  const markW = chart[0]?.length ?? 0
  if (drawMark(frame, chart, inner.x + Math.floor((inner.columns - markW) / 2), y, inner, PANEL)) y += chart.length / 2
  y++

  // The name, centred; enter saves it, esc puts the old one back (traces/2026-11-09-rename.json).
  const name = state.nameDraft ?? b.name
  const nameW = Math.min(inner.columns, Math.max(12, widthOf(name) + 4))
  const nx = inner.x + Math.floor((inner.columns - nameW) / 2)
  if (live) {
    Input.Root(
      frame,
      {
        id: "bot-name",
        label: "Bot name",
        value: name,
        onValueChange: (value) => (state.nameDraft = value),
        onSubmit: (value: string) => rename(b, value),
      } as Parameters<typeof Input.Root>[1],
      (root) => {
        Input.Field(root, { x: nx + 2, y, columns: nameW - 4, rows: 1 })
        recolour(frame, nx + 2, y, nameW - 4, PANEL)
        if (!root.focusWithin && state.nameDraft !== null && state.nameDraft !== b.name) state.nameDraft = null
      },
    )
  } else text(frame, inner.x + Math.floor((inner.columns - widthOf(b.name)) / 2), y, b.name, ink(frame, "ink", PANEL, { bold: true }))
  y += 2

  // The tabs, centred: Activity and Library; the open one a pill of ink.
  const tabs = [
    { value: "activity", label: "Activity" },
    { value: "library", label: "Library" },
  ]
  const tabsW = 21
  const tx = inner.x + Math.floor((inner.columns - tabsW) / 2)
  const drawTabs = (focused: boolean) => {
    let x = tx
    for (const tab of tabs) {
      const on = tab.value === (state.tab || "activity")
      const label = ` ${tab.label} `
      text(frame, x, y, label, on ? s.style({ fg: "#0a0a0a", bg: INK, bold: true }) : ink(frame, "muted", PANEL))
      if (on && focused) text(frame, x - 1, y, "›", ink(frame, "ink", PANEL, { bold: true }))
      x += label.length + 2
    }
  }
  if (live) {
    Tabs.Root(
      frame,
      {
        id: "details",
        label: "Conversation details",
        items: tabs,
        value: state.tab,
        onValueChange: (value) => {
          state.tab = value
          state.query = ""
        },
      },
      (root) => Tabs.List(root, { x: tx, y, columns: tabsW, rows: 1 }, (list) => drawTabs(list.focused)),
    )
  } else drawTabs(false)
  y += 2
  const area = { x: inner.x, y, columns: inner.columns, rows: Math.max(0, inner.y + inner.rows - y) }
  if (state.tab === "library") return drawLibrary(frame, area, b, live)
  drawActivity(frame, area, b, live)
}

interface ActivityRow {
  value: string
  label: string
  aside?: string
  sub?: string
}

function drawActivity(frame: Frame, area: Rect, b: Bot, live: boolean) {
  const s = frame.styles
  const rowsOut: { value: string; y: number; h: number }[] = []
  let y = area.y
  const bottom = area.y + area.rows

  // Suggested.
  if (!b.suggestedHidden && y + 3 < bottom) {
    head(frame, area.x, y, area.columns, "Suggested", "Hide")
    rowsOut.push({ value: "hide", y, h: 1 })
    y++
    rowsOut.push({ value: "routine", y, h: 1 })
    text(frame, area.x, y, "◷  Create a routine", ink(frame, "ink", PANEL))
    y++
    if (b.routineNoted) {
      for (const one of wrap(COPY.routineNote, area.columns - 3)) text(frame, area.x + 3, y++, one, ink(frame, "faint", PANEL))
    }
    y++
  }

  // Computer: the card the app has, with the panel's craft: the state, a big figure, a live chart.
  if (y + 4 < bottom) {
    head(frame, area.x, y, area.columns, "Computer")
    y++
    rowsOut.push({ value: "computer", y, h: 2 })
    text(frame, area.x, y, "Bot's computer", ink(frame, "ink", PANEL))
    const word = `${stateMark(b)} ${b.pending ? "Waiting for you" : b.computer}`
    text(frame, area.x + area.columns - widthOf(word), y, word, ink(frame, stateTone(b), PANEL, { bold: b.computer !== "Asleep" }))
    y++
    const seen = b.online ? (b.computer === "Asleep" ? "Online now · sleeps until you send" : "Online now") : `Last opened ${b.lastOpened || "a while ago"}`
    text(frame, area.x, y, truncate(seen, area.columns), ink(frame, "faint", PANEL))
    y += 2
    const last = b.turns[0]
    if (y + 5 < bottom) {
      const figure = last ? (last.took.match(/\d+/)?.[0] ?? "–") : "–"
      const w = bigNumber(frame, area.x, y, figure, PANEL)
      text(frame, area.x + w + 1, y + 2, "s", ink(frame, "ink", PANEL, { bold: true }))
      const cx = area.x + w + 4
      text(frame, cx, y, "the last reply took", ink(frame, "muted", PANEL))
      text(frame, cx, y + 1, last ? truncate(last.when, area.columns - (cx - area.x)) : "no turn yet", ink(frame, "faint", PANEL))
      text(frame, cx, y + 2, truncate(b.turns.length ? `${b.turns.length} turns in this chat` : "", area.columns - (cx - area.x)), ink(frame, "faint", PANEL))
      y += 4
      const chartRows = area.rows >= 40 ? 4 : 3
      if (y + chartRows + 1 < bottom) {
        areaChart(frame, { x: area.x, y, columns: area.columns, rows: chartRows }, b.activity, PANEL)
        y += chartRows
        text(frame, area.x, y, "activity, last minute", ink(frame, "faint", PANEL))
        text(frame, area.x + area.columns - 3, y, "now", ink(frame, "faint", PANEL))
        y++
      }
    }
    y++
  }

  // Voice chat: Voice and Language, as labelled rows.
  if (y + 3 < bottom) {
    head(frame, area.x, y, area.columns, "Voice chat")
    y++
    for (const [value, label, aside] of [
      ["voice", "Voice", `${b.voice} ${speedText(b.speed)}`],
      ["language", "Language", b.language],
    ] as const) {
      rowsOut.push({ value, y, h: 1 })
      text(frame, area.x, y, label, ink(frame, "ink", PANEL))
      text(frame, area.x + area.columns - widthOf(aside) - 2, y, aside, ink(frame, "muted", PANEL))
      text(frame, area.x + area.columns - 1, y, "›", ink(frame, "faint", PANEL))
      y++
    }
    y++
  }

  // Turns: the newest first, "<when> · replied in 5s", the first words asked.
  if (y + 2 < bottom && b.turns.length) {
    head(frame, area.x, y, area.columns, "Turns", `${b.turns.length}`)
    y++
    b.turns.forEach((turn, index) => {
      if (y + 1 >= bottom) return
      rowsOut.push({ value: `turn:${index}`, y, h: 2 })
      text(frame, area.x, y, truncate(turn.words, area.columns), ink(frame, "ink", PANEL))
      text(frame, area.x, y + 1, truncate(`${turn.took} · ${short(turn.when)}`, area.columns), ink(frame, "faint", PANEL))
      y += 2
    })
  }

  // One list over all of it: ↑ ↓ moves, enter presses; the lit row gets the ink bar at its left.
  Listbox.Root(
    frame,
    {
      id: "activity",
      label: "Activity",
      items: rowsOut.map((r) => ({ value: r.value, label: r.value })),
      highlighted: state.activityAt,
      onHighlight: (value) => (state.activityAt = value),
      onValueChange: (value) => activity(b, value),
    },
    (listbox) =>
      Listbox.Content(listbox, area, (root) => {
        const lit = root.api.current()
        for (const r of rowsOut) {
          if (live) Listbox.Item(root, { x: area.x, y: r.y, columns: area.columns, rows: r.h }, () => {}, { value: r.value, label: r.value })
          if (root.focused && lit === r.value) for (let i = 0; i < r.h; i++) text(frame, area.x - 2, r.y + i, "▌", s.style({ fg: INK, bg: PANEL }))
        }
      }),
  )
}

function activity(b: Bot, value: string) {
  state.manual = true
  if (value === "routine") b.routineNoted = true
  else if (value === "hide") {
    b.suggestedHidden = true
    state.activityAt = "computer"
  } else if (value === "computer") {
    state.section = "Computer"
    openOverlay("settings")
  } else if (value === "voice") openOverlay("voice")
  else if (value === "language") openOverlay("language")
  else if (value.startsWith("turn:")) {
    const turn = b.turns[Number(value.slice(5))]
    if (turn) reveal(b, turn.row)
  }
}

/** Shows a message in the transcript, as a Turns row or a Library item's Show does (reveal.ts). */
function reveal(b: Bot, row: number) {
  state.reveal = row
  state.revealAt = -1
  state.focus = `transcript-${b.id}/viewport`
}

function rename(b: Bot, value: string) {
  const next = value.trim()
  state.nameDraft = null
  if (!next || next === b.name) return
  b.name = next
  b.rows.push({ t: "system", text: COPY.renamed(next) })
  state.focus = "message/field"
}

/** "Today 9:05 PM" reads 9:05 PM; an older day reads its month and day. */
function short(when: string) {
  if (when.startsWith("Today ")) return when.slice(6)
  const m = /([A-Z][a-z]{2} \d+)/.exec(when.replace(/^[A-Z][a-z]{2}, /, ""))
  return m?.[1] ?? when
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

/** The Library as a set table: a search field, then Name, Kind and When on one grid, newest first. */
function drawLibrary(frame: Frame, rect: Rect, b: Bot, live: boolean) {
  const s = frame.styles
  const q = state.query.trim().toLowerCase()
  const all = libraryOf(b)
  const shown = all.filter((one) => !q || one.name.toLowerCase().includes(q))
  head(frame, rect.x, rect.y, rect.columns, "Library", `${all.length} ${all.length === 1 ? "item" : "items"}`)
  // The search field: a raised line with the knit's corners.
  const field = { x: rect.x, y: rect.y + 2, columns: rect.columns, rows: 1 }
  text(frame, field.x, field.y, " ".repeat(field.columns), s.style({ bg: RAISED }))
  text(frame, field.x + 1, field.y, "⌕", ink(frame, "faint", RAISED))
  if (live) {
    Input.Root(
      frame,
      { id: "library", label: "Search", value: state.query, placeholder: "Search", onValueChange: (value) => (state.query = value) },
      (root) => {
        Input.Field(root, { x: field.x + 3, y: field.y, columns: field.columns - 4, rows: 1 })
        recolour(frame, field.x + 3, field.y, field.columns - 4, RAISED)
      },
    )
  }
  const kindW = 8
  const whenW = 8
  const nameW = rect.columns - kindW - whenW - 2
  let y = rect.y + 4
  text(frame, rect.x, y, "Name", ink(frame, "faint", PANEL))
  text(frame, rect.x + nameW + 1, y, "Kind", ink(frame, "faint", PANEL))
  text(frame, rect.x + rect.columns - 4, y, "When", ink(frame, "faint", PANEL))
  y++
  text(frame, rect.x, y, "─".repeat(rect.columns), s.style({ fg: LINE, bg: PANEL }))
  y++
  if (shown.length === 0) {
    wrap(q ? COPY.noMatches(state.query.trim()) : COPY.libraryEmpty, rect.columns).forEach((line, i) => text(frame, rect.x, y + 1 + i, line, ink(frame, "faint", PANEL)))
    return
  }
  const list = { x: rect.x, y, columns: rect.columns, rows: Math.max(1, rect.y + rect.rows - y - 2) }
  Listbox.Root(
    frame,
    {
      id: "library-table",
      label: "Library",
      items: shown.map((one, index) => ({ value: `${index}`, label: one.name })),
      highlighted: state.libraryAt,
      onHighlight: (value) => (state.libraryAt = value),
      onValueChange: (value) => {
        const item = shown[Number(value)]
        if (item) reveal(b, item.row)
      },
    },
    (listbox) =>
      Listbox.Content(listbox, list, (root) => {
        const lit = root.api.current()
        shown.slice(0, list.rows).forEach((one, i) => {
          const yy = list.y + i
          const on = root.focused && lit === `${i}`
          const ground = on ? RAISED : PANEL
          if (live) Listbox.Item(root, { x: list.x, y: yy, columns: list.columns, rows: 1 }, () => {}, { value: `${i}`, label: one.name })
          text(frame, list.x, yy, " ".repeat(list.columns), s.style({ bg: ground }))
          if (on) text(frame, list.x - 2, yy, "▌", s.style({ fg: INK, bg: PANEL }))
          text(frame, list.x, yy, `${one.kind === "Picture" ? "▦" : "▤"} ${truncate(one.name, nameW - 2)}`, ink(frame, "ink", ground))
          text(frame, list.x + nameW + 1, yy, one.kind, ink(frame, "muted", ground))
          const when = short(one.when)
          text(frame, list.x + list.columns - widthOf(when), yy, when, ink(frame, "muted", ground))
        })
      }),
  )
  text(frame, rect.x, Math.min(rect.y + rect.rows - 1, y + shown.length + 1), "enter shows it in the conversation", ink(frame, "faint", PANEL))
}

// ---------------------------------------------------------------- overlays

function openOverlay(which: typeof state.overlay) {
  state.overlay = which
  state.manual = true
  state.idle = now
  if (which === "newbot") {
    state.newName = ""
    state.newFirst = ""
  }
  if (which === "goto") state.gotoQuery = ""
}

function drawOverlay(frame: Frame, b: Bot) {
  if (!state.overlay) return
  const { columns, rows } = frame.rect
  const sizes: Record<string, [number, number]> = {
    settings: [84, 22],
    apps: [72, 24],
    voice: [52, 22],
    language: [44, 20],
    newbot: [56, 11],
    goto: [44, 14],
    shortcuts: [86, 26],
    prompts: [88, 16],
  }
  const [w, h] = sizes[state.overlay] ?? [60, 20]
  const box = center(frame.rect, Math.min(w, columns - 2), Math.min(h, rows - 2))
  const titles: Record<string, string> = {
    settings: " Settings ",
    apps: " Connect apps ",
    voice: " Voice ",
    language: " Language ",
    newbot: ` ${COPY.newBot} `,
    goto: " Go to a bot ",
    shortcuts: " Keyboard shortcuts ",
    prompts: " Recorded prompts (demo helper) ",
  }
  Dialog.Root(
    frame,
    {
      id: `overlay-${state.overlay}`,
      open: true,
      title: titles[state.overlay] ?? "",
      onOpenChange: (open) => {
        if (!open) state.overlay = ""
      },
    },
    (root) =>
      Dialog.Content(root, box, (content) => {
        const inner = { x: content.rect.x + 1, y: content.rect.y, columns: content.rect.columns - 2, rows: content.rect.rows }
        if (state.overlay === "settings") drawSettings(frame, inner, b)
        else if (state.overlay === "apps") drawApps(frame, inner)
        else if (state.overlay === "voice") drawVoice(frame, inner, b)
        else if (state.overlay === "language") drawLanguage(frame, inner, b)
        else if (state.overlay === "newbot") drawNewBot(frame, inner)
        else if (state.overlay === "goto") drawGoto(frame, inner)
        else if (state.overlay === "shortcuts") drawShortcuts(frame, inner)
        else if (state.overlay === "prompts") drawPrompts(frame, inner, b)
      }),
  )
}

function drawSettings(frame: Frame, rect: Rect, b: Bot) {
  const s = frame.styles
  const muted = s.style(frame.theme.muted)
  const bold = s.style({ bold: true })
  const plain = s.style({})
  const q = state.settingsQuery.trim().toLowerCase()
  text(frame, rect.x, rect.y, "/", muted)
  Input.Root(
    frame,
    { id: "settings-search", label: "Search settings", value: state.settingsQuery, placeholder: "Search settings", onValueChange: (v) => (state.settingsQuery = v) },
    (root) => Input.Field(root, { x: rect.x + 2, y: rect.y, columns: 22, rows: 1 }),
  )
  const [left, right] = split({ ...rect, y: rect.y + 2, rows: rect.rows - 2 }, "columns", [22, -1], 2)
  const sections = Object.keys(SETTINGS)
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
      Listbox.Content(listbox, { ...left, rows: sections.length * 2 }, (root) => {
        // The sections as the panel's rail: a number, the name, the open one set in ink.
        sections.forEach((one, i) => {
          const y = left.y + i * 2
          const on = one === state.section
          Listbox.Item(root, { x: left.x, y, columns: left.columns, rows: 1 }, () => {}, { value: one, label: one })
          const line = ` ${i + 1}  ${one}`.padEnd(left.columns)
          text(frame, left.x, y, line, on ? s.style({ fg: "#0a0a0a", bg: INK, bold: true }) : s.style({ fg: MUTED }))
          if (on && root.focused) text(frame, left.x - 1, y, "›", bold)
        })
      }),
  )
  if (!right) return
  const muteAll = (y: number, value: string) => text(frame, right.x, y, value, muted, right)
  let y = right.y
  if (q) {
    const hits: [string, string, string][] = []
    for (const [section, groups] of Object.entries(SETTINGS)) for (const g of groups) for (const [k, v] of g.rows) if (k.toLowerCase().includes(q)) hits.push([section, k, v])
    if (!hits.length) return muteAll(y, COPY.noSettings)
    for (const [section, k, v] of hits) {
      text(frame, right.x, y, k, plain, right)
      text(frame, right.x + right.columns - widthOf(v), y, v, muted)
      muteAll(y + 1, section)
      y += 2
    }
    return
  }
  text(frame, right.x, y, state.section, bold)
  y += 2
  if (state.section === "Computer") {
    // The computer row, as SettingsPages.tsx words it, and the one way to start it.
    const starting = state.starting && now - state.starting < 1500
    const word = b.online ? "Online now" : starting ? "Checking…" : `Unreachable${b.lastOpened ? ` · Last opened ${b.lastOpened}` : ""}`
    const wordStyle = b.online ? plain : starting ? s.style({ fg: 4 }) : s.style({ fg: 1 })
    text(frame, right.x, y, "Bot's computer", plain)
    if (widthOf(word) + 16 > right.columns) y++
    text(frame, right.x + right.columns - widthOf(word), y, word, wordStyle)
    y++
    if (!b.online) {
      Listbox.Root(
        frame,
        {
          id: "start-host",
          label: "Start the computer",
          items: [{ value: "start", label: `${COPY.hostHint}  (demo: enter starts it)` }],
          onValueChange: () => {
            state.starting = now
            later(b, 1500, (x) => {
              x.online = true
              x.lastOpened = ""
              x.computer = "Asleep"
              note(`${x.name}'s computer is Online now; it sleeps until you send`)
            })
          },
        },
        (root) => Listbox.Content(root, { x: right.x, y, columns: right.columns, rows: 1 }),
      )
      y++
    }
    y++
  }
  for (const group of SETTINGS[state.section] ?? []) {
    if (y >= right.y + right.rows) break
    if (group.group) {
      text(frame, right.x, y++, group.group, bold)
    }
    for (const [k, v] of group.rows) {
      if (y >= right.y + right.rows) break
      text(frame, right.x, y, truncate(k, right.columns - widthOf(v) - 2), plain)
      text(frame, right.x + right.columns - widthOf(v), y, v, s.style({ fg: MUTED }))
      y++
    }
    y++
  }
  if (state.section === "Vault" || state.section === "Usage & billing") muteAll(Math.min(y, right.y + right.rows - 1), "Demo: nothing behind this page.")
}

function drawApps(frame: Frame, rect: Rect) {
  const s = frame.styles
  const muted = s.style(frame.theme.muted)
  const plain = s.style({})
  text(frame, rect.x, rect.y, "/", muted)
  Input.Root(
    frame,
    { id: "apps-search", label: "Search across apps and skills", value: state.appsQuery, placeholder: "Search across apps and skills", onValueChange: (v) => (state.appsQuery = v) },
    (root) => Input.Field(root, { x: rect.x + 2, y: rect.y, columns: rect.columns - 2, rows: 1 }),
  )
  const words = state.appsQuery.toLowerCase().split(/\s+/).filter(Boolean)
  const holds = (texts: string[]) => words.every((w) => texts.some((t) => t.toLowerCase().includes(w)))
  type Entry = { value: string; label: string; head?: string; desc?: string }
  const entries: Entry[] = []
  for (const section of APP_SECTIONS) {
    const apps = section.apps.filter((a) => holds([a.name, a.desc ?? "", a.category]))
    apps.forEach((a, i) => entries.push({ value: `app:${a.name}`, label: a.name, desc: a.desc ?? a.category, head: i === 0 ? section.title : undefined }))
  }
  const temps = TEMPLATES.filter((t) => holds([t.name, t.does]))
  temps.forEach((t, i) => entries.push({ value: `bot:${t.name}`, label: t.name, desc: t.does, head: i === 0 ? "Bot templates" : undefined }))
  const area = { x: rect.x, y: rect.y + 2, columns: rect.columns, rows: rect.rows - 3 }
  if (!entries.length) {
    text(frame, area.x, area.y, COPY.noMatches(state.appsQuery.trim()), muted)
    return
  }
  // Rows with their heads, scrolled to keep the highlight in view.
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
          if (template) createBot(template.name, template.first)
          state.overlay = ""
        } else note(`${value.slice(4)}: connecting apps is out of scope for now (decision 0004)`)
      },
    },
    (listbox) =>
      Listbox.Content(listbox, area, (root) => {
        const lit = root.api.current()
        const at = layout.find((one) => one.entry.value === lit)?.y ?? 0
        const offset = Math.max(0, at - area.rows + 2)
        for (const { entry, y: row } of layout) {
          const top = area.y + row - offset
          if (entry.head && top - 1 >= area.y && top - 1 < area.y + area.rows) text(frame, area.x, top - 1, entry.head, muted)
          if (top < area.y || top >= area.y + area.rows) continue
          Listbox.Item(root, { x: area.x, y: top, columns: area.columns, rows: 1 }, () => {}, { value: entry.value, label: entry.label })
          const on = lit === entry.value && root.focused
          const end = text(frame, area.x + 1, top, entry.label, on ? s.style({ inverse: true, bold: true }) : plain)
          text(frame, end + 2, top, truncate(entry.desc ?? "", area.columns - (end - area.x) - 14), muted)
          const action = entry.value.startsWith("bot:") ? "Create" : "Connect"
          text(frame, area.x + area.columns - action.length, top, action, muted)
        }
      }),
  )
  text(frame, rect.x, rect.y + rect.rows - 1, "Your plugins · View all", muted, rect)
}

function drawVoice(frame: Frame, rect: Rect, b: Bot) {
  const s = frame.styles
  const muted = s.style(frame.theme.muted)
  const bold = s.style({ bold: true })
  // The Speed slider: 0.5x to 2.0x, a tenth at a time (←→).
  const track = Math.max(10, rect.columns - 18)
  const steps = Array.from({ length: 16 }, (_, i) => (0.5 + i / 10).toFixed(1))
  text(frame, rect.x, rect.y, "Speed", bold)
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
        const bar = Array.from({ length: track }, (_, i) => (i === at ? "●" : i < at ? "━" : "─")).join("")
        text(frame, rect.x + 7, rect.y, bar, list.focused ? s.style({ bold: true }) : s.style({}))
      }),
  )
  text(frame, rect.x + 8 + track, rect.y, speedText(b.speed), bold)
  text(frame, rect.x, rect.y + 1, "←→ speed · tab · ↑↓ voice · enter picks", muted)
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
        state.overlay = ""
      },
    },
    (listbox) =>
      Listbox.Content(listbox, { x: rect.x, y: rect.y + 3, columns: rect.columns, rows: rect.rows - 3 }, (root) => {
        const lit = root.api.current()
        const index = Math.max(0, VOICES.findIndex(([name]) => name === lit))
        const rows = rect.rows - 3
        const offset = Math.max(0, Math.min(index - Math.floor(rows / 2), VOICES.length - rows))
        VOICES.slice(offset, offset + rows).forEach(([name, line], i) => {
          const y = rect.y + 3 + i
          Listbox.Item(root, { x: rect.x, y, columns: rect.columns, rows: 1 }, () => {}, { value: name, label: name })
          const on = name === lit
          text(frame, rect.x, y, name === b.voice ? "●" : " ", bold)
          const end = text(frame, rect.x + 2, y, name.padEnd(9), on ? s.style({ inverse: true, bold: true }) : name === b.voice ? bold : s.style({}))
          text(frame, end + 1, y, line, muted)
        })
      }),
  )
}

function drawLanguage(frame: Frame, rect: Rect, b: Bot) {
  Listbox.Root(
    frame,
    {
      id: "languages",
      label: "Language",
      items: LANGUAGES.map((one) => ({ value: one, label: one === b.language ? `${one}  ✓` : one })),
      value: b.language,
      defaultHighlighted: b.language,
      onValueChange: (value) => {
        b.language = value
        state.overlay = ""
      },
    },
    (root) => Listbox.Content(root, rect),
  )
}

function drawNewBot(frame: Frame, rect: Rect) {
  const s = frame.styles
  const muted = s.style(frame.theme.muted)
  text(frame, rect.x, rect.y, "Bot name", muted)
  Input.Root(
    frame,
    { id: "new-name", label: "Bot name", value: state.newName, placeholder: "Bot", onValueChange: (v) => (state.newName = v) },
    (root) => Input.Field(root, { x: rect.x, y: rect.y + 1, columns: rect.columns, rows: 1 }),
  )
  text(frame, rect.x, rect.y + 3, "First message", muted)
  Input.Root(
    frame,
    { id: "new-first", label: "First message", value: state.newFirst, placeholder: COPY.firstMessage, onValueChange: (v) => (state.newFirst = v) },
    (root) => Input.Field(root, { x: rect.x, y: rect.y + 4, columns: rect.columns, rows: 1 }),
  )
  const items = [
    { value: "cancel", label: "Cancel" },
    { value: "create", label: "Create" },
  ]
  Listbox.Root(
    frame,
    {
      id: "new-buttons",
      label: "Create new Bot",
      items,
      defaultHighlighted: "create",
      onValueChange: (value) => {
        if (value === "create") createBot(state.newName.trim() || "Bot", state.newFirst.trim())
        state.overlay = ""
      },
    },
    (listbox) =>
      Listbox.Content(listbox, { x: rect.x, y: rect.y + 6, columns: rect.columns, rows: 1 }, (root) => {
        let x = rect.x + rect.columns - 22
        for (const item of items) {
          const label = `  ${item.label}  `
          Listbox.Item(root, { x, y: rect.y + 6, columns: label.length, rows: 1 }, () => {}, item)
          const on = root.api.current() === item.value
          text(frame, x, rect.y + 6, label, on && root.focused ? s.style({ inverse: true, bold: true }) : on ? s.style({ bold: true }) : muted)
          x += label.length + 2
        }
      }),
  )
  text(frame, rect.x, rect.y + 8, "Shape and colour pickers: not in this demo", muted, rect)
}

/** Create (create-oracle trace): Creating…, the bot opens, it greets you; or your first message goes. */
function createBot(name: string, first: string) {
  const id = `bot-${bots.length}-${Math.floor(now)}`
  const b = makeBot(id, name, { status: COPY.creating })
  bots.push(b)
  note(COPY.creating)
  const created = now
  later(b, CREATE.opens - CREATE.creating, (x) => {
    openBot(x.id)
    x.status = ""
    x.rows.push({ t: "time", text: `Today ${clock()}` })
    if (first) send(x, first)
  })
  if (!first) {
    later(b, CREATE.greets - CREATE.creating, (x) => {
      x.rows.push({ t: "assistant", text: CREATE.greeting.text })
      x.status = COPY.replied(x.name)
      if (x.id !== state.active) x.unread = true
      void created
    })
  }
}

function drawGoto(frame: Frame, rect: Rect) {
  const muted = frame.styles.style(frame.theme.muted)
  text(frame, rect.x, rect.y, "/", muted)
  Input.Root(
    frame,
    {
      id: "goto-search",
      label: "Go to a bot by name",
      value: state.gotoQuery,
      placeholder: "Bot name",
      onValueChange: (v) => (state.gotoQuery = v),
      onSubmit: () => {
        const hit = bots.find((one) => one.name.toLowerCase().includes(state.gotoQuery.trim().toLowerCase()))
        if (hit) openBot(hit.id)
        state.overlay = ""
      },
    } as Parameters<typeof Input.Root>[1],
    (root) => Input.Field(root, { x: rect.x + 2, y: rect.y, columns: rect.columns - 2, rows: 1 }),
  )
  const q = state.gotoQuery.trim().toLowerCase()
  const hits = bots.filter((one) => one.name.toLowerCase().includes(q))
  Listbox.Root(
    frame,
    {
      id: "goto",
      label: "Bots",
      items: hits.map((one, i) => ({ value: one.id, label: `${one.name}${one.main ? "  Main Bot" : ""}${i < 9 ? `   alt+${i + 1}` : ""}` })),
      onValueChange: (value) => {
        openBot(value)
        state.overlay = ""
      },
    },
    (root) => Listbox.Content(root, { x: rect.x, y: rect.y + 2, columns: rect.columns, rows: rect.rows - 2 }),
  )
}

function drawShortcuts(frame: Frame, rect: Rect) {
  const s = frame.styles
  const muted = s.style(frame.theme.muted)
  let y = rect.y
  text(frame, rect.x, y, "Oracle", muted)
  text(frame, rect.x + 14, y, "Here", muted)
  y += 2
  for (const group of SHORTCUTS) {
    if (y >= rect.y + rect.rows) break
    text(frame, rect.x, y++, truncate(group.group, rect.columns), s.style({ bold: true }))
    for (const [oracle, here, what] of group.rows) {
      if (y >= rect.y + rect.rows) break
      text(frame, rect.x, y, oracle, muted)
      text(frame, rect.x + 14, y, here, s.style({}))
      text(frame, rect.x + 28, y, truncate(what, rect.columns - 28), muted)
      y++
    }
    y++
  }
}

function drawPrompts(frame: Frame, rect: Rect, b: Bot) {
  const s = frame.styles
  const muted = s.style(frame.theme.muted)
  text(frame, rect.x, rect.y, "Each one plays its oracle trace at its recorded times. enter sends it to the open bot.", muted, rect)
  Listbox.Root(
    frame,
    {
      id: "prompts",
      label: "Recorded prompts",
      items: RECORDED.map((r) => ({ value: r.id, label: r.prompt })),
      onValueChange: (value) => {
        const rec = RECORDED.find((r) => r.id === value)
        state.overlay = ""
        if (!rec) return
        if (b.run || b.pending || b.sending) return note(`${b.name} is busy: wait for the reply`)
        send(b, rec.prompt, rec)
      },
    },
    (listbox) =>
      Listbox.Content(listbox, { x: rect.x, y: rect.y + 2, columns: rect.columns, rows: rect.rows - 2 }, (root) => {
        const lit = root.api.current()
        RECORDED.forEach((rec, i) => {
          const y = rect.y + 2 + i
          if (y >= rect.y + rect.rows) return
          Listbox.Item(root, { x: rect.x, y, columns: rect.columns, rows: 1 }, () => {}, { value: rec.id, label: rec.prompt })
          const meta = `${rec.version} · ${(Math.max(...rec.replies.map((r) => r.t), rec.ask?.at ?? 0) / 1000).toFixed(1)}s`
          const on = lit === rec.id && root.focused
          text(frame, rect.x, y, truncate(rec.prompt, rect.columns - meta.length - 2), on ? s.style({ inverse: true }) : s.style({}))
          text(frame, rect.x + rect.columns - meta.length, y, meta, muted)
        })
      }),
  )
}

// ---------------------------------------------------------------- keys

function keys(key: Key, frame: Frame) {
  const b = bot()
  state.manual = true
  state.idle = now
  if (matchesShortcut(key, "ctrl+o")) {
    state.panel = !state.panel
    return true
  }
  if (matchesShortcut(key, "ctrl+g")) {
    state.section = "General"
    openOverlay("settings")
    return true
  }
  if (matchesShortcut(key, "ctrl+b")) return openOverlay("goto"), true
  if (matchesShortcut(key, "ctrl+n")) return openOverlay("newbot"), true
  if (matchesShortcut(key, "ctrl+t")) return openOverlay("apps"), true
  if (matchesShortcut(key, "ctrl+p")) return openOverlay("prompts"), true
  // ctrl+/ arrives as 0x1f, which reads as a ctrl key with an odd base ("\x7f", "_" or "7").
  if ((key.ctrl && ["", "\x7f", "/", "_", "7"].includes(key.base)) || matchesShortcut(key, "ctrl+/") || matchesShortcut(key, "f1")) return openOverlay("shortcuts"), true
  if (matchesShortcut(key, "ctrl+x")) return stop(b)
  if (key.alt && /^[1-9]$/.test(key.base ?? key.name)) {
    const target = bots[Number(key.base ?? key.name) - 1]
    if (target) openBot(target.id)
    return true
  }
  if (state.overlay === "voice" && (matchesShortcut(key, "left") || matchesShortcut(key, "right"))) {
    b.speed = Math.round(Math.min(2, Math.max(0.5, b.speed + (matchesShortcut(key, "right") ? 0.1 : -0.1))) * 10) / 10
    return true
  }
  if (matchesShortcut(key, "escape")) {
    if (state.overlay) {
      state.overlay = ""
      return true
    }
    if (state.panel && frame.rect.columns < 110) {
      state.panel = false
      return true
    }
    return false
  }
  if (frame.focused.startsWith("ask/") && b.pending?.kind === "approval") {
    if (matchesShortcut(key, "left") || matchesShortcut(key, "right")) {
      state.askAt = state.askAt === "allow" ? "deny" : "allow"
      return true
    }
  }
    // In an empty Prompt, ↑ brings back the last message.
  if (frame.focused === "message/field" && state.draft === "" && matchesShortcut(key, "up")) {
    const last = b.sentHistory[b.sentHistory.length - 1]
    if (last) {
      state.draft = last
      return true
    }
  }
  return false
}

export const options: AppOptions = { view, keys, theme, mouse: true, fps: 30 }

/** For the snapshots: start again from the top. */
export function reset() {
  bots = makeBots()
  Object.assign(state, { active: "oracle", draft: "", manual: false, idle: 0, script: 0, overlay: "", panel: null })
  timers.length = 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // `--look code` runs the Bark Code pass (barkbot-code.ts), to compare.
  const at = process.argv.indexOf("--look")
  if (at > 0 && process.argv[at + 1] === "code") {
    const code = await import("./barkbot-code.ts")
    runApp(code.options)
  } else runApp(options)
}
