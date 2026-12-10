// Barkbot's mark with animal heads, in the terminal: round 2's direction A («Ansikt») set in the house's
// terminal hand, for the owner to judge. Eight heads (six dogs, an owl and a frog), each in the four states
// (sover, jobber, venter på deg, utilgjengelig) and two sizes: a tile of nine rows, drawn as an image with
// tui's createImage and drawImage (real pixels in kitty and Ghostty, half blocks elsewhere), and a mark of
// one row and four cells in quadrant blocks, for a list. A rail shows the one-row marks beside bot names,
// and the amber rule shows «venter på deg» on a yellow and an orange bot.
//
// Run from tui/: `node marks.ts`. `--still` draws each state's still (reduced motion; `s` toggles it),
// `--blocks` draws the tiles in half blocks even in kitty or Ghostty. ← → (or Tab) show the other heads
// when the window holds only some of them; q quits.
//
// The rules the heads keep, from round 2: a state is never a colour alone. Asleep closes the eyes and lets
// z's rise; working is each animal's own motion; waiting looks at you, perks up, and knocks twice with a
// bubble that keeps a stitch of air around it; unreachable is a ghost, unravelled to every other stitch.
// The bubble is amber with an ink ring; on a bot whose coat is yellow or orange it is filled with ink, so
// the shape and the knock carry it there, not the colour.
import { pathToFileURL } from "node:url"
import { type AppOptions, createImage, createSpring, drawImage, type Frame, type Image, type Key, matchesShortcut, runApp, setCell, text } from "tui"

// ---------------------------------------------------------------- the house's ground and ink
const GROUND = 0x121212
const RAIL = 0x0e0e0e
const RAISED = 0x1f1f1f
const ACTIVE = 0x262626
const INK = 0xf5f5f5
const MUTED = 0xa8a8a8
const FAINT = 0x6f6f6f
const TONGUE = 0xe5577a // the dog's tongue: the one rose stitch
const AMBER = 0xf2a93b // waiting's bubble, on a bot whose coat is not warm
const EYE = 0x141414
const GLINT = 0xffffff
const GHOST = 0x5e5e5e
const GHOST_IN = 0x3d3d3d

const argv = process.argv.slice(2)
let still = argv.includes("--still")
if (argv.includes("--blocks")) process.env.TERM = "xterm-256color"

// ---------------------------------------------------------------- colour
const hex = (c: number) => `#${(c & 0xffffff).toString(16).padStart(6, "0")}`
function mix(a: number, b: number, t: number) {
  const s = t <= 0 ? 0 : t >= 1 ? 1 : t
  const ch = (sh: number) => Math.round(((a >> sh) & 255) + (((b >> sh) & 255) - ((a >> sh) & 255)) * s)
  return (ch(16) << 16) | (ch(8) << 8) | ch(0)
}
/** Whether a coat sits in the warm band (yellow to orange, tan), where an amber bubble would melt in. */
function warm(c: number) {
  const r = ((c >> 16) & 255) / 255
  const g = ((c >> 8) & 255) / 255
  const b = (c & 255) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  if (d < 0.08) return false
  const s = d / (1 - Math.abs(2 * l - 1))
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  h = (h * 60 + 360) % 360
  return h >= 18 && h <= 66 && s >= 0.3
}

// ---------------------------------------------------------------- the heads
// Charts are 16 stitches wide and 14 high, facing you. The letters:
//   #  coat          w  light (muzzle, blaze, beard, belly)      d  dark (mask, muzzle, markings)
//   n  nose or beak  e  an eye (two by two)                     f  an owl's face disc (it turns)
//   T  tongue, shown while it pants, else what `tUnder` says     t  the tongue's tip, shown only when long
//   A  an ear or a topknot in coat colour, that lags and perks  a  the same in dark      L  the same, light
//   b  a brow, light, that lifts off the coat
// The one-row mark is 6 stitches by 2 (three cells of quadrants), with a second frame for its work.
type State = "sleep" | "work" | "wait" | "gone"
const STATES: { id: State; label: string }[] = [
  { id: "sleep", label: "sover" },
  { id: "work", label: "jobber" },
  { id: "wait", label: "venter på deg" },
  { id: "gone", label: "utilgjengelig" },
]

interface Animal {
  id: string
  name: string
  /** What it does while it works, in a few words. */
  work: string
  group: "hund" | "skog" | "dam"
  fur: number
  light: number
  dark: number
  ear?: number
  tUnder: string
  big: string[]
  small: [string, string]
  smallWork: [string, string]
}

