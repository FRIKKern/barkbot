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
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath, pathToFileURL } from "node:url"
import {
  type AppOptions,
  center,
  createImage,
  createMarkdown,
  drawImage,
  type Image,
  easeOut,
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
import { BREEDS, COAT_COLOURS, H as DOG_H, W as DOG_W, EARS, GROUPS, MARKINGS, POSES as DOG_POSES, SIZES, TAILS, bounds, breedOf, drawDog, type Look, lookOf, paint, rgba, surprise } from "./dogs.ts"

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
  | { t: "assistant"; text: string; from?: number; to?: number }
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
  landedAt: number
  /** A Barkie's dog, made in the creator; the recorded bots have none. */
  look?: Look
  attaching: string[]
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
    landedAt: -1000,
    attaching: [],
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
  overlay: "" as "" | "settings" | "apps" | "voice" | "language" | "newbot" | "goto" | "shortcuts" | "prompts" | "attach",
  viewer: null as { names: string[]; at: number } | null,
  attach: [] as string[],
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
  skipSplash: false,
  railWide: null as boolean | null,
  railAuto: true,
  activityScroll: 0,
  autoTyped: "",
}
const initialState = structuredClone(state)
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
  b.attaching = rec.attach?.kind === "pictures" ? rec.attach.names : rec.attach?.kind === "file" ? [rec.attach.name] : []
  b.status = COPY.sending
  if (wasAsleep) b.computer = "Waking up…"
  steps.push({
    at: rec.own,
    act: (x) => {
      x.sending = false
      x.attaching = []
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
  if (rec.typing !== undefined) steps.push({ at: rec.typing, act: (x) => (x.label = COPY.typing) })
  steps.push(...replySteps(rec.replies, rec.typing ?? rec.label.t, !rec.ask))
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

/** Each reply arrives word by word and is whole at its recorded time (a demo: the oracle's text is never
 *  kept, only its length and time). Its words come at a writer's cadence, ~30 ms a character, in the
 *  window from the turn's label, or the reply before it, to its bubble's time (chat/turn.ts: text_delta
 *  from the label until the bubble, in ~50 ms pieces). */
function replySteps(replies: { t: number; text: string }[], start: number, ends: boolean): Step[] {
  const steps: Step[] = []
  let from = start
  replies.forEach((reply, index) => {
    // The turn's own label stays up for a beat (900 ms) before the words start; then they come at the
    // writer's cadence, and never in less than 300 ms.
    const at = Math.min(reply.t - 300, Math.max(from + (index === 0 ? 900 : 0), reply.t - reply.text.length * 30))
    const last = index === replies.length - 1 && ends
    steps.push({
      at,
      act: (x) => {
        x.rows.push({ t: "assistant", text: reply.text, from: now, to: (x.run?.base ?? now) + reply.t })
        x.label = COPY.typing
        x.landedAt = now
      },
    })
    steps.push({ at: reply.t, act: (x) => land(x, reply.text, last, true) })
    from = reply.t
  })
  return steps
}

/** A reply bubble is whole; the last one ends the turn. */
function land(b: Bot, words: string, last: boolean, streamed = false) {
  if (streamed) {
    const row = [...b.rows].reverse().find((r) => r.t === "assistant")
    if (row && row.t === "assistant") row.to = now
  } else b.rows.push({ t: "assistant", text: words })
  b.landedAt = now
  if (!last) return
  b.label = null
  b.working = false
  b.status = COPY.replied(b.name)
  persist()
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
    const steps: Step[] = replySteps(replies, 0, true)
    b.run = { base: now, steps, next: 0, row: b.rows.length - 1, sent: now, words: pending.rec.prompt, trace: pending.rec.trace }
  } else {
    const at = pending.choices.indexOf(value)
    b.rows.push({ t: "answered", question: pending.question, letter: LETTERS[at] ?? "·", label: value })
    const steps: Step[] = [
      { at: CHOSEN.working, act: (x) => ((x.working = true), (x.status = COPY.working(x.name))) },
      { at: CHOSEN.label.t, act: (x) => (x.label = CHOSEN.label.text) },
      ...replySteps([{ t: CHOSEN.replies[0]?.t ?? 4115, text: CHOSEN.reply(value) }], CHOSEN.label.t, true),
    ]
    b.run = { base: now, steps, next: 0, row: b.rows.length - 1, sent: now, words: value, trace: CHOSEN.trace }
  }
}

/** ctrl+x. Not the oracle's (J05 is out of phase 1, decision 0012); Barkpark's interrupt is real. */
function stop(b: Bot) {
  if (!b.run && !b.sending) return false
  for (const row of b.rows) {
    if (row.t === "assistant" && row.from !== undefined && row.to !== undefined && now < row.to) {
      const share = Math.max(0, Math.min(1, (now - row.from) / Math.max(1, row.to - row.from)))
      const cut = row.text.lastIndexOf(" ", Math.floor(row.text.length * share))
      row.text = row.text.slice(0, Math.max(0, cut)) + "…"
      row.to = now
    }
  }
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
  state.autoTyped = state.draft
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
// The ground and the ladder are the reference app's own (BarkBot's base.css, read off the oracle): the
// page rgb 18, the rail rgb 14, raised parts rgb 31, ink 245 at 100, 66 and 40 per cent. Ink is the
// brand's neutral skin; the only accent is the dog's rose tongue. Red means Unreachable, nothing else.
const INK = "#f5f5f5"
const MUTED = "#a8a8a8"
const FAINT = "#6f6f6f"
const LINE = "#2a2a2a"
const GROUND = "#121212"
const RAIL = "#0e0e0e"
const PANEL = GROUND
const RAISED = "#1f1f1f"
const USER = "#3b3b3b"
const BOT = "#1b1b1b"
const STITCH = "#171717"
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
const MARK_MINI = [".#.#.....", "#####..#.", "####T.#.#", "####...#."]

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

/** A raised part with the knit's soft corner (BarkUI's --bark-corner, soft by default): each corner cell
 *  keeps only its inner quarter, a stitch stepped in on both edges. */
function panel(frame: Frame, r: Rect, ground = RAISED, under = GROUND) {
  if (r.columns < 2 || r.rows < 1) return
  const s = frame.styles
  const fill = s.style({ bg: ground })
  for (let y = r.y; y < r.y + r.rows; y++) text(frame, r.x, y, " ".repeat(r.columns), fill)
  const corner = s.style({ fg: ground, bg: under })
  if (r.rows === 1) {
    text(frame, r.x, r.y, "▐", corner)
    text(frame, r.x + r.columns - 1, r.y, "▌", corner)
    return
  }
  text(frame, r.x, r.y, "▗", corner)
  text(frame, r.x + r.columns - 1, r.y, "▖", corner)
  text(frame, r.x, r.y + r.rows - 1, "▝", corner)
  text(frame, r.x + r.columns - 1, r.y + r.rows - 1, "▘", corner)
}

/** The knit as a texture: a row of stitches in the ground's next grey, under nothing that is read. */
function knitRow(frame: Frame, x: number, y: number, columns: number, ground: string, tone = STITCH) {
  text(frame, x, y, "▄▀".repeat(Math.ceil(columns / 2)).slice(0, columns), frame.styles.style({ fg: tone, bg: ground }))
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

// ---------------------------------------------------------------- pictures

// The pictures a turn sends. The repo keeps none of the oracle's (O2: "no picture from the capture is
// kept"); its gate scenes draw plain squares of colour named by their colour (Cards.tsx scenePicture),
// so these are those stand-ins, the same five colours. A picture is data, so it keeps its colour.
const PICTURE_COLOURS: Record<string, [number, number, number]> = {
  "red.png": [0xbb, 0x33, 0x33],
  "green.png": [0x33, 0xaa, 0x33],
  "blue.png": [0x33, 0x33, 0xbb],
  "yellow.png": [0xbb, 0xbb, 0x33],
  "purple.png": [0x88, 0x33, 0x88],
}
const pictures = new Map<string, Image>()

/** A 32 by 32 square of a colour, lit a little from the top left as a photo would be; `dim` darkens it for the +N tile. */
function picture(name: string, dim = false): Image {
  const key = `${name}${dim ? ":dim" : ""}`
  const known = pictures.get(key)
  if (known) return known
  const n = 32
  const px = new Uint8Array(n * n * 4)
  const page = name.endsWith(".txt")
  const [r, g, b] = PICTURE_COLOURS[name] ?? [0x77, 0x77, 0x77]
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const at = (y * n + x) * 4
      let c: [number, number, number]
      if (page) {
        // A page with four lines on it (Cards.tsx PageMark), for a text file.
        const line = [8, 13, 18, 23].includes(y) && x > 6 && x < (y === 23 ? 18 : 26)
        c = line ? [0x8a, 0x8a, 0x8a] : [0xe8, 0xe8, 0xe8]
      } else {
        const light = 1.12 - ((x + y) / (2 * n)) * 0.24
        c = [Math.min(255, r * light), Math.min(255, g * light), Math.min(255, b * light)]
      }
      if (dim) c = [c[0] * 0.35 + 18 * 0.65, c[1] * 0.35 + 18 * 0.65, c[2] * 0.35 + 18 * 0.65]
      px[at] = c[0]
      px[at + 1] = c[1]
      px[at + 2] = c[2]
      px[at + 3] = 255
    }
  }
  const image = createImage(px, n, n)
  pictures.set(key, image)
  return image
}

/** Where pictures sit in the conversation's lines, to be drawn over them once the lines are down. */
interface Placement {
  line: number
  x: number
  columns: number
  rows: number
  name: string
  dim: boolean
  label?: string
  group?: string[]
  index?: number
}
let placements: Placement[] = []

/** The picture viewer (Viewer.tsx): one picture large, "3 / 5", ← → for the others, esc closes. */
function openViewer(names: string[], at: number) {
  state.viewer = { names, at: Math.max(0, at) }
  state.focus = "viewer/content"
}

function drawViewer(frame: Frame) {
  const v = state.viewer
  if (!v) return
  const s = frame.styles
  const { columns, rows } = frame.rect
  const ground = "#0a0a0a"
  for (let y = 0; y < rows; y++) text(frame, 0, y, " ".repeat(columns), s.style({ bg: ground }))
  const name = v.names[v.at] ?? ""
  const side = Math.max(4, Math.min(rows - 6, Math.floor((columns - 8) / 2)))
  const w = side * 2
  const x = Math.floor((columns - w) / 2)
  const y = 2
  panel(frame, { x: x - 1, y: y - 1, columns: w + 2, rows: side + 2 }, "#1a1a1a", ground)
  drawImage(frame, { x, y, columns: w, rows: side }, picture(name))
  const caption = `${name}   ${v.at + 1} / ${v.names.length}`
  text(frame, Math.floor((columns - widthOf(caption)) / 2), y + side + 1, caption, s.style({ fg: INK, bg: ground, bold: true }))
  text(frame, Math.floor((columns - 46) / 2), y + side + 2, "a stand-in: the repo keeps no pictures (O2)".padStart(45), s.style({ fg: FAINT, bg: ground }))
  const keys = "← → the others · esc closes"
  text(frame, Math.floor((columns - widthOf(keys)) / 2), rows - 1, keys, s.style({ fg: FAINT, bg: ground }))
  // One list to hold the keys while it is open: ← → move, esc closes.
  Listbox.Root(
    frame,
    { id: "viewer", label: "Picture viewer", items: v.names.map((one) => ({ value: one, label: one })), highlighted: name, onHighlight: (value) => (v.at = Math.max(0, v.names.indexOf(value))) },
    (listbox) => Listbox.Content(listbox, { x: 0, y: rows - 1, columns: 1, rows: 1 }, () => {}),
  )
}

/** Draws the pictures whose whole tile is in view: an image is shown whole or not at all. */
function drawPictures(frame: Frame, view: Rect, offset: number, lift: number) {
  for (const p of placements) {
    const y = view.y + p.line + lift - offset
    if (y + p.rows <= view.y || y >= view.y + view.rows) continue
    if (y < view.y || y + p.rows > view.y + view.rows) {
      // Part of the tile is in view: its picture's colour fills what shows; the image waits for the whole.
      const [r, g, b] = PICTURE_COLOURS[p.name] ?? [0x3a, 0x3a, 0x3a]
      const k = p.dim ? 0.35 : 1
      const hex = `#${[r, g, b].map((c) => Math.round(c * k + 18 * (1 - k)).toString(16).padStart(2, "0")).join("")}`
      for (let row = Math.max(y, view.y); row < Math.min(y + p.rows, view.y + view.rows); row++) text(frame, view.x + p.x, row, " ".repeat(p.columns), frame.styles.style({ bg: p.name.endsWith(".txt") ? "#e8e8e8" : hex }))
      continue
    }
    drawImage(frame, { x: view.x + p.x, y, columns: p.columns, rows: p.rows }, picture(p.name, p.dim))
    if (p.label) {
      const lx = view.x + p.x + Math.floor((p.columns - widthOf(p.label)) / 2)
      text(frame, lx, y + Math.floor(p.rows / 2), p.label, frame.styles.style({ fg: INK, bg: "#2a2a2a", bold: true }))
    }
  }
}

// ---------------------------------------------------------------- the conversation

/** A bubble with the knit's soft corners, padded two cells, its text inside; `reveal` is how many
 *  characters show while it streams (laid out whole first, so nothing reflows). */
function bubble(frame: Frame, lines: Line[], body: Line[], max: number, columns: number, right: boolean, ground: string, ids: Map<number, Record<string, unknown>>, reveal = Infinity) {
  const s = frame.styles
  const plain = s.style({ bg: GROUND })
  const fill = s.style({ bg: ground })
  const cap = s.style({ fg: ground, bg: GROUND })
  const inner = Math.max(1, ...body.map((l) => l.reduce((n, span) => n + widthOf(span.text), 0)))
  const w = Math.min(max, inner + 4)
  const pad = (n: number) => ({ text: " ".repeat(Math.max(0, n)), style: plain })
  const lead = right ? columns - w : 0
  lines.push([pad(lead), { text: `▗${"▄".repeat(Math.max(0, w - 2))}▖`, style: cap }])
  let left = reveal
  for (const line of body) {
    const used = line.reduce((n, span) => n + widthOf(span.text), 0)
    const spans = line.map((span) => {
      const shown = left >= span.text.length ? span.text : span.text.slice(0, Math.max(0, left)).padEnd(span.text.length)
      left -= span.text.length
      return { text: shown, style: s.style({ fg: INK, bg: ground, ...(ids.get(span.style) ?? {}) }) }
    })
    lines.push([pad(lead), { text: "  ", style: fill }, ...spans, { text: " ".repeat(Math.max(0, w - 2 - used)), style: fill }])
  }
  lines.push([pad(lead), { text: `▝${"▀".repeat(Math.max(0, w - 2))}▘`, style: cap }])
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

/** The oracle's working line: its face is never still (squash to a third, spring back, lean), and its
 *  words run a shimmer, a bright band crossing them every 2.2 s (transcript.css .work-mark, .work-label). */
function workingLine(frame: Frame, words: string): Line {
  const s = frame.styles
  const t = (now % 3800) / 3800
  const face = t < 0.1 ? "▄▄" : t < 0.25 ? "▆▆" : t > 0.58 && t < 0.72 ? "▟▛" : "██"
  const band = ((now % 2200) / 2200) * (words.length + 12) - 6
  const spans: Line = [{ text: "  ", style: s.style({ bg: GROUND }) }, { text: face, style: s.style({ fg: INK, bg: GROUND }) }, { text: "  ", style: s.style({ bg: GROUND }) }]
  ;[...words].forEach((ch, i) => {
    const d = Math.abs(i - band)
    const tone = d < 1.5 ? INK : d < 3.5 ? "#b8b8b8" : "#6a6a6a"
    spans.push({ text: ch, style: s.style({ fg: tone, bg: GROUND }) })
  })
  return spans
}

/** The empty state: BarkBot's dog, the bot's name, and the one way in. */
function emptyState(frame: Frame, b: Bot, columns: number, rows: number): Line[] {
  const s = frame.styles
  const out: Line[] = []
  const ground = s.style({ bg: GROUND })
  const centre = (value: string, style: number): Line => [{ text: " ".repeat(Math.max(0, Math.floor((columns - widthOf(value)) / 2))), style: ground }, { text: value, style }]
  const markRows = columns >= 30 && rows >= 16 ? MARK.length / 2 : 0
  for (let i = 0; i < markRows; i++) out.push([])
  emptyMarkAt = markRows ? 0 : -1
  out.push([])
  out.push(centre(b.name, s.style({ fg: INK, bg: GROUND, bold: true })))
  if (!b.online) {
    out.push(centre(`${b.name}'s computer is Unreachable`, s.style({ fg: RED, bg: GROUND })))
    out.push([])
    out.push(centre("Settings › Computer starts it · ctrl+g", s.style({ fg: FAINT, bg: GROUND })))
  } else {
    out.push(centre("An AI agent with its own computer", s.style({ fg: MUTED, bg: GROUND })))
    out.push([])
    out.push(centre(`Try “${RECORDED[0]?.prompt ?? ""}”`, s.style({ fg: FAINT, bg: GROUND })))
  }
  return out
}
let emptyMarkAt = -1

/** The conversation as the app lays it out: a time row, your bubbles right, the bot's left, its cards. */
function transcript(frame: Frame, b: Bot, columns: number, starts: number[], rows = 40): Line[] {
  const md = markdownFor(frame)
  const ids = mdStyles ?? new Map()
  const s = frame.styles
  const faint = s.style({ fg: FAINT, bg: GROUND })
  const plain = s.style({ bg: GROUND })
  const lines: Line[] = []
  emptyMarkAt = -1
  placements = []
  const pad = (n: number) => ({ text: " ".repeat(Math.max(0, n)), style: plain })
  const centre = (value: string, style: number): Line => [pad(Math.floor((columns - widthOf(value)) / 2)), { text: value, style }]
  const max = Math.max(16, Math.min(columns - 4, Math.floor(columns * 0.8)))
  const bold = s.style({ fg: INK, bold: true })
  ids.set(bold, { bold: true })
  ids.set(faint, { fg: FAINT })
  if (b.rows.length === 0 && !b.run && !b.sending) return emptyState(frame, b, columns, rows)
  b.rows.forEach((row, index) => {
    starts[index] = lines.length
    const prev = b.rows[index - 1]
    if (row.t === "time") {
      const seam = "▄▀▄▀▄▀"
      const t = ` ${row.text} `
      const lead = Math.max(0, Math.floor((columns - widthOf(t)) / 2) - seam.length)
      const stitch = s.style({ fg: "#2a2a2a", bg: GROUND })
      lines.push([], [pad(lead), { text: seam, style: stitch }, { text: t, style: faint }, { text: seam, style: stitch }])
    } else if (row.t === "system") {
      lines.push([])
      for (const one of wrap(row.text, columns - 8)) lines.push(centre(one, faint))
    } else if (row.t === "file") {
      lines.push([])
      const w = Math.min(max, Math.max(5 + widthOf(truncate(row.name, max - 11)), 5 + widthOf(row.size)) + 4)
      const at = lines.length
      bubble(frame, lines, [[{ text: "     ", style: plain }, { text: truncate(row.name, max - 11), style: bold }], [{ text: "     ", style: plain }, { text: row.size, style: faint }]], max, columns, true, RAISED, ids)
      placements.push({ line: at + 1, x: columns - w + 2, columns: 3, rows: 2, name: row.name, dim: false })
    } else if (row.t === "pictures") {
      // Square tiles, three at most, the third dimmed with +N (Cards.tsx PictureTiles), knit-cornered.
      // Three square tiles at most, the third dimmed with +N; each a picture in a knit frame (156 px in
      // the app: here 10 cells by 5 rows, the picture 8 by 4, square in half blocks).
      lines.push([])
      const more = row.names.length - 2
      const tile = 10
      const shown = row.names.slice(0, 3)
      const left = columns - (tile * shown.length + (shown.length - 1))
      const first = lines.length
      const frameTone = "#262626"
      for (let r = 0; r < 6; r++) {
        const line: Line = [pad(left)]
        shown.forEach((_, i) => {
          const cap = s.style({ fg: frameTone, bg: GROUND })
          if (r === 0) line.push({ text: `▗${"▄".repeat(tile - 2)}▖`, style: cap })
          else if (r === 5) line.push({ text: `▝${"▀".repeat(tile - 2)}▘`, style: cap })
          else line.push({ text: " ".repeat(tile), style: s.style({ bg: frameTone }) })
          if (i < shown.length - 1) line.push({ text: " ", style: plain })
        })
        lines.push(line)
      }
      shown.forEach((name, i) => {
        const rest = i === 2 && row.names.length > 3
        placements.push({ line: first + 1, x: left + i * (tile + 1) + 1, columns: tile - 2, rows: 4, name, dim: rest, label: rest ? ` +${more} ` : undefined, group: row.names, index: i })
      })
    } else if (row.t === "user") {
      if (prev?.t !== "file" && prev?.t !== "pictures" && prev?.t !== "user") lines.push([])
      bubble(frame, lines, wrap(row.text, max - 4).map((one): Line => [{ text: one, style: plain }]), max, columns, true, USER, ids)
    } else if (row.t === "assistant") {
      if (prev?.t !== "assistant") lines.push([])
      let reveal = Infinity
      if (row.from !== undefined && row.to !== undefined && now < row.to) {
        // Smooth: ~50 ms pieces, the share of the text that has arrived by now, on the bubble laid out whole.
        const share = Math.max(0, Math.min(1, (Math.floor(now / 50) * 50 - row.from) / Math.max(1, row.to - row.from)))
        const chars = Math.floor(row.text.length * share)
        const cut = row.text.lastIndexOf(" ", chars)
        reveal = chars >= row.text.length ? chars : Math.max(0, cut)
      }
      bubble(frame, lines, md.lines(row.text, max - 4), max, columns, false, BOT, ids, reveal)
    } else if (row.t === "answered") {
      lines.push([])
      const letter = s.style({ fg: GROUND, bg: INK, bold: true })
      ids.set(letter, { fg: GROUND, bg: INK, bold: true })
      bubble(frame, lines, [[{ text: row.question, style: faint }], [], [{ text: ` ${row.letter} `, style: letter }, { text: `  ${row.label}`, style: bold }]], max, columns, false, RAISED, ids)
    } else if (row.t === "decided") {
      lines.push([])
      bubble(frame, lines, [[{ text: `${row.allow ? "✓" : "✗"}  `, style: bold }, { text: COPY.decided(row.allow, row.what), style: plain }], [{ text: `   ${truncate(row.detail.split("\n")[0] ?? "", max - 8)}`, style: faint }]], max, columns, false, RAISED, ids)
    }
  })
  // The working line: the oracle's face and its shimmering words for the turn (J01).
  const streaming = b.rows.some((r) => r.t === "assistant" && r.to !== undefined && now < r.to)
  if ((b.working || b.sending || (b.run && b.label)) && !streaming) {
    const words = b.sending ? COPY.sending : b.label ?? ""
    lines.push([], workingLine(frame, words))
  } else if (streaming) {
    lines.push([], workingLine(frame, COPY.typing))
  }
  // A bubble slides in (transcript.css bubble-in: 12 px up, no fade): two rows, eased out over 180 ms.
  const since = now - b.landedAt
  if (since >= 0 && since < 180) {
    // The newest rows start just under the composer and rise into place.
    const hidden = Math.round(2 * (1 - easeOut(since / 180)))
    if (hidden > 0) lines.splice(Math.max(0, lines.length - hidden), hidden)
  }
  return lines
}

// ---------------------------------------------------------------- the screen

// mark-barkpark, the sitting spitz (look6 marks.js), and the knitted BARKPARK word (D4): the lockup,
// stacked, for the first window only.
const MARK_BARKPARK = [
  ".........#.#....",
  ".........###....",
  "........#####...",
  "........##.###..",
  "........#######.",
  "........######..",
  ".......#####.T..",
  "..###.######....",
  ".#...#######....",
  ".#..########....",
  "..##########....",
  "..##########....",
  "..#######.##....",
  "..#######.##....",
  "..#######.##....",
  ".########.###...",
]
const WORDMARK = [
  "######.....###....######...##...##..######.....###....######...##...##",
  "##...##...##.##...##...##..##..##...##...##...##.##...##...##..##..##.",
  "##...##..##...##..##...##..##.##....##...##..##...##..##...##..##.##..",
  "##...##..##...##..##...##..####.....##...##..##...##..##...##..####...",
  "######...##...##..######...##.##....######...##...##..######...##.##..",
  "##...##..#######..##..##...##..##...##.......#######..##..##...##..##.",
  "##...##..##...##..##...##..##...##..##.......##...##..##...##..##...##",
  "##...##..##...##..##...##..##...##..##.......##...##..##...##..##...##",
  "######...##...##..##...##..##...##..##.......##...##..##...##..##...##",
  "......................................................................",
]
const SPLASH = 1800

/** The first window: the lockup knitted on, row by row, then the app. Any key passes it. */
function drawSplash(frame: Frame) {
  const s = frame.styles
  const { columns, rows } = frame.rect
  const ground = s.style({ bg: GROUND })
  for (let y = 0; y < rows; y++) text(frame, 0, y, " ".repeat(columns), ground)
  const wide = columns >= 76 && rows >= 22
  const markW = 16
  const top = Math.max(0, Math.floor((rows - (wide ? 8 + 2 + 5 + 3 : 8 + 3)) / 2))
  // Knitted on: rows appear from the bottom up over the first 900 ms, as a cast-on would.
  const share = Math.min(1, now / 900)
  const chart = MARK_BARKPARK.map((row, i) => (i >= MARK_BARKPARK.length * (1 - share) ? row : ".".repeat(row.length)))
  drawMark(frame, chart, Math.floor((columns - markW) / 2), top, frame.rect, GROUND)
  let y = top + 9
  if (wide) {
    const word = WORDMARK.map((row, i) => (i >= WORDMARK.length * (1 - share) ? row : ".".repeat(row.length)))
    drawMark(frame, word, Math.floor((columns - 70) / 2), y, frame.rect, GROUND)
    y += 6
  }
  const line = "BarkBot · a demo of the oracle's recorded turns"
  text(frame, Math.floor((columns - widthOf(line)) / 2), y + 1, line, s.style({ fg: MUTED, bg: GROUND }))
  frame.animate()
}

function view(frame: Frame) {
  now = frame.time
  if (forceGraphics) frame.graphics = true
  if (now < SPLASH && !state.skipSplash) return drawSplash(frame)
  if (creator) {
    // The creator is the whole screen: nothing behind it is drawn, so no key, Tab or click reaches it.
    tick()
    drawCreator(frame)
    groundPass(frame)
    if (state.focus) {
      frame.focused = state.focus
      state.focus = ""
      frame.redraw()
    }
    return
  }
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
  const groundAll = s.style({ bg: GROUND })
  for (let y = 0; y < rows; y++) text(frame, 0, y, " ".repeat(columns), groundAll)

  // The app (Shell.tsx): the rail, the conversation, the details panel. Below 800 px the app draws no
  // panel (1.3.0); here, under 110 columns, it comes over the conversation on ctrl+o.
  const docks = columns >= 110
  if (state.panel === null) {
    state.panel = docks
    panelOpen.set(docks ? 1 : 0)
  }
  panelOpen.to(state.panel ? 1 : 0)
  const open = panelOpen.update(frame)
  // The rail is 88 of 1280 px in the app; the panel 320.
  const railWide = state.railWide ?? columns >= 140
  state.railAuto = state.railWide === null
  const railWidth = railWide ? 30 : 12
  const panelWidth = columns >= 160 ? 44 : 38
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
        // You take over from the script: what it had typed goes, what you typed stays.
        if (!state.manual && state.autoTyped && value.startsWith(state.autoTyped)) value = value.slice(state.autoTyped.length)
        state.autoTyped = ""
        state.manual = true
        state.idle = now
        if (value === "?" && (state.draft === "" || state.draft === state.autoTyped)) return openOverlay("shortcuts")
        state.draft = value
      },
      onSubmit: (value) => submit(b, value),
    },
    (root) => {
      const top = { x: railWidth, y: 0, columns: columns - railWidth - docked, rows: 2 }
      const rail = { x: 0, y: 0, columns: railWidth, rows }
      const side = { x: columns - docked, y: 0, columns: docked, rows }
      const main = { x: railWidth + 2, y: 3, columns: columns - railWidth - docked - 4, rows: rows - 4 }
      // The conversation's column: 600 px of the app's centre, here up to 84 cells, centred on one grid.
      const width = Math.min(main.columns, 84)
      const col = { x: main.x + Math.floor((main.columns - width) / 2), y: main.y, columns: width, rows: main.rows }
      const inputRows = Math.min(4, Math.max(1, root.api.rows(Math.max(10, col.columns - 12))))
      const waiting = b.attaching.length ? b.attaching : state.attach
      const tray = waiting.length ? 4 : 0
      const composer = { x: col.x, y: col.y + col.rows - inputRows - 2 - tray, columns: col.columns, rows: inputRows + 2 + tray }
      const ask = { x: col.x, y: composer.y - askRows, columns: col.columns, rows: askRows }
      const chat = { x: col.x, y: col.y, columns: col.columns, rows: Math.max(1, ask.y - col.y - 1) }

      // The composer first: it has the focus when nothing else asks for it. The app's pill, raised, with
      // the knit's soft corners: + at its left, then the Prompt, the voice chat button or Send at its right.
      panel(frame, composer, RAISED)
      if (state.draft) text(frame, composer.x + composer.columns - 5, composer.y + 1 + tray, " ↑ ", s.style({ fg: GROUND, bg: INK, bold: true }))
      else text(frame, composer.x + composer.columns - 5, composer.y + 1 + tray, " ◉ ", s.style({ fg: MUTED, bg: "#2c2c2c" }))
      // The attachments on their way, in the composer's own list (composer.css .attach-pic: 56 px squares).
      waiting.forEach((name, i) => {
        const x = composer.x + 3 + i * 8
        if (x + 6 > composer.x + composer.columns - 2) return
        panel(frame, { x, y: composer.y + 1, columns: 6, rows: 3 }, "#2a2a2a", RAISED)
        drawImage(frame, { x: x + 1, y: composer.y + 1, columns: 4, rows: 3 }, picture(name))
      })
      const fieldY = composer.y + 1 + tray
      text(frame, composer.x + 2, fieldY, "+", s.style({ fg: b.run || pending ? FAINT : MUTED, bg: RAISED }))
      Textarea.Field(root, { x: composer.x + 5, y: fieldY, columns: composer.columns - 12, rows: inputRows })
      composerRect = { x: composer.x + 5, y: fieldY, columns: composer.columns - 12, rows: inputRows }

      drawTop(frame, top, b)

      const starts: number[] = []
      const lines = transcript(frame, b, chat.columns - 1, starts, chat.rows)
      const empty = emptyMarkAt >= 0 || (b.rows.length === 0 && !b.run && !b.sending)
      // A short conversation sits on the composer; the empty state sits in the middle.
      const lift = Math.max(0, empty ? Math.floor((chat.rows - lines.length) / 2) : chat.rows - lines.length)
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
          ScrollArea.Viewport(area, chat, (viewport) => {
            const offset = viewport.api.offset()
            drawLines(frame, viewport.rect, lines, offset)
            drawPictures(frame, viewport.rect, offset, lift)
            const visible = placements.filter((p) => p.group && viewport.rect.y + p.line + lift - offset >= viewport.rect.y && viewport.rect.y + p.line + lift - offset + p.rows <= viewport.rect.y + viewport.rect.rows)
            if (visible.length) {
              Listbox.Root(
                frame,
                {
                  id: "tiles",
                  label: "Pictures",
                  items: visible.map((p, i) => ({ value: `${i}`, label: p.name })),
                  onValueChange: (value) => {
                    const p = visible[Number(value)]
                    if (p?.group) openViewer(p.group, p.index ?? 0)
                  },
                },
                (listbox) =>
                  Listbox.Content(listbox, viewport.rect, (tiles) => {
                    const lit = tiles.api.current()
                    visible.forEach((p, i) => {
                      const y = viewport.rect.y + p.line + lift - offset
                      Listbox.Item(tiles, { x: viewport.rect.x + p.x, y, columns: p.columns, rows: p.rows }, () => {}, { value: `${i}`, label: p.name })
                      if (tiles.focused && lit === `${i}`) text(frame, viewport.rect.x + p.x - 1, y + p.rows, "▔".repeat(p.columns + 2), s.style({ fg: INK, bg: GROUND }))
                    })
                  }),
              )
            }
            if (empty && emptyMarkAt >= 0) drawMark(frame, MARK, viewport.rect.x + Math.floor((viewport.rect.columns - 16) / 2), viewport.rect.y + lift + emptyMarkAt - offset, viewport.rect, GROUND)
          })
        },
      )

      if (pending) drawAsk(frame, ask, b)
      drawRail(frame, rail)
      if (docks && docked > 2) drawPanel(frame, side, b, open > 0.98)
      else if (!docks && open > 0.01) {
        const w = Math.min(panelWidth, columns - 10)
        const shown = Math.round(w * open)
        drawPanel(frame, { x: columns - shown, y: 0, columns: w, rows }, b, open > 0.98)
      }
      drawFoot(frame, { x: col.x, y: rows - 1, columns: columns - col.x - (docks ? docked : 0), rows: 1 }, b)
    },
  )

  drawOverlay(frame, b)
  drawViewer(frame)
  drawCreator(frame)
  groundPass(frame)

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

