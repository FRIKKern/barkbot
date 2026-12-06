// Every feature in FEATURES.md, used as a person would (keys and clicks) through tui's test app, and the
// screen checked after. `node features.ts [columns rows] [id]`; exits 1 on any failure.
import { readFileSync } from "node:fs"
import { createTestApp } from "tui"
import { loadFrom, options, reset, saveTo } from "./barkbot.ts"
import { BREEDS, drawDog, EARS, H as DOG_H, lookOf, paint, POSES as DOG_POSES, SIZES, TAILS, W as DOG_W } from "./dogs.ts"

const columns = Number(process.argv[2] ?? 120)
const rows = Number(process.argv[3] ?? 40)
const only = process.argv[4]
type App = ReturnType<typeof createTestApp>
let app: App

function fresh(graphics = false) {
  reset()
  app = createTestApp({ ...options, columns, rows, graphics })
  app.press("escape") // passes the first window
  app.advance(50)
}
const screen = (): string[] => {
  const raw = app.screen() as unknown
  return Array.isArray(raw) ? [...(raw as string[])] : String(raw).split("\n")
}
const sees = (t: string) => screen().some((l) => l.includes(t))
const run = (ms: number) => {
  for (let t = 0; t < ms; t += 33) app.advance(33)
}
function until(t: string, most = 20000) {
  for (let ms = 0; ms < most; ms += 33) {
    if (sees(t)) return
    app.advance(33)
  }
  throw new Error(`never saw "${t}"`)
}
function expect(t: string) {
  if (!sees(t)) throw new Error(`expected "${t}" on the screen`)
}
function absent(t: string) {
  if (sees(t)) throw new Error(`did not expect "${t}"`)
}
function tabTo(prefix: string) {
  for (let i = 0; i < 24 && !app.focused().startsWith(prefix); i++) app.press("tab")
  if (!app.focused().startsWith(prefix)) throw new Error(`could not reach ${prefix} with tab`)
}
function where(t: string) {
  const at = app.find(t)
  if (!at) throw new Error(`"${t}" is not on the screen`)
  return at
}
/** The pointer moving over a cell, as the terminal reports it (SGR, no button). */
function hover(x: number, y: number) {
  app.input(`\x1b[<35;${x + 1};${y + 1}M`)
  app.advance(33)
}
/** The creator, start to end: a dachshund, a red coat, a name, a voice, Create. */
function makeBarkie(name: string, first: boolean) {
  app.press("ctrl+n")
  app.type("dachshund")
  app.press("enter")
  app.press("right")
  for (let i = 0; i < 8; i++) app.press("down")
  app.press("enter") // Next: Name
  app.type(name)
  app.press("enter")
  if (first) app.type("Say hi in one short sentence.")
  app.press("enter")
  app.press("enter") // a voice
  run(50)
  expect(name)
  app.press("enter") // Create
  run(50)
}

function prompt(index: number) {
  app.press("ctrl+p")
  app.press("home")
  for (let i = 0; i < index; i++) app.press("down")
  app.press("enter")
}
const settle = () => run(9000)
const panelOpen = () => {
  if (columns < 110) {
    app.press("ctrl+o")
    run(700)
  }
}

