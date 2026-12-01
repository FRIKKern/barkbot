// A QR code of a short text (Get mobile's code of this BarkBot's address): byte mode, error level M,
// the smallest of versions 1-10 that holds it, the mask of least penalty (ISO/IEC 18004: N1-N4).
// Returns the modules as rows (true: dark), or null when the text needs more than version 10.

// Error level M, versions 1-10: codewords of error correction per block, and blocks.
const ECC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26]
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5]

const bit = (x: number, i: number) => ((x >>> i) & 1) !== 0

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
  const d = Array<number>(degree - 1).fill(0).concat(1)
  let root = 1
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < d.length; j++) d[j] = mul(d[j], root) ^ (j + 1 < d.length ? d[j + 1] : 0)
    root = mul(root, 2)
  }
  return d
}
function remainder(data: number[], div: number[]) {
  const r = div.map(() => 0)
  for (const b of data) {
    const f = b ^ (r.shift() as number)
    r.push(0)
    div.forEach((c, i) => (r[i] ^= mul(c, f)))
  }
  return r
}

// Modules that carry codewords at version v (all but finders, timing, alignment, format, version).
const rawModules = (v: number) => {
  let n = (16 * v + 128) * v + 64
  if (v >= 2) {
    const a = Math.floor(v / 7) + 2
    n -= (25 * a - 10) * a - 55
    if (v >= 7) n -= 36
  }
  return n
}
const dataCodewords = (v: number) => Math.floor(rawModules(v) / 8) - ECC[v - 1] * BLOCKS[v - 1]

function alignments(v: number) {
  if (v === 1) return []
  const a = Math.floor(v / 7) + 2
  const step = Math.floor((v * 8 + a * 3 + 5) / (a * 4 - 4)) * 2
  const out = [6]
  for (let p = v * 4 + 10; out.length < a; p -= step) out.splice(1, 0, p)
  return out
}

const masks: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
]

// The standard penalty: runs of five or more, 2 x 2 blocks, finder-like 1:1:3:1:1 runs, dark share.
function penalty(m: boolean[][]) {
  const n = m.length
  let p = 0
  const finder = [true, false, true, true, true, false, true]
  const lines = [...m, ...m.map((_, x) => m.map((row) => row[x]))]
  for (const line of lines) {
    let run = 1
    for (let i = 1; i <= n; i++) {
      if (i < n && line[i] === line[i - 1]) run++
      else {
        if (run >= 5) p += run - 2
        run = 1
      }
    }
    for (let i = 0; i + 7 <= n; i++) {
      if (!finder.every((d, k) => line[i + k] === d)) continue
      const light = (from: number) => [0, 1, 2, 3].every((k) => from + k >= 0 && from + k < n && !line[from + k])
      if (light(i - 4)) p += 40
      if (light(i + 7)) p += 40
    }
  }
  for (let y = 0; y + 1 < n; y++)
    for (let x = 0; x + 1 < n; x++) {
      const c = m[y][x]
      if (m[y][x + 1] === c && m[y + 1][x] === c && m[y + 1][x + 1] === c) p += 3
    }
  const dark = m.reduce((s, row) => s + row.filter(Boolean).length, 0)
  const total = n * n
  p += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10
  return p
}

export function qr(text: string): boolean[][] | null {
  const bytes = [...new TextEncoder().encode(text)]
  let v = 1
  for (; v <= 10; v++) if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= dataCodewords(v) * 8) break
  if (v > 10) return null

  // The bit stream: mode 0100, the count, the bytes, a terminator, pad bytes 0xEC 0x11.
  const bits: boolean[] = []
  const put = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push(bit(val, i))
  }
  const cap = dataCodewords(v) * 8
  put(4, 4)
  put(bytes.length, v < 10 ? 8 : 16)
  for (const b of bytes) put(b, 8)
  put(0, Math.min(4, cap - bits.length))
  put(0, (8 - (bits.length % 8)) % 8)
  for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) put(pad, 8)
  const data: number[] = []
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | (b ? 1 : 0), 0))

  // Split into blocks, add each block's error correction, interleave.
  const nBlocks = BLOCKS[v - 1], eccLen = ECC[v - 1], raw = Math.floor(rawModules(v) / 8)
  const nShort = nBlocks - (raw % nBlocks), shortLen = Math.floor(raw / nBlocks)
  const div = divisor(eccLen)
  const blocks: number[][] = []
  for (let i = 0, k = 0; i < nBlocks; i++) {
    const d = data.slice(k, k + shortLen - eccLen + (i < nShort ? 0 : 1))
    k += d.length
    const ecc = remainder(d, div)
    if (i < nShort) d.push(0)
    blocks.push(d.concat(ecc))
  }
  const words: number[] = []
  for (let i = 0; i < blocks[0].length; i++)
    blocks.forEach((b, j) => {
      if (i !== shortLen - eccLen || j >= nShort) words.push(b[i])
    })

  // Function patterns.
  const n = v * 4 + 17
  const m = Array.from({length: n}, () => Array<boolean>(n).fill(false))
  const fixed = Array.from({length: n}, () => Array<boolean>(n).fill(false))
  const set = (x: number, y: number, dark: boolean) => {
    m[y][x] = dark
    fixed[y][x] = true
  }
  for (let i = 0; i < n; i++) {
    set(6, i, i % 2 === 0)
    set(i, 6, i % 2 === 0)
  }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]])
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy))
        if (x >= 0 && x < n && y >= 0 && y < n) set(x, y, d !== 2 && d !== 4)
      }
  const al = alignments(v)
  al.forEach((ay, i) =>
    al.forEach((ax, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) return
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
    }),
  )
  // Format bits: level M (00) and the mask, BCH(15,5), XOR 0x5412; two copies and the dark module.
  const format = (mask: number) => {
    const d = mask
    let r = d
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537)
    const f = ((d << 10) | r) ^ 0x5412
    for (let i = 0; i <= 5; i++) set(8, i, bit(f, i))
    set(8, 7, bit(f, 6))
    set(8, 8, bit(f, 7))
    set(7, 8, bit(f, 8))
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(f, i))
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(f, i))
    for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(f, i))
    set(8, n - 8, true)
  }
  format(0)
  if (v >= 7) {
    let r = v
    for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25)
    const f = (v << 12) | r
    for (let i = 0; i < 18; i++) {
      const a = n - 11 + (i % 3), b = Math.floor(i / 3)
      set(a, b, bit(f, i))
      set(b, a, bit(f, i))
    }
  }

  // Codewords, in the zigzag from the bottom right, two columns at a time, skipping the timing column.
  let i = 0
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vert = 0; vert < n; vert++)
      for (let j = 0; j < 2; j++) {
        const x = right - j, up = ((right + 1) & 2) === 0, y = up ? n - 1 - vert : vert
        if (!fixed[y][x] && i < words.length * 8) {
          m[y][x] = bit(words[i >>> 3], 7 - (i & 7))
          i++
        }
      }
  }

  // The mask of least penalty.
  const flip = (k: number) => {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixed[y][x] && masks[k](x, y)) m[y][x] = !m[y][x]
  }
  let best = 0, least = Infinity
  for (let k = 0; k < 8; k++) {
    flip(k)
    format(k)
    const p = penalty(m)
    if (p < least) [best, least] = [k, p]
    flip(k)
  }
  flip(best)
  format(best)
  return m
}