let composerRect: Rect = { x: 0, y: 0, columns: 0, rows: 0 }

// Every cell drawn with the terminal's own ground gets the app's, so no cell shows through: the Prompt,
// the fields, the dialogs. A style keeps its ink and weight; only its ground changes.
let rgbBit = -1
let defaultColor = -1
const groundCache = new Map<string, number>()
function groundPass(frame: Frame) {
  const st = frame.styles as unknown as { foregrounds: number[]; backgrounds: number[]; attributes: number[] }
  if (rgbBit < 0) {
    defaultColor = st.foregrounds[0] ?? -1
    const probe = frame.styles.style({ fg: "#000000" })
    rgbBit = st.foregrounds[probe] ?? 0
  }
  const cells = frame.cells
  const field = composerRect
  for (let y = 0; y < cells.rows; y++) {
    for (let x = 0; x < cells.columns; x++) {
      const at = y * cells.columns + x
      const id = cells.styles[at] ?? 0
      if (id >= st.foregrounds.length || st.backgrounds[id] !== defaultColor) continue
      const inField = y >= field.y && y < field.y + field.rows && x >= field.x && x < field.x + field.columns
      const ground = inField ? RAISED : GROUND
      const key = `${id}:${ground}`
      let next = groundCache.get(key)
      if (next === undefined) {
        const fgRaw = st.foregrounds[id] ?? defaultColor
        const attrs = st.attributes[id] ?? 0
        const fg = fgRaw === defaultColor ? INK : (fgRaw & rgbBit) === rgbBit && fgRaw > 255 ? `#${(fgRaw & 0xffffff).toString(16).padStart(6, "0")}` : fgRaw
        next = frame.styles.style({
          fg: (attrs & 2) && fgRaw === defaultColor ? FAINT : (fg as string),
          bg: ground,
          bold: (attrs & 1) !== 0,
          italic: (attrs & 4) !== 0,
          underline: (attrs & 8) !== 0,
          inverse: (attrs & 16) !== 0,
        })
        groundCache.set(key, next)
      }
      cells.styles[at] = next
    }
  }
}

