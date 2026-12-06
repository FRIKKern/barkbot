// The art review sheet: every breed, standing, in its standard coat, through the same window the creator
// uses, eight to a row, its name under it. `node artsheet.ts [pose]` writes shots/breeds-sheet.png
// (or shots/breeds-sheet-<pose>.png). No dependency: the PNG is written here with node:zlib.
import { writeFileSync } from "node:fs"
import { deflateSync } from "node:zlib"
import { BREEDS, drawDog, H, lookOf, paint, type Pose, W } from "./dogs.ts"

const pose = (process.argv[2] ?? "stand") as Pose
// `node artsheet.ts stand pug,boxer out.png` draws only those breeds, for a closer look.
const only = process.argv[3]?.split(",")
const SHOWN = only ? BREEDS.filter((breed) => only.includes(breed.id)) : BREEDS
const unknown = only?.filter((id) => !BREEDS.some((breed) => breed.id === id)) ?? []
if (unknown.length || (only && !process.argv[4])) {
  // A close look never overwrites the committed sheets: it needs known breeds and its own output path.
  console.error(unknown.length ? `unknown breeds: ${unknown.join(", ")}` : "give an output path for a close look: node artsheet.ts <pose> <ids> <out.png>")
  process.exit(1)
}
const WIN_W = 38
const WIN_H = 28
const SCALE = 4
const LABEL = 30
const COLS = 8
const TILE_W = WIN_W * SCALE
const TILE_H = WIN_H * SCALE + LABEL
const PAD = 8
const rows = Math.ceil(SHOWN.length / COLS)
const width = COLS * (TILE_W + PAD) + PAD
const height = rows * (TILE_H + PAD) + PAD + 30
const img = new Uint8Array(width * height * 3)
const put = (x: number, y: number, c: [number, number, number]) => {
  if (x < 0 || y < 0 || x >= width || y >= height) return
  const at = (y * width + x) * 3
  img[at] = c[0]
  img[at + 1] = c[1]
  img[at + 2] = c[2]
}
const fillRect = (x0: number, y0: number, w: number, h: number, c: [number, number, number]) => {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) put(x, y, c)
}
fillRect(0, 0, width, height, [18, 18, 18])

// A 3 by 5 pixel font, upper case, digits and a few marks, at 2 pixels a dot.
const FONT: Record<string, string> = {
  A: "010101111101101", B: "110101110101110", C: "011100100100011", D: "110101101101110", E: "111100110100111", F: "111100110100100",
  G: "011100101101011", H: "101101111101101", I: "111010010010111", J: "001001001101010", K: "101101110101101", L: "100100100100111",
  M: "101111111101101", N: "110101101101101", O: "010101101101010", P: "110101110100100", Q: "010101101110011", R: "110101110101101",
  S: "011100010001110", T: "111010010010010", U: "101101101101111", V: "101101101101010", W: "101101111111101", X: "101101010101101",
  Y: "101101010010010", Z: "111001010100111", "0": "111101101101111", "1": "010110010010111", "2": "110001010100111", "3": "110001010001110",
  "4": "101101111001001", "5": "111100110001110", "6": "011100111101111", "7": "111001010010010", "8": "111101111101111", "9": "111101111001110",
  " ": "000000000000000", "-": "000000111000000", ".": "000000000000010", ",": "000000000010100", "É": "111100110100111", "(": "010100100100010", ")": "010001001001010",
}
function label(x: number, y: number, s: string, c: [number, number, number], maxW: number) {
  let at = x
  for (const ch of s.toUpperCase()) {
    if (at + 6 > x + maxW) break
    const g = FONT[ch] ?? FONT[" "]!
    for (let i = 0; i < 15; i++) if (g[i] === "1") fillRect(at + (i % 3) * 2, y + Math.floor(i / 3) * 2, 2, 2, c)
    at += 8
  }
}

label(PAD, 10, `BARKBOT TUI BREEDS (${BREEDS.length}), ${pose}, BY FCI GROUP`, [245, 245, 245], width)
SHOWN.forEach((breed, i) => {
  const tx = PAD + (i % COLS) * (TILE_W + PAD)
  const ty = 30 + PAD + Math.floor(i / COLS) * (TILE_H + PAD)
  const look = { ...lookOf(breed), pose }
  const g = drawDog(look, { wag: 0, open: pose === "bark" })
  const painted = paint(look, g, "#1b1b1b")
  for (let y = 0; y < WIN_H; y++) {
    for (let x = 0; x < WIN_W; x++) {
      const p = painted[H - WIN_H + y]?.[(W - WIN_W) / 2 + x] ?? ([27, 27, 27] as [number, number, number])
      fillRect(tx + x * SCALE, ty + y * SCALE, SCALE, SCALE, p)
    }
  }
  label(tx + 2, ty + WIN_H * SCALE + 5, breed.name, [235, 235, 235], TILE_W - 2)
  label(tx + 2, ty + WIN_H * SCALE + 18, (breed.group.split(" ")[0] ?? "").replace(/,$/, ""), [120, 120, 120], TILE_W - 2)
})

// PNG: signature, IHDR, IDAT (filter 0 each row), IEND.
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc = (buf: Buffer) => {
  let c = 0xffffffff
  for (const byte of buf) c = (crcTable[(c ^ byte) & 0xff]! ^ (c >>> 8)) >>> 0
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type: string, data: Buffer) => {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const sum = Buffer.alloc(4)
  sum.writeUInt32BE(crc(td))
  return Buffer.concat([len, td, sum])
}
const ihdr = Buffer.alloc(13)
ihdr.writeUInt32BE(width, 0)
ihdr.writeUInt32BE(height, 4)
ihdr[8] = 8
ihdr[9] = 2
const raw = Buffer.alloc((width * 3 + 1) * height)
for (let y = 0; y < height; y++) {
  raw[y * (width * 3 + 1)] = 0
  Buffer.from(img.buffer, y * width * 3, width * 3).copy(raw, y * (width * 3 + 1) + 1)
}
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))])
const out = process.argv[4] ?? (pose === "stand" ? "shots/breeds-sheet.png" : `shots/breeds-sheet-${pose}.png`)
writeFileSync(out, png)
console.log(`${out}: ${SHOWN.length} breeds, ${width}x${height}`)