const ANIMALS: Animal[] = [
  {
    id: "elghund",
    name: "Elghund",
    work: "peser, tunga ute",
    group: "hund",
    fur: 0x9ea4aa,
    light: 0xe3e6e8,
    dark: 0x4f5459,
    tUnder: "w",
    big: [
      "..a..........a..",
      "..aa........aa..",
      "..aaa......aaa..",
      ".#aaa######aaa#.",
      "################",
      "####ee####ee####",
      "####ee####ee####",
      "w######dd######w",
      "ww####dddd####ww",
      ".ww###dnnd###ww.",
      "..www##dd##www..",
      "...wwwwTTwwww...",
      "....wwwTTwww....",
      ".......tt.......",
    ],
    small: ["#....#", "##ww##"],
    smallWork: ["#....#", "##TT##"],
  },
  {
    id: "beagle",
    name: "Beagle",
    work: "traver, ørene flagrer",
    group: "hund",
    fur: 0xc47a3a,
    light: 0xf4ede3,
    dark: 0x1a1a1a,
    ear: 0x6a3d1d,
    tUnder: "w",
    big: [
      "....########....",
      "...####ww####...",
      "..aa###ww###aa..",
      ".aaa###ww###aaa.",
      "aaaa#ee##ee#aaaa",
      "aaaa#ee##ee#aaaa",
      "aaaa###ww###aaaa",
      "aaaa##wwww##aaaa",
      "aaa#wwwnnwww#aaa",
      "aaa#wwwnnwww#aaa",
      ".aa.wwwwwwww.aa.",
      ".aa..wwTTww..aa.",
      "..a...wTTw...a..",
      ".......tt.......",
    ],
    small: [".a##a.", "a.ww.a"],
    smallWork: ["a.##.a", ".awwa."],
  },
  {
    id: "mops",
    name: "Mops",
    work: "tunga ut og inn, øynene flakker",
    group: "hund",
    fur: 0xd8b07a,
    light: 0xf0dcb8,
    dark: 0x2b2420,
    tUnder: "d",
    big: [
      "................",
      "..aa########aa..",
      ".aaa########aaa.",
      ".aa##########aa.",
      ".##############.",
      "###ee######ee###",
      "###ee##dd##ee###",
      "#####dddddd#####",
      "####dddnnddd####",
      ".###ddnnnndd###.",
      ".####dddddd####.",
      "..####dTTd####..",
      "...####TT####...",
      ".......tt.......",
    ],
    small: ["a####a", "##dd##"],
    smallWork: ["a####a", "##TT##"],
  },
  {
    id: "puddel",
    name: "Puddel",
    work: "spretter i takt, dusken henger etter",
    group: "hund",
    fur: 0xe2aa6c,
    light: 0xf6e2c8,
    dark: 0xb57a43,
    tUnder: "w",
    big: [
      ".....AAAAAA.....",
      "....AAaAAAAA....",
      "....AAAAAaAA....",
      ".....AAAAAA.....",
      "..##.######.##..",
      ".####ee##ee####.",
      "####.ee##ee.####",
      "#d##.######.##d#",
      "####..####..####",
      "##d#..#nn#..#d##",
      "####..####..####",
      ".##d...##...d##.",
      "..##..wTTw..##..",
      ".......tt.......",
    ],
    small: ["..##..", "######"],
    smallWork: [".##...", "######"],
  },
  {
    id: "schnauzer",
    name: "Schnauzer",
    work: "nikker mens den leser, brynene vrikker",
    group: "hund",
    fur: 0x8a8f95,
    light: 0xeef0f2,
    dark: 0x45494e,
    tUnder: "w",
    big: [
      "................",
      ".ddd########ddd.",
      "dddd########dddd",
      "dd############dd",
      "################",
      "###bbbb##bbbb###",
      "####ee####ee####",
      "####ee####ee####",
      "#####ww##ww#####",
      "####wwwnnwww####",
      "###wwwwnnwwww###",
      ".##wwwwwwwwwww#.",
      "..wwwwwwwwwwww..",
      "...wwwwwwwwww...",
    ],
    small: ["######", "#wwww#"],
    smallWork: ["######", "##ww##"],
  },
  {
    id: "corgi",
    name: "Corgi",
    work: "glade hopp, ørene vipper",
    group: "hund",
    fur: 0xe8762a,
    light: 0xfbf1e6,
    dark: 0x1a1a1a,
    tUnder: "w",
    big: [
      "A..............A",
      "AA............AA",
      "ALA..........ALA",
      "ALLA..####..ALLA",
      ".ALA###ww###ALA.",
      "..AA###ww###AA..",
      "..#ee##ww##ee#..",
      ".##ee#wwww#ee##.",
      ".####wwwwww####.",
      "..##wwwnnwww##..",
      "...#wwwnnwww#...",
      "....wwwwwwww....",
      ".....wwTTww.....",
      ".......tt.......",
    ],
    small: ["##..##", "#.ww.#"],
    smallWork: ["#....#", "#.ww.#"],
  },
  {
    id: "ugle",
    name: "Ugle",
    work: "snur hodet rundt",
    group: "skog",
    fur: 0x8c7258,
    light: 0xeadbc0,
    dark: 0x5a4532,
    tUnder: "#",
    big: [
      ".A............A.",
      ".AA..........AA.",
      "..AA########AA..",
      "..############..",
      "###ffff##ffff###",
      "###feef##feef###",
      "###feef##feef###",
      "###ffffnnffff###",
      "#####ffnnff#####",
      ".##############.",
      ".##d##d##d##d##.",
      "..############..",
      "...##d####d##...",
      "....########....",
    ],
    small: ["#e##e#", "######"],
    smallWork: ["##e##e", "######"],
  },
  {
    id: "frosk",
    name: "Frosk",
    work: "kvekker, strupen blåses opp",
    group: "dam",
    fur: 0x5fae4a,
    light: 0xcdeab0,
    dark: 0x2f5e25,
    tUnder: "#",
    big: [
      "................",
      "................",
      "..####....####..",
      ".##ee##..##ee##.",
      ".##ee######ee##.",
      "################",
      "################",
      "#d############d#",
      ".#dddddddddddd#.",
      ".##wwwwwwwwww##.",
      "..##wwwwwwww##..",
      "...##########...",
      "....##....##....",
      "...###....###...",
    ],
    small: ["#e..e#", "######"],
    smallWork: ["#e..e#", "#wwww#"],
  },
]
for (const a of ANIMALS) {
  for (const [i, row] of a.big.entries()) if (row.length !== 16) throw new Error(`${a.id} row ${i} is ${row.length} wide`)
  if (a.big.length !== 14) throw new Error(`${a.id} has ${a.big.length} rows`)
}