/** The top line: the open bot, its computer's state, as the panel heads its page. */
function drawTop(frame: Frame, r: Rect, b: Bot) {
  const s = frame.styles
  const x0 = r.x + 2
  let x = text(frame, x0, r.y + 1, truncate(b.name, Math.max(6, r.columns - 40)), s.style({ fg: INK, bg: GROUND, bold: true }))
  if (b.main) x = text(frame, x + 2, r.y + 1, "Main Bot", s.style({ fg: FAINT, bg: GROUND }))
  const word = `${stateMark(b)} ${b.pending ? "Waiting for you" : b.computer}`
  const end = r.x + r.columns - 2
  text(frame, end - widthOf(word), r.y + 1, word, s.style({ fg: b.computer === "Unreachable" ? RED : b.computer === "Asleep" && !b.pending ? MUTED : INK, bg: GROUND, bold: b.computer !== "Asleep" }))
  const tag = r.columns > 90 ? "demo · recorded turns" : ""
  if (tag) text(frame, end - widthOf(word) - widthOf(tag) - 4, r.y + 1, tag, s.style({ fg: FAINT, bg: GROUND }))
  void x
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

/** One quiet line at the foot: a note when there is one, the few keys, and "? keys" for the rest. */
function drawFoot(frame: Frame, r: Rect, b: Bot) {
  let x = r.x + 1
  if (state.note && now - state.noteAt < 4500) x = text(frame, x, r.y, state.note, ink(frame, "ink", undefined, { bold: true }), r) + 3
  else if (b.pending) x = text(frame, x, r.y, `◇ ${b.pending.kind === "approval" ? COPY.asks(b.name, b.pending.what) : COPY.asked(b.name, b.pending.question)}`, ink(frame, "ink", undefined, { bold: true }), r) + 3
  const focus = frame.focused
  let keys: string
  if (state.overlay) keys = "↑ ↓ choose · enter · tab moves · esc closes"
  else if (focus.startsWith("ask/")) keys = b.pending?.kind === "approval" ? "← → Deny or Allow · enter presses · ? keys" : "↑ ↓ or a letter · enter answers · ? keys"
  else keys = "enter sends · ctrl+f attach · ctrl+p prompts · ctrl+o details · ? keys"
  // Narrow: the same keys, said shorter, never cut.
  if (widthOf(keys) > r.x + r.columns - x - 1) keys = focus.startsWith("ask/") ? "← → · enter · ? keys" : "enter · tab · ctrl+o · ? keys"
  const shown = truncate(keys, Math.max(0, r.x + r.columns - x - 1))
  text(frame, r.x + r.columns - widthOf(shown) - 1, r.y, shown, ink(frame, "faint"))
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
  if (state.attach.length) {
    // An attachment goes with your words: the recipe that sent it plays (file, or pictures).
    const rec = RECORDED.find((r) => r.id === (state.attach[0]?.endsWith(".txt") ? "file" : "pictures"))
    state.attach = []
    return send(b, words, rec)
  }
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


// ---------------------------------------------------------------- the Barkie creator

// BarkBot's New Bot (NewBotDialog.tsx) asks for a name, a first message, a shape and a colour, and keeps a
// half-made bot when you close it. Ours, on top: a breed, a coat and its marking, ears, tail, size, pose
// and the tongue, then a voice. The steps, the live dog and "Surprise me" are this demo's own.
const STEPS = ["Breed", "Look", "Name", "Personality", "Review"]

interface Creator {
  step: number
  look: Look
  name: string
  first: string
  voice: string
  speed: number
  language: string
  query: string
  react: { kind: "wag" | "bark"; at: number }
  lookAt: string
  reviewAt: string
}

let creator: Creator | null = null
let creatorDraft: Creator | null = null

function freshCreator(): Creator {
  const breed = BREEDS[0] as (typeof BREEDS)[number]
  return { step: 0, look: lookOf(breed), name: "", first: "", voice: "Ara", speed: 1, language: "Auto-detect", query: "", react: { kind: "bark", at: -9999 }, lookAt: "coat", reviewAt: "create" }
}

/** Opens the creator; a half-made Barkie closed before Create comes back as it was (the real dialog's draft). */
function openCreator() {
  creator = creatorDraft ?? freshCreator()
  creatorDraft = null
  state.manual = true
  state.focus = FIRST_FOCUS[creator.step] ?? ""
}

const FIRST_FOCUS = ["breed-search/field", "look/content", "barkie-name/field", "voices/content", "review/content"]

function goStep(step: number) {
  if (!creator) return
  creator.step = Math.max(0, Math.min(STEPS.length - 1, step))
  state.focus = FIRST_FOCUS[creator.step] ?? ""
  react("wag")
}

function react(kind: "wag" | "bark") {
  if (creator) creator.react = { kind, at: now }
}

function closeCreator(keep: boolean) {
  if (creator && keep) creatorDraft = creator
  creator = null
  state.focus = "message/field"
}

/** The breeds in the list: Surprise me, then each group's breeds under its name; a search keeps the matches. */
function breedRows(query: string) {
  const q = query.trim().toLowerCase()
  const rows: { value: string; label: string; head?: string }[] = []
  if (!q) rows.push({ value: "surprise", label: "✦ Surprise me" })
  for (const group of GROUPS) {
    const list = BREEDS.filter((one) => one.group === group && (!q || one.name.toLowerCase().includes(q) || group.toLowerCase().includes(q)))
    list.forEach((one, i) => rows.push({ value: one.id, label: one.name, head: i === 0 ? group : undefined }))
  }
  return rows
}

const dogImages = new Map<string, Image>()

/** The dog as an image, cropped to its stitches with a margin, at `scale` pixels a stitch. */
function dogImage(look: Look, frame: { wag: number; open: boolean }, ground: string, scale: number) {
  const key = `${JSON.stringify(look)}:${frame.wag}:${frame.open}:${ground}:${scale}`
  const known = dogImages.get(key)
  if (known) return known
  const { pixels, width, height } = rgba(windowed(look, frame, ground), scale)
  const image = createImage(pixels, width, height)
  if (dogImages.size > 400) dogImages.clear()
  dogImages.set(key, image)
  return image
}

// Every dog is shown through the same window, 32 stitches by 26, centred on the dog, standing on its
// bottom edge: the same scale for all, so a toy reads small and a giant big.
const WIN_W = 32
const WIN_H = 26
function windowed(look: Look, f: { wag: number; open: boolean }, ground: string) {
  const g = drawDog(look, f)
  const box = bounds(drawDog(look, { wag: 0, open: true }))
  const cx = Math.round((box.x0 + box.x1) / 2)
  const x0 = cx - WIN_W / 2
  const y0 = DOG_H - WIN_H
  const painted = paint(look, g, ground)
  const fill = hexRgb(ground)
  return Array.from({ length: WIN_H }, (_, y) => Array.from({ length: WIN_W }, (_, x) => painted[y0 + y]?.[x0 + x] ?? fill))
}

/** The dog in half blocks where there are no images: two stitches a cell, each half its own colour. */
function drawDogCells(frame: Frame, rect: Rect, look: Look, f: { wag: number; open: boolean }, ground: string) {
  const rows = windowed(look, f, ground)
  // As large as fits, a whole number of cells a stitch so every stitch stays square and crisp.
  const sw = rows[0]?.length ?? 1
  const sh = rows.length
  // One scale for every dog, from the whole canvas, so a toy reads small and a giant big.
  const k = Math.max(1, Math.min(Math.floor(rect.columns / WIN_W), Math.floor((rect.rows * 2) / WIN_H)))
  const w = sw * k
  const h = Math.ceil((sh * k) / 2)
  const ox = rect.x + Math.max(0, Math.floor((rect.columns - w) / 2))
  const oy = rect.y + Math.max(0, rect.rows - h)
  const toHex = (p: [number, number, number]) => `#${p.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`
  const px = (x: number, y: number) => rows[Math.floor(y / k)]?.[Math.floor(x / k)] ?? hexRgb(ground)
  for (let cy = 0; cy < h && cy < rect.rows; cy++) {
    for (let cx = 0; cx < w && cx < rect.columns; cx++) {
      text(frame, ox + cx, oy + cy, "▀", frame.styles.style({ fg: toHex(px(cx, cy * 2)), bg: toHex(px(cx, cy * 2 + 1)) }))
    }
  }
}

function hexRgb(h: string): [number, number, number] {
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
}

/** The live dog: wagging a moment after a change, barking after a new breed or a voice. */
function liveFrame(c: Creator) {
  const since = now - c.react.at
  const wag = since < 1400 && c.react.kind === "wag" ? Math.floor(since / 180) % 2 : 0
  const open = c.look.pose === "bark" ? Math.floor(now / 700) % 2 === 0 : since < 900 && c.react.kind === "bark" && Math.floor(since / 220) % 2 === 0
  return { wag, open }
}

function drawPreview(frame: Frame, rect: Rect, look: Look, f: { wag: number; open: boolean }, ground: string) {
  if (frame.graphics) {
    const img = dogImage(look, f, ground, 8)
    // As large as fits, its shape kept: the image is laid out by tui to the rect.
    drawImage(frame, rect, img)
  } else drawDogCells(frame, rect, look, f, ground)
}

function drawCreator(frame: Frame) {
  const c = creator
  if (!c) return
  const s = frame.styles
  const { columns, rows } = frame.rect
  for (let y = 0; y < rows; y++) text(frame, 0, y, " ".repeat(columns), s.style({ bg: GROUND }))
  knitRow(frame, 0, 0, columns, GROUND, "#1a1a1a")
  // The head: the real dialog's title, and what is ours.
  const x0 = 2
  let x = text(frame, x0, 2, COPY.newBot, s.style({ fg: INK, bg: GROUND, bold: true }))
  const keysHint = "ctrl+r surprise me · esc back"
  const sub = "make your own Barkie (ours: breeds, coats and poses)"
  if (x + 2 + widthOf(sub) + 4 + widthOf(keysHint) < columns) text(frame, x + 2, 2, sub, s.style({ fg: FAINT, bg: GROUND }))
  else if (x + 2 + 20 + widthOf(keysHint) < columns) text(frame, x + 2, 2, "make your own Barkie", s.style({ fg: FAINT, bg: GROUND }))
  text(frame, columns - widthOf(keysHint) - 2, 2, keysHint, s.style({ fg: FAINT, bg: GROUND }))

  // The steps, with where you are: done ✓, the current one in ink, the rest faint; a click goes there.
  const stepY = 4
  Listbox.Root(
    frame,
    { id: "steps", label: "Steps", items: STEPS.map((one, i) => ({ value: `${i}`, label: one })), highlighted: `${c.step}`, onValueChange: (v) => goStep(Number(v)) },
    (listbox) =>
      Listbox.Content(listbox, { x: x0, y: stepY, columns: columns - 4, rows: 1 }, (root) => {
        let sx = x0
        STEPS.forEach((one, i) => {
          const label = ` ${i < c.step ? "✓" : `${i + 1}`} ${one} `
          Listbox.Item(root, { x: sx, y: stepY, columns: label.length, rows: 1 }, () => {}, { value: `${i}`, label: one })
          const style = i === c.step ? s.style({ fg: GROUND, bg: INK, bold: true }) : i < c.step ? s.style({ fg: INK, bg: "#1f1f1f" }) : s.style({ fg: FAINT, bg: GROUND })
          text(frame, sx, stepY, label, style)
          sx += label.length
          if (i < STEPS.length - 1) sx = text(frame, sx, stepY, "  ▄▀  ", s.style({ fg: "#333333", bg: GROUND }))
        })
      }),
  )

  // The live dog on the left, on a raised ground with the knit's corners.
  const leftW = Math.max(30, Math.floor(columns * 0.46))
  const stage = { x: x0, y: stepY + 2, columns: leftW, rows: rows - stepY - 5 }
  panel(frame, stage, "#191919")
  const breed = breedOf(c.look.breed)
  const f = liveFrame(c)
  const art = { x: stage.x + 2, y: stage.y + 1, columns: stage.columns - 4, rows: Math.max(4, stage.rows - 5) }
  drawPreview(frame, art, c.look, f, "#191919")
  // The ground line under its paws, knitted.
  knitRow(frame, stage.x + 2, art.y + art.rows, stage.columns - 4, "#191919", "#2a2a2a")
  const capY = stage.y + stage.rows - 3
  text(frame, stage.x + 3, capY, truncate(c.name.trim() || breed.name, stage.columns - 6), s.style({ fg: INK, bg: "#191919", bold: true }))
  const since = now - c.react.at
  const reaction = c.look.pose === "bark" || (since < 900 && c.react.kind === "bark") ? "barks!" : since < 1400 ? "wags" : ""
  // What it does now first, so a narrow stage never cuts it; then what it is.
  text(frame, stage.x + 3, capY + 1, truncate(`${reaction ? `${reaction} · ` : ""}${c.name.trim() ? `${breed.name} · ` : ""}${breed.group}`, stage.columns - 6), s.style({ fg: MUTED, bg: "#191919" }))

  // The step on the right.
  const right = { x: stage.x + stage.columns + 3, y: stage.y, columns: columns - stage.columns - x0 - 5, rows: stage.rows }
  if (c.step === 0) drawBreedStep(frame, right, c)
  else if (c.step === 1) drawLookStep(frame, right, c)
  else if (c.step === 2) drawNameStep(frame, right, c)
  else if (c.step === 3) drawVoiceStep(frame, right, c)
  else drawReviewStep(frame, right, c)

  const foot = ["↑ ↓ choose · enter picks · type to search", "↑ ↓ a row · ← → change it · enter next", "enter next · tab moves", "↑ ↓ a voice · enter picks · tab: speed", "enter presses · ← → Back or Create"][c.step] ?? ""
  text(frame, x0, rows - 1, truncate(`${foot} · ctrl+r surprise me · esc ${c.step ? "back" : "closes, keeping it"}`, columns - 4), s.style({ fg: FAINT, bg: GROUND }))
}

function drawBreedStep(frame: Frame, r: Rect, c: Creator) {
  const s = frame.styles
  text(frame, r.x, r.y, "Breed", s.style({ fg: INK, bg: GROUND, bold: true }))
  text(frame, r.x + 7, r.y, `${BREEDS.length} breeds in ${GROUPS.length} groups`, s.style({ fg: FAINT, bg: GROUND }))
  panel(frame, { x: r.x, y: r.y + 2, columns: r.columns, rows: 1 }, RAISED)
  text(frame, r.x + 1, r.y + 2, "⌕", s.style({ fg: FAINT, bg: RAISED }))
  Input.Root(
    frame,
    {
      id: "breed-search",
      label: "Search breeds",
      value: c.query,
      placeholder: "Search breeds",
      onValueChange: (v) => (c.query = v),
      onSubmit: () => {
        const first = breedRows(c.query).find((row) => row.value !== "surprise")
        if (first) pickBreed(c, first.value, true)
      },
    } as Parameters<typeof Input.Root>[1],
    (root) => Input.Field(root, { x: r.x + 3, y: r.y + 2, columns: r.columns - 5, rows: 1 }),
  )
  const rowsList = breedRows(c.query)
  const area = { x: r.x, y: r.y + 4, columns: r.columns, rows: r.rows - 4 }
  if (!rowsList.length) return void text(frame, area.x, area.y, COPY.noMatches(c.query.trim()), s.style({ fg: FAINT, bg: GROUND }))
  // Lay the rows out with their group heads, then scroll to keep the lit one in view.
  const layout: { row: (typeof rowsList)[number]; y: number }[] = []
  let y = 0
  for (const row of rowsList) {
    if (row.head) y += y ? 2 : 1
    layout.push({ row, y })
    y++
  }
  Listbox.Root(
    frame,
    {
      id: "breeds",
      label: "Breeds",
      items: rowsList.map((row) => ({ value: row.value, label: row.label })),
      highlighted: c.look.breed,
      onHighlight: (value) => {
        if (value !== "surprise") pickBreed(c, value, false, "wag")
      },
      onValueChange: (value) => {
        if (value === "surprise") return surpriseMe(c)
        pickBreed(c, value, true)
      },
    },
    (listbox) =>
      Listbox.Content(listbox, area, (root) => {
        const lit = root.api.current() || c.look.breed
        const at = layout.find((one) => one.row.value === lit)?.y ?? 0
        const offset = Math.max(0, Math.min(at - Math.floor(area.rows / 2), y - area.rows))
        for (const { row, y: ry } of layout) {
          const top = area.y + ry - offset
          if (row.head && top - 1 >= area.y && top - 1 < area.y + area.rows) {
            const hy = top - 1
            const end = text(frame, area.x, hy, row.head, s.style({ fg: MUTED, bg: GROUND, bold: true }))
            text(frame, end + 1, hy, "▄▀▄▀", s.style({ fg: "#2a2a2a", bg: GROUND }))
          }
          if (top < area.y || top >= area.y + area.rows) continue
          Listbox.Item(root, { x: area.x, y: top, columns: area.columns, rows: 1 }, () => {}, { value: row.value, label: row.label })
          const on = row.value === lit
          const chosen = row.value === c.look.breed
          if (on) panel(frame, { x: area.x, y: top, columns: area.columns, rows: 1 }, "#262626")
          const ground = on ? "#262626" : GROUND
          text(frame, area.x + 2, top, truncate(row.label, area.columns - 6), s.style({ fg: on || chosen ? INK : MUTED, bg: ground, bold: chosen }))
          if (chosen && row.value !== "surprise") text(frame, area.x + area.columns - 3, top, "✓", s.style({ fg: INK, bg: ground }))
        }
      }),
  )
}

function pickBreed(c: Creator, id: string, next: boolean, how: "wag" | "bark" = "bark") {
  const breed = breedOf(id)
  if (c.look.breed !== id) {
    const keep = { pose: c.look.pose, tongue: c.look.tongue }
    c.look = { ...lookOf(breed), ...keep }
  }
  react(how)
  if (next) goStep(1)
}

function surpriseMe(c: Creator) {
  c.look = surprise()
  if (!c.name.trim()) c.name = ["Biscuit", "Pepper", "Mochi", "Juniper", "Pixel", "Waffles", "Nori", "Sprocket", "Tilda", "Basil"][Math.floor(Math.random() * 10)] ?? "Biscuit"
  c.voice = VOICES[Math.floor(Math.random() * VOICES.length)]?.[0] ?? "Ara"
  react("bark")
}

interface LookRow {
  key: string
  label: string
  values: string[]
  show: (v: string) => string
}

const colourName = (hexValue: string) => COAT_COLOURS.find(([, h]) => h === hexValue)?.[0] ?? hexValue
const lookRows = (): LookRow[] => [
  { key: "coat", label: "Coat", values: COAT_COLOURS.map(([, h]) => h), show: colourName },
  { key: "second", label: "Second colour", values: COAT_COLOURS.map(([, h]) => h), show: colourName },
  { key: "marking", label: "Marking", values: MARKINGS, show: (v) => v },
  { key: "ears", label: "Ears", values: EARS, show: (v) => v },
  { key: "tail", label: "Tail", values: TAILS, show: (v) => v },
  { key: "size", label: "Size", values: SIZES, show: (v) => v },
  { key: "pose", label: "Pose", values: DOG_POSES, show: (v) => v },
  { key: "tongue", label: "Tongue", values: ["on", "off"], show: (v) => (v === "on" ? "the one rose stitch" : "off") },
]

function lookValue(c: Creator, key: string) {
  const v = (c.look as unknown as Record<string, unknown>)[key]
  return key === "tongue" ? (v ? "on" : "off") : String(v)
}

/** ← or → on a Look row: the next value round, and the dog wags (or barks, for the bark pose). */
function cycleLook(c: Creator, key: string, step: number) {
  const row = lookRows().find((one) => one.key === key)
  if (!row) return
  const at = row.values.indexOf(lookValue(c, key))
  const next = row.values[(at + step + row.values.length) % row.values.length] ?? row.values[0]!
  ;(c.look as unknown as Record<string, unknown>)[key] = key === "tongue" ? next === "on" : next
  react(key === "pose" && next === "bark" ? "bark" : "wag")
}

function drawLookStep(frame: Frame, r: Rect, c: Creator) {
  const s = frame.styles
  text(frame, r.x, r.y, "Look", s.style({ fg: INK, bg: GROUND, bold: true }))
  text(frame, r.x + 6, r.y, `a ${breedOf(c.look.breed).name}, made yours`, s.style({ fg: FAINT, bg: GROUND }))
  const rows = lookRows()
  const items = [...rows.map((one) => ({ value: one.key, label: one.label })), { value: "next", label: "Next: Name" }]
  Listbox.Root(
    frame,
    {
      id: "look",
      label: "Look",
      items,
      highlighted: c.lookAt,
      onHighlight: (v) => (c.lookAt = v),
      onValueChange: (v) => (v === "next" ? goStep(2) : cycleLook(c, v, 1)),
    },
    (listbox) =>
      Listbox.Content(listbox, { x: r.x, y: r.y + 2, columns: r.columns, rows: items.length * 2 }, (root) => {
        const lit = root.api.current() || c.lookAt
        // Two rows a choice where there is room, one where there is not.
        const gap = r.rows >= items.length * 2 + 2 ? 2 : 1
        rows.forEach((row, i) => {
          const y = r.y + 2 + i * gap
          const on = lit === row.key
          Listbox.Item(root, { x: r.x, y, columns: r.columns, rows: 1 }, () => {}, { value: row.key, label: row.label })
          if (on) panel(frame, { x: r.x, y, columns: r.columns, rows: 1 }, "#262626")
          const ground = on ? "#262626" : GROUND
          text(frame, r.x + 2, y, row.label, s.style({ fg: on ? INK : MUTED, bg: ground }))
          const v = lookValue(c, row.key)
          const shown = row.show(v)
          const vx = r.x + r.columns - widthOf(shown) - 6
          if (row.key === "coat" || row.key === "second") text(frame, vx - 3, y, "██", s.style({ fg: v, bg: ground }))
          text(frame, vx, y, shown, s.style({ fg: INK, bg: ground, bold: on }))
          text(frame, r.x + r.columns - 4, y, on ? "‹ ›" : "   ", s.style({ fg: FAINT, bg: ground }))
        })
        const ny = r.y + 2 + rows.length * gap
        Listbox.Item(root, { x: r.x, y: ny, columns: r.columns, rows: 1 }, () => {}, { value: "next", label: "Next: Name" })
        const on = lit === "next"
        text(frame, r.x + 2, ny, "Next: Name  ›", on ? s.style({ fg: GROUND, bg: INK, bold: true }) : s.style({ fg: MUTED, bg: GROUND }))
      }),
  )
}

function drawNameStep(frame: Frame, r: Rect, c: Creator) {
  const s = frame.styles
  text(frame, r.x, r.y, "Name", s.style({ fg: INK, bg: GROUND, bold: true }))
  text(frame, r.x, r.y + 2, "Bot name", s.style({ fg: MUTED, bg: GROUND }))
  panel(frame, { x: r.x, y: r.y + 3, columns: Math.min(r.columns, 44), rows: 1 }, RAISED)
  Input.Root(
    frame,
    {
      id: "barkie-name",
      label: "Bot name",
      value: c.name,
      placeholder: "A name",
      onValueChange: (v) => {
        c.name = v.slice(0, 200) // NewBotDialog: maxLength 200
        react("wag")
      },
      onSubmit: () => (state.focus = "barkie-first/field"),
    } as Parameters<typeof Input.Root>[1],
    (root) => Input.Field(root, { x: r.x + 2, y: r.y + 3, columns: Math.min(r.columns, 44) - 4, rows: 1 }),
  )
  // The real dialog's warning for a name already in the rail (trimmed, either case).
  const typed = c.name.trim().toLowerCase()
  const same = typed ? bots.find((one) => one.name.trim().toLowerCase() === typed) : undefined
  if (same) text(frame, r.x, r.y + 4, `You already have a bot named ${same.name.trim()}`, s.style({ fg: RED, bg: GROUND }))
  text(frame, r.x, r.y + 6, "First message", s.style({ fg: MUTED, bg: GROUND }))
  panel(frame, { x: r.x, y: r.y + 7, columns: r.columns, rows: 1 }, RAISED)
  Input.Root(
    frame,
    {
      id: "barkie-first",
      label: "First message",
      value: c.first,
      placeholder: COPY.firstMessage,
      onValueChange: (v) => (c.first = v),
      onSubmit: () => {
        if (c.name.trim()) goStep(3)
        else state.focus = "barkie-name/field"
      },
    } as Parameters<typeof Input.Root>[1],
    (root) => Input.Field(root, { x: r.x + 2, y: r.y + 7, columns: r.columns - 4, rows: 1 }),
  )
  text(frame, r.x, r.y + 9, "Words it gets as it opens, as if typed in its Prompt.", s.style({ fg: FAINT, bg: GROUND }), r)
  if (!c.name.trim()) text(frame, r.x, r.y + 11, "Create waits for a name.", s.style({ fg: FAINT, bg: GROUND }))
}

function drawVoiceStep(frame: Frame, r: Rect, c: Creator) {
  const s = frame.styles
  text(frame, r.x, r.y, "Personality", s.style({ fg: INK, bg: GROUND, bold: true }))
  text(frame, r.x + 13, r.y, "its voice: who it is when it talks", s.style({ fg: FAINT, bg: GROUND }))
  // The Speed slider (0.5x to 2.0x) and the Language, as Voice chat has them.
  text(frame, r.x, r.y + 2, "Speed", s.style({ fg: MUTED, bg: GROUND }))
  const track = Math.min(24, r.columns - 16)
  Tabs.Root(
    frame,
    { id: "barkie-speed", label: "Speed", items: Array.from({ length: 16 }, (_, i) => ({ value: (0.5 + i / 10).toFixed(1), label: "" })), value: c.speed.toFixed(1), loop: false, onValueChange: (v) => ((c.speed = Number(v)), react("wag")) },
    (root) =>
      Tabs.List(root, { x: r.x + 10, y: r.y + 2, columns: track, rows: 1 }, (list) => {
        const at = Math.round(((c.speed - 0.5) / 1.5) * (track - 1))
        for (let i = 0; i < track; i++) text(frame, r.x + 10 + i, r.y + 2, i === at ? "●" : i < at ? (i % 2 ? "▄" : "▀") : "─", s.style({ fg: i <= at ? (list.focused ? INK : MUTED) : "#333333", bg: GROUND, bold: i === at }))
      }),
  )
  text(frame, r.x + 11 + track, r.y + 2, speedText(c.speed), s.style({ fg: INK, bg: GROUND, bold: true }))
  const area = { x: r.x, y: r.y + 4, columns: r.columns, rows: r.rows - 4 }
  Listbox.Root(
    frame,
    {
      id: "voices",
      label: "Voice",
      items: VOICES.map(([name]) => ({ value: name, label: name })),
      highlighted: c.voice,
      onHighlight: (v) => {
        c.voice = v
        react("bark")
      },
      onValueChange: (v) => {
        c.voice = v
        goStep(4)
      },
    },
    (listbox) =>
      Listbox.Content(listbox, area, (root) => {
        const lit = root.api.current() || c.voice
        const index = Math.max(0, VOICES.findIndex(([name]) => name === lit))
        const offset = Math.max(0, Math.min(index - Math.floor(area.rows / 2), VOICES.length - area.rows))
        VOICES.slice(offset, offset + area.rows).forEach(([name, line], i) => {
          const y = area.y + i
          Listbox.Item(root, { x: area.x, y, columns: area.columns, rows: 1 }, () => {}, { value: name, label: name })
          const on = name === lit
          if (on) panel(frame, { x: area.x, y, columns: area.columns, rows: 1 }, "#262626")
          const ground = on ? "#262626" : GROUND
          text(frame, area.x + 2, y, name.padEnd(10), s.style({ fg: on ? INK : MUTED, bg: ground, bold: on }))
          text(frame, area.x + 13, y, truncate(line, area.columns - 15), s.style({ fg: on ? MUTED : FAINT, bg: ground }))
        })
      }),
  )
}

function drawReviewStep(frame: Frame, r: Rect, c: Creator) {
  const s = frame.styles
  const breed = breedOf(c.look.breed)
  const card = { x: r.x, y: r.y, columns: r.columns, rows: Math.min(r.rows, 17) }
  panel(frame, card, RAISED)
  const x = card.x + 3
  let y = card.y + 1
  text(frame, x, y, truncate(c.name.trim() || "Needs a name", card.columns - 6), s.style({ fg: c.name.trim() ? INK : RED, bg: RAISED, bold: true }))
  y += 1
  text(frame, x, y++, truncate(`${breed.name} · ${breed.group}`, card.columns - 6), s.style({ fg: MUTED, bg: RAISED }))
  y++
  const line = (k: string, v: string) => {
    text(frame, x, y, k, s.style({ fg: FAINT, bg: RAISED }))
    text(frame, x + 14, y, truncate(v, card.columns - 20), s.style({ fg: INK, bg: RAISED }))
    y++
  }
  line("Coat", `${colourName(c.look.coat)}, ${c.look.marking}${c.look.marking !== "solid" ? ` with ${colourName(c.look.second)}` : ""}`)
  line("Ears, tail", `${c.look.ears}, ${c.look.tail}`)
  line("Size, pose", `${c.look.size}, ${c.look.pose}`)
  line("Tongue", c.look.tongue ? "the one rose stitch" : "off")
  line("Voice", `${c.voice} ${speedText(c.speed)} · ${VOICES.find(([n]) => n === c.voice)?.[1] ?? ""}`)
  line("First message", c.first.trim() || "none: it greets you")
  const buttons = [
    { value: "back", label: "Back" },
    { value: "create", label: "Create" },
  ]
  const by = card.y + card.rows - 2
  Listbox.Root(
    frame,
    {
      id: "review",
      label: "Create",
      items: buttons,
      highlighted: c.reviewAt,
      onHighlight: (v) => (c.reviewAt = v),
      onValueChange: (v) => {
        if (v === "back") return goStep(3)
        if (!c.name.trim()) return goStep(2)
        createBarkie(c)
      },
    },
    (listbox) =>
      Listbox.Content(listbox, { x: card.x, y: by, columns: card.columns, rows: 1 }, (root) => {
        const lit = c.reviewAt
        let bx = card.x + card.columns - 23
        for (const b of buttons) {
          const label = `  ${b.label}  `
          Listbox.Item(root, { x: bx, y: by, columns: label.length, rows: 1 }, () => {}, b)
          const on = lit === b.value
          const style = b.value === "create" ? s.style({ fg: GROUND, bg: c.name.trim() ? INK : "#4a4a4a", bold: true }) : s.style({ fg: INK, bg: on ? "#3a3a3a" : "#2a2a2a", bold: on })
          text(frame, bx, by, label, style)
          if (on && root.focused) text(frame, bx - 1, by, "›", s.style({ fg: INK, bg: RAISED, bold: true }))
          bx += label.length + 2
        }
      }),
  )
}

/** Create: the Barkie joins the rail with its own avatar and voice, and greets you (or gets its first message). */
function createBarkie(c: Creator) {
  const name = c.name.trim()
  createBot(name, c.first.trim())
  const b = bots[bots.length - 1]
  if (b) {
    b.look = { ...c.look }
    b.voice = c.voice
    b.speed = c.speed
    b.language = c.language
  }
  creator = null
  creatorDraft = null
  state.focus = "message/field"
  persist()
}

// ---------------------------------------------------------------- a Barkie's avatar

const barkieAvatars = new Map<string, Image>()

/** A Barkie's avatar: its dog, sitting as it chose, cropped and fitted to the rail's tile. */
function barkieChart(look: Look) {
  const g = drawDog(look, { wag: 0, open: false })
  // The bust, as BarkBot's own mark is: the head with its ears and snout, the neck, some chest, cropped
  // square so a long dachshund reads as well as a tall dane in the tile.
  let x0 = 99
  let y0 = 99
  let x1 = 0
  let y1 = 0
  g.forEach((row, y) => row.forEach((v, x) => {
    if ("HSEent".includes(v)) ((x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y)))
  }))
  const side = Math.max(x1 - x0 + 3, y1 - y0 + 4)
  const box = { x0: Math.max(0, x1 + 1 - side), y0: Math.max(0, y0 - 1), x1: x1 + 1, y1: Math.max(0, y0 - 1) + side - 1 }
  return { g, box }
}

function drawBarkieAvatar(frame: Frame, x: number, y: number, look: Look, ground: string, tongue: boolean) {
  const lookShown = { ...look, tongue: tongue && look.tongue }
  const { g, box } = barkieChart(lookShown)
  const painted = paint(lookShown, g, ground)
  const crop = painted.slice(box.y0, box.y1 + 1).map((row) => row.slice(box.x0, box.x1 + 1))
  if (frame.graphics) {
    const key = `${JSON.stringify(lookShown)}:${ground}`
    let img = barkieAvatars.get(key)
    if (!img) {
      const { pixels, width, height } = rgba(crop, 4)
      img = createImage(pixels, width, height)
      barkieAvatars.set(key, img)
    }
    drawImage(frame, { x, y, columns: AVATAR_W, rows: AVATAR_H }, img)
    return
  }
  // Half blocks: the crop scaled to 8 cells by 8 stitches, nearest stitch, each half its colour.
  const h = crop.length
  const w = crop[0]?.length ?? 1
  const scale = Math.max(w / AVATAR_W, h / (AVATAR_H * 2))
  const toHex = (p: [number, number, number]) => `#${p.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`
  const at = (cx: number, py: number) => {
    const sx = Math.floor((cx + 0.5) * scale - (AVATAR_W * scale - w) / 2)
    const sy = Math.floor((py + 0.5) * scale - (AVATAR_H * 2 * scale - h))
    return crop[sy]?.[sx] ?? hexRgb(ground)
  }
  for (let row = 0; row < AVATAR_H; row++) {
    for (let col = 0; col < AVATAR_W; col++) {
      text(frame, x + col, y + row, "▀", frame.styles.style({ fg: toHex(at(col, row * 2)), bg: toHex(at(col, row * 2 + 1)) }))
    }
  }
}

// ---------------------------------------------------------------- the rail

// Each bot's avatar is one of the dog family (look6 marks.js, the overhaul's D1–D2): the same head,
// one pose each. Grookie, the main bot, sits (mark-barkpark: the place you come home to); Oracle barks
// (mark-barkbot); new bots take the next pose. Only the open bot's avatar keeps its rose tongue.
const POSES: Record<string, string[]> = {
  "mark-barkpark": [".........#.#....", ".........###....", "........#####...", "........##.###..", "........#######.", "........######..", ".......#####.T..", "..###.######....", ".#...#######....", ".#..########....", "..##########....", "..##########....", "..#######.##....", "..#######.##....", "..#######.##....", ".########.###..."],
  "mark-barkbot": ["................", "................", "....#.#.........", "....###.........", "...#####......#.", "...##.###...#..#", "...#######...#.#", "...######....#.#", "..#####.T....#.#", "..######....#..#", "..#######.....#.", "..########......", "..########......", "..########......", "..########......", "..########......"],
  "mark-studio": ["................", ".........#.#....", ".........###....", "........#####...", "........##.###..", "........#######.", "........######..", ".###...#####.T..", "#...#.######....", "#..#.#######....", ".##..#######....", "..###########...", "..###########...", "..#.#......#.#..", "..#.#......#.#..", "..#.#......#.#.."],
  "mark-fluid-editor": ["................", "................", ".........#.#....", ".........###....", "........#####...", "........##.###..", ".###....#######.", "#...#...######..", "#..#.#.#####.T..", ".##..#######....", "...##########...", "..###########...", ".##..........##.", "##............##", "................", "................"],
  "mark-portable-doc": ["................", ".........#.#....", ".........###....", "........#####...", "........##.###..", "........#######.", "........######..", "...##..#####.T..", "..#..###########", "..#.########...#", "...#########.#.#", "...#########...#", "....#######.#.##", "....#.....#.####", "...#.......#....", "..#.........#..."],
  "mark-barkever": [".........#.#....", ".........###....", "........#####...", "........##.###..", "........#######.", "........######..", ".......#####.T.#", ".......#######.#", ".......######...", "........####....", "........####....", "..##...#####....", ".#..#.######....", ".#.#.#######....", "..##.#######....", ".....#######...."],
  "mark-barkdown": ["................", "................", "................", "................", "................", "................", ".........#.#....", ".........###....", "........#####...", "........##.###..", "........#######.", ".###....######..", "#...#..#####.T..", "#..#.########...", ".##.########....", "...############."]
}
const POSE_ORDER = ["mark-barkpark", "mark-barkbot", "mark-studio", "mark-fluid-editor", "mark-portable-doc", "mark-barkever", "mark-barkdown"]
const poseOf = (b: Bot) => (b.id === "grookie" ? "mark-barkpark" : b.id === "oracle" ? "mark-barkbot" : POSE_ORDER[2 + (bots.indexOf(b) % 5)] ?? "mark-studio")

const AVATAR_W = 8
const AVATAR_H = 4
const avatars = new Map<string, Image>()

/** The avatar as an image: the chart at four pixels a stitch on the tile's ground, crisp in kitty graphics. */
function avatarImage(pose: string, ground: string, tongue: boolean, ink: string): Image {
  const key = `${pose}:${ground}:${tongue}:${ink}`
  const known = avatars.get(key)
  if (known) return known
  const chart = POSES[pose] ?? []
  const n = 64
  const px = new Uint8Array(n * n * 4)
  const hex = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
  const g = hex(ground)
  const i = hex(ink)
  const t = hex(TONGUE)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const c = chart[Math.floor(y / 4)]?.[Math.floor(x / 4)] ?? "."
      const v = c === "#" ? i : c === "T" ? (tongue ? t : i) : g
      const at = (y * n + x) * 4
      px[at] = v[0] ?? 0
      px[at + 1] = v[1] ?? 0
      px[at + 2] = v[2] ?? 0
      px[at + 3] = 255
    }
  }
  const image = createImage(px, n, n)
  avatars.set(key, image)
  return image
}

