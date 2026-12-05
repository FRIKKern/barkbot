// A PNG, JPEG or WebP picture over the limit is redrawn smaller in the browser until it fits: its
// longest side stepped down from 2048, JPEG and WebP at quality 0.85. It keeps its name. A GIF is
// never redrawn (it would lose its motion), nor anything that cannot be drawn: those answer null.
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

/** The picture redrawn to `max` bytes or fewer, under its own name, or null when it cannot be. */
export async function shrink(f: File, max: number): Promise<File | null> {
  if (!SHRINKS.includes(f.type)) return null
  let bitmap: ImageBitmap
  try {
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
