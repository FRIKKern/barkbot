// A store-only zip (no compression): each entry's bytes as they are, under its name, with its
// CRC-32, and a central directory at the end that names every entry. Names are written as UTF-8
// (general purpose flag 11), so any name the Library shows survives. Library's Download all uses it
// (Details.tsx); pictures and most files are compressed already, and storing keeps this small and
// free of any dependency. No zip here reaches 4 GB (Download all stops at 256 MiB,
// library-download.ts), so no zip64 record is written.

const TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

export type ZipEntry = {name: string; bytes: Uint8Array}

// The DOS time and date every entry carries: now, in local time, as zip tools read it. Its year is 7
// bits from 1980, so it holds 1980 to 2107 only. A clock outside that (one reset to 1970, or set far
// ahead) is held at the nearest end, the whole stamp: before, 1970-06-15 read 1980-06-15, its month
// and day under 1980's year, and 2110 ran past the year's bits and wrapped to 1982.
const FIRST: [number, number] = [0, (1 << 5) | 1] // 1980-01-01 00:00:00
const LAST: [number, number] = [(23 << 11) | (59 << 5) | 29, (127 << 9) | (12 << 5) | 31] // 2107-12-31 23:59:58
function dosStamp(d: Date): [number, number] {
  const year = d.getFullYear()
  if (!(year >= 1980)) return FIRST // an unreadable time too
  if (year > 2107) return LAST
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)
  const date = ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
  return [time, date]
}

export function zip(entries: ZipEntry[], now = new Date()): Blob {
  const enc = new TextEncoder()
  const [time, date] = dosStamp(now)
  const parts: Uint8Array[] = []
  const central: Uint8Array[] = []
  let offset = 0
  for (const e of entries) {
    const name = enc.encode(e.name)
    const crc = crc32(e.bytes)
    // The fields a local header and a central record share, from "version needed" to the name's length.
    const common = (v: DataView, at: number) => {
      v.setUint16(at, 20, true) // version needed: 2.0
      v.setUint16(at + 2, 0x0800, true) // the name is UTF-8
      v.setUint16(at + 4, 0, true) // stored
      v.setUint16(at + 6, time, true)
      v.setUint16(at + 8, date, true)
      v.setUint32(at + 10, crc, true)
      v.setUint32(at + 14, e.bytes.length, true)
      v.setUint32(at + 18, e.bytes.length, true)
      v.setUint16(at + 22, name.length, true)
    }
    const local = new Uint8Array(30 + name.length)
    const lv = new DataView(local.buffer)
    lv.setUint32(0, 0x04034b50, true)
    common(lv, 4)
    local.set(name, 30)
    const head = new Uint8Array(46 + name.length)
    const hv = new DataView(head.buffer)
    hv.setUint32(0, 0x02014b50, true)
    hv.setUint16(4, 20, true) // version made by
    common(hv, 6)
    hv.setUint32(42, offset, true) // where its local header starts
    head.set(name, 46)
    parts.push(local, e.bytes)
    central.push(head)
    offset += local.length + e.bytes.length
  }
  const size = central.reduce((n, c) => n + c.length, 0)
  const end = new Uint8Array(22)
  const ev = new DataView(end.buffer)
  ev.setUint32(0, 0x06054b50, true)
  ev.setUint16(8, entries.length, true)
  ev.setUint16(10, entries.length, true)
  ev.setUint32(12, size, true)
  ev.setUint32(16, offset, true)
  return new Blob([...parts, ...central, end] as BlobPart[], {type: 'application/zip'})
}