// The quadrant blocks, a cell two stitches wide and two high, by its four corners (top left, top right,
// bottom left, bottom right): the fallback draws the chart's 16 by 16 as 8 cells by 4, square on screen.
const QUADRANTS = " ▗▖▄▝▐▞▟▘▚▌▙▀▜▛█"
function quadrant(tl: boolean, tr: boolean, bl: boolean, br: boolean) {
  return QUADRANTS[(tl ? 8 : 0) | (tr ? 4 : 0) | (bl ? 2 : 0) | (br ? 1 : 0)] ?? " "
}

/** The avatar in clean block art where the terminal has no images: two chart rows make one, then quadrants. */
function drawAvatarCells(frame: Frame, x: number, y: number, pose: string, ground: string, tongue: boolean, ink: string) {
  const chart = POSES[pose] ?? []
  const half = Array.from({ length: 8 }, (_, r) =>
    Array.from({ length: 16 }, (_, c) => {
      const a = chart[r * 2]?.[c] ?? "."
      const b2 = chart[r * 2 + 1]?.[c] ?? "."
      return a === "T" || b2 === "T" ? "T" : a === "#" || b2 === "#" ? "#" : "."
    }),
  )
  const s = frame.styles
  for (let row = 0; row < AVATAR_H; row++) {
    for (let col = 0; col < AVATAR_W; col++) {
      const cell = [half[row * 2]?.[col * 2], half[row * 2]?.[col * 2 + 1], half[row * 2 + 1]?.[col * 2], half[row * 2 + 1]?.[col * 2 + 1]]
      const on = cell.map((c) => c === "#" || c === "T")
      const glyph = quadrant(on[0] ?? false, on[1] ?? false, on[2] ?? false, on[3] ?? false)
      const rose = tongue && cell.includes("T")
      text(frame, x + col, y + row, glyph, s.style({ fg: rose ? TONGUE : ink, bg: ground }))
    }
  }
}