/** An animal in a bot's colour: the coat takes the colour, light and dark follow it. */
function inColour(a: Animal, fur: number): Animal {
  return { ...a, fur, light: mix(fur, 0xffffff, 0.72), dark: a.dark === 0x1a1a1a ? a.dark : mix(fur, 0x000000, 0.5), ear: a.ear ? mix(fur, 0x000000, 0.45) : undefined }
}

// ---------------------------------------------------------------- motion
// Each drawn head keeps its own springs, so a hop overshoots and settles, an ear or a topknot trails the
// head, an owl's face swings round, and a frog's throat fills and sags back.
interface Live {
  hop: ReturnType<typeof createSpring>
  lag: ReturnType<typeof createSpring>
  bubble: ReturnType<typeof createSpring>
  turn: ReturnType<typeof createSpring>
  puff: ReturnType<typeof createSpring>
  offset: number
}
const lives = new Map<string, Live>()
function liveOf(key: string, offset: number): Live {
  let l = lives.get(key)
  if (!l) {
    l = {
      hop: createSpring(0, { stiffness: 520, damping: 16 }),
      lag: createSpring(0, { stiffness: 140, damping: 7 }),
      bubble: createSpring(0, { stiffness: 380, damping: 13 }),
      turn: createSpring(0, { stiffness: 90, damping: 14 }),
      puff: createSpring(0, { stiffness: 160, damping: 8 }),
      offset,
    }
    lives.set(key, l)
  }
  return l
}

interface Pose {
  dy: number
  ay: number
  eyes: "open" | "wide" | "closed" | "hollow"
  ex: number
  tongue: 0 | 1 | 2
  face: number
  puff: number
  bubbleDy: number
}

/** Where a state stands still, for `--still`: a moment that reads on its own. */
const STILL_AT: Record<State, number> = { sleep: 900, work: 150, wait: 1500, gone: 0 }

