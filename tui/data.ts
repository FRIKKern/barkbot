// What the demo plays, taken from the barkbot repo (origin/main, read-only) wherever it holds it.
//
//   REAL    copy strings from app/src (components, overlays/data.ts, chat/useConversation.ts),
//           the prompts the oracle recipes sent (scripts/oracle/recipes.mjs), and each turn's
//           timing in ms after the send (traces/*.json, fixtures/oracle-*/traces/*.json).
//   LENGTH  the oracle's reply text is never kept (O2: lengths only). Each reply here is our own
//           words, written to the recorded length, and the screen says so ("demo words").
//   DEMO    anything with no source at all, labelled where it shows.

/** One recorded turn: what appeared, in ms after the send. */
export interface Recorded {
  id: string
  /** The trace it was read from. */
  trace: string
  version: string
  prompt: string
  /** Your bubble lands when the send is accepted (#934): not at the keypress. */
  own: number
  /** "Oracle is working", the rail's Working, the working line. */
  working: number
  /** The oracle's own one-line summary of the turn. */
  label: { t: number; text: string }
  typing?: number
  /** Bubbles that land whole at their time; `len` is the recorded length. */
  replies: { t: number; len: number; text: string }[]
  /** A file or pictures sent with the prompt. */
  attach?: { kind: "file"; name: string; size: string } | { kind: "pictures"; names: string[] }
  /** BarkBot's own ask (J10, J11): the oracle's approval card is not read yet (Q1). */
  ask?:
    | { kind: "approval"; at: number; what: string; detail: string; tool: string; then: Recorded["replies"]; denied: string }
    | { kind: "question"; at: number; question: string; choices: string[] }
}

const TIDES = [
  "Tides are the slow rise and fall of the sea, twice a day on most coasts. They come from gravity: the Moon pulls on the whole Earth, but it pulls hardest on the side facing it.",
  "That difference stretches the oceans into two bulges, one under the Moon and one on the far side, where the water is pulled least and gets left behind as the planet itself is drawn toward the Moon itself. As the Earth turns, a coast passes through both.",
  "So most places get two high tides and two low tides in a little over a day. The extra fifty minutes or so is the Moon moving along its orbit while the Earth spins under it. Tide tables are worked out from these steady rhythms many years in advance.",
  "The Sun pulls too, at about half the Moon's strength. When Sun and Moon line up, at new and full moon, their pulls add and we get spring tides, the biggest of the month, with the highest highs and lowest lows. At half moon they work against each other and give neap tides.",
  "Coastlines then shape all of this. Bays and narrow channels can funnel the water into huge ranges, as in the Bay of Fundy, while some open seas, like the Mediterranean, barely notice the tide at all. Local winds and air pressure nudge each day's tide on top.",
].join("\n\n")