function drawAvatar(frame: Frame, x: number, y: number, b: Bot, ground: string, tongue: boolean) {
  if (b.look) return drawBarkieAvatar(frame, x, y, b.look, ground, tongue)
  const ink = b.computer === "Unreachable" ? "#8c8c8c" : INK
  if (frame.graphics) drawImage(frame, { x, y, columns: AVATAR_W, rows: AVATAR_H }, avatarImage(poseOf(b), ground, tongue, ink))
  else drawAvatarCells(frame, x, y, poseOf(b), ground, tongue, ink)
}

/** The state's badge and words: working runs Bark Code's knitted spinner; asleep ○; unreachable ✗ in red; asks ◇. */
function badgeOf(b: Bot): { glyph: string; words: string; tone: string; bold: boolean } {
  if (b.pending) return { glyph: "◇", words: "Waiting for you", tone: INK, bold: true }
  if (b.computer === "Unreachable") return { glyph: "✗", words: "Unreachable", tone: RED, bold: true }
  if (b.computer === "Working" || b.computer === "Waking up…" || b.run || b.sending) {
    const knit = ["▖", "▘", "▝", "▗"][Math.floor(now / 160) % 4] ?? "▖"
    return { glyph: knit, words: b.computer === "Waking up…" ? COPY.waking : b.label ?? "Working", tone: INK, bold: false }
  }
  return { glyph: "○", words: "Asleep", tone: MUTED, bold: false }
}