function poseOf(a: Animal, state: State, l: Live, frame: Frame): Pose {
  const t = still ? STILL_AT[state] : frame.time + l.offset
  const p: Pose = { dy: 0, ay: 0, eyes: "open", ex: 0, tongue: 0, face: 0, puff: 0, bubbleDy: 0 }
  let hop = 0
  let lagTo: number | null = null
  let turn = 0
  let puff = 0
  if (state === "sleep") {
    // Breathes: the head settles a stitch on each slow breath out; ears rest.
    p.eyes = "closed"
    p.dy = Math.sin((t / 3200) * Math.PI * 2) > 0.25 ? 1 : 0
    p.ay = 1
  } else if (state === "gone") {
    p.eyes = "hollow"
    p.dy = 1
    p.ay = 1
  } else if (state === "wait") {
    // Looks at you, perks up, and knocks twice: two small hops, then a pause.
    p.eyes = "wide"
    p.ay = a.id === "puddel" ? 0 : -1
    const ph = t % 2400
    hop = ph < 110 || (ph >= 230 && ph < 340) ? -2.4 : 0
    lagTo = 0
  } else {
    switch (a.id) {
      case "elghund": {
        // Pants: a quick in-and-out, the long tongue swinging.
        const ph = t % 360
        hop = ph < 180 ? 0.7 : 0
        p.tongue = ph < 180 ? 2 : 1
        break
      }
      case "beagle": {
        // Trots: the head bobs and the ears flap after it.
        hop = t % 320 < 160 ? -1.4 : 0
        p.tongue = 1
        break
      }
      case "mops": {
        // The tongue in and out, the eyes flicking from side to side.
        p.tongue = t % 760 < 380 ? 2 : 0
        p.ex = [0, -1, 0, 1][Math.floor(t / 520) % 4] ?? 0
        hop = t % 760 < 380 ? 0.6 : 0
        break
      }
      case "puddel": {
        // Bounces in time; the topknot comes after and tips over.
        hop = t % 600 < 210 ? -2.2 : 0
        break
      }
      case "schnauzer": {
        // Reads: a slow nod, and now and then the brows wiggle.
        hop = t % 1200 < 600 ? 1 : 0
        p.ay = t % 1800 < 260 || (t % 1800 >= 420 && t % 1800 < 620) ? -1 : 0
        break
      }
      case "corgi": {
        // Happy hops: two small ones, then a breath; the ears flick in the air.
        const ph = t % 1500
        hop = ph < 130 || (ph >= 300 && ph < 430) ? -2.6 : 0
        p.tongue = 2
        break
      }
      case "ugle": {
        // Turns its head: to one side, round (the back of its head), and in from the other.
        const ph = t % 3600
        turn = ph < 900 ? 0 : ph < 1500 ? 4 : ph < 2300 ? 13 : 0
        if (ph >= 2300 && l.turn.value > 7) l.turn.set(-13)
        break
      }
      case "frosk": {
        // Croaks: the throat fills and sags back, twice, then rests.
        const ph = t % 1800
        puff = ph < 380 || (ph >= 640 && ph < 1000) ? 3.6 : 0
        break
      }
    }
  }
  if (still) {
    l.hop.set(hop)
    l.lag.set(lagTo ?? hop)
    l.bubble.set(hop)
    l.turn.set(turn)
    l.puff.set(puff)
  } else {
    l.hop.to(hop)
    l.lag.to(lagTo ?? hop)
    l.bubble.to(hop * 0.8)
    l.turn.to(turn)
    l.puff.to(puff)
  }
  const h = l.hop.update(frame)
  const lag = l.lag.update(frame)
  const b = l.bubble.update(frame)
  p.dy += Math.round(h)
  // An ear trails the head: where it lags behind, it sits that far from where the head is now.
  // The poodle's topknot only ever settles onto the head (it never floats off it).
  if (state === "work" && (a.id === "beagle" || a.id === "puddel" || a.id === "corgi")) p.ay += Math.max(a.id === "puddel" ? 0 : -2, Math.min(2, Math.round((lag - h) * 0.9)))
  p.face = Math.round(l.turn.update(frame))
  p.puff = Math.max(0, l.puff.update(frame))
  p.bubbleDy = Math.round(b)
  return p
}

// ---------------------------------------------------------------- the large tile, in pixels
const TW = 24 // tile pixels across: 24 cells
const TH = 18 // and down: 9 rows
const HX = 2
const HY = 3

function colourOf(a: Animal, ch: string) {
  switch (ch) {
    case "#":
    case "A":
      return a.fur
    case "w":
    case "L":
    case "b":
    case "f":
      return a.light
    case "d":
      return a.dark
    case "a":
      return a.ear ?? a.dark
    case "n":
      return 0x161616
    case "e":
      return EYE
    default:
      return -1
  }
}

const APPENDAGE = new Set(["A", "a", "L", "b"])

/** Draws the head into `layer` (-1 where it is not), in its pose. */
function drawHead(layer: Int32Array, a: Animal, state: State, p: Pose) {
  layer.fill(-1)
  const put = (x: number, y: number, c: number) => {
    if (c < 0 || x < 0 || y < 0 || x >= TW || y >= TH) return
    layer[y * TW + x] = c
  }
  const ox = HX
  const oy = HY + p.dy
  const chart = a.big
  const eyeUnder = a.id === "ugle" ? a.light : a.fur
  // The coat, without what moves on its own.
  for (let y = 0; y < 14; y++) {
    for (let x = 0; x < 16; x++) {
      const ch = chart[y]![x]!
      if (ch === "." || ch === "t") continue
      if (APPENDAGE.has(ch)) {
        if (ch === "b") put(ox + x, oy + y, a.fur)
        continue
      }
      if (ch === "T") {
        put(ox + x, oy + y, p.tongue > 0 ? TONGUE : colourOf(a, a.tUnder))
        continue
      }
      if (ch === "e") {
        put(ox + x, oy + y, eyeUnder)
        continue
      }
      if (a.id === "ugle" && p.face !== 0 && (ch === "f" || ch === "n")) {
        put(ox + x, oy + y, a.fur)
        continue
      }
      put(ox + x, oy + y, colourOf(a, ch))
    }
  }
  // The tongue's tip, when it's out far.
  if (p.tongue === 2) for (let y = 0; y < 14; y++) for (let x = 0; x < 16; x++) if (chart[y]![x] === "t") put(ox + x, oy + y, TONGUE)
  // Ears, topknot, brows: drawn where they lag or perk to.
  for (let y = 0; y < 14; y++) {
    for (let x = 0; x < 16; x++) {
      const ch = chart[y]![x]!
      if (APPENDAGE.has(ch)) put(ox + x, oy + y + p.ay, colourOf(a, ch))
    }
  }
  // The owl's face, turned: the disc, eyes and beak slide across the head and leave it at the edge.
  const isHead = (x: number, y: number) => {
    const ch = chart[y]?.[x]
    return ch !== undefined && ch !== "." && !APPENDAGE.has(ch) && y >= 3 && y <= 9
  }
  if (a.id === "ugle" && p.face !== 0) {
    for (let y = 0; y < 14; y++) {
      for (let x = 0; x < 16; x++) {
        const ch = chart[y]![x]!
        if (ch !== "f" && ch !== "n" && ch !== "e") continue
        const nx = x + p.face
        if (!isHead(nx, y)) continue
        put(ox + nx, oy + y, ch === "e" ? -1 : colourOf(a, ch))
      }
    }
  }
  // Eyes.
  const faceDx = a.id === "ugle" ? p.face : 0
  for (let y = 0; y < 14; y++) {
    for (let x = 0; x < 16; x++) {
      if (chart[y]![x] !== "e") continue
      const nx = x + faceDx + p.ex
      if (a.id === "ugle" && !isHead(nx, y)) continue
      const top = chart[y - 1]?.[x] !== "e"
      const left = chart[y]![x - 1] !== "e"
      let c = EYE
      if (p.eyes === "closed") c = top ? eyeUnder : EYE
      else if (p.eyes === "hollow") c = -2
      else if (p.eyes === "wide" && top && left) c = GLINT
      if (c === -2) layer[(oy + y) * TW + ox + nx] = -1
      else put(ox + nx, oy + y, c)
    }
  }
  // The frog's throat, filling.
  if (a.id === "frosk" && p.puff > 0.4) {
    const r = p.puff
    for (let y = 8; y < 14 + 3; y++) {
      for (let x = 0; x < 16; x++) {
        const dx = x - 7.5
        const dy = (y - 10.5) * 1.15
        if (dx * dx + dy * dy <= r * r + 0.3) put(ox + x, oy + y, y >= 9 ? a.light : a.fur)
      }
    }
  }
}

