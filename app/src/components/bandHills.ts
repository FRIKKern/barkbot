// The drawings at the top of the bot's own page (BotPageBand.tsx), our own: hills at night, or in the morning in the light theme,
// with the moon or the sun on the farthest. In numbers here, so that a test can reckon what lies behind the bot
// (scripts/bot-page-band.test.mjs). x goes from the middle of the bot's picture, so the moon stands as near it at every width of
// the page; y from the page's top. The tones are in bot-page.css and light.css: percentages of the bot's colour on the page's ground.
export const HEIGHT = 124
/** To each side of the bot: never scaled, so a wide window sees more of the hills; one of 8,192 sees 4,481 to the right. */
export const REACH = 4608

type Point = [x: number, y: number]
export type Moon = {x: number; y: number; r: number; glow: number}
export type Picture = {name: string; moon: Moon; ridges: Point[][]}

// Each hill's top, the farthest first. What is drawn below is what a window up to some 1,400 wide sees; farther out they all go on alike.
const LEFT: Point[][] = [
  [[-4608, 58], [-3900, 64], [-3200, 52], [-2500, 63], [-1850, 55], [-1250, 64], [-750, 54]],
  [[-4608, 80], [-3700, 76], [-2800, 82], [-1950, 75], [-1200, 81], [-700, 77]],
  [[-4608, 90], [-3650, 86], [-2700, 92], [-1800, 86], [-1100, 91], [-650, 87]],
  [[-4608, 112], [-3650, 108], [-2700, 112], [-1750, 107], [-800, 111]],
]
const RIGHT: Point[][] = [
  [[1750, 54], [2300, 64], [2900, 53], [3500, 63], [4050, 55], [4608, 62]],
  [[1800, 82], [2450, 75], [3150, 82], [3900, 76], [4608, 81]],
  [[1700, 90], [2350, 96], [3100, 88], [3850, 95], [4608, 90]],
  [[1900, 108], [2700, 113], [3650, 107], [4608, 111]],
]
const picture = (name: string, x: number, y: number, r: number, glow: number, middle: Point[][]): Picture => ({name, moon: {x, y, r, glow}, ridges: middle.map((points, i) => [...LEFT[i], ...points, ...RIGHT[i]])})
/** Low and even where the bot stands, the band is quiet round it there. The first is the Main Bot's. */
export const PICTURES: Picture[] = [
  picture('valley', 104, 65, 16, 250, [
    [[-350, 60], [-180, 52], [-60, 61], [40, 71], [104, 74], [180, 69], [290, 54], [390, 49], [520, 58], [670, 53], [840, 62], [1040, 55], [1300, 63]],
    [[-300, 80], [-120, 75], [20, 80], [120, 88], [250, 86], [420, 78], [620, 83], [820, 77], [1050, 82], [1350, 77]],
    [[-280, 83], [-90, 79], [20, 81], [120, 91], [250, 101], [430, 97], [640, 90], [850, 96], [1080, 91], [1350, 95]],
    [[-300, 105], [0, 109], [220, 116], [480, 108], [760, 114], [1050, 108], [1400, 113]],
  ]),
  picture('plain', 98, 71, 28, 300, [
    [[-350, 70], [-150, 73], [100, 74], [350, 72], [620, 74], [900, 71], [1300, 68]],
    [[-300, 80], [-80, 83], [160, 87], [420, 83], [700, 87], [980, 83], [1350, 86]],
    [[-280, 86], [-60, 84], [120, 89], [330, 97], [600, 93], [900, 98], [1300, 93]],
    [[-300, 108], [0, 106], [260, 112], [560, 109], [900, 113], [1400, 109]],
  ]),
  picture('mountain', 110, 49, 15, 230, [
    [[-350, 62], [-180, 70], [-40, 72], [60, 64], [140, 48], [215, 34], [275, 30], [345, 39], [440, 57], [560, 67], [700, 64], [860, 69], [1050, 61], [1300, 65]],
    [[-300, 76], [-100, 81], [60, 84], [200, 79], [330, 74], [480, 82], [660, 87], [860, 81], [1080, 85], [1350, 80]],
    [[-280, 87], [-80, 83], [40, 84], [180, 92], [340, 95], [520, 101], [760, 95], [1000, 99], [1300, 93]],
    [[-300, 109], [-20, 107], [220, 113], [500, 115], [780, 109], [1080, 113], [1400, 109]],
  ]),
  picture('saddle', 115, 57, 15, 220, [
    [[-350, 54], [-210, 64], [-100, 62], [-10, 50], [45, 45], [95, 57], [130, 68], [175, 60], [235, 43], [290, 40], [360, 52], [470, 66], [640, 60], [850, 67], [1050, 58], [1300, 64]],
    [[-300, 82], [-110, 78], [40, 76], [160, 84], [290, 80], [430, 86], [640, 79], [860, 84], [1080, 79], [1350, 82]],
    [[-280, 85], [-90, 82], [30, 83], [150, 93], [300, 97], [470, 92], [680, 99], [900, 94], [1100, 98], [1300, 92]],
    [[-300, 106], [0, 110], [230, 113], [480, 107], [760, 113], [1060, 109], [1400, 112]],
  ]),
  picture('dunes', 84, 53, 14, 210, [
    [[-350, 64], [-230, 54], [-130, 66], [-30, 68], [84, 58], [180, 70], [290, 59], [400, 69], [520, 57], [650, 69], [780, 60], [920, 70], [1080, 58], [1300, 66]],
    [[-300, 75], [-180, 82], [-60, 76], [60, 84], [170, 77], [290, 86], [410, 78], [540, 86], [680, 78], [830, 86], [1000, 78], [1300, 84]],
    [[-280, 88], [-130, 84], [0, 82], [120, 92], [240, 88], [370, 97], [520, 90], [680, 98], [850, 91], [1050, 98], [1300, 92]],
    [[-300, 111], [-60, 106], [160, 113], [380, 107], [620, 114], [880, 108], [1140, 113], [1400, 109]],
  ]),
  picture('slope', 106, 55, 18, 250, [
    [[-350, 38], [-200, 36], [-60, 42], [60, 52], [180, 62], [320, 69], [500, 72], [720, 73], [950, 70], [1300, 64]],
    [[-300, 66], [-120, 71], [40, 77], [200, 82], [380, 83], [600, 80], [840, 84], [1080, 80], [1350, 83]],
    [[-280, 80], [-80, 82], [60, 86], [220, 94], [420, 99], [660, 97], [900, 93], [1100, 96], [1300, 92]],
    [[-300, 104], [0, 109], [260, 114], [540, 113], [820, 109], [1100, 113], [1400, 110]],
  ]),
]

/** The bot's own picture, by its id alone: the same on every computer and at every visit. The Main Bot has the first, which no other bot gets.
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