/** The rail (Rail.tsx), on its own darker ground: the main bot, a knit seam, the pinned bots, then New Bot,
 *  Connect apps and you, all on one grid. Narrow, it is avatars with their state; the lit one's name and
 *  state come up beside it. Wide (ctrl+l, or from 140 columns), it is the app's bot list. */
function drawRail(frame: Frame, rect: Rect) {
  const s = frame.styles
  const wide = rect.columns >= 24
  const fill = s.style({ bg: RAIL })
  for (let y = rect.y; y < rect.y + rect.rows; y++) text(frame, rect.x, y, " ".repeat(rect.columns), fill)
  // The rail's surface is knitted: a stitch row every third line, two greys apart from the ground, so it
  // reads as fabric and never as a pattern to look at.
  for (let y = rect.y + 2; y < rect.y + rect.rows; y += 3) knitRow(frame, rect.x, y, rect.columns - 1, RAIL, "#151515")
  void fill
  const main = bots.find((one) => one.main)
  const order = [...(main ? [main] : []), ...bots.filter((one) => !one.main)]
  const ax = rect.x + 2 // the avatars' column: one grid for avatars and actions
  const pointer = frame.pointer
  const hovered = (y: number, h: number) => pointer.x >= rect.x && pointer.x < rect.x + rect.columns && pointer.y >= y && pointer.y < y + h
  const places: { id: string; y: number }[] = []
  const actions = [
    { value: "+new", icon: "+", label: "New Bot" },
    { value: "+apps", icon: "⊞", label: "Connect apps" },
    { value: "+you", icon: "◯", label: "You" },
  ]
  Listbox.Root(
    frame,
    {
      id: "rail",
      label: "Bots",
      items: [...order.map((one) => ({ value: one.id, label: one.name })), ...actions.map((a) => ({ value: a.value, label: a.label }))],
      highlighted: state.rail,
      onHighlight: (value) => (state.rail = value),
      onValueChange: (value) => {
        state.manual = true
        if (value === "+new") return openCreator()
        if (value === "+apps") return openOverlay("apps")
        if (value === "+you") return note("You: the account menu is not in this demo")
        openBot(value)
      },
    },
    (listbox) =>
      Listbox.Content(listbox, rect, (root) => {
        const lit = root.api.current()
        const focused = root.focused
        const foot = rect.y + rect.rows - (wide ? 6 : 7)
        let y = rect.y + 1
        order.forEach((one, index) => {
          if (y + AVATAR_H > foot - 1) return
          const current = one.id === state.active
          const hover = hovered(y, AVATAR_H)
          const keyed = focused && lit === one.id
          Listbox.Item(root, { x: rect.x, y, columns: rect.columns, rows: AVATAR_H }, () => {}, { value: one.id, label: one.name })
          places.push({ id: one.id, y })
          // The open bot: a quiet tile with the knit's corners and an ink bar at the rail's edge; under the
          // keys or the pointer, a fainter tile.
          const ground = current ? "#1f1f1f" : keyed || hover ? "#171717" : RAIL
          for (let r = 0; r < AVATAR_H + 1; r++) text(frame, rect.x, y + r, " ".repeat(rect.columns - 1), s.style({ bg: RAIL }))
          // The open bot's tile is plain (its bar is its mark); a hovered or keyed one gets the knit's corners.
          if (current) for (let r = 0; r < AVATAR_H; r++) text(frame, rect.x + 1, y + r, " ".repeat(rect.columns - 2), s.style({ bg: ground }))
          else if (ground !== RAIL) panel(frame, { x: rect.x + 1, y, columns: rect.columns - 2, rows: AVATAR_H }, ground, RAIL)
          if (current) for (let r = 0; r < AVATAR_H; r++) text(frame, rect.x, y + r, "▌", s.style({ fg: INK, bg: RAIL }))
          drawAvatar(frame, ax, y, one, ground, current)
          // The badge, at the avatar's lower right; unread, at its upper right.
          const badge = badgeOf(one)
          if (!wide) text(frame, ax + AVATAR_W, y + AVATAR_H - 1, badge.glyph, s.style({ fg: badge.tone, bg: ground, bold: badge.bold }))
          if (one.unread) text(frame, ax + AVATAR_W, y, "●", s.style({ fg: INK, bg: ground }))
          if (wide) {
            const tx = ax + AVATAR_W + 3
            const room = rect.x + rect.columns - tx - 1
            const nameEnd = text(frame, tx, y, truncate(one.name, Math.max(4, room - (one.main ? 6 : 0))), s.style({ fg: INK, bg: ground, bold: true }))
            if (one.main && nameEnd + 6 <= tx + room) text(frame, nameEnd + 1, y, "main", s.style({ fg: FAINT, bg: ground }))
            text(frame, tx, y + 1, truncate(`${badge.glyph} ${badge.words}`, room), s.style({ fg: badge.tone, bg: ground, bold: badge.bold }))
            const line = railLine(one)
            if (line !== badge.words) text(frame, tx, y + 2, truncate(line, room), s.style({ fg: FAINT, bg: ground }))
          }
          y += AVATAR_H + 1
          if (one.main && index === 0) {
            // A knit seam between the main bot and the pinned ones, in place of a rule.
            text(frame, ax, y, "▄▀".repeat(AVATAR_W / 2), s.style({ fg: "#262626", bg: RAIL }))
            y += 2
          }
        })
        // The actions, on the avatars' grid: an icon and its word, readable at every width.
        actions.forEach((a, i) => {
          const yy = foot + i * 2
          const hover = hovered(yy, 1)
          const on = (focused && lit === a.value) || hover
          Listbox.Item(root, { x: rect.x, y: yy, columns: rect.columns, rows: 1 }, () => {}, { value: a.value, label: a.label })
          text(frame, rect.x, yy, " ".repeat(rect.columns - 1), s.style({ bg: RAIL }))
          if (on) panel(frame, { x: rect.x + 1, y: yy, columns: rect.columns - 2, rows: 1 }, "#171717", RAIL)
          const ground = on ? "#171717" : RAIL
          text(frame, ax, yy, a.icon, s.style({ fg: on ? INK : MUTED, bg: ground }))
          const label = wide ? a.label : a.value === "+new" ? "New" : a.value === "+apps" ? "Apps" : "You"
          text(frame, ax + 2, yy, truncate(label, rect.columns - 5), s.style({ fg: on ? INK : MUTED, bg: ground }))
        })
        const hint = wide ? "ctrl+l narrower" : "ctrl+l"
        text(frame, rect.x, rect.y + rect.rows - 1, " ".repeat(rect.columns - 1), s.style({ bg: RAIL }))
        if (!state.railAuto || !wide) text(frame, ax, rect.y + rect.rows - 1, truncate(hint, rect.columns - 3), s.style({ fg: "#4a4a4a", bg: RAIL }))
        // Narrow: the lit or hovered bot's name comes up under its avatar, inside the rail, so it never
        // covers the conversation; its state is the badge beside it.
        if (!wide) {
          const hoverPlace = places.find((p) => hovered(p.y, AVATAR_H + 1))
          const show = hoverPlace?.id ?? (focused ? lit : "")
          const one = bots.find((b) => b.id === show)
          const place = places.find((p) => p.id === show)
          if (one && place) {
            const y = place.y + AVATAR_H
            text(frame, rect.x + 1, y, " ".repeat(rect.columns - 2), s.style({ bg: RAIL }))
            text(frame, ax, y, truncate(one.name, rect.columns - 4), s.style({ fg: INK, bg: RAIL, bold: true }))
          }
        }
      }),
  )
}

