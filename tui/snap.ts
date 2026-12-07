// Draws the demo's screens without a terminal, to check each one.
//   node snap.ts [columns rows] [auto|keys|scroll|all]
import { createTestApp } from "tui"
import { options, reset } from "./barkbot.ts"

const columns = Number(process.argv[2] ?? 80)
const rows = Number(process.argv[3] ?? 24)
const mode = process.argv[4] ?? "all"
let app = createTestApp({ ...options, columns, rows })
let failures = 0

function fresh() {
  reset()
  app = createTestApp({ ...options, columns, rows })
  app.press("escape") // passes the first window
}

function screen(): string[] {
  const raw = app.screen() as unknown
  return Array.isArray(raw) ? [...(raw as string[])] : String(raw).split("\n")
}

function fail(why: string) {
  failures++
  console.log(`!!! ${why}`)
}

function show(label: string) {
  console.log(`\n=== ${label} · ${columns}x${rows} · focus ${app.focused()}`)
  const lines = screen()
  while (lines.length < rows) lines.push("")
  for (const line of lines) if ([...line.replace(/\p{M}/gu, "")].length > columns) fail(`a line over the width: ${[...line].length}`)
  console.log(lines.map((line) => `|${line.padEnd(columns)}|`).join("\n"))
}

function run(ms: number) {
  for (let t = 0; t < ms; t += 33) app.advance(33)
}

function sees(text: string) {
  return screen().some((line) => line.includes(text))
}

function until(text: string, most = 20000) {
  for (let t = 0; t < most; t += 33) {
    if (sees(text)) return true
    app.advance(33)
  }
  fail(`never saw "${text}"`)
  return false
}

function expect(text: string) {
  if (!sees(text)) fail(`expected "${text}"`)
}

function tabTo(prefix: string) {
  for (let i = 0; i < 20 && !app.focused().startsWith(prefix); i++) app.press("tab")
  if (!app.focused().startsWith(prefix)) fail(`could not tab to ${prefix}`)
}

/** The top bar's dog is whole on every frame: its two rows, with the tongue cell in rose. */
function markCheck(step: string) {
  // The rail: every avatar drawn whole, and the one rose stitch on the open bot's avatar alone.
  const lines = screen()
  const railW = columns >= 140 ? 30 : 12
  let rose = 0
  for (let y = 0; y < rows; y++) for (let x = 0; x < railW; x++) if (app.cell(x, y).fg === "#e5577a") rose++
  if (rose !== 1) fail(`the rail has ${rose} rose cells at ${step}, not one`)
  if (!lines.some((l) => l.slice(0, railW).includes("▌"))) fail(`no bar marks the open bot at ${step}`)
}

if (mode === "auto" || mode === "all") {
  reset()
  app = createTestApp({ ...options, columns, rows })
  run(1200)
  show("the first window: the lockup knitted on")
  expect("BarkBot · a demo")
  app.press("escape")
  run(100)
  show("start: Oracle's conversation")
  markCheck("start")
  until("Mulling it over")
  show("say-hi: the knitted spinner and the oracle's own summary")
  until("Hello there!")
  until("Asking about trees")
  until("Maple")
  run(200)
  show("ask-choice: lettered choices")
  until("you prefer cedar")
  until("asks to write oracle-note.txt")
  run(200)
  show("ask-leave: asks before acting")
  until("You allowed: write oracle-note.txt")
  until("Done. oracle-note.txt")
  show("allowed and done")
  until("Checking the storage")
  until("About 228 GB")
  until("Explaining ocean tides")
  until("Typing…")
  show("long-answer: Typing…")
  until("Mediterranean")
}

