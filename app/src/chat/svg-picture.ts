// An SVG picked, dropped or pasted is sent as a PNG drawing of it: Barkpark takes PNG, JPEG, GIF and
// WebP only. It is drawn as an <img> from a blob URL onto a canvas at its own size (longest side 2048 at
// most) and never put into the page, so none of its own text or script runs. An SVG that cannot be
// drawn (broken, or with no size) answers null and is refused as a picture BarkBot cannot send.
export const SVG_TYPE = 'image/svg+xml'
const LONGEST = 2048

/** `logo.svg` waits as `logo.png`; a name without .svg gets .png added. */
export const pngName = (name: string) => `${name.replace(/\.svgz?$/i, '')}.png`

export async function svgPicture(f: File): Promise<File | null> {
  const url = URL.createObjectURL(f)
  try {
    const img = new Image()
    await new Promise<void>((ok, no) => {
      img.onload = () => ok()
      img.onerror = () => no(new Error('broken'))
      img.src = url
    })
    const w = img.naturalWidth, h = img.naturalHeight
    if (!w || !h) return null
    const scale = Math.min(1, LONGEST / Math.max(w, h))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(w * scale))
    canvas.height = Math.max(1, Math.round(h * scale))
    const g = canvas.getContext('2d')
    if (!g) return null
    g.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'))
    return blob ? new File([blob], pngName(f.name), {type: 'image/png'}) : null
  } catch {
    return null // broken, or a drawing the browser will not export
  } finally {
    URL.revokeObjectURL(url)
  }
}