function railLine(b: Bot) {
  if (b.pending) return "Waiting for you"
  if (b.working) return "Working"
  if (!b.online) return "Unreachable"
  const last = [...b.rows].reverse().find((r) => r.t === "assistant" || r.t === "user")
  return last && (last.t === "assistant" || last.t === "user") ? last.text.replace(/[*_`#\n]/g, " ").replace(/\s+/g, " ") : "No messages yet"
}

function openBot(id: string) {
  state.active = id
  state.rail = id
  state.reveal = -1
  state.query = ""
  state.attach = []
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
  for (let y = rect.y; y < rect.y + rect.rows; y++) text(frame, rect.x, y, " ".repeat(rect.columns), s.style({ bg: GROUND }))
  // The app's inset line at the panel's left (wash-06), and a knitted band across its head.
  for (let y = rect.y; y < rect.y + rect.rows; y++) text(frame, rect.x, y, "▏", s.style({ fg: "#262626", bg: GROUND }))
  knitRow(frame, rect.x + 1, rect.y, rect.columns - 1, GROUND, "#1a1a1a")
  const inner = { x: rect.x + 3, y: rect.y + 2, columns: rect.columns - 6, rows: rect.rows - 3 }
  text(frame, inner.x + inner.columns - 1, inner.y, "✕", ink(frame, "faint", PANEL))
  let y = inner.y

  // The face: BarkBot's dog, whole or not at all; the small one when the panel is short.
  const chart = inner.rows >= 38 ? MARK : MARK_SMALL
  const markW = chart[0]?.length ?? 0
  const emptyChat = b.rows.length === 0 && !b.run && !b.sending
  if (b.look && !emptyChat) {
    // A Barkie's face here is its own dog, sitting as it was made.
    const box = { x: inner.x, y, columns: inner.columns, rows: chart.length / 2 }
    drawPreview(frame, box, b.look, { wag: 0, open: false }, PANEL)
    y += box.rows
  } else if (!emptyChat && drawMark(frame, chart, inner.x + Math.floor((inner.columns - markW) / 2), y, inner, PANEL)) y += chart.length / 2
  else if (emptyChat) y += 1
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
  // Laid out on a tall sheet and shown through the panel's window, scrolled to keep the lit row in view:
  // on a short screen the Turns are still reachable.
  const off = state.activityScroll
  let y = area.y
  const bottom = area.y + 1000
  const shown = (yy: number, h = 1) => yy - off >= area.y && yy - off + h <= area.y + area.rows
  const put = (x: number, yy: number, value: string, style: number) => {
    if (shown(yy)) text(frame, x, yy - off, value, style, area)
  }

  // Suggested.
  if (!b.suggestedHidden && y + 3 < bottom) {
    shown(y) && head(frame, area.x, y - off, area.columns, "Suggested", "Hide")
    rowsOut.push({ value: "hide", y, h: 1 })
    y++
    rowsOut.push({ value: "routine", y, h: 1 })
    put(area.x, y, "◷  Create a routine", ink(frame, "ink", PANEL))
    y++
    if (b.routineNoted) {
      for (const one of wrap(COPY.routineNote, area.columns - 3)) put(area.x + 3, y++, one, ink(frame, "faint", PANEL))
    }
    y++
  }

  // Computer: the card the app has, with the panel's craft: the state, a big figure, a live chart.
  if (y + 4 < bottom) {
    shown(y) && head(frame, area.x, y - off, area.columns, "Computer")
    y++
    rowsOut.push({ value: "computer", y, h: 2 })
    put(area.x, y, "Bot's computer", ink(frame, "ink", PANEL))
    const word = `${stateMark(b)} ${b.pending ? "Waiting for you" : b.computer}`
    put(area.x + area.columns - widthOf(word), y, word, ink(frame, stateTone(b), PANEL, { bold: b.computer !== "Asleep" }))
    y++
    const seen = b.online ? (b.computer === "Asleep" ? "Online now · sleeps until you send" : "Online now") : `Last opened ${b.lastOpened || "a while ago"}`
    put(area.x, y, truncate(seen, area.columns), ink(frame, "faint", PANEL))
    y += 2
    const live = b.run && !b.pending ? { took: `replied in ${Math.max(0, Math.floor((now - b.run.sent) / 1000))}s`, when: "this turn, so far", words: "" } : undefined
    const last = live ?? b.turns[0]
    if (y + 5 < bottom) {
      if (!last) {
        put(area.x, y + 1, "No turn yet", ink(frame, "faint", PANEL))
      }
      const figure = last ? (last.took.match(/\d+/)?.[0] ?? "") : ""
      const w = last && shown(y, 3) ? bigNumber(frame, area.x, y - off, figure, PANEL) : last ? 3 : 0
      if (last) {
      put(area.x + w + 1, y + 2, "s", ink(frame, "ink", PANEL, { bold: true }))
      const cx = area.x + w + 4
      put(cx, y, live ? "working for" : "the last reply took", ink(frame, "muted", PANEL))
      put(cx, y + 1, last ? truncate(last.when, area.columns - (cx - area.x)) : "no turn yet", ink(frame, "faint", PANEL))
      put(cx, y + 2, truncate(b.turns.length ? `${b.turns.length} turns in this chat` : "", area.columns - (cx - area.x)), ink(frame, "faint", PANEL))
      }
      y += 4
      const chartRows = area.rows >= 40 ? 4 : 3
      if (y + chartRows + 1 < bottom) {
        if (shown(y, chartRows)) areaChart(frame, { x: area.x, y: y - off, columns: area.columns, rows: chartRows }, b.activity, PANEL)
        y += chartRows
        put(area.x, y, "activity, last minute", ink(frame, "faint", PANEL))
        put(area.x + area.columns - 3, y, "now", ink(frame, "faint", PANEL))
        y++
      }
    }
    y++
  }

  // Voice chat: Voice and Language, as labelled rows.
  if (y + 3 < bottom) {
    shown(y) && head(frame, area.x, y - off, area.columns, "Voice chat")
    y++
    for (const [value, label, aside] of [
      ["voice", "Voice", `${b.voice} ${speedText(b.speed)}`],
      ["language", "Language", b.language],
    ] as const) {
      rowsOut.push({ value, y, h: 1 })
      put(area.x, y, label, ink(frame, "ink", PANEL))
      put(area.x + area.columns - widthOf(aside) - 2, y, aside, ink(frame, "muted", PANEL))
      put(area.x + area.columns - 1, y, "›", ink(frame, "faint", PANEL))
      y++
    }
    y++
  }

  // Turns: the newest first, "<when> · replied in 5s", the first words asked.
  if (y + 2 < bottom && b.turns.length) {
    shown(y) && head(frame, area.x, y - off, area.columns, "Turns", `${b.turns.length}`)
    y++
    b.turns.forEach((turn, index) => {
      if (y + 1 >= bottom) return
      rowsOut.push({ value: `turn:${index}`, y, h: 2 })
      put(area.x, y, truncate(turn.words, area.columns), ink(frame, "ink", PANEL))
      put(area.x, y + 1, truncate(`${turn.took} · ${short(turn.when)}`, area.columns), ink(frame, "faint", PANEL))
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
          if (!shown(r.y, r.h)) continue
          if (live) Listbox.Item(root, { x: area.x, y: r.y - off, columns: area.columns, rows: r.h }, () => {}, { value: r.value, label: r.value })
          if (root.focused && lit === r.value) for (let i = 0; i < r.h; i++) text(frame, area.x - 2, r.y - off + i, "▌", s.style({ fg: INK, bg: PANEL }))
        }
        // Keep the lit row in view.
        const at = rowsOut.find((r) => r.value === lit)
        if (at) {
          let next = off
          if (at.y + at.h - next > area.y + area.rows) next = at.y + at.h - area.y - area.rows
          if (at.y - next < area.y) next = at.y - area.y
          if (next !== off) {
            state.activityScroll = Math.max(0, next)
            frame.animate()
          }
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
        if (!item) return
        const row = b.rows[item.row]
        if (row?.t === "pictures") openViewer(row.names, row.names.indexOf(item.name))
        else reveal(b, item.row)
      },
    },
    (listbox) =>
      Listbox.Content(listbox, list, (root) => {
        const lit = root.api.current()
        const litIndex = Math.max(0, Number(lit) || 0)
        const top = Math.max(0, Math.min(litIndex - list.rows + 1, shown.length - list.rows))
        const from = root.focused ? Math.max(0, top) : 0
        shown.slice(from, from + list.rows).forEach((one, k) => {
          const i = from + k
          const yy = list.y + k
          const on = root.focused && lit === `${i}`
          const ground = on ? RAISED : PANEL
          if (live) Listbox.Item(root, { x: list.x, y: yy, columns: list.columns, rows: 1 }, () => {}, { value: `${i}`, label: one.name })
          text(frame, list.x, yy, " ".repeat(list.columns), s.style({ bg: ground }))
          if (on) text(frame, list.x - 2, yy, "▌", s.style({ fg: INK, bg: PANEL }))
          drawImage(frame, { x: list.x, y: yy, columns: 2, rows: 1 }, picture(one.name))
          text(frame, list.x + 3, yy, truncate(one.name, nameW - 3), ink(frame, "ink", ground))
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
    attach: [56, 12],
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
    attach: " Attach files ",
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
        else if (state.overlay === "attach") drawAttach(frame, inner)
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
              note(`✓ ${x.name}: Online now, asleep until you send`)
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

// Attach (J07): the composer's + offers the files the recipes sent (scripts/oracle/recipes.mjs): the note,
// and the five squares. A demo: nothing leaves this terminal.
const ATTACHABLE = [
  { value: "note", names: ["oracle-note.txt"], label: "oracle-note.txt", note: "25 bytes · a text file" },
  { value: "squares", names: ["red.png", "green.png", "blue.png", "yellow.png", "purple.png"], label: "5 pictures", note: "red, green, blue, yellow, purple" },
]

function drawAttach(frame: Frame, rect: Rect) {
  const s = frame.styles
  text(frame, rect.x, rect.y, "The files the oracle's recipes sent; a demo, nothing leaves here.", s.style({ fg: FAINT }), rect)
  Listbox.Root(
    frame,
    {
      id: "attach",
      label: "Attach files",
      items: ATTACHABLE.map((a) => ({ value: a.value, label: a.label })),
      onValueChange: (value) => {
        const a = ATTACHABLE.find((one) => one.value === value)
        state.attach = a ? a.names : []
        state.overlay = ""
        state.focus = "message/field"
      },
    },
    (listbox) =>
      Listbox.Content(listbox, { x: rect.x, y: rect.y + 2, columns: rect.columns, rows: ATTACHABLE.length * 2 }, (root) => {
        const lit = root.api.current()
        ATTACHABLE.forEach((a, i) => {
          const y = rect.y + 2 + i * 2
          Listbox.Item(root, { x: rect.x, y, columns: rect.columns, rows: 1 }, () => {}, { value: a.value, label: a.label })
          const on = lit === a.value
          drawImage(frame, { x: rect.x + 1, y, columns: 2, rows: 1 }, picture(a.names[0] ?? ""))
          text(frame, rect.x + 4, y, a.label, s.style({ fg: INK, bold: on }))
          text(frame, rect.x + 6 + widthOf(a.label), y, a.note, s.style({ fg: FAINT }))
          if (on) text(frame, rect.x - 1, y, "›", s.style({ fg: INK, bold: true }))
        })
      }),
  )
}

function drawShortcuts(frame: Frame, rect: Rect) {
  const s = frame.styles
  const muted = s.style(frame.theme.muted)
  let y = rect.y
  const mode = frame.graphics
    ? `Pictures: the images themselves (kitty graphics${forceGraphics ? ", the terminal said yes when asked" : ""})`
    : "Pictures: half-block pixels (the terminal did not answer the kitty graphics query)"
  text(frame, rect.x, y, truncate(mode, rect.columns), s.style({ bold: true }))
  y += 2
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
  if (now < SPLASH && !state.skipSplash) {
    state.skipSplash = true
    return true
  }
  const b = bot()
  if (!state.manual && state.autoTyped && state.draft === state.autoTyped) state.draft = ""
  state.autoTyped = ""
  state.manual = true
  state.idle = now
  if (creator) {
    const c = creator
    if (matchesShortcut(key, "ctrl+r")) return surpriseMe(c), true
    if (matchesShortcut(key, "escape")) {
      if (c.step > 0) goStep(c.step - 1)
      else closeCreator(true)
      return true
    }
    if (frame.focused.startsWith("look/") && (matchesShortcut(key, "left") || matchesShortcut(key, "right"))) {
      if (c.lookAt !== "next") cycleLook(c, c.lookAt, matchesShortcut(key, "right") ? 1 : -1)
      return true
    }
    if (frame.focused.startsWith("breed-search/") && matchesShortcut(key, "down")) return (state.focus = "breeds/content"), true
    if (frame.focused.startsWith("review/") && (matchesShortcut(key, "left") || matchesShortcut(key, "right"))) {
      c.reviewAt = c.reviewAt === "back" ? "create" : "back"
      return true
    }
    // Everything else passes on: ctrl+c quits and ctrl+z suspends here as anywhere.
    return false
  }
  if (state.viewer) {
    const v = state.viewer
    if (matchesShortcut(key, "escape")) {
      state.viewer = null
      state.focus = "message/field"
      return true
    }
    if (matchesShortcut(key, "left") || matchesShortcut(key, "right")) {
      v.at = (v.at + (matchesShortcut(key, "right") ? 1 : v.names.length - 1)) % v.names.length
      return true
    }
    return true
  }
  if (matchesShortcut(key, "ctrl+f")) return openOverlay("attach"), true
  if (matchesShortcut(key, "ctrl+l")) {
    state.railWide = !(state.railWide ?? frame.rect.columns >= 140)
    return true
  }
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
  if (matchesShortcut(key, "ctrl+n")) return openCreator(), true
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

// J06: close everything and come back, and the conversation is there. The demo keeps each bot's
// conversation and settings in a file beside it (state.json), written as it quits and read as it starts;
// `--fresh` starts from the recorded conversation again. Nothing leaves this machine.
let persistPath = ""
/** Keeps the conversation, when the demo runs for real (never in the checks). */
function persist() {
  if (!persistPath) return
  try {
    saveTo(persistPath)
  } catch {
    // A read-only folder keeps nothing; the demo still runs.
  }
}

export function saveTo(path: string) {
  const kept = bots.map((b) => ({
    id: b.id,
    name: b.name,
    main: b.main ?? false,
    rows: b.rows.map((r) => (r.t === "assistant" ? { t: r.t, text: r.text } : r)),
    online: b.online,
    lastOpened: b.lastOpened,
    computer: b.computer === "Unreachable" ? "Unreachable" : "Asleep",
    voice: b.voice,
    speed: b.speed,
    language: b.language,
    turns: b.turns,
    suggestedHidden: b.suggestedHidden,
    routineNoted: b.routineNoted,
    sentHistory: b.sentHistory,
    look: b.look,
  }))
  writeFileSync(path, JSON.stringify({ version: 1, active: state.active, script: state.script, bots: kept }, null, 1))
}

export function loadFrom(path: string) {
  if (!existsSync(path)) return false
  try {
    const data = JSON.parse(readFileSync(path, "utf8"))
    if (data.version !== 1 || !Array.isArray(data.bots)) return false
    const kinds = new Set(["time", "system", "file", "pictures", "user", "assistant", "answered", "decided"])
    const restored = data.bots
      .filter((k: unknown): k is Partial<Bot> & { id: string; name: string } => !!k && typeof (k as Bot).id === "string" && typeof (k as Bot).name === "string")
      .map((k: Partial<Bot> & { id: string; name: string }) => {
        const rows = (Array.isArray(k.rows) ? k.rows : []).filter((r: unknown) => !!r && kinds.has((r as Row).t))
        return makeBot(k.id, k.name, { ...k, rows, turns: Array.isArray(k.turns) ? k.turns : [], sentHistory: Array.isArray(k.sentHistory) ? k.sentHistory : [], main: k.main || undefined })
      })
    if (!restored.length) return false
    bots = restored
    state.active = bots.some((b) => b.id === data.active) ? data.active : (bots[0]?.id ?? "oracle")
    state.script = Number(data.script) || 0
    return true
  } catch {
    return false
  }
}

/** For the snapshots: start again from the top. */
export function reset() {
  bots = makeBots()
  Object.assign(state, structuredClone(initialState))
  timers.length = 0
  pendingSince = 0
  creator = null
  creatorDraft = null
}

/** Asks the terminal whether it draws kitty graphics: a one-pixel query (a=q) and device attributes after
 *  it, so a terminal that ignores the query still answers. kitty and Ghostty say so by TERM; Rex embeds
 *  Ghostty's terminal under TERM=xterm-256color, so the answer, not the name, decides. */
async function probeGraphics(): Promise<boolean> {
  const stdin = process.stdin
  if (!stdin.isTTY || !process.stdout.isTTY || process.env.TMUX || process.env.NO_COLOR) return false
  if (process.env.COLORTERM !== "truecolor" && process.env.COLORTERM !== "24bit") return false
  return await new Promise((done) => {
    let got = ""
    const finish = (ok: boolean) => {
      clearTimeout(timer)
      stdin.off("data", read)
      stdin.setRawMode(false)
      stdin.pause()
      done(ok)
    }
    const read = (data: Buffer) => {
      got += data.toString("latin1")
      if (got.includes("_Gi=31;OK")) finish(true)
      else if (/\x1b\[\?[\d;]*c/.test(got)) finish(false)
    }
    const timer = setTimeout(() => finish(false), 600)
    stdin.setRawMode(true)
    stdin.on("data", read)
    stdin.resume()
    process.stdout.write("\x1b_Gi=31,s=1,v=1,a=q,t=d,f=24;AAAA\x1b\\\x1b[c")
  })
}
let forceGraphics = false

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv.includes("--look")) forceGraphics = await probeGraphics()
  const kept = fileURLToPath(new URL("./state.json", import.meta.url))
  if (!process.argv.includes("--look")) {
    if (!process.argv.includes("--fresh")) loadFrom(kept)
    persistPath = kept
    process.on("exit", () => persist())
    // Closing the window sends a hang-up; quit cleanly so the exit handler keeps the conversation.
    for (const signal of ["SIGHUP", "SIGTERM"] as const) process.on(signal, () => process.exit(0))
  }
  // `--look code` runs the Bark Code pass (barkbot-code.ts) and `--look v4` the fourth (barkbot-v4.ts), to compare.
  const at = process.argv.indexOf("--look")
  const look = at > 0 ? process.argv[at + 1] : ""
  if (look === "code") runApp((await import("./barkbot-code.ts")).options)
  else if (look === "v4") runApp((await import("./barkbot-v4.ts")).options)
  else runApp(options)
}
