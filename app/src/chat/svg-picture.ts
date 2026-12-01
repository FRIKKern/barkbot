// An SVG picture (a logo, a diagram from a design tool) is drawn here as a PNG, since Barkpark takes
// PNG, JPEG, GIF and WebP only. It is drawn by an img from a blob URL (no script runs, nothing is
// fetched, and its own text never enters the page) onto a canvas at its own size, longest side at
// most 2048. One that cannot be drawn (broken, or no size) is null: the box refuses it as before.
export const SVG_TYPE = 'image/svg+xml'
const MAX_SIDE = 2048

/** logo.svg waits as logo.png. */
export const pngName = (name: string) => `${name.replace(/\.svg$/i, '') || 'picture'}.png`

export async function svgPicture(svg: File): Promise<File | null> {
  const url = URL.createObjectURL(svg)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const {naturalWidth: w0, naturalHeight: h0} = img
    if (!w0 || !h0) return null
    const k = Math.min(1, MAX_SIDE / Math.max(w0, h0))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(w0 * k))
    canvas.height = Math.max(1, Math.round(h0 * k))
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const png = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'))
    return png ? new File([png], pngName(svg.name), {type: 'image/png'}) : null
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(url)
  }
}