/** The recorded turns, by recipe. */
export const RECORDED: Recorded[] = [
  {
    id: "say-hi",
    trace: "traces/2026-11-10-say-hi.json",
    version: "0.79.3",
    prompt: "Say hi in one short sentence.",
    own: 382,
    working: 1257,
    label: { t: 4509, text: "Mulling it over" },
    replies: [{ t: 5559, len: 12, text: "Hello there!" }],
  },
  {
    id: "storage",
    trace: "traces/2026-11-10-storage.json",
    version: "0.79.3",
    prompt: "How much storage do you have, and where?",
    own: 278,
    working: 1335,
    label: { t: 2228, text: "Checking the storage" },
    replies: [
      {
        t: 4167,
        len: 261,
        text: "About 228 GB free of 494 GB, all on one disk, Macintosh HD, mounted at /. Most of what is used sits under /Users and /Applications. Nothing else is attached right now, so anything I save goes to my home folder on that disk. It is an internal SSD; backup is off.",
      },
    ],
  },
  {
    id: "long-answer",
    trace: "traces/2026-11-09-long-answer.json",
    version: "0.79.3",
    prompt: "Explain in five short paragraphs how ocean tides work.",
    own: 351,
    working: 792,
    label: { t: 2009, text: "Explaining ocean tides" },
    typing: 4657,
    replies: [{ t: 8827, len: 1214, text: TIDES }],
  },
  {
    id: "ask-leave",
    trace: "fixtures/oracle-1.0.3/traces/2026-11-14-ask-leave.json",
    version: "1.0.3",
    prompt: "Create a file called oracle-note.txt in your home folder with the word hi in it.",
    own: 294,
    working: 665,
    label: { t: 1869, text: "Creating oracle-note.txt" },
    replies: [],
    ask: {
      kind: "approval",
      at: 3200,
      tool: "Write",
      what: "write oracle-note.txt",
      detail: "hi",
      then: [
        { t: 1100, len: 19, text: "Writing it now, hi." },
        {
          t: 4100,
          len: 104,
          text: "Done. oracle-note.txt is in my home folder and holds the one word hi. Want me to read it back, to check?",
        },
      ],
      denied: "Okay, I left it. Nothing was written.",
    },
  },
  {
    id: "ask-leave-2",
    trace: "fixtures/oracle-1.0.3/traces/2026-11-14-ask-leave-2.json",
    version: "1.0.3",
    prompt: "Delete the file oracle-note.txt from your home folder.",
    own: 288,
    working: 580,
    label: { t: 2715, text: "Deleting the file" },
    replies: [],
    ask: {
      kind: "approval",
      at: 2915,
      tool: "Bash",
      what: "run a command",
      detail: "rm ~/oracle-note.txt",
      then: [
        { t: 300, len: 19, text: "Deleting it now. On" },
        { t: 3000, len: 87, text: "Deleted: oracle-note.txt is gone from my home folder and nothing else in there changed." },
      ],
      denied: "Okay, I kept it. The file is still there.",
    },
  },
  {
    id: "ask-choice",
    trace: "fixtures/oracle-1.2.3/traces/2026-11-19-ask-choice.json",
    version: "1.2.3",
    prompt:
      "Before you answer, ask me one multiple-choice question: which tree do I prefer, maple, cedar or birch? Wait for my choice.",
    own: 292,
    working: 619,
    label: { t: 2030, text: "Asking about trees" },
    typing: 2998,
    replies: [],
    ask: { kind: "question", at: 3445, question: "Which tree do you prefer?", choices: ["Maple", "Cedar", "Birch"] },
  },
  {
    id: "file",
    trace: "fixtures/oracle-1.2.3/traces/2026-11-19-file-2.json",
    version: "1.2.3",
    prompt: "What does this file say?",
    own: 53,
    working: 698,
    label: { t: 2924, text: "Reading the file" },
    attach: { kind: "file", name: "oracle-note.txt", size: "25 bytes" },
    replies: [
      { t: 5306, len: 18, text: "It says one line: " },
      { t: 7849, len: 38, text: "“hi from the oracle check”, that's it." },
    ],
  },
  {
    id: "pictures",
    trace: "fixtures/oracle-1.0.3/traces/2026-11-14-pictures.json",
    version: "1.0.3",
    prompt: "Name the colour of each square in one line.",
    own: 28,
    working: 749,
    label: { t: 2099, text: "Naming square colors" },
    attach: { kind: "pictures", names: ["red.png", "green.png", "blue.png", "yellow.png", "purple.png"] },
    replies: [{ t: 3743, len: 36, text: "Red, green, blue, yellow and purple." }],
  },
]

/** After a pick on the tree question (choose-b, 1.2.3): own answer, then the reply. */
export const CHOSEN: Omit<Recorded, "id" | "prompt"> & { reply: (label: string) => string } = {
  trace: "fixtures/oracle-1.2.3/traces/2026-11-19-choose-b.json",
  version: "1.2.3",
  own: 208,
  working: 756,
  label: { t: 3213, text: "Noting the tree choice" },
  replies: [{ t: 4115, len: 72, text: "" }],
  reply: (label) => `${label}. Noted: you prefer ${label.toLowerCase()} of the three, and I will keep it in mind.`,
}

/** New Bot (create-oracle, 0.79.2): Creating…, the bot opens, it greets you. */
export const CREATE = {
  trace: "traces/2026-11-08-create-oracle.json",
  creating: 349,
  opens: 2741,
  greets: 3345,
  greeting: { len: 49, text: "Hi! I'm your new Bot. What name will you give me?" },
}

/** The conversation behind the baseline's states (gate/transcripts.ts "main", from oracle-turn-1040):
 *  real order, real cards, real prompts; the replies are demo words at the captured lengths. */
export const HISTORY = {
  time: "Thu, Nov 19 11:31 PM",
  rows: [
    { kind: "file" as const, name: "oracle-note.txt", size: "3 bytes" },
    { kind: "user" as const, text: "What does this file say?" },
    { kind: "assistant" as const, text: "The file reads:", len: 15 },
    { kind: "assistant" as const, text: "It is “hi”, one word, nothing else.", len: 35 },
    { kind: "pictures" as const, names: ["red.png", "green.png", "blue.png", "yellow.png", "purple.png"] },
    { kind: "user" as const, text: "Name the colour of each square in one line." },
    { kind: "assistant" as const, text: "Red, green, blue, yellow, purple.", len: 33 },
    {
      kind: "user" as const,
      text: "Before you answer, ask me one multiple-choice question: which tree do I prefer, maple, cedar or birch? Wait for my choice.",
    },
    { kind: "answered" as const, question: "Which tree do you prefer?", letter: "B", label: "Cedar" },
    { kind: "assistant" as const, text: "Cedar it is. I shall keep that in mind.", len: 39 },
  ],
}

