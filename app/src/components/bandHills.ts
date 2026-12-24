// The drawings at the top of the bot's own page (BotPageBand.tsx), our own: six places, at night, or in the morning in the light theme,
// with the moon or the sun over each. In numbers here, so that a test can reckon what lies behind the bot
// (scripts/bot-page-band.test.mjs). x goes from where the drawing hangs (`hang`), y from the page's top. The tones are in
// bot-page.css and light.css: percentages of the bot's colour on the page's ground.
export const HEIGHT = 124
/** To each side of where it hangs: never scaled, so a wide window sees more of the land, one of 8,192 all but the last of it. */
export const REACH = 4608

type Point = [x: number, y: number]
export type Moon = {x: number; y: number; r: number; glow: number}
/** `at`: how far in on the page it hangs, in percent. */
export type Picture = {name: string; at: number; moon: Moon; ridges: Point[][]}

/** Where a drawing hangs: at its own part of the page, but the moon keeps clear of Share at the right on a phone, and is never more
 *  than 500 from the middle, or the land would end inside a very wide window. */
export const hang = ({at, moon}: Picture) => `clamp(50% - 500px, ${at}%, min(50% + 500px, 100% - ${142 + moon.r}px))`

// Farther out than a window of some 2,000 sees, each hill goes on at its own height with a sway of its own: how far up or down, -1 to 1.
const OUT = [1350, 2050, 2850, 3700, REACH]
const SWAY = [[-0.7, 0.8, -1, 0.6, -0.2], [0.6, -0.9, 0.7, -0.6, 0.3], [-0.8, 0.5, -0.6, 0.9, 0], [0.7, -0.6, 0.8, -0.8, 0.2]]
const picture = (name: string, at: number, [x, y, r, glow]: number[], lies: Point[], middle: Point[][]): Picture => {
  const out = (i: number, side: number) => OUT.map((far, k): Point => [side * far, Math.round(lies[i][0] + side * SWAY[i][k] * lies[i][1])])
  return {name, at, moon: {x, y, r, glow}, ridges: middle.map((points, i) => [...out(i, -1).reverse(), ...points, ...out(i, 1)])}
}
/** Each hill's top, the farthest first. Before them: where it hangs, the moon (x, y, its half width, its glow's), and the height each
 *  hill goes on at with its sway. The first is the Main Bot's. */