// z, rising: a small one and a large one.
const Z_SMALL = ["###", ".#.", "###"]
const Z_LARGE = ["####", "..#.", ".#..", "####"]
// waiting's bubble: an ink ring, filled amber (ink on a warm coat), with a tail toward the head.
const BUBBLE = [".rrrrr.", "rfffffr", "rfffffr", ".rrrrr.", "..r....", ".r....."]

function composeTile(buf: Int32Array, layer: Int32Array, a: Animal, state: State, p: Pose, t: number) {
  // The ground, with the knit's stepped corners.
  buf.fill(RAISED)
  for (const [x, y] of [[0, 0], [TW - 1, 0], [0, TH - 1], [TW - 1, TH - 1]] as const) buf[y * TW + x] = GROUND
  drawHead(layer, a, state, p)
  for (let i = 0; i < layer.length; i++) {
    const c = layer[i]!
    if (c < 0) continue
    if (state === "gone") {
      // Unravelled: the outline kept in one grey, the inside down to every other stitch, eyes hollow.
      const x = i % TW
      const y = (i / TW) | 0
      const edge = x === 0 || y === 0 || x === TW - 1 || y === TH - 1 || layer[i - 1]! < 0 || layer[i + 1]! < 0 || layer[i - TW]! < 0 || layer[i + TW]! < 0
      if (edge) buf[i] = GHOST
      else if (!((x + y) & 1)) buf[i] = GHOST_IN
    } else buf[i] = c
  }
  if (state === "sleep") {
    // Two z's rise from behind the head, drift right, and fade.
    for (const lead of [0, 0.5]) {
      const q = still ? lead + 0.35 : ((t / 2800 + lead) % 1 + 1) % 1
      const glyph = q < 0.45 ? Z_SMALL : Z_LARGE
      const zx = 17 + Math.round(q * 3)
      const zy = 8 - Math.round(q * 8)
      const fade = q < 0.12 ? q / 0.12 : q > 0.78 ? (1 - q) / 0.22 : 1
      const c = mix(RAISED, MUTED, Math.round(fade * 4) / 4)
      for (const [gy, row] of glyph.entries()) for (const [gx, ch] of [...row].entries()) if (ch === "#") set(buf, zx + gx, zy + gy, c)
    }
  }
  if (state === "wait") {
    const fill = warm(a.fur) ? INK : AMBER
    const bx = 17
    const by = 2 + p.bubbleDy
    // A stitch of air around it, so it never melts into the coat.
    for (const [gy, row] of BUBBLE.entries()) {
      for (const [gx, ch] of [...row].entries()) {
        if (ch === ".") continue
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
          const x = bx + gx + i
          const y = by + gy + j
          if (x > 0 && y >= 0 && x < TW - 1 && y < TH) {
            const at = y * TW + x
            if (buf[at] !== GROUND) buf[at] = RAISED
          }
        }
      }
    }
    for (const [gy, row] of BUBBLE.entries()) for (const [gx, ch] of [...row].entries()) if (ch !== ".") set(buf, bx + gx, by + gy, ch === "r" ? INK : fill)
  }
}

function set(buf: Int32Array, x: number, y: number, c: number) {
  if (x < 0 || y < 0 || x >= TW || y >= TH) return
  if ((x === 0 || x === TW - 1) && (y === 0 || y === TH - 1)) return
  buf[y * TW + x] = c
}

