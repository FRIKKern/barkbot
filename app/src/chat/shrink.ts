// A picture over the 3 MB Barkpark takes is redrawn smaller in the browser, so it can wait in the
// composer instead of being refused: the longest side steps down from 2048 at quality 0.85 until it
// fits. A JPEG stays a JPEG; a PNG or WebP becomes a WebP (it keeps transparency), or a JPEG where the
// browser cannot write WebP. A GIF is never shrunk (it would lose its motion); one that cannot be
// drawn gives null, and the caller refuses it as before.
const SIDES = [2048, 1600, 1280, 1024, 768, 512]
const QUALITY = 0.85

const encode = async (bitmap: ImageBitmap, side: number, type: string) => {
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height))
  const w = Math.max(1, Math.round(bitmap.width * scale))
  const h = Math.max(1, Math.round(bitmap.height * scale))
  if (typeof OffscreenCanvas !== 'undefined') {
    const c = new OffscreenCanvas(w, h)
    const g = c.getContext('2d')
    if (!g) return null
    if (type === 'image/jpeg') {
      g.fillStyle = '#fff' // a JPEG has no transparency: what was clear shows white, not black
      g.fillRect(0, 0, w, h)
    }
    g.drawImage(bitmap, 0, 0, w, h)
    return c.convertToBlob({type, quality: QUALITY})
  }
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  if (!g) return null
  if (type === 'image/jpeg') {
    g.fillStyle = '#fff'
    g.fillRect(0, 0, w, h)
  }
  g.drawImage(bitmap, 0, 0, w, h)
  return new Promise<Blob | null>((ok) => c.toBlob(ok, type, QUALITY))
}

/** The picture redrawn under `max` bytes, as a Blob of a type Barkpark takes, or null when it is a GIF,
 *  cannot be drawn, or does not fit even at the smallest step. */
export async function shrinkPicture(f: File, max: number): Promise<Blob | null> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type)) return null
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(f)
  } catch {
    return null
  }
  try {
    let type = f.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp'
    for (const side of SIDES) {
      const out = await encode(bitmap, side, type).catch(() => null)
      if (!out) return null
      // A browser that cannot write the type asked for writes a PNG instead: go on as JPEG.
      if (out.type !== type) {
        type = 'image/jpeg'
        const again = await encode(bitmap, side, type).catch(() => null)
        if (!again || again.type !== type) return null
        if (again.size <= max) return again
        continue
      }
      if (out.size <= max) return out
    }
    return null
  } finally {
    bitmap.close()
  }
}
