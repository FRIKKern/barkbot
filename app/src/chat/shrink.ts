// A picture over Barkpark's 3 MB is redrawn smaller in the browser so it can still be sent: its longest
// side stepped down from 2048 until it is written under the limit. A JPEG stays a JPEG; a PNG or WebP is
// written as WebP (JPEG where the browser cannot write WebP), at quality 0.85. A GIF is never redrawn (it
// would lose its motion), and a picture that cannot be drawn is not either: the box refuses those as today.
const REDRAWN = ['image/png', 'image/jpeg', 'image/webp']
const FIRST_SIDE = 2048
const LEAST_SIDE = 256
const QUALITY = 0.85

const write = async (bitmap: ImageBitmap, w: number, h: number, type: string): Promise<Blob | null> => {
  if (typeof OffscreenCanvas !== 'undefined') {
    const c = new OffscreenCanvas(w, h)
    const g = c.getContext('2d')
    if (!g) return null
    g.drawImage(bitmap, 0, 0, w, h)
    return c.convertToBlob({type, quality: QUALITY})
  }
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  if (!g) return null
  g.drawImage(bitmap, 0, 0, w, h)
  return new Promise((ok) => c.toBlob(ok, type, QUALITY))
}

/** The picture redrawn under `max` bytes, under its own name; null when it cannot be (a GIF, a picture
 *  that cannot be drawn, or one still over `max` at the least size). */
export async function shrinkPicture(f: File, max: number): Promise<File | null> {
  if (!REDRAWN.includes(f.type)) return null
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(f)
  } catch {
    return null
  }
  try {
    const longest = Math.max(bitmap.width, bitmap.height)
    let type = f.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp'
    for (let side = Math.min(FIRST_SIDE, longest); side >= LEAST_SIDE; side = Math.floor(side * 0.75)) {
      const k = side / longest
      const w = Math.max(1, Math.round(bitmap.width * k))
      const h = Math.max(1, Math.round(bitmap.height * k))
      let blob = await write(bitmap, w, h, type)
      // A browser that cannot write WebP writes a PNG instead: JPEG then.
      if (blob && blob.type !== type && type !== 'image/jpeg') {
        type = 'image/jpeg'
        blob = await write(bitmap, w, h, type)
      }
      if (!blob || blob.type !== type) return null
      if (blob.size <= max) return new File([blob], f.name, {type})
    }
    return null
  } catch {
    return null
  } finally {
    bitmap.close()
  }
}
