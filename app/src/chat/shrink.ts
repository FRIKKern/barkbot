// A PNG, JPEG or WebP picture over the limit is redrawn smaller in the browser until it fits: its
// longest side stepped down from 2048, JPEG and WebP at quality 0.85. It keeps its name. A GIF is
// never redrawn (it would lose its motion), nor a WebP or PNG marked as moving, nor anything that
// cannot be drawn: those answer null.
const SHRINKS = ['image/png', 'image/jpeg', 'image/webp']
const LONGEST = 2048
const SMALLEST = 64
const QUALITY = 0.85

const encode = async (bitmap: ImageBitmap, w: number, h: number, type: string): Promise<Blob | null> => {
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(w, h)
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(bitmap, 0, 0, w, h)
    return canvas.convertToBlob({type, quality: QUALITY})
  }
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(bitmap, 0, 0, w, h)
  return new Promise<Blob | null>((ok) => canvas.toBlob(ok, type, QUALITY))
}

const WINDOW = 65_536
const WINDOWS = 64

/** Is it marked as moving? A WebP is by a flag in its VP8X chunk, a PNG by an acTL chunk before its IDAT; the mark is enough, also with
 *  one picture in it. The chunks are walked by the lengths they give, as a still picture can hold the same letters in its data. A mark of
 *  the wrong length, or cut short, is none. At most 64 windows of 64 KiB are read: with the mark further in, it is redrawn as a still one. */
const moves = async (f: File): Promise<boolean> => {
  let from = 0, view = new DataView(await f.slice(0, WINDOW).arrayBuffer())
  const letters = (at: number) => String.fromCharCode(...new Uint8Array(view.buffer, at - from, 4))
  if (view.byteLength < 12) return false
  const webp = letters(0) === 'RIFF' && letters(8) === 'WEBP'
  if (!webp && (view.getUint32(0) !== 0x89504e47 || view.getUint32(4) !== 0x0d0a1a0a)) return false
  const end = webp ? Math.min(f.size, 8 + view.getUint32(4, true)) : f.size
  const mark = webp ? 18 : 20 // the whole chunk: VP8X holds 10 bytes, acTL 8
  const last = webp ? /^(VP8[ L]|ICCP|ALPH|ANIM|ANMF)$|[^ -~]/ : /^IDAT$|[^A-Za-z]/ // the mark stands before these, or this is no chunk
  for (let at = webp ? 12 : 8, reads = 1; at + mark <= end; ) {
    if (at + mark > from + WINDOW) {
      if (reads++ === WINDOWS) return false
      from = at
      view = new DataView(await f.slice(at, at + WINDOW).arrayBuffer())
    }
    const kind = letters(webp ? at : at + 4), length = view.getUint32(at - from + (webp ? 4 : 0), webp)
    if (webp && kind === 'VP8X') return length === 10 && (view.getUint8(at - from + 8) & 2) !== 0
    if (!webp && kind === 'acTL') return length === 8
    if (last.test(kind)) return false
    at += webp ? 8 + length + (length % 2) : 12 + length // an odd length is made even in a WebP; a PNG has a checksum
  }
  return false
}

/** The picture redrawn to `max` bytes or fewer, under its own name, or null when it cannot be. */
export async function shrink(f: File, max: number): Promise<File | null> {
  if (!SHRINKS.includes(f.type)) return null
  let bitmap: ImageBitmap
  try {
    if (await moves(f)) return null // drawn, only its first picture would be left
    bitmap = await createImageBitmap(f)
  } catch {
    return null
  }
  try {
    const longest = Math.max(bitmap.width, bitmap.height)
    for (let side = Math.min(LONGEST, longest); side >= SMALLEST; side = Math.floor(side * 0.75)) {
      const scale = side / longest
      const blob = await encode(bitmap, Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)), f.type)
      if (!blob) return null
      // A browser that cannot write the type (WebP in some) writes a PNG: the file says what it holds.
      if (blob.size && blob.size <= max) return new File([blob], f.name, {type: blob.type || f.type})
    }
    return null
  } catch {
    return null
  } finally {
    bitmap.close()
  }
}