const checks: [string, string, () => void][] = [
  ["J01", "Send a message: your bubble lands when accepted, a working line with the bot's words, then the reply", () => {
    fresh()
    app.type("Say hi in one short sentence.")
    app.press("enter")
    run(100)
    expect("Sending…")
    until("Say hi in one short sentence.")
    until("Mulling it over")
    until("Hello there!")
  }],
  ["J01b", "Replies arrive word by word, whole at their recorded time", () => {
    fresh()
    prompt(1)
    until("About 228 GB")
    if (sees("backup is off.")) throw new Error("the reply came whole at once")
    until("backup is off.")
  }],
  ["J01c", "A typed message plays the closest recording, or says it is a demo", () => {
    fresh()
    app.type("how much storage do you have")
    app.press("enter")
    until("Checking the storage")
    settle()
    app.type("what's the weather like")
    app.press("enter")
    until("Demo reply")
  }],
  ["J02", "The rail: the bots and the open one; New Bot, Connect apps and You at its foot", () => {
    fresh()
    expect(columns >= 140 ? "Grookie" : "New")
    expect(columns >= 140 ? "Connect apps" : "Apps")
    expect("You")
    // The foot's last action and the rail's key hint each keep a row of their own (bug: the hint's row
    // wiped "You" in the wide rail).
    app.press("ctrl+l")
    run(50)
    expect("You")
    app.press("ctrl+l")
    run(50)
    const lines = screen()
    if (!lines.some((l) => l.slice(0, 2).includes("▌"))) throw new Error("no bar marks the open bot")
  }],
  ["J02b", "Hovering a bot in the rail shows its name; clicking opens it", () => {
    fresh()
    const railW = columns >= 140 ? 30 : 12
    // Grookie is the first avatar, at the rail's top.
    hover(4, 2)
    if (columns < 140) expect("Grookie")
    app.click(4, 2)
    run(200)
    expect("Unreachable")
    if (!screen().some((l, y) => y < 3 && l.slice(railW).includes("Grookie"))) throw new Error("Grookie did not open")
  }],
  ["J02c", "Switch bots with alt+1 and alt+2, or go to one by name (ctrl+b)", () => {
    fresh()
    app.input("\x1b1")
    run(100)
    expect("Unreachable")
    app.press("ctrl+b")
    app.type("ora")
    app.press("enter")
    run(100)
    expect("Which tree do you prefer?")
  }],
  ["J03", "The details panel opens and closes: face, name, Activity and Library", () => {
    fresh()
    panelOpen()
    expect("Activity")
    expect("Library")
    app.press("ctrl+o")
    run(700)
    absent("Bot's computer")
    app.press("ctrl+o")
    run(700)
    expect("Bot's computer")
  }],
  ["J04", "The Computer card tells the truth: Asleep, Waking up…, Working", () => {
    fresh()
    panelOpen()
    expect("Asleep")
    app.input("\x1b1")
    app.press("ctrl+g")
    tabTo("settings-sections")
    app.press("down")
    tabTo("start-host")
    app.press("enter")
    until("Online now")
    app.press("escape")
    app.type("Say hi in one short sentence.")
    app.press("enter")
    run(100)
    expect("Waking up…")
    until("Working")
    until("Hello there!")
    run(2500)
    expect("Asleep")
  }],
  ["J05", "Stop a running reply (a demo: the oracle has no Stop, decision 0012)", () => {
    fresh()
    prompt(2)
    until("Explaining ocean tides")
    app.press("ctrl+x")
    run(100)
    expect("Stopped (demo")
  }],
  ["BUG-stop-streaming", "Stop ends a reply that is still arriving, keeping what came (bug: it typed on)", () => {
    fresh()
    prompt(1)
    until("About 228 GB")
    app.press("ctrl+x")
    run(3000)
    absent("backup is off.")
    expect("Stopped (demo")
  }],
  ["BUG-bad-state", "A broken state.json is ignored, not a crash (bug: any bad row crashed the start)", () => {
    reset()
    if (loadFrom("features.ts")) throw new Error("a file that is not state was loaded")
  }],
  ["J06", "Close everything and come back: the conversation is there", () => {
    fresh()
    app.type("Say hi in one short sentence.")
    app.press("enter")
    until("Hello there!")
    settle()
    saveTo("test-state.json")
    reset()
    if (!loadFrom("test-state.json")) throw new Error("nothing was kept")
    app = createTestApp({ ...options, columns, rows })
    app.press("escape")
    app.advance(50)
    expect("Hello there!")
  }],
  ["J07", "Attach a file with + (ctrl+f): it shows in the composer, then as a card the bot reads", () => {
    fresh()
    app.press("ctrl+f")
    run(100)
    expect("Attach files")
    app.press("enter")
    run(100)
    app.type("What does this file say?")
    app.press("enter")
    until("oracle-note.txt")
    until("Reading the file")
    until("hi from the oracle check")
  }],
  ["J08", "Pictures: tiles with a +N, and each opens large", () => {
    fresh()
    prompt(7)
    until("Red, green, blue, yellow and purple.")
    expect("+3")
    tabTo("tiles")
    app.press("enter")
    run(100)
    expect("1 / 5")
    app.press("right")
    run(50)
    expect("2 / 5")
    app.press("escape")
    run(50)
    absent("2 / 5")
  }],
  ["J09", "Library lists what the bot saved, newest first, and searches", () => {
    fresh()
    panelOpen()
    tabTo("details")
    app.press("right")
    run(100)
    expect("6 items")
    const purple = where("purple.png")
    const yellow = where("yellow.png")
    if (purple.y > yellow.y) throw new Error("not newest first")
    tabTo("library/")
    app.type("purple")
    run(50)
    expect("purple.png")
    absent("yellow.png")
    app.type("zz")
    expect("No matches for")
  }],
  ["J09b", "A picture in the Library opens the viewer", () => {
    fresh()
    panelOpen()
    tabTo("details")
    app.press("right")
    tabTo("library-table")
    app.press("enter")
    run(100)
    expect("/ 5")
  }],
  ["J10", "The bot asks before acting; nothing happens until you press", () => {
    fresh()
    app.type("Delete the file oracle-note.txt from your home folder.")
    app.press("enter")
    until("asks to run a command")
    expect("Nothing happens until you press")
    run(4000)
    absent("You denied")
    absent("You allowed")
    app.press("right")
    app.press("enter")
    until("You allowed: run a command")
  }],
  ["J10b", "Deny: the bot says it left things as they were", () => {
    fresh()
    app.type("Delete the file oracle-note.txt from your home folder.")
    app.press("enter")
    until("asks to run a command")
    app.press("enter")
    until("You denied: run a command")
    until("I kept it")
  }],
  ["J11", "A question with lettered choices; a letter answers it", () => {
    fresh()
    prompt(5)
    until("Maple")
    expect("Type your answer, or talk about something else")
    app.type("c")
    app.press("enter")
    until("you prefer birch")
  }],
  ["J12", "A new bot greets you; renaming it leaves a “Renamed to …” line", () => {
    fresh()
    makeBarkie("Scout", false)
    until("your new Bot")
    panelOpen()
    tabTo("bot-name")
    for (let i = 0; i < 6; i++) app.press("backspace")
    app.type("Rex")
    app.press("enter")
    run(100)
    if (columns < 110) {
      app.press("ctrl+o")
      run(700)
    }
    expect("Renamed to Rex")
  }],
  ["NB-breed-search", "Create a Barkie: search the breeds, pick one, and it shows large", () => {
    fresh()
    app.press("ctrl+n")
    run(100)
    expect("Create new Bot")
    expect("breeds in 11 groups")
    app.type("husky")
    run(50)
    expect("Siberian Husky")
    absent("Dachshund")
    app.press("enter")
    run(100)
    expect("a Siberian Husky, made yours")
  }],
  ["NB-browse", "Browse the breeds by group with the arrows; the dog follows the highlight", () => {
    fresh()
    app.press("ctrl+n")
    app.press("down")
    run(50)
    expect("Sheepdogs and cattle dogs")
    for (let i = 0; i < 30; i++) app.press("down")
    run(50)
    expect("Spitz and primitive types")
  }],
  ["NB-look", "Make it yours: ← → changes the coat, the marking, the pose; the dog wags", () => {
    fresh()
    app.press("ctrl+n")
    app.type("beagle")
    app.press("enter")
    run(50)
    expect("Tan")
    app.press("right")
    run(50)
    expect("Rust")
    expect("wags")
    for (let i = 0; i < 6; i++) app.press("down")
    app.press("right")
    run(50)
    expect("bark")
  }],
  ["NB-steps-mouse", "Steps show progress; a click on a step goes there", () => {
    fresh()
    app.press("ctrl+n")
    run(50)
    const at = where("3 Name")
    app.click(at.x + 1, at.y)
    run(50)
    expect("Bot name")
    expect("Create waits for a name.")
  }],
  ["NB-surprise", "Surprise me (ctrl+r) picks a breed, a name and a voice", () => {
    fresh()
    app.press("ctrl+n")
    app.press("ctrl+r")
    run(50)
    app.press("ctrl+r")
    run(50)
    expect("barks!")
  }],
  ["NB-draft", "Closing before Create keeps the half-made Barkie, as the real dialog does", () => {
    fresh()
    app.press("ctrl+n")
    app.type("pug")
    app.press("enter")
    app.press("escape")
    app.press("escape")
    run(50)
    absent("Create new Bot")
    app.press("ctrl+n")
    run(50)
    expect("Pug")
  }],
  ["NB-name-rules", "The name keeps the real rules: 200 at most, the duplicate warning, Create waits for a name", () => {
    fresh()
    app.press("ctrl+n")
    app.type("pug")
    app.press("enter")
    for (let i = 0; i < 8; i++) app.press("down")
    app.press("enter")
    run(50)
    expect("Create waits for a name.")
    app.type("oracle")
    run(50)
    expect("You already have a bot named Oracle")
    for (let i = 0; i < 6; i++) app.press("backspace")
    app.type("x".repeat(230))
    run(50)
    app.press("enter")
    app.press("enter")
    app.press("enter")
    app.press("enter") // Create
    run(4000)
    saveTo("test-state.json")
    const kept = JSON.parse(readFileSync("test-state.json", "utf8")).bots.at(-1)
    if (kept.name.length !== 200) throw new Error(`the name kept ${kept.name.length} characters, not 200`)
  }],
  ["BUG-creator-trap", "The creator holds the screen: Tab and typing stay in it (bug: a typed message reached the hidden chat)", () => {
    fresh()
    app.press("ctrl+n")
    for (let i = 0; i < 12; i++) {
      app.press("tab")
      const f = app.focused()
      if (f.startsWith("message/") || f.startsWith("rail/") || f.startsWith("transcript")) throw new Error(`Tab reached ${f} behind the creator`)
    }
    app.press("escape")
    app.press("escape")
    app.press("escape")
    app.press("escape")
    app.press("escape")
    run(50)
    absent("Create new Bot")
  }],
  ["NB-create-restart", "Create: the Barkie joins the rail with its own dog, and is there after a restart", () => {
    fresh()
    makeBarkie("Juniper", true)
    until("Juniper")
    run(4000)
    saveTo("test-state.json")
    reset()
    if (!loadFrom("test-state.json")) throw new Error("nothing was kept")
    app = createTestApp({ ...options, columns, rows })
    app.press("escape")
    app.press("ctrl+l")
    app.advance(50)
    expect("Juniper")
    app.press("ctrl+b")
    app.type("juni")
    app.press("enter")
    run(100)
    expect("Juniper")
    // Its dog and its voice were kept too.
    const kept = JSON.parse(readFileSync("test-state.json", "utf8")).bots.find((b: { name: string }) => b.name === "Juniper")
    if (kept?.look?.breed !== "dachshund") throw new Error("its dog was not kept")
    if (!kept?.voice) throw new Error("its voice was not kept")
  }],
  ["UI-turns", "Activity's Turns: each turn, how long it took; enter shows it", () => {
    fresh()
    panelOpen()
    tabTo("activity")
    app.type("t") // typeahead: the first turn
    run(100)
    expect("replied in")
    app.press("enter")
    run(100)
    if (app.focused() !== "transcript-oracle/viewport") throw new Error("the turn did not show in the conversation")
  }],
  ["UI-routine", "Suggested: Create a routine says it is not in BarkBot yet; Hide hides it", () => {
    fresh()
    panelOpen()
    tabTo("activity")
    app.press("down")
    app.press("enter")
    run(50)
    expect("Create a routine is not in")
    app.press("up")
    app.press("enter")
    run(50)
    absent("Suggested")
  }],
  ["UI-voice", "Voice: 28 voices and the speed; the card shows the pick", () => {
    fresh()
    panelOpen()
    tabTo("activity")
    app.type("v") // the list's typeahead: Voice
    app.press("enter")
    run(100)
    expect("Speed")
    app.press("right")
    app.press("right")
    expect("1.2x")
  }],
  ["UI-settings", "Settings: sections and their rows (ctrl+g)", () => {
    fresh()
    app.press("ctrl+g")
    run(100)
    expect("General")
    expect("Permissions")
    expect("Theme")
  }],
  ["UI-apps", "Connect apps: apps, and bot templates that make a bot", () => {
    fresh()
    app.press("ctrl+t")
    run(100)
    expect("Recommended for you")
    app.type("planner")
    run(50)
    expect("Plans your day")
  }],
  ["UI-keys", "? keys: every shortcut, and how pictures are drawn", () => {
    fresh()
    app.type("?")
    run(100)
    expect("Keyboard shortcuts")
    expect("Pictures:")
  }],
  ["UI-history", "↑ in an empty prompt brings back the last message", () => {
    fresh()
    app.type("hello there")
    app.press("enter")
    run(100)
    settle()
    app.press("up")
    run(50)
    expect("hello there")
  }],
  ["UI-unreachable", "Unreachable: nothing is sent, the words stay, the line says why", () => {
    fresh()
    app.input("\x1b1")
    app.type("Say hi")
    app.press("enter")
    run(100)
    expect("This message was not sent")
  }],
  ["UI-empty", "The empty state: the dog once, the name, the way in", () => {
    fresh()
    app.input("\x1b1")
    run(100)
    expect("Grookie's computer is Unreachable")
  }],
  ["UI-rail-wide", "ctrl+l: the rail as a bot list with names and states", () => {
    fresh()
    app.press("ctrl+l")
    run(100)
    if (columns < 140) expect("Unreachable")
  }],
  ["UI-images", "Pictures are images in a terminal with kitty graphics, half blocks elsewhere", () => {
    fresh(true)
    prompt(7)
    until("Red, green, blue, yellow and purple.")
    const sent = app.graphics()
    if (!sent.includes("\x1b_G")) throw new Error("no image was sent")
  }],
  ["BUG-takeover", "You take over from the script: its half-typed words go, yours stay (bug: they mixed)", () => {
    fresh()
    run(1700) // the script starts typing its first prompt
    app.type("abc")
    run(50)
    expect("abc")
    absent("Say hiabc")
    absent("Sabc")
  }],
  ["BUG-live-figure", "While a turn works, the Computer card counts it live (bug: it showed the last turn)", () => {
    fresh()
    panelOpen()
    prompt(2)
    until("Explaining ocean tides")
    expect("working for")
  }],
  ["ART-every-breed", "Every breed in its standard look, in every pose and wag frame, barking or not, draws whole: body, legs, head, snout, eye, nose, ears and tail, inside the window, no holes, a tongue on the face, an eye you can see", () => {
    const problems: string[] = []
    const lum = (p: number[]) => 0.3 * p[0]! + 0.59 * p[1]! + 0.11 * p[2]!
    for (const breed of BREEDS) {
      for (const pose of DOG_POSES) {
        for (const open of [false, true]) {
          for (const wag of [0, 1]) {
            const look = { ...lookOf(breed), pose }
            const g = drawDog(look, { wag, open })
            const at = `${breed.id} ${pose}${open ? " barking" : ""} wag ${wag}`
            problems.push(...dogProblems(look, g, at))
            if (!g.flat().includes("S") && breed.head !== "flat") problems.push(`${at}: no snout`)
            // The eye stands out from the head round it.
            const painted = paint(look, g, "#121212")
            if (painted.flat().some((c) => c.some((n) => !Number.isInteger(n) || n < 0 || n > 255))) problems.push(`${at}: a colour out of range`)
            for (let y = 0; y < DOG_H; y++) for (let x = 1; x < DOG_W; x++) if (g[y]![x] === "e" && g[y]![x - 1] === "H" && Math.abs(lum(painted[y]![x]!) - lum(painted[y]![x - 1]!)) < 40) problems.push(`${at}: the eye can't be seen`)
          }
        }
      }
    }
    if (problems.length) throw new Error(`${problems.length} problems: ${[...new Set(problems)].slice(0, 8).join("; ")}`)
  }],
  ["ART-every-option", "Every breed with every ears, tail and size the creator offers, in every pose and wag frame, barking or not (306,720 drawings): whole, no stitch off or on the grid's edge, no enclosed gap of any size, one tongue on the face", () => {
    const problems: string[] = []
    let drawn = 0
    for (const breed of BREEDS) for (const ears of EARS) for (const tail of TAILS) for (const size of SIZES) for (const pose of DOG_POSES) for (const open of [false, true]) for (const wag of [0, 1]) {
      const look = { ...lookOf(breed), ears, tail, size, pose }
      problems.push(...dogProblems(look, drawDog(look, { wag, open }), `${breed.id} ${ears} ${tail} ${size} ${pose}${open ? " barking" : ""} wag ${wag}`))
      drawn++
    }
    if (drawn !== BREEDS.length * EARS.length * TAILS.length * SIZES.length * DOG_POSES.length * 4) throw new Error(`only ${drawn} drawn`)
    if (problems.length) throw new Error(`${problems.length} problems: ${[...new Set(problems)].slice(0, 8).join("; ")}`)
  }],
  ["UI-footer", "The same footer everywhere: the few keys and ? keys", () => {
    fresh()
    expect("? keys")
    app.press("ctrl+p")
    run(50)
    app.press("escape")
    expect("? keys")
  }],
]