export const PICTURES: Picture[] = [
  picture('valley', 50, [30, 70, 16, 260], [[58, 7], [79, 4], [90, 4], [110, 3]], [
    [[-960, 63], [-800, 52], [-640, 66], [-500, 58], [-385, 43], [-290, 56], [-180, 61], [-60, 71], [30, 74], [130, 66], [225, 49], [290, 33], [350, 39], [450, 57], [560, 52], [700, 66], [830, 58], [960, 63]],
    [[-960, 82], [-780, 76], [-600, 80], [-430, 70], [-280, 77], [-120, 85], [60, 89], [200, 80], [330, 83], [480, 73], [640, 81], [800, 77], [960, 82]],
    [[-960, 88], [-700, 86], [-500, 83], [-330, 78], [-180, 79], [-50, 86], [70, 96], [200, 102], [360, 96], [560, 90], [760, 96], [960, 92]],
    [[-960, 111], [-600, 104], [-300, 107], [0, 114], [300, 108], [600, 114], [960, 110]],
  ]),
  picture('water', 72, [0, 72, 34, 320], [[72, 1], [78, 1], [84, 1], [104, 2]], [
    [[-900, 72], [-300, 72], [0, 72], [400, 72], [900, 72]],
    [[-900, 78], [-350, 77], [0, 79], [450, 78], [900, 78]],
    [[-900, 84], [-400, 85], [0, 86], [400, 89], [900, 87]],
    [[-900, 104], [-300, 103], [200, 107], [900, 104]],
  ]),
  picture('mountain', 44, [0, 36, 15, 230], [[70, 4], [82, 3], [86, 3], [109, 3]], [
    [[-900, 67], [-560, 72], [-300, 74], [-130, 68], [-30, 52], [60, 33], [125, 23], [185, 27], [270, 45], [380, 63], [520, 72], [700, 68], [900, 72]],
    [[-900, 84], [-500, 80], [-200, 84], [60, 79], [260, 82], [520, 88], [900, 82]],
    [[-900, 86], [-450, 82], [-160, 83], [10, 85], [140, 94], [400, 100], [900, 94]],
    [[-900, 110], [-300, 106], [200, 113], [900, 109]],
  ]),
  picture('moonrise', 66, [0, 38, 19, 240], [[44, 6], [60, 5], [76, 4], [103, 4]], [
    [[-900, 46], [-640, 54], [-400, 50], [-190, 36], [-60, 34], [60, 43], [200, 56], [420, 51], [640, 42], [900, 50]],
    [[-900, 60], [-560, 52], [-300, 58], [-40, 70], [180, 66], [380, 56], [640, 64], [900, 60]],
    [[-900, 74], [-600, 80], [-310, 69], [0, 82], [300, 92], [900, 80]],
    [[-900, 104], [-300, 97], [200, 109], [900, 101]],
  ]),
  picture('range', 36, [0, 25, 11, 210], [[54, 9], [74, 4], [85, 3], [109, 3]], [
    [[-900, 58], [-700, 44], [-590, 57], [-430, 38], [-300, 59], [-180, 50], [-90, 61], [40, 65], [125, 59], [205, 42], [245, 48], [325, 23], [395, 45], [440, 41], [545, 63], [690, 57], [800, 46], [900, 58]],
    [[-900, 76], [-400, 71], [0, 79], [300, 72], [600, 80], [900, 74]],
    [[-900, 85], [-450, 82], [-100, 84], [130, 84], [270, 92], [520, 88], [900, 93]],
    [[-900, 109], [-300, 106], [200, 113], [900, 108]],
  ]),
  picture('headland', 46, [0, 69, 17, 260], [[76, 2], [83, 2], [86, 2], [109, 3]], [
    [[-900, 75], [-500, 77], [-150, 78], [60, 77], [130, 73], [180, 58], [225, 38], [290, 26], [400, 24], [560, 33], [740, 45], [900, 60]],
    [[-900, 83], [-300, 82], [0, 85], [180, 84], [320, 71], [480, 61], [700, 66], [900, 75]],
    [[-900, 86], [-400, 83], [-100, 85], [200, 97], [500, 90], [900, 84]],
    [[-900, 110], [-300, 106], [200, 113], [900, 108]],
  ]),
]

/** The bot's own picture, by its id alone: the same on every computer and at every visit. The first is the Main Bot's and no other bot's; that
 *  is the Main Bot of the computer the page comes from (chat/api.ts), so seen from another computer it has one of the others'.
 *  Add no picture and move none: that would change what the bots people have already show. */
export function pictureOf(id: string, main = false): Picture {
  if (main) return PICTURES[0]
  let sum = 0x811c9dc5   // FNV-1a
  for (const c of id.toLowerCase()) sum = Math.imul(sum ^ c.codePointAt(0)!, 0x01000193)
  return PICTURES[1 + ((sum ^ (sum >>> 16)) >>> 0) % (PICTURES.length - 1)]
}

/** Between two points: the curve's other two, a third of the way in from each, so the line has no corners. */
export const bends = (ridge: Point[]) =>
  ridge.slice(1).map((to, i) => {
    const from = ridge[i], before = ridge[Math.max(0, i - 1)], after = ridge[Math.min(ridge.length - 1, i + 2)], third = (to[0] - from[0]) / 3
    const out = (to[1] - before[1]) / (to[0] - before[0]), into = (after[1] - from[1]) / (after[0] - from[0])
    return [from, [from[0] + third, from[1] + out * third], [to[0] - third, to[1] - into * third], to] as [Point, Point, Point, Point]
  })
const n = (v: number) => Number(v.toFixed(1))
/** A hill's top as an svg path. */
export const line = (ridge: Point[]) => `M${ridge[0].join(' ')}` + bends(ridge).map(([, a, b, to]) => `C${[...a, ...b, ...to].map(n).join(' ')}`).join('')
/** Where a hill's light and dark start: the height of its highest point. */
export const top = (ridge: Point[]) => Math.min(...ridge.map(([, y]) => y))
/** The moon's light on a hill's slope: an ellipse, flat, a little lower on each nearer hill. */
export const slope = (moon: Moon, hill: number) => ({y: Math.max(moon.y, 64) + 10 + hill * 9, r: 300, flat: 0.16})
