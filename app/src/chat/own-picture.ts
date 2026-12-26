// The person's own picture, made small from the file they choose in Settings (components/overlays/Account.tsx): the middle
// square of it as a JPEG that fits beside their name in Barkpark (me-rules.ts PICTURE_MAX). It is drawn anew from an img at a
// blob address, never put in the page: an SVG's own scripts and links never run, a photo is turned as its camera says, an
// animated picture is its first frame, and nothing else of the file comes along: not its name, where or when it was taken.
// Neither the file nor its name is in any line here.
import {PICTURE_MAX, type Drawn} from './me-rules.ts'
import {load} from './svg-picture.ts'

const LARGEST_FILE = 50 * 1024 * 1024, MOST_POINTS = 120_000_000
export const NOT_A_PICTURE = 'That file can not be opened as a picture. Choose another one.'
export const TOO_LARGE = 'That picture is too large. Choose one under 50 MB and 120 megapixels.'

// 132 is Settings' 44 on the sharpest screens (3x). Smaller, or coarser, only when it does not fit.
const SIDES = [132, 96, 64], QUALITIES = [0.9, 0.75, 0.5]

/** The best JPEG that may be kept: `jpeg` answers one of that side and quality. Null when none fits. */
export function best(jpeg: (side: number, quality: number) => string): string | null {
  for (const side of SIDES) for (const quality of QUALITIES) {
    const made = jpeg(side, quality)
    if (made.length <= PICTURE_MAX) return made
  }
  return null
}

/** Where a picture of `w` by `h` lies so that its middle fills a square of `side`: left, top, width, height. */
export function middle(w: number, h: number, side: number): [number, number, number, number] {
  const scale = side / Math.min(w, h), width = w * scale, height = h * scale
  return [(side - width) / 2, (side - height) / 2, width, height]
}

/** The file as the small picture, or in words why it can not be one. Never throws. */
export async function ownPicture(f: Blob): Promise<Drawn> {
  if (f.size > LARGEST_FILE) return {why: TOO_LARGE}
  const url = URL.createObjectURL(f)
  try {
    const img = await load(url)
    if (!img || !img.naturalWidth || !img.naturalHeight) return {why: NOT_A_PICTURE}
    const {naturalWidth: w, naturalHeight: h} = img
    if (w * h > MOST_POINTS) return {why: TOO_LARGE}
    const canvas = document.createElement('canvas')
    const picture = best((side, quality) => {
      canvas.width = canvas.height = side // empties it too
      const ctx = canvas.getContext('2d')
      if (!ctx) return ''
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img, ...middle(w, h, side))
      // Nothing drawn (all of it see-through, or the browser gave up on it) would be kept as a white disc.
      if (!ctx.getImageData(0, 0, side, side).data.some((v, i) => i % 4 === 3 && v > 0)) return ''
      // A JPEG has nothing see-through: white goes under what is.
      ctx.globalCompositeOperation = 'destination-over'
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, side, side)
      return canvas.toDataURL('image/jpeg', quality)
    })
    return picture ? {picture} : {why: NOT_A_PICTURE}
  } catch {
    return {why: NOT_A_PICTURE}
  } finally {
    URL.revokeObjectURL(url)
  }
}