// Images, by what they show: a head in a pose is made once and drawn again (in kitty and Ghostty it is
// sent to the terminal once).
const images = new Map<string, Image>()
const tileBuf = new Int32Array(TW * TH)
const headBuf = new Int32Array(TW * TH)
function imageOf(buf: Int32Array, scale: number): Image {
  let h = 0x811c9dc5
  for (let i = 0; i < buf.length; i++) h = Math.imul(h ^ buf[i]!, 0x01000193)
  const key = `${scale}:${h >>> 0}:${buf[37]}:${buf[200]}`
  const known = images.get(key)
  if (known) return known
  if (images.size > 6000) images.clear()
  const w = TW * scale
  const px = new Uint8Array(w * TH * scale * 4)
  for (let y = 0; y < TH * scale; y++) {
    for (let x = 0; x < w; x++) {
      const c = buf[Math.floor(y / scale) * TW + Math.floor(x / scale)]!
      const at = (y * w + x) * 4
      px[at] = (c >> 16) & 255
      px[at + 1] = (c >> 8) & 255
      px[at + 2] = c & 255
      px[at + 3] = 255
    }
  }
  const image = createImage(px, w, TH * scale)
  images.set(key, image)
  return image
}

function drawTile(frame: Frame, x: number, y: number, a: Animal, state: State, key: string, offset: number) {
  const l = liveOf(key, offset)
  const p = poseOf(a, state, l, frame)
  const t = still ? STILL_AT[state] : frame.time + l.offset
  composeTile(tileBuf, headBuf, a, state, p, t)
  drawImage(frame, { x, y, columns: TW, rows: TH / 2 }, imageOf(tileBuf, frame.graphics ? 4 : 1))
}

// ---------------------------------------------------------------- the one-row mark, in quadrants
// Three cells of quadrant blocks, a head 6 stitches by 2, and one cell for the state: z rising while it
// sleeps, the knitted spinner while it works, the bubble that knocks while it waits.
const QUADRANTS = " ▗▖▄▝▐▞▟▘▚▌▙▀▜▛█"
const dist = (a: number, b: number) => {
  const dr = ((a >> 16) & 255) - ((b >> 16) & 255)
  const dg = ((a >> 8) & 255) - ((b >> 8) & 255)
  const db = (a & 255) - (b & 255)
  return dr * dr + dg * dg + db * db
}

function smallRows(a: Animal, state: State, p: Pose, t: number): string[] {
  if (state !== "work") return a.small
  if (a.id === "ugle") {
    // The face's turn, in the small: front, to the side, the back of the head, in from the other side.
    const f = p.face
    if (f === 0) return a.small
    if (f > 0 && f <= 6) return ["##e##e", "######"]
    if (f < 0 && f >= -6) return ["e##e##", "######"]
    return ["######", "######"]
  }
  const period: Record<string, number> = { elghund: 360, beagle: 320, mops: 760, puddel: 600, schnauzer: 1200, corgi: 750, frosk: 900 }
  const per = period[a.id] ?? 600
  return t % per < per / 2 ? a.smallWork : a.small
}

function drawSmall(frame: Frame, x: number, y: number, a: Animal, state: State, ground: number, key: string, offset: number) {
  const l = liveOf(`${key}:s`, offset)
  const p = poseOf(a, state, l, frame)
  const t = still ? STILL_AT[state] : frame.time + l.offset
  const rows = smallRows(a, state, p, t)
  const s = frame.styles
  for (let cell = 0; cell < 3; cell++) {
    const cs: number[] = []
    for (const [ry, rx] of [[0, 0], [0, 1], [1, 0], [1, 1]] as const) {
      const sx = cell * 2 + rx
      const ch = rows[ry]![sx]!
      let c = ch === "." ? ground : ch === "e" ? (state === "sleep" ? a.fur : state === "gone" ? ground : a.light) : ch === "T" ? TONGUE : colourOf(a, ch)
      if (c < 0) c = ground
      if (state === "gone" && c !== ground) c = (sx + ry) & 1 ? ground : GHOST
      cs.push(c)
    }
    // Two colours a cell: the ground (or the commonest) behind, the other in front; a third goes to the nearer.
    const counts = new Map<number, number>()
    for (const c of cs) counts.set(c, (counts.get(c) ?? 0) + 1)
    const ranked = [...counts.entries()].sort((m, n) => n[1] - m[1]).map(([c]) => c)
    let back = counts.has(ground) ? ground : ranked[0]!
    let fore = ranked.find((c) => c !== back) ?? back
    if (!counts.has(ground) && ranked.length === 1) {
      fore = ranked[0]!
      back = ground
    }
    const bits = cs.map((c) => (c === back ? 0 : c === fore ? 1 : dist(c, fore) <= dist(c, back) ? 1 : 0))
    const glyph = QUADRANTS[(bits[0]! << 3) | (bits[1]! << 2) | (bits[2]! << 1) | bits[3]!] ?? " "
    text(frame, x + cell, y, glyph, s.style({ fg: hex(fore), bg: hex(back) }))
  }
  // The state's cell.
  let glyph = " "
  let fg = FAINT
  if (state === "sleep") {
    const q = still ? 0 : Math.floor(t / 700) % 3
    glyph = ["z", "ᶻ", " "][q] ?? "z"
    fg = MUTED
  } else if (state === "work") {
    glyph = still ? "▖" : (["▖", "▘", "▝", "▗"][Math.floor(t / 160) % 4] ?? "▖")
    fg = FAINT
  } else if (state === "wait") {
    // The bubble knocks twice: up a stitch and back, and again, then rests.
    const ph = t % 2400
    const up = !still && (ph < 110 || (ph >= 230 && ph < 340))
    glyph = up ? "▘" : "▛"
    fg = warm(a.fur) ? INK : AMBER
  }
  text(frame, x + 3, y, glyph, s.style({ fg: hex(fg), bg: hex(ground), bold: state === "wait" }))
}