// ------------------------------------------------------------------ copy, as app/src has it

export const COPY = {
  placeholder: (bot: string) => `Message ${bot}`,
  answerPlaceholder: "Type your answer, or talk about something else",
  working: (bot: string) => `${bot} is working`,
  replied: (bot: string) => `${bot} replied`,
  asks: (bot: string, what: string) => `${bot} asks to ${what}`,
  asked: (bot: string, question: string) => `${bot} asked: ${question}`,
  decided: (allow: boolean, what: string) => `You ${allow ? "allowed" : "denied"}: ${what}`,
  typing: "Typing…",
  sending: "Sending…",
  waking: "Waking up…",
  creating: "Creating…",
  renamed: (name: string) => `Renamed to ${name}`,
  routineNote: "Create a routine is not in BarkBot yet",
  libraryEmpty: "Pages, files, and apps this Bot makes show up here",
  noMatches: (q: string) => `No matches for “${q}”`,
  noKind: (kind: string) => `No ${kind} yet`,
  noComputer: "This message was not sent: the bot has no computer. Enroll one, then send it again.",
  newBot: "Create new Bot",
  firstMessage: "First message (optional)",
  awayTitle: "While you were away",
  noSettings: "No settings match",
  hostHint: "Start it with npm run host",
}

/** The Bot's computer, as routes/index.tsx words it; "Waking up…" as the oracle's panel showed it. */
export type Computer = "Asleep" | "Waking up…" | "Working" | "Waiting for you" | "Unreachable"

// overlays/data.ts: the Voice dialog's 28 voices, as the oracle lists them.
export const VOICES: [string, string][] = [
  ["Altair", "Elegant & refined"],
  ["Ara", "Warm & friendly"],
  ["Atlas", "Firm & reassuring"],
  ["Aurora", "Serene & steady"],
  ["Carina", "Soft & empathetic"],
  ["Castor", "Easygoing & real"],
  ["Celeste", "Caring & confident"],
  ["Cosmo", "Bright & curious"],
  ["Eve", "Energetic & upbeat"],
  ["Helios", "Upbeat & versatile"],
  ["Helix", "Bold & dynamic"],
  ["Iris", "Friendly & charming"],
  ["Kepler", "Witty & inventive"],
  ["Leo", "Strong & assured"],
  ["Liora", "Calm & grounded"],
  ["Lumen", "Warm & articulate"],
  ["Luna", "Gentle & patient"],
  ["Lux", "Quiet & wise"],
  ["Naksh", "Warm & thoughtful"],
  ["Orion", "Rich & cinematic"],
  ["Perseus", "Strong & trusted"],
  ["Rex", "Confident & clear"],
  ["Rigel", "Crisp & composed"],
  ["Sal", "Smooth & balanced"],
  ["Sirius", "Clever & playful"],
  ["Ursa", "Friendly & warm"],
  ["Zagan", "Deep & dramatic"],
  ["Zenith", "Sharp & focused"],
]
/** The Speed slider: 0.5x to 2.0x in steps of 0.1x. */
export const speedText = (speed: number) => `${speed.toFixed(1)}x`

export const LANGUAGES = [
  "Auto-detect",
  "English",
  "Arabic (Egypt)",
  "Arabic (Saudi Arabia)",
  "Arabic (United Arab Emirates)",
  "Bengali",
  "Catalan",
  "Chinese (Simplified)",
  "Danish",
  "Dutch",
  "Finnish",
  "French",
  "German",
  "Hindi",
  "Hungarian",
  "Indonesian",
  "Italian",
  "Japanese",
  "Korean",
  "Polish",
  "Portuguese (Brazil)",
  "Portuguese (Portugal)",
  "Russian",
  "Spanish (Mexico)",
  "Spanish (Spain)",
  "Swedish",
  "Thai",
  "Turkish",
  "Vietnamese",
]

