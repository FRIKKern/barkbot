// A QR code of a short text (Get mobile's address): byte mode, error level M, the smallest of
// versions 1-10 that holds it, the mask with the lowest standard penalty (ISO/IEC 18004 rules N1-N4).
// Answers the modules, row by row (true: dark), or null when the text does not fit version 10.

// Error level M, versions 1-10: error codewords per block and the number of blocks.
const ECC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26]
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5]
// Alignment pattern centres, versions 2-10 (version 1 has none).
const ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]]

const bit = (x: number, i: number) => ((x >>> i) & 1) !== 0

// Modules left for data and error codewords once the function patterns are drawn.
function rawModules(v: number) {
  const n = Math.floor(v / 7) + 2
  return (16 * v + 128) * v + 64 - (v >= 2 ? (25 * n - 10) * n - 55 : 0) - (v >= 7 ? 36 : 0)
}

// GF(256) over x^8 + x^4 + x^3 + x^2 + 1.
function mul(x: number, y: number) {
  let z = 0
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d)
    z ^= ((y >>> i) & 1) * x
  }
  return z
}

function divisor(degree: number) {
  const r = new Array<number>(degree).fill(0)
  r[degree - 1] = 1
  let root = 1
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < r.length; j++) r[j] = mul(r[j], root) ^ (j + 1 < r.length ? r[j + 1] : 0)
    root = mul(root, 0x02)
  }
  return r
}

function remainder(data: number[], div: number[]) {
  const r = div.map(() => 0)
  for (const b of data) {
    const f = b ^ (r.shift() as number)
    r.push(0), div.forEach((c, i) => (r[i] ^= mul(c, f)))
  }
  return r
}

export function qrCode(text: string): boolean[][] | null {
  const bytes = [...new TextEncoder().encode(text)]
  let v = 1
  for (; v <= 10; v++) {
    const capacity = Math.floor(rawModules(v) / 8) - ECC[v - 1] * BLOCKS[v - 1]
    if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= capacity * 8) break
  }
  if (v > 10) return null
  const raw = Math.floor(rawModules(v) / 8), eccLen = ECC[v - 1], blocks = BLOCKS[v - 1], capacity = raw - eccLen * blocks

  // The data: mode 0100, the count, the bytes, up to four zero bits, then 0xEC 0x11 pad bytes.
  const bits: number[] = []
  const put = (val: number, len: number) => {for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1)}
  put(4, 4), put(bytes.length, v < 10 ? 8 : 16), bytes.forEach((b) => put(b, 8))
  put(0, Math.min(4, capacity * 8 - bits.length)), put(0, (8 - (bits.length % 8)) % 8)
  const data: number[] = []
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0))
  for (let pad = 0xec; data.length < capacity; pad ^= 0xec ^ 0x11) data.push(pad)

  // Split into blocks (the long ones last, one byte longer), add each block's error codewords, interleave.
  const short = blocks - (raw % blocks), shortLen = Math.floor(raw / blocks), div = divisor(eccLen), parts: number[][] = []
  for (let i = 0, k = 0; i < blocks; i++) {
    const dat = data.slice(k, k + shortLen - eccLen + (i < short ? 0 : 1))
    k += dat.length
    const ecc = remainder(dat, div)
    if (i < short) dat.push(0)
    parts.push(dat.concat(ecc))
  }
  const words: number[] = []
  for (let i = 0; i < parts[0].length; i++) parts.forEach((p, j) => (i !== shortLen - eccLen || j >= short) && words.push(p[i]))

  const size = v * 4 + 17
  const dark = Array.from({length: size}, () => new Array<boolean>(size).fill(false))
  const fixed = Array.from({length: size}, () => new Array<boolean>(size).fill(false))
  const set = (x: number, y: number, on: boolean) => ((dark[y][x] = on), (fixed[y][x] = true))
  for (let i = 0; i < size; i++) set(6, i, i % 2 === 0), set(i, 6, i % 2 === 0)
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]])
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy))
        if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4)
      }
  const al = ALIGN[v - 1]
  al.forEach((cx, i) =>
    al.forEach((cy, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) return
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
    }),
  )
  // Format bits: level M (00) and the mask, BCH(15,5), XOR 0x5412; drawn twice, with the dark module.
  const format = (mask: number) => {
    let rem = mask // level M's two bits are 00
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
    const f = ((mask << 10) | rem) ^ 0x5412
    for (let i = 0; i <= 5; i++) set(8, i, bit(f, i))
    set(8, 7, bit(f, 6)), set(8, 8, bit(f, 7)), set(7, 8, bit(f, 8))
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(f, i))
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(f, i))
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(f, i))
    set(8, size - 8, true)
  }
  format(0)
  if (v >= 7) {
    let rem = v
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25)
    const vb = (v << 12) | rem
    for (let i = 0; i < 18; i++) set(size - 11 + (i % 3), Math.floor(i / 3), bit(vb, i)), set(Math.floor(i / 3), size - 11 + (i % 3), bit(vb, i))
  }

  // The codewords, in two-column zigzags from the bottom right, skipping the timing column.
  let n = 0
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vert = 0; vert < size; vert++)
      for (let j = 0; j < 2; j++) {
        const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - vert : vert
        if (!fixed[y][x] && n < words.length * 8) dark[y][x] = bit(words[n >>> 3], 7 - (n++ & 7))
      }
  }

  const flips = [
    (x: number, y: number) => (x + y) % 2 === 0,
    (_x: number, y: number) => y % 2 === 0,
    (x: number, _y: number) => x % 3 === 0,
    (x: number, y: number) => (x + y) % 3 === 0,
    (x: number, y: number) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x: number, y: number) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x: number, y: number) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
    (x: number, y: number) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
  ]
  const apply = (m: number) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y][x] && flips[m](x, y)) dark[y][x] = !dark[y][x]
  }
  let best = 0, low = Infinity
  for (let m = 0; m < 8; m++) {
    apply(m), format(m)
    const p = penalty(dark)
    if (p < low) (low = p), (best = m)
    apply(m) // XOR again: back to unmasked
  }
  apply(best), format(best)
  return dark
}

// N1 runs of five or more, N2 2 x 2 blocks, N3 finder-like 1:1:3:1:1 with four light beside, N4 balance.
function penalty(dark: boolean[][]) {
  const size = dark.length
  let score = 0
  const lines = [...dark, ...dark.map((_, x) => dark.map((row) => row[x]))]
  const finder = [true, false, true, true, true, false, true]
  for (const line of lines) {
    let run = 1
    for (let i = 1; i <= size; i++) {
      if (i < size && line[i] === line[i - 1]) run++
      else (score += run >= 5 ? run - 2 : 0), (run = 1)
    }
    const light = (from: number) => [0, 1, 2, 3].every((k) => from + k < 0 || from + k >= size || !line[from + k])
    for (let i = 0; i + 7 <= size; i++) if (finder.every((f, k) => line[i + k] === f) && (light(i - 4) || light(i + 7))) score += 40
  }
  for (let y = 0; y + 1 < size; y++)
    for (let x = 0; x + 1 < size; x++) if (dark[y][x + 1] === dark[y][x] && dark[y + 1][x] === dark[y][x] && dark[y + 1][x + 1] === dark[y][x]) score += 3
  const on = dark.reduce((a, row) => a + row.filter(Boolean).length, 0), total = size * size
  return score + (Math.ceil(Math.abs(on * 20 - total * 10) / total) - 1) * 10
}