// ---------------------------------------------------------------- the rail and the amber rule
const byId = (id: string) => ANIMALS.find((a) => a.id === id)!
const YELLOW = 0xf2c230
const ORANGE = 0xee7a22
const BLUE = 0x4f8fe8
const RAIL_BOTS: { name: string; animal: Animal; state: State }[] = [
  { name: "Grookie", animal: byId("corgi"), state: "work" },
  { name: "Oracle", animal: byId("elghund"), state: "wait" },
  { name: "Biscuit", animal: byId("beagle"), state: "sleep" },
  { name: "Solstråle", animal: inColour(byId("mops"), YELLOW), state: "wait" },
  { name: "Nova", animal: byId("puddel"), state: "work" },
  { name: "Ledger", animal: byId("schnauzer"), state: "gone" },
  { name: "Hubro", animal: byId("ugle"), state: "work" },
  { name: "Kvekk", animal: byId("frosk"), state: "sleep" },
  { name: "Glød", animal: inColour(byId("puddel"), ORANGE), state: "wait" },
  { name: "Blåmann", animal: inColour(byId("schnauzer"), BLUE), state: "wait" },
]

// ---------------------------------------------------------------- the screen
const LABEL_W = 16
const SMALL_GAP = 2
const COL_W = TW + SMALL_GAP + 4 + 3
const GRID_W = LABEL_W + COL_W * 4
const SIDE_W = 38
const ROW_H = TH / 2 + 1
let page = 0
let pageSince = 0

function fillRow(frame: Frame, x: number, y: number, w: number, bg: number) {
  if (w > 0) text(frame, x, y, " ".repeat(w), frame.styles.style({ bg: hex(bg) }))
}
function put(frame: Frame, x: number, y: number, s: string, fg: number, bg = GROUND, bold = false) {
  text(frame, x, y, s, frame.styles.style({ fg: hex(fg), bg: hex(bg), bold }))
}
/** A raised part with the knit's soft corners, as BarkBot's panels have. */
function knit(frame: Frame, x: number, y: number, w: number, h: number, ground: number, under = GROUND) {
  for (let r = 0; r < h; r++) fillRow(frame, x, y + r, w, ground)
  const s = frame.styles.style({ fg: hex(ground), bg: hex(under) })
  setCell(frame.cells, x, y, 0x2597, s)
  setCell(frame.cells, x + w - 1, y, 0x2596, s)
  setCell(frame.cells, x, y + h - 1, 0x259d, s)
  setCell(frame.cells, x + w - 1, y + h - 1, 0x2598, s)
}

function view(frame: Frame) {
  const { columns, rows } = frame.rect
  for (let y = 0; y < rows; y++) fillRow(frame, 0, y, columns, GROUND)
  if (!pageSince) pageSince = frame.time
  const x0 = 2
  put(frame, x0, 1, "Barkbot-merket", INK, GROUND, true)
  put(frame, x0 + 15, 1, "· dyrehoder i terminalen", MUTED)
  put(frame, x0, 2, "fire tilstander, to størrelser: en flis på ni rader og et merke på én linje", FAINT)
  const side = columns >= GRID_W + SIDE_W + 6
  if (columns < GRID_W + 2 || rows < 16) {
    put(frame, x0, 4, `Gjør vinduet større: minst ${GRID_W + 2} kolonner og 16 rader (nå ${columns} × ${rows}).`, MUTED)
    return
  }
  // Column heads.
  const top = 4
  for (const [i, st] of STATES.entries()) put(frame, x0 + LABEL_W + i * COL_W, top, st.label, INK, GROUND, true)
  const fit = Math.max(1, Math.floor((rows - top - 3) / ROW_H))
  const pages = Math.ceil(ANIMALS.length / fit)
  if (!still && pages > 1 && frame.time - pageSince > 12000) {
    page = (page + 1) % pages
    pageSince = frame.time
  }
  if (page >= pages) page = 0
  const shown = ANIMALS.slice(page * fit, page * fit + fit)
  for (const [r, a] of shown.entries()) {
    const y = top + 2 + r * ROW_H
    const ai = ANIMALS.indexOf(a)
    put(frame, x0, y + 3, a.name, INK, GROUND, true)
    put(frame, x0, y + 4, a.group, FAINT)
    const words = wrapWords(a.work, LABEL_W - 2)
    for (const [k, line] of words.entries()) put(frame, x0, y + 5 + k, line, FAINT)
    for (const [i, st] of STATES.entries()) {
      const cx = x0 + LABEL_W + i * COL_W
      drawTile(frame, cx, y, a, st.id, `${a.id}:${st.id}:grid`, ai * 517 + i * 131)
      drawSmall(frame, cx + TW + SMALL_GAP, y + 4, a, st.id, GROUND, `${a.id}:${st.id}:grid`, ai * 517 + i * 131)
    }
  }
  const foot = rows - 1
  const pageWords = pages > 1 ? `dyr ${page * fit + 1}–${Math.min(ANIMALS.length, page * fit + fit)} av ${ANIMALS.length} · ← → flere · ` : ""
  put(frame, x0, foot, `${pageWords}s ${still ? "bevegelse på" : "stillbilde"} · q avslutt`, FAINT)
  if (still) put(frame, x0 + GRID_W - 22, foot, "stillbilde (redusert bevegelse)", MUTED)
  if (side) drawSide(frame, x0 + GRID_W + 3, top)
}