if (mode === "keys" || mode === "all") {
  fresh()
  run(300)
  app.type("how much storage do you have?")
  app.press("enter")
  run(100)
  expect("Sending…")
  until("Checking the storage")
  until("About 228 GB")
  run(3000)
  app.type("what's the weather like")
  app.press("enter")
  until("Demo reply")
  run(1500)
  show("typed: the closest recording, then an honest demo reply")
  app.type("delete the file oracle-note.txt from your home folder")
  app.press("enter")
  until("asks to run a command")
  run(100)
  if (app.focused() !== "ask/content") fail("the ask is not focused")
  show("approval")
  app.press("enter") // Deny is lit first
  until("You denied: run a command")
  until("I kept it")
  run(2500)
  app.press("ctrl+p")
  run(100)
  app.press("home")
  show("recorded prompts")
  for (let i = 0; i < 5; i++) app.press("down")
  app.press("enter")
  until("Maple")
  run(100)
  app.press("c")
  app.press("enter")
  until("you prefer birch")
  run(2500)
  app.press("ctrl+p")
  app.press("home")
  app.press("down")
  app.press("down")
  app.press("enter")
  until("Explaining ocean tides")
  app.press("ctrl+x")
  run(100)
  expect("Stopped (demo")
  // Grookie: Unreachable; Settings › Computer starts it; a send wakes it.
  app.input("\x1b1")
  run(200)
  expect("Unreachable")
  app.type("Say hi in one short sentence.")
  app.press("enter")
  run(200)
  expect("This message was not sent")
  app.press("ctrl+a")
  app.press("ctrl+k")
  app.press("ctrl+g")
  run(100)
  tabTo("settings-sections")
  app.press("down")
  run(100)
  show("settings")
  tabTo("start-host")
  app.press("enter")
  run(200)
  expect("Checking…")
  until("Online now")
  app.press("escape")
  run(100)
  app.type("Say hi in one short sentence.")
  app.press("enter")
  run(150)
  expect("Waking up…")
  show("waking up")
  until("Hello there!")
  run(1500)
  if (columns < 110) {
    app.press("ctrl+o")
    run(700)
  }
  tabTo("activity")
  app.press("down")
  app.press("enter")
  run(100)
  expect("Create a routine is not in")
  show("computer card")
  app.press("down")
  app.press("down")
  app.press("enter")
  run(100)
  app.press("right")
  app.press("right")
  run(100)
  show("voice")
  if (columns >= 110) expect("1.2x")
  app.press("tab")
  app.press("down")
  app.press("enter")
  run(100)
  app.input("\x1b2")
  run(200)
  tabTo("details")
  app.press("right")
  run(100)
  tabTo("library/")
  show("library")
  app.type("png")
  run(100)
  app.type("zz")
  expect("No matches for")
  // The Barkie creator, end to end: a breed, a look, a name, a voice, Create.
  app.press("ctrl+n")
  run(50)
  show("creator: breeds")
  app.type("dachshund")
  app.press("enter")
  run(50)
  show("creator: look")
  for (let i = 0; i < 8; i++) app.press("down")
  app.press("enter")
  app.type("Scout")
  app.press("enter")
  app.press("enter")
  app.press("enter")
  run(50)
  show("creator: review")
  app.press("enter")
  until("your new Bot")
  show("a new bot greets")
  app.press("ctrl+t")
  run(100)
  show("connect apps")
  app.press("tab")
  for (let i = 0; i < 13; i++) app.press("down")
  app.press("enter")
  run(5000)
  show("a bot from a template")
  app.press("escape")
  app.press("ctrl+a")
  app.press("ctrl+k")
  app.type("?")
  run(100)
  expect("Keyboard shortcuts")
  show("keys")
}

// Every scroll position: the dog stays whole, and no line runs past the edge.
if (mode === "scroll" || mode === "all") {
  fresh()
  run(500)
  for (const pick of [2, 1, 6]) {
    app.press("ctrl+p")
    app.press("home")
    for (let i = 0; i < pick; i++) app.press("down")
    app.press("enter")
    run(12000)
  }
  tabTo("transcript")
  for (let i = 0; i < 200; i++) {
    markCheck(`scroll step ${i}`)
    for (const line of screen()) if ([...line].length > columns) fail(`a line over the width at scroll step ${i}`)
    app.press("up")
    app.advance(33)
  }
}

// Pictures, both ways: half-block pixels here, and the kitty graphics protocol's escapes and
// placeholders when the terminal has them (Ghostty, kitty).
if (mode === "images" || mode === "all") {
  for (const graphics of [false, true]) {
    reset()
    app = createTestApp({ ...options, columns, rows, graphics })
    app.press("escape")
    app.press("ctrl+p")
    app.press("home")
    for (let i = 0; i < 7; i++) app.press("down")
    app.press("enter")
    run(400)
    const out = app.graphics()
    until("Red, green, blue")
    run(400)
    const sent = out + app.graphics()
    let colour = 0
    let holders = 0
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        const c = app.cell(x, y)
        if (c.text.codePointAt(0) === 0x10eeee) holders++
        if (/^#(b[0-9a-f]3|3[0-9a-f]b|[0-9a-f]{2}3[0-9a-f]{3})/i.test(c.fg) || c.fg === "#3d38be") colour++
      }
    }
    show(graphics ? "pictures as images (kitty graphics)" : "pictures in half blocks")
    if (graphics) {
      if (!sent.includes("\x1b_G")) fail("no kitty graphics escape was sent")
      if (!holders) fail("no image placeholders on the screen")
      console.log(`kitty: ${sent.split("\x1b_G").length - 1} graphics escapes, ${holders} placeholder cells`)
    } else {
      if (sent.includes("\x1b_G")) fail("a graphics escape went to a terminal without them")
      let pixels = 0
      for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) if ("▀▄█".includes(app.cell(x, y).text) && app.cell(x, y).fg.startsWith("#") && !["#f5f5f5", "#262626", "#1f1f1f", "#121212"].includes(app.cell(x, y).fg)) pixels++
      if (pixels < 20) fail(`only ${pixels} picture cells in half blocks`)
      console.log(`half blocks: ${pixels} picture cells`)
    }
    void colour
  }
}

// The rail's name line never covers the conversation: focusing the rail changes nothing outside it.
if (mode === "rail" || mode === "all") {
  fresh()
  run(3000)
  const railW = columns >= 140 ? 30 : 12
  const outside = () => screen().slice(0, rows - 1).map((l) => [...l].slice(railW).join(""))
  const before = outside()
  tabTo("rail")
  for (const step of ["", "down", "down", "up"]) {
    if (step) app.press(step)
    const after = outside()
    after.forEach((line, y) => {
      if (line !== before[y]) fail(`focusing the rail changed row ${y} outside it: "${line.trim().slice(0, 40)}"`)
    })
  }
  show("the rail focused")
}

console.log(failures ? `\n${failures} FAILURES` : "\nALL OK")
process.exit(failures ? 1 : 0)