/** What is wrong with one drawn dog: a missing part, a tongue that isn't one stitch on the face, a hole,
 *  a stitch on the grid's edge (the window is its inner 38 columns, all 28 rows), or too big a dog. */
function dogProblems(look: { tongue: boolean }, g: string[][] & { meta?: { clipped: number } }, at: string) {
  const problems: string[] = []
  if (g.meta?.clipped) problems.push(`${at}: ${g.meta.clipped} stitches fell off the grid`)
  // Every empty stitch must reach the grid's edge through empty stitches: no hole of any size.
  const open = g.map((row) => row.map(() => false))
  const queue: [number, number][] = []
  for (let y = 0; y < DOG_H; y++) for (let x = 0; x < DOG_W; x++) if ((x === 0 || y === 0 || x === DOG_W - 1 || y === DOG_H - 1) && (g[y]![x] === "." || g[y]![x] === "a")) (open[y]![x] = true), queue.push([x, y])
  while (queue.length) {
    const [qx, qy] = queue.pop()!
    for (const [nx, ny] of [[qx - 1, qy], [qx + 1, qy], [qx, qy - 1], [qx, qy + 1]] as const) {
      if (nx < 0 || ny < 0 || nx >= DOG_W || ny >= DOG_H || open[ny]![nx] || (g[ny]![nx] !== "." && g[ny]![nx] !== "a")) continue
      open[ny]![nx] = true
      queue.push([nx, ny])
    }
  }
  for (let y = 0; y < DOG_H; y++) for (let x = 0; x < DOG_W; x++) if (g[y]![x] === "." && !open[y]![x]) problems.push(`${at}: an enclosed gap at ${x},${y}`)
  const v = (x: number, y: number) => g[y]?.[x] ?? "."
  const dog = (x: number, y: number) => v(x, y) !== "." && v(x, y) !== "a"
  const seen = new Set<string>()
  let tongues = 0
  for (let y = 0; y < DOG_H; y++) {
    for (let x = 0; x < DOG_W; x++) {
      const c = v(x, y)
      seen.add(c)
      if (c !== "." && (x === 0 || x === DOG_W - 1 || y === 0)) problems.push(`${at}: touches the grid's edge at ${x},${y}`)
      if (c === "t") {
        tongues++
        if (![v(x - 1, y), v(x + 1, y), v(x, y - 1), v(x, y + 1)].some((p) => ["S", "J", "H", "n", "m"].includes(p))) problems.push(`${at}: the tongue is off the face`)
      }
    }
  }
  for (const part of ["B", "L", "H", "E", "e", "n", "T"]) if (!seen.has(part)) problems.push(`${at}: no ${part}`)
  if (look.tongue && tongues !== 1) problems.push(`${at}: ${tongues} tongue stitches`)
  return problems
}

let failed = 0
for (const [id, name, check] of checks) {
  if (only && id !== only) continue
  try {
    check()
    console.log(`✓ ${id.padEnd(15)} ${name}`)
  } catch (error) {
    failed++
    console.log(`✗ ${id.padEnd(15)} ${name}\n    ${(error as Error).message}`)
  }
}
// A run of one check names a check that exists, so a typo in CI can never pass by running nothing.
if (only && !checks.some(([id]) => id === only)) {
  console.log(`no check named ${only}`)
  process.exit(1)
}
const ran = only ? 1 : checks.length
console.log(failed ? `\n${failed} of ${ran} failed (${columns}x${rows})` : only ? `\n${only} passes (${columns}x${rows})` : `\nall ${ran} features pass (${columns}x${rows})`)
process.exit(failed ? 1 : 0)
