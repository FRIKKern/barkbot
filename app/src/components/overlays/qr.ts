// A QR code of a short text (ISO/IEC 18004): byte mode, error level M, versions 1-10, the mask
// with the lowest standard penalty. Returns the modules row by row (true: dark), or null when the
// text is longer than version 10 holds (213 bytes). Written here: no dependency for one picture.
const EC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26] // error words per block, level M
const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5]

const rawWords = (v: number) => {
  let n = (16 * v + 128) * v + 64
  if (v >= 2) {
    const a = Math.floor(v / 7) + 2
    n -= (25 * a - 10) * a - 55
    if (v >= 7) n -= 36
  }
  return Math.floor(n / 8)
}
const dataWords = (v: number) => rawWords(v) - EC[v] * BLOCKS[v]

// GF(256) over 0x11d: the Reed-Solomon divisor of a degree, and the remainder of data by it.
const mul = (x: number, y: number) => {
  let z = 0
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d)
    z ^= ((y >>> i) & 1) * x
  }
  return z
}
function rsRemainder(data: number[], degree: number) {
  const div = new Array<number>(degree).fill(0)
  div[degree - 1] = 1
  for (let i = 0, root = 1; i < degree; i++, root = mul(root, 2)) {
    for (let j = 0; j < degree; j++) div[j] = mul(div[j], root) ^ (div[j + 1] ?? 0)
  }
  const out = new Array<number>(degree).fill(0)
  for (const b of data) {
    const f = b ^ (out.shift() as number)
    out.push(0)
    div.forEach((c, i) => (out[i] ^= mul(c, f)))
  }
  return out
}

const bch = (data: number, bits: number, poly: number) => {
  let r = data
  for (let i = 0; i < bits; i++) r = (r << 1) ^ ((r >>> (bits - 1)) * poly)
  return (data << bits) | r
}
const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
]

export function qrCode(text: string): boolean[][] | null {
  const bytes = [...new TextEncoder().encode(text)]
  let v = 1
  while (v <= 10 && 4 + (v < 10 ? 8 : 16) + 8 * bytes.length > 8 * dataWords(v)) v++
  if (v > 10) return null
  const cap = dataWords(v)

  // The data: mode 0100, the length, the bytes, a terminator, then the 0xec 0x11 pad.
  const bits: number[] = []
  const put = (n: number, len: number) => { for (let i = len - 1; i >= 0; i--) bits.push((n >>> i) & 1) }
  put(4, 4)
  put(bytes.length, v < 10 ? 8 : 16)
  bytes.forEach((b) => put(b, 8))
  put(0, Math.min(4, cap * 8 - bits.length))
  put(0, (8 - (bits.length % 8)) % 8)
  for (let p = 0xec; bits.length < cap * 8; p ^= 0xec ^ 0x11) put(p, 8)
  const words: number[] = []
  for (let i = 0; i < bits.length; i += 8) words.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0))

  // Blocks (the short ones first), each with its error words, interleaved.
  const nb = BLOCKS[v], short = Math.floor(cap / nb), longFrom = nb - (cap % nb)
  const blocks: number[][] = [], ecs: number[][] = []
  for (let i = 0, k = 0; i < nb; i++) {
    const len = short + (i >= longFrom ? 1 : 0)
    blocks.push(words.slice(k, k + len))
    ecs.push(rsRemainder(blocks[i], EC[v]))
    k += len
  }
  const all: number[] = []
  for (let i = 0; i <= short; i++) blocks.forEach((b) => i < b.length && all.push(b[i]))
  for (let i = 0; i < EC[v]; i++) ecs.forEach((e) => all.push(e[i]))

  // Function patterns: finders, separators, timing, alignment, the dark module, reserved info.
  const size = 17 + 4 * v
  const m = Array.from({length: size}, () => new Array<boolean>(size).fill(false))
  const fixed = Array.from({length: size}, () => new Array<boolean>(size).fill(false))
  const set = (x: number, y: number, d: boolean) => { if (x >= 0 && y >= 0 && x < size && y < size) { m[y][x] = d; fixed[y][x] = true } }
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0) }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, d !== 2 && d !== 4) }
  }
  if (v > 1) {
    const n = Math.floor(v / 7) + 2, step = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2
    const at = [6]
    for (let p = size - 7; at.length < n; p -= step) at.splice(1, 0, p)
    for (const ax of at) for (const ay of at) {
      if ((ax === 6 && ay === 6) || (ax === 6 && ay === size - 7) || (ax === size - 7 && ay === 6)) continue
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
    }
  }
  const format = (mask: number) => {
    const f = bch(mask, 10, 0x537) ^ 0x5412 // level M is 00
    const bit = (i: number) => ((f >>> i) & 1) === 1
    for (let i = 0; i <= 5; i++) set(8, i, bit(i))
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8))
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i))
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i))
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i))
    set(8, size - 8, true)
  }
  format(0)
  if (v >= 7) {
    const vb = bch(v, 12, 0x1f25)
    for (let i = 0; i < 18; i++) { const d = ((vb >>> i) & 1) === 1, a = size - 11 + (i % 3), b = Math.floor(i / 3); set(a, b, d); set(b, a, d) }
  }

  // The codewords, zigzag up and down two columns at a time from the bottom right.
  let i = 0
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert
      if (!fixed[y][x] && i < all.length * 8) { m[y][x] = ((all[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++ }
    }
  }

  const apply = (k: number) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y][x] && MASKS[k](x, y)) m[y][x] = !m[y][x] }
  let best = 0, least = Infinity
  for (let k = 0; k < 8; k++) {
    apply(k); format(k)
    const p = penalty(m)
    if (p < least) { least = p; best = k }
    apply(k)
  }
  apply(best); format(best)
  return m
}

// The standard's four penalty rules: runs of five or more, 2x2 blocks, finder-like runs, balance.
function penalty(m: boolean[][]) {
  const n = m.length
  let p = 0, dark = 0
  const lines = [...m, ...m.map((_, x) => m.map((r) => r[x]))]
  for (const line of lines) {
    for (let i = 0, run = 1; i < n; i++, run++) if (i === n - 1 || line[i] !== line[i + 1]) { if (run >= 5) p += run - 2; run = 0 }
    const s = line.map((d) => (d ? '1' : '0')).join('')
    for (const f of ['10111010000', '00001011101']) for (let j = s.indexOf(f); j >= 0; j = s.indexOf(f, j + 1)) p += 40
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (m[y][x]) dark++
    if (x < n - 1 && y < n - 1 && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) p += 3
  }
  return p + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10
}
