// The drawing at the top of the bot's own page (BotPageBand.tsx), our own: hills at night, or in the morning in the light
// theme, with the moon or the sun going down behind the farthest. In numbers here, so that a test can reckon what lies behind
// the bot (scripts/bot-page-band.test.mjs). x goes from the middle of the page, y from its top. The tones are in bot-page.css
// and light.css: percentages of the bot's colour on the page's ground.
export const HEIGHT = 124
/** To each side of the middle: it is never scaled, so a wide window sees more of the hills, 8192 across at most. */
export const REACH = 4096
export const MOON = {x: 30, y: 70, r: 16, glow: 260}

type Point = [x: number, y: number]
/** Each hill's top, the farthest first. Low and even at the left, where the bot stands: the band is quiet round it there. */
export const RIDGES: Point[][] = [
  [[-4096, 56], [-3500, 66], [-2900, 52], [-2350, 64], [-1920, 60], [-1500, 66], [-1200, 50], [-960, 63], [-800, 52], [-640, 66], [-500, 58], [-385, 43], [-290, 56], [-180, 61], [-60, 71], [30, 74], [130, 66], [225, 49], [290, 33], [350, 39], [450, 57], [560, 52], [700, 66], [830, 58], [960, 63], [1250, 50], [1550, 64], [1920, 58], [2400, 50], [2950, 65], [3500, 54], [4096, 62]],
  [[-4096, 78], [-3200, 84], [-2500, 74], [-1920, 80], [-1400, 74], [-960, 82], [-780, 76], [-600, 80], [-430, 70], [-280, 77], [-120, 85], [60, 89], [200, 80], [330, 83], [480, 73], [640, 81], [800, 77], [960, 82], [1400, 75], [1920, 80], [2500, 84], [3250, 75], [4096, 81]],
  [[-4096, 88], [-3300, 94], [-2600, 85], [-1920, 90], [-1300, 84], [-960, 88], [-700, 89], [-500, 83], [-330, 78], [-180, 79], [-50, 86], [70, 96], [200, 102], [360, 96], [560, 90], [760, 96], [960, 92], [1400, 97], [1920, 90], [2550, 96], [3300, 87], [4096, 92]],
  [[-4096, 108], [-3200, 113], [-2500, 105], [-1920, 110], [-1300, 106], [-960, 111], [-600, 104], [-300, 107], [0, 114], [300, 108], [600, 114], [960, 110], [1400, 113], [1920, 108], [2500, 113], [3300, 106], [4096, 110]],
]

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
export const slope = (hill: number) => ({y: MOON.y + 4 + hill * 9, r: 300, flat: 0.16})
