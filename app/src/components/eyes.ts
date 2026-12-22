// The eyes our bots have, our own: square and well apart, as the Labrador's (mark.ts) and as big as its in the rail
// (4 px) and the panel (6 px), 3 px at least so they read at 16. Tall and close they were a wall socket's slots once
// the plain square stands upright. Closed they are a wide lid. In whole pixels; `step`: from one eye to the other.
export type Eyes = {w: number; h: number; step: number}
export const eyesOf = (size: number, asleep = false): Eyes => {
  const e = Math.max(3, 2 * Math.floor(size / 16))
  const lid = 2 * Math.round(e / 3)
  return {w: asleep ? e + lid : e, h: asleep ? lid : e, step: size < 20 ? 2 * e : 3 * e}
}

// Both eyes as one path, from the first one's top left; `unit`: how much of the drawing one pixel is; from `ox`, `oy`.
const pair = (left: number, top: number, {w, h, step}: Eyes, unit = 1, ox = 0, oy = 0) => {
  const n = (v: number, o = 0) => Number((o + v * unit).toFixed(3))
  return [left, left + step].map((x) => `M${n(x, ox)} ${n(top, oy)}h${n(w)}v${n(h)}h${n(-w)}z`).join('')
}
/** Around x, y, for a face drawn as an svg one unit to the pixel. */
export const eyesPath = (x: number, y: number, eyes: Eyes) => pair(x - (eyes.step + eyes.w) / 2, y - eyes.h / 2, eyes)

// How much of its picture a shape fills: the middle of what is drawn, and the zoom that makes its longer side the real
// one's, measured on 1.11.1's avatar editor at 36 px (31 to 36; ours filled 24 to 32). Our own drawings, theirs in size only.
const FILLS: Record<string, [x: number, y: number, zoom: number]> = {
  blob: [18, 18, 1.1],
  cloud: [18, 18.4, 1.1],
  square: [18, 18, 1.33],
  sparkle: [18, 18, 1.2],
  clover: [18, 17, 1.29],
  heart: [18, 19, 1.18],
  flower: [18, 20, 1.03],
  teardrop: [18, 19, 1.03],
  tablet: [18, 18, 1.3],
  wedge: [18, 18, 1.41],
  house: [18, 18, 1.26],
  star: [18, 16.6, 1.25],
  hex: [18, 18, 1.17],
}
/** A shape's part of the drawing: left, top and side, the svg's viewBox. A name that is no shape has the whole. */
export const shapeView = (name: string): [number, number, number] => {
  const [x, y, zoom] = Object.hasOwn(FILLS, name) ? FILLS[name] : [18, 18, 1]
  const side = 36 / zoom
  return [x - side / 2, y - side / 2, side].map((v) => Number(v.toFixed(3))) as [number, number, number]
}

// Where each of the New Bot dialog's shapes has its face, in the shape's own 36 box (overlays/data.ts shapes): the
// middle between the eyes, how far down, and how far apart. `true`: a narrow shape, with smaller eyes.
const FACES: Record<string, [x: number, y: number, apart: number, narrow?: true]> = {
  blob: [18, 16, 11],
  cloud: [18, 20.5, 11],
  square: [18, 15.5, 12],
  sparkle: [18, 18, 7, true],
  clover: [18, 16.5, 10],
  heart: [18, 15.5, 11],
  flower: [18, 16.5, 9],
  teardrop: [18, 21.5, 9],
  tablet: [18, 15.5, 13],
  wedge: [20.5, 15, 7, true],
  house: [18, 20, 11],
  star: [18, 17, 8, true],
  hex: [18, 16, 11],
}
/** A shape's eyes at that size, in its 36 box, on whole pixels; undefined for a name that is no shape. */
export const shapeEyes = (shape: string, size: number, asleep = false): string | undefined => {
  if (!Object.hasOwn(FACES, shape)) return undefined
  const [x, y, apart, narrow] = FACES[shape], [ox, oy, side] = shapeView(shape), unit = side / size, full = eyesOf(size).w
  const e = narrow ? Math.max(2, Math.round(full * 0.65)) : full
  const step = Math.max(e + (narrow ? 1 : 2), Math.round(apart / unit))
  // Closed they stay two: a pixel at least between the lids.
  const w = asleep ? Math.min(eyesOf(size, true).w, step - 1) : e, h = asleep ? Math.ceil(e / 2) : e
  return pair(Math.round((x - ox) / unit - (step + w) / 2), Math.round((y - oy) / unit - h / 2), {w, h, step}, unit, ox, oy)
}