function wrapWords(s: string, w: number) {
  const out: string[] = []
  let line = ""
  for (const word of s.split(" ")) {
    if (line && (line + " " + word).length > w) {
      out.push(line)
      line = word
    } else line = line ? `${line} ${word}` : word
  }
  if (line) out.push(line)
  return out
}

function drawSide(frame: Frame, x: number, y: number) {
  // The rail: one row a bot, its mark beside its name.
  put(frame, x, y, "lista", INK, GROUND, true)
  put(frame, x + 6, y, "· ett merke per linje", FAINT)
  // A row between bots, as the app's rail has, when the window has the rows for it.
  const step = frame.rect.rows >= 54 ? 2 : 1
  const railH = RAIL_BOTS.length * step + 3 - step
  knit(frame, x, y + 2, SIDE_W, railH, RAIL)
  for (const [i, b] of RAIL_BOTS.entries()) {
    const ry = y + 3 + i * step
    const active = i === 1
    const ground = active ? ACTIVE : RAIL
    if (active) {
      fillRow(frame, x + 1, ry, SIDE_W - 2, ground)
      const s = frame.styles.style({ fg: hex(ground), bg: hex(RAIL) })
      setCell(frame.cells, x + 1, ry, 0x2590, s)
      setCell(frame.cells, x + SIDE_W - 2, ry, 0x258c, s)
    }
    drawSmall(frame, x + 3, ry, b.animal, b.state, ground, `rail:${i}`, i * 377)
    put(frame, x + 9, ry, b.name, b.state === "gone" ? FAINT : INK, ground, b.state === "wait")
  }
  // The amber rule: waiting on a yellow and an orange bot.
  const ay = y + 2 + railH + 1
  put(frame, x, ay, "amberregelen", INK, GROUND, true)
  put(frame, x, ay + 1, "venter = boble som banker, ikke en farge", FAINT)
  const cases: { label: string; animal: Animal }[] = [
    { label: "gul bot", animal: inColour(byId("mops"), YELLOW) },
    { label: "oransje bot", animal: inColour(byId("corgi"), ORANGE) },
  ]
  for (const [i, c] of cases.entries()) {
    const ty = ay + 3 + i * ROW_H
    if (ty + TH / 2 > frame.rect.rows - 1) break
    drawTile(frame, x, ty, c.animal, "wait", `amber:${i}`, 0)
    drawSmall(frame, x + TW + 2, ty + 4, c.animal, "wait", GROUND, `amber:${i}`, 0)
    put(frame, x + TW + 2, ty + 2, c.label, MUTED)
  }
  // And for comparison, the same bubble amber on a cool coat.
  const cy = ay + 3 + cases.length * ROW_H
  if (cy < frame.rect.rows - 2) {
    drawSmall(frame, x + 1, cy, inColour(byId("schnauzer"), BLUE), "wait", GROUND, "amber:cool", 0)
    put(frame, x + 6, cy, "blå bot: samme boble, amber", FAINT)
  }
}

function keys(key: Key, frame: Frame) {
  const fit = Math.max(1, Math.floor((frame.rect.rows - 7) / ROW_H))
  const pages = Math.ceil(ANIMALS.length / fit)
  if (matchesShortcut(key, "q") || matchesShortcut(key, "escape")) {
    app?.exit(0)
    return true
  }
  if (matchesShortcut(key, "right") || matchesShortcut(key, "tab")) {
    page = (page + 1) % pages
    pageSince = frame.time
    return true
  }
  if (matchesShortcut(key, "left") || matchesShortcut(key, "shift+tab")) {
    page = (page + pages - 1) % pages
    pageSince = frame.time
    return true
  }
  if (matchesShortcut(key, "s")) {
    still = !still
    pageSince = frame.time
    return true
  }
  return false
}

export const options: AppOptions = { view, keys, fps: 30 }
let app: ReturnType<typeof runApp> | null = null
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) app = runApp(options)
