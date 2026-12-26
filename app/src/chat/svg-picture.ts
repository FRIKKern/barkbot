// An SVG picture (picked, dropped or pasted) is drawn in the browser and waits as a PNG of it: an img
// from a blob URL, never put in the page (so its own text and scripts never run), drawn onto a canvas
// at its own size, longest side at most 2048. One that cannot be drawn (broken, or no size) answers null.
const LONGEST = 2048

/** The picture at a blob address, or null when the browser can not open it as one. Your own picture is loaded so too (own-picture.ts). */
export const load = (url: string) =>
  new Promise<HTMLImageElement | null>((ok) => {
    const img = new Image()
    img.onload = () => ok(img)
    img.onerror = () => ok(null)
    img.src = url
  })

/** The SVG drawn as name.png, or null when it cannot be drawn. */
export async function svgPicture(f: File): Promise<File | null> {
  if (f.type !== 'image/svg+xml') return null
  const url = URL.createObjectURL(f)
  try {
    const img = await load(url)
    if (!img || !img.naturalWidth || !img.naturalHeight) return null
    const scale = Math.min(1, LONGEST / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'))
    if (!blob?.size) return null
    const name = /\.svgz?$/i.test(f.name) ? f.name.replace(/\.svgz?$/i, '.png') : `${f.name || 'picture'}.png`
    return new File([blob], name, {type: 'image/png'})
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(url)
  }
}