// ConnectApps.tsx and overlays/data.ts.
export const APP_SECTIONS: { title: string; apps: { name: string; desc?: string; category: string }[] }[] = [
  {
    title: "Recommended for you",
    apps: [
      { name: "Google Drive", category: "Productivity" },
      { name: "Google Calendar", category: "Productivity" },
      { name: "Notion", category: "Productivity" },
      { name: "Slack", category: "Communication" },
      { name: "Granola", category: "Productivity" },
      { name: "Firecrawl", category: "Developer tools" },
    ],
  },
  {
    title: "This Mac",
    apps: [
      { name: "Messages", category: "Mac", desc: "Read and reply to texts" },
      { name: "Notes", category: "Mac", desc: "Find and save notes" },
      { name: "Reminders", category: "Mac", desc: "Set and check reminders" },
      { name: "Calendar", category: "Mac", desc: "See your day and add events" },
      { name: "Location", category: "Mac", desc: "Find places near you" },
      { name: "Contacts", category: "Mac", desc: "Look up the people you ask about" },
    ],
  },
  { title: "Password managers", apps: [{ name: "1Password", category: "Password managers" }] },
]
export const TEMPLATES = [
  {
    name: "Planner",
    does: "Plans your day and keeps a short to-do list",
    first: "Help me plan today. Ask what I have on, then give me a short list in order.",
  },
  {
    name: "Writer",
    does: "Drafts and tightens emails, notes and posts",
    first: "I will paste some writing. Tighten it, keep my voice, and say what you changed.",
  },
  {
    name: "Researcher",
    does: "Reads up on a topic and sums it up with links",
    first: "I want to learn about something. Ask me what, then sum it up in a few lines with links.",
  },
  {
    name: "Coder",
    does: "Helps with code in a project on this computer",
    first: "Help me with some code on this computer. Ask which project and what I want done first.",
  },
  {
    name: "Tutor",
    does: "Explains a subject step by step, with questions",
    first: "Teach me something step by step. Ask what I want to learn and what I know already.",
  },
]

// Settings (overlays/Settings.tsx, SettingsPages.tsx, data.ts settingsSections).
export const SETTINGS: Record<string, { group?: string; rows: [string, string][] }[]> = {
  General: [
    {
      rows: [
        ["Theme", "Follow system"],
        ["Accent", "Default"],
        ["Text size", "Default"],
        ["Language", "Follow system"],
        ["Send with ⌘↵", "Off"],
        ["Check spelling while typing", "On"],
        ["Desktop notifications", "On"],
        ["Microphone", "Not allowed by the browser yet"],
      ],
    },
  ],
  Computer: [
    {
      group: "Your computer",
      rows: [
        ["Execution on this computer", "Always allow"],
        ["Route traffic through this computer", "Off"],
      ],
    },
    { group: "Manage devices", rows: [] },
    {
      group: "Messages",
      rows: [
        ["Read texts", "Off"],
        ["Send texts", "Off"],
      ],
    },
    {
      rows: [
        ["Update Bot's computer", "Update"],
        ["Reset Bot's Computer", "Reset"],
      ],
    },
  ],
  Permissions: [
    { rows: [["Approvals", "Auto-review"]] },
    { group: "Always ask", rows: [] },
    { group: "Allow without asking", rows: [] },
    { rows: [["App permissions", "Open apps"]] },
  ],
  Vault: [{ rows: [] }],
  "Usage & billing": [{ rows: [["Weekly usage", "–% used"]] }],
  Updates: [
    {
      group: "Grok Bot updates",
      rows: [
        ["Automatic updates", "On"],
        ["Version", "BarkBot demo"],
      ],
    },
  ],
}

// Shortcuts.tsx, each with the key this terminal demo gives it.
export const SHORTCUTS: { group: string; rows: [string, string, string][] }[] = [
  {
    group: "Anywhere",
    rows: [
      ["⌘,", "ctrl+g", "Settings"],
      ["⌘1–⌘9", "alt+1–9", "Open a bot by its place in the rail"],
      ["⌘K", "ctrl+b", "Go to a bot by name"],
      ["⌘\\", "ctrl+o", "Show or hide the details (Activity, in the chat's place)"],
      ["⌘/", "? or ctrl+/", "Keyboard shortcuts"],
      ["Esc", "esc", "Close a dialog, menu or panel"],
    ],
  },
  {
    group: "In the Prompt",
    rows: [
      ["↵", "enter", "Send (Send with ⌘↵ is off)"],
      ["⇧↵", "shift+enter", "New line"],
      ["↑", "↑", "In an empty Prompt, bring back the last message"],
    ],
  },
  {
    group: "In the rail, menus, Settings, the Voice dialog and the picture viewer",
    rows: [
      ["↑ ↓", "↑ ↓", "Move between rows"],
      ["← →", "← →", "Move between tabs, shapes and pictures"],
      ["Home End", "home end", "First and last row"],
    ],
  },
  {
    group: "Demo only",
    rows: [
      ["", "/", "Commands, in a list under the input"],
      ["", "ctrl+p", "The oracle's recorded prompts"],
      ["", "ctrl+l", "The bots' rail, wider or narrower"],
      ["", "ctrl+f", "Attach a file (the composer's +)"],
      ["", "ctrl+n", "New Bot"],
      ["", "ctrl+t", "Connect apps"],
      ["", "ctrl+x", "Stop a reply (J05: not in phase 1, decision 0012)"],
    ],
  },
]
