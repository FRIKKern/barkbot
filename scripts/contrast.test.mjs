// Text and controls read in both themes (WCAG 1.4.3, 1.4.11): every pair below is recomputed from the
// style files as the browser draws it, the theme's tokens looked up and each see-through fill laid over
// what is under it, and fails under its floor. Words 4.5:1 (3:1 at 24 px, or 18.66 px bold); a control's
// edge, a state mark or a focus ring 3:1. No browser: the colours come from the CSS text alone.
//
//   node --test scripts/contrast.test.mjs            the check
//   CONTRAST_REPORT=1 node scripts/contrast.test.mjs  every pair's ratio, for a pull request's table
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {colours, knobOn} from '../app/src/components/overlays/data.ts'

const read = (name) => readFileSync(new URL(`../app/src/styles/${name}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

/** A selector list split at its top-level commas: `:root x :is(.a, .b)` stays one, read as `:root x .a`
    and `:root x .b`. */
function split(head) {
  const out = []
  let depth = 0, from = 0
  for (let i = 0; i <= head.length; i++) {
    const c = head[i]
    if (c === '(') depth++
    else if (c === ')') depth--
    else if ((c === ',' && !depth) || i === head.length) {
      const one = head.slice(from, i).trim()
      const is = /^(.*?):is\((.*)\)(.*)$/.exec(one)
      if (is) for (const part of split(is[2])) out.push(`${is[1]}${part.trim()}${is[3]}`)
      else out.push(one)
      from = i + 1
    }
  }
  return out
}

/** A sheet's top-level rules as {selectors, body}; @media, @keyframes and the like are left out (print,
    forced colours and motion draw their own). */
function rules(text) {
  const out = []
  let i = 0
  while (i < text.length) {
    const open = text.indexOf('{', i)
    if (open < 0) break
    const head = text.slice(i, open).trim()
    let depth = 1, j = open + 1
    while (j < text.length && depth) {
      if (text[j] === '{') depth++
      else if (text[j] === '}') depth--
      j++
    }
    if (!head.startsWith('@')) out.push({selectors: split(head).map((s) => s.trim().replace(/\s+/g, ' ')), body: text.slice(open + 1, j - 1)})
    i = j
  }
  return out
}

const decl = (body, prop) => {
  let found
  for (const m of body.matchAll(/(?:^|;)\s*([-\w]+)\s*:\s*([^;]+)/g)) if (m[1] === prop) found = m[2].trim()
  return found
}

const SHEETS = ['base.css', 'rail.css', 'convo.css', 'transcript.css', 'cards.css', 'composer.css', 'details.css', 'library.css', 'overlays.css', 'voice.css', 'views.css', 'viewer.css', 'settings.css', 'mobile.css', 'phone.css', 'light.css']
const all = SHEETS.flatMap((name) => rules(read(name)).map((r) => ({...r, name})))

/** The tokens a theme draws with: base.css's :root, and for Light the overrides of light.css. */
function tokens(theme) {
  const t = {}
  const take = (sel) => {
    for (const r of all) if (r.selectors.includes(sel)) for (const m of r.body.matchAll(/(--[-\w]+)\s*:\s*([^;]+)/g)) t[m[1]] = m[2].trim()
  }
  take(':root')
  if (theme === 'light') take(":root[data-theme='light']")
  return t
}

/** A selector's value for a property as the theme draws it: the last rule naming it in sheet order,
    and on Light the last :root[data-theme='light'] rule for it after that. */
function value(theme, selector, prop) {
  let found
  for (const r of all) {
    const light = r.selectors.includes(`:root[data-theme='light'] ${selector}`)
    if ((r.selectors.includes(selector) || (theme === 'light' && light)) && decl(r.body, prop)) found = decl(r.body, prop)
  }
  assert.ok(found, `${theme}: no ${prop} for ${selector}`)
  return found
}

const found = (theme, spec) => {
  const at = /^(\S.*?) ([-\w]+)$/.exec(spec)
  return all.some((r) => (r.selectors.includes(at[1]) || (theme === 'light' && r.selectors.includes(`:root[data-theme='light'] ${at[1]}`))) && decl(r.body, at[2]))
}

/** A colour as [r, g, b, a]: rgb()/rgba() in either syntax, #rgb, #rrggbb, or a var() of the theme. */
function colour(text, t) {
  text = text.trim()
  const v = /^var\((--[-\w]+)(?:\s*,\s*(.+))?\)$/.exec(text)
  if (v) return colour(t[v[1]] ?? v[2], t)
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[/,]\s*([\d.]+))?\s*\)$/.exec(text)
  if (m) return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]]
  const h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text)
  if (h) {
    const x = h[1].length === 3 ? [...h[1]].map((c) => c + c) : h[1].match(/../g)
    return [...x.map((c) => parseInt(c, 16)), 1]
  }
  throw new Error(`not a colour: ${text}`)
}

const over = ([r, g, b, a], [R, G, B]) => [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a), 1]
const lum = (c) => {
  const [r, g, b] = c.slice(0, 3).map((x) => {
    x /= 255
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** A layer: a token or a colour ('var(--bg-raised)'), or a selector's own property ('.tip background'). */
function layer(theme, spec) {
  // 'a | b': a selector's own colour where the theme writes one, else what it inherits.
  const [own, inherited] = spec.split(' | ')
  if (inherited) return found(theme, own) ? layer(theme, own) : layer(theme, inherited)
  const t = tokens(theme)
  const at = /^(\S.*?) (color|background|background-color|border-color|outline|border|stroke|--[-\w]+)$/.exec(spec)
  if (!at || spec.startsWith('var(') || spec.startsWith('rgb')) return colour(spec, t)
  let v = value(theme, at[1], at[2])
  if (at[2] === 'outline' || at[2] === 'border') v = /(var\([^)]*\)|rgba?\([^)]*\)|#[0-9a-f]+)/i.exec(v)[1]
  if (at[2] === 'background') v = /(var\([^)]*\)|rgba?\([^)]*\)|#[0-9a-f]+)/i.exec(v)[1]
  return colour(v, t)
}

/** A pair's ratio: the ground's layers laid bottom up, then the front one over them. */
function pairRatio(theme, {front, ground}) {
  let under = [0, 0, 0, 1]
  for (const g of ground) under = over(layer(theme, g), under)
  return ratio(over(layer(theme, front), under), under)
}

// Every pair as it is used. `min` is the floor (4.5 words, 3 large words or a control's edge, ring or mark).
// `fixed` names the change that lifted it; a pair without one already passed and is held where it is.
export const PAIRS = [
  // Muted words, 54% ink: Light's read 3.7-4.0 (WCAG 1.4.3).
  {where: 'details, library, settings on the page: .library-when, .row-note, .computer-state, .fleet-note, .set-note, .viewer-caption', front: 'var(--ink-54)', ground: ['var(--bg)'], min: 4.5, fixed: '--ink-54 (Light)'},
  {where: 'a hovered library row: .library-when', front: 'var(--ink-54)', ground: ['var(--bg)', 'var(--wash-04)'], min: 4.5, fixed: '--ink-54 (Light)'},
  {where: 'menus, tips, cards, dialogs: .menu-note, .menu-usage, .preview-when, .find-count, .decided-detail, .set-rule p, .voice-system', front: 'var(--ink-54)', ground: ['var(--bg-raised)'], min: 4.5, fixed: '--ink-54 (Light)'},
  {where: 'a highlighted template or Settings list row: .ca-template-does', front: 'var(--ink-54)', ground: ['var(--bg-raised)', 'var(--wash-04)'], min: 4.5, fixed: '--ink-54 (Light)'},
  // Faint words, 40% ink: a turn's running time, field placeholders, the Working shimmer's dim part.
  {where: 'a turn\'s running time (.work-time), the Working label\'s dim part (.work-label)', front: 'var(--ink-40)', ground: ['var(--bg)'], min: 4.5, fixed: '--ink-40'},
  {where: 'placeholder of Search apps (.ca-search input), a voice alike line (.voice-system[data-alike])', front: 'var(--ink-40)', ground: ['var(--bg-raised)'], min: 4.5, fixed: '--ink-40'},
  {where: 'a picked voice card\'s alike line', front: 'var(--ink-40)', ground: ['var(--bg-raised)', 'var(--wash-08)'], min: 4.5, fixed: '--ink-40'},
  {where: 'the drop zone\'s dashed edge (.drop-zone)', front: 'var(--ink-40)', ground: ['var(--bg)', 'var(--wash-04)'], min: 3, fixed: '--ink-40'},
  // Secondary words, 64-66% ink.
  {where: 'secondary words on the page: .ask-detail, blockquote, inline code', front: 'var(--ink-66)', ground: ['var(--bg)', 'var(--wash-04)'], min: 4.5},
  {where: 'a tip\'s keys (.tip-key), a card tag (.qcard-tag), an answer letter', front: 'var(--ink-66)', ground: ['var(--bg-raised)', 'var(--wash-04)'], min: 4.5},
  {where: 'a code comment (--tok-com) in a reply\'s code block', front: '.bubble-text pre --tok-com', ground: ['var(--bg)', '.bubble-assistant background-color', '.bubble-text pre background'], min: 4.5},
  // Words on a fill of their own.
  {where: 'a picked answer\'s letter (.ask-letter.picked)', front: '.ask-letter.picked color', ground: ['var(--bg-raised)', '.ask-letter.picked background-color'], min: 4.5, fixed: '.ask-letter.picked (Light)'},
  {where: 'Settings > Bot\'s Computer\'s call to act (.set-cta)', front: '.set-cta color', ground: ['var(--bg)', '.set-cta background'], min: 4.5, fixed: '.set-cta (Light)'},
  {where: 'a chosen app category (.ca-cat[aria-pressed=\'true\'])', front: ".ca-cat[aria-pressed='true'] color", ground: ['var(--bg-raised)', ".ca-cat[aria-pressed='true'] background"], min: 4.5, fixed: '.ca-cat (Light)'},
  {where: 'Reset Bot\'s Computer (.set-danger)', front: '.set-danger color | var(--ink)', ground: ['var(--bg-raised)', '.set-danger background'], min: 4.5, fixed: '.set-danger (Light)'},
  {where: 'a lost line (.chat-error)', front: '.chat-error color', ground: ['var(--bg)'], min: 4.5},
  {where: 'a line taken out of a file (.diff-del)', front: '.diff-del color', ground: ['var(--bg)', '.ask-leave background', '.diff-del background'], min: 4.5, fixed: '.diff-del (Light)'},
  {where: 'a line put into a file (.diff-add)', front: '.diff-add color', ground: ['var(--bg)', '.ask-leave background', '.diff-add background'], min: 4.5, fixed: '.diff-add (Light)'},
  {where: 'Waiting above or below the rail (.rail-edge-waiting)', front: '.rail-edge-waiting color', ground: ['var(--bg-rail)', '.rail-edge-waiting background'], min: 4.5},
  // Marks and edges a control is known by (WCAG 1.4.11).
  {where: 'Support\'s submenu chevron (.menu-trail)', front: '.menu-trail color', ground: ['var(--bg-raised)', 'var(--wash-04)'], min: 3, fixed: '.menu-trail (Light)'},
  {where: 'a picked voice card\'s edge (.voice-card[aria-checked=\'true\'])', front: ".voice-card[aria-checked='true'] border-color", ground: ['var(--bg-raised)'], min: 3, fixed: '.voice-card (Light)'},
  {where: 'a picked voice card\'s edge, on its own wash (.voice-card[aria-checked=\'true\'])', front: ".voice-card[aria-checked='true'] border-color", ground: ['var(--bg-raised)', 'var(--wash-08)'], min: 3, fixed: '.voice-card (Light)'},
  // An off switch's track, on its card and on the page. Dark's was the oracle's 4% wash at 1.1:1; 35% is a
  // deliberate deviation from the oracle (WCAG 1.4.11), Gate A's oracle-settings and -computer re-recorded for it.
  {where: 'a switch that is off (.set-switch[aria-checked=\'false\'])', front: ".set-switch[aria-checked='false'] background", ground: ['var(--bg-raised)'], min: 3, fixed: '.set-switch off track'},
  {where: 'a switch that is off, on the page (.set-switch[aria-checked=\'false\'])', front: ".set-switch[aria-checked='false'] background", ground: ['var(--bg)'], min: 3, fixed: '.set-switch off track'},
  {where: 'an off switch\'s knob on its track (.set-switch > span)', front: '.set-switch > span background', ground: ['var(--bg-raised)', ".set-switch[aria-checked='false'] background"], min: 3, fixed: '.set-switch off track (Light)'},
  // Settings > Computer: light ink on Light's card, 1.0:1.
  {where: 'the dot of a computer that is not online (.set-dot)', front: '.set-dot:not(.on) background | .set-dot background', ground: ['var(--bg-raised)'], min: 3, fixed: '.set-dot (Light)'},
  {where: 'the dot of a computer that is online (.set-dot.on)', front: '.set-dot.on background', ground: ['var(--bg-raised)'], min: 3},
  {where: 'Unread above or below the rail (.rail-edge)', front: '.rail-edge color', ground: ['var(--bg-rail)', '.rail-edge background'], min: 4.5, fixed: '.rail-edge words'},
  {where: 'the unread dot on a bot (--unread)', front: 'var(--unread)', ground: ['var(--bg-rail)'], min: 3, fixed: '--unread (Light)'},
  // Create new Bot: on the page's own ground (1.11.1), its field and looks on a card.
  {where: 'New Bot\'s labels (.new-bot-label)', front: '.new-bot-label color', ground: ['var(--bg)'], min: 4.5},
  {where: 'New Bot\'s placeholder (.new-bot-name)', front: '.new-bot-name::placeholder color', ground: ['var(--bg-raised)'], min: 4.5},
  // The browser's own grey read 3.6:1 and 3.7:1 in Dark.
  {where: 'Find\'s own word before you write (.find-field)', front: '.find-field::placeholder color', ground: ['.find-bar background'], min: 4.5, fixed: '.find-field::placeholder'},
  {where: 'Search settings before you write (.set-search input)', front: '.set-search input::placeholder color', ground: ['var(--bg)', '.set-search background'], min: 4.5, fixed: '.set-search input::placeholder'},
  {where: 'Create while it is off (.pill.primary:disabled)', front: '.pill.primary:disabled color', ground: ['var(--bg)', '.pill.primary:disabled background'], min: 4.5},
  {where: 'Create (.pill.primary:enabled)', front: '.pill.primary:enabled color', ground: ['.pill.primary:enabled background'], min: 4.5},
  {where: 'the Waiting mark (--badge)', front: 'var(--badge)', ground: ['var(--bg-rail)'], min: 3, fixed: '--badge (Light)'},
  // The eyes of a bot with no look, on its square; the person for an account with no photo, on the rail's disc and Settings'.
  {where: 'a plain bot\'s eyes (.eyed)', front: '.eyed::before background', ground: ['var(--face)'], min: 3},
  {where: 'a plain bot\'s eyes in the name pill and preview (.eyes)', front: '.eyes color', ground: ['var(--face)'], min: 3},
  // The bot colour Black, wherever it lies: the pages, the cards, the picked shape's ground; and what is drawn on it.
  {where: 'a Black bot on the page', front: 'var(--black)', ground: ['var(--bg)'], min: 3},
  {where: 'a Black bot on its picked tile', front: 'var(--black)', ground: ['var(--bg-rail)', 'var(--wash-08)'], min: 3},
  {where: 'Black in New Bot and the avatar editor: the dot, the grid', front: 'var(--black)', ground: ['var(--bg-raised)'], min: 3},
  // The oracle's own, 22% on the dark page, reads 2.0:1: a deliberate deviation (WCAG 1.4.11).
  {where: 'the ring of a picked shape or dot (--pick)', front: 'var(--pick)', ground: ['var(--bg-raised)'], min: 3},
  {where: 'a Black bot\'s eyes', front: 'var(--on-black)', ground: ['var(--black)'], min: 3},
  {where: 'the account\'s person on the rail (.person)', front: '.person --person', ground: ['.me background'], min: 3},
  {where: 'the account\'s person in Settings (.set-photo-art)', front: '.ca-art.set-photo-art --person', ground: ['var(--bg-raised)', 'var(--wash-04)', 'var(--wash-10)'], min: 3},
  // The one ring every control shows for the keyboard (base.css --focus).
  {where: 'focus ring (--focus) on the page', front: 'var(--focus)', ground: ['var(--bg)'], min: 3},
  {where: 'focus ring (--focus) on the rail and its open tile', front: 'var(--focus)', ground: ['var(--bg-rail)', 'var(--wash-08)'], min: 3},
  {where: 'focus ring (--focus) in a menu, card or dialog, a washed row', front: 'var(--focus)', ground: ['var(--bg-raised)', 'var(--wash-04)'], min: 3},
  {where: 'focus ring (--focus) on a picked voice card, drawn on the card itself', front: 'var(--focus)', ground: ['var(--bg-raised)', 'var(--wash-08)'], min: 3},
  {where: 'the picture viewer: the arrow by the bot\'s last words (.viewer-more), on the panel', front: 'var(--ink-54)', ground: ['var(--bg-raised)'], min: 3},
  {where: 'the picture viewer: Mark up, Download and Back to chat (.viewer-button), also pressed', front: 'var(--ink-64)', ground: ['var(--bg)', 'var(--wash-08)'], min: 3},
  // Your own messages: the bubble with its gradient at its strongest, and code in it.
  {where: 'focus ring on a link in your own message', front: '.bubble-user --focus', ground: ['var(--bg)', '.bubble-user background-color', 'rgb(255 255 255 / 0.01)'], min: 3, fixed: '.bubble-user --focus'},
  {where: 'focus ring on code in your own message', front: '.bubble-user --focus', ground: ['var(--bg)', '.bubble-user background-color', 'rgb(255 255 255 / 0.01)', '.bubble-text pre background'], min: 3, fixed: '.bubble-user --focus'},
  // What still rings in ink: no control takes it (base.css answers for those), a focused message and Go to bot do.
  {where: 'focus ring, 60% ink, on your own focused message (.turn-user), against the message', front: 'var(--ink-60)', ground: ['var(--bg)', '.bubble-user background-color'], min: 3},
  {where: 'focus ring, 60% ink, on your own focused message, against the page', front: 'var(--ink-60)', ground: ['var(--bg)'], min: 3},
  {where: 'focus ring (--focus) on the bot\'s focused message', front: 'var(--focus)', ground: ['var(--bg)', '.bubble-assistant background-color'], min: 3},
  {where: 'focus ring, 66% ink, in Go to bot (.switcher-row, .switcher-field)', front: 'var(--ink-66)', ground: ['var(--bg-raised)', 'var(--wash-08)'], min: 3},
]

for (const theme of ['dark', 'light']) {
  for (const p of PAIRS) {
    test(`${theme}: ${p.where} reads ${p.min}:1`, {todo: p.todo?.[theme]}, () => {
      const r = pairRatio(theme, p)
      assert.ok(r >= p.min, `${theme}: ${p.where} reads ${r.toFixed(2)}:1, under ${p.min}:1${p.fixed ? ` (${p.fixed})` : ''}`)
    })
  }
}

// A bot's colour under Settings' on switches and the Speed slider: one rule (data.ts knobOn) picks the knob for all twelve.
const KNOBS = [['switch knob', ".set-switch[aria-checked='true'] > span", '.set-switch > span background'], ['Speed thumb', '.slider-thumb', '.slider-thumb background']]
for (const theme of ['dark', 'light']) {
  for (const [name, fill] of colours) {
    test(`${theme}: a ${name} bot's switch knob and Speed thumb read 3:1`, () => {
      const knob = knobOn(fill)
      for (const [what, sel, own] of KNOBS) {
        assert.equal(value(theme, `.overlay[data-knob] ${sel}`, 'background-color'), 'var(--knob)')
        const front = knob ?? /(var\([^)]*\)|rgba?\([^)]*\))/.exec(value(theme, own.split(' background')[0], 'background'))[1]
        const r = pairRatio(theme, {front, ground: [fill]})
        assert.ok(r >= 3, `${theme}: ${name}'s ${what} reads ${r.toFixed(2)}:1`)
      }
    })
  }
}
// The Speed slider's fill on its track, dark: the plain blue and all twelve bot colours. (Light's pale ones do not: not held here.)
for (const [name, own] of [['bot with no colour', undefined], ...colours]) {
  test(`dark: the Speed slider's fill reads 3:1 on its track, ${name}`, () => {
    const fill = value('dark', '.slider-fill', 'background')
    assert.match(fill, /^var\(--accent, rgb\([\d ]+\)\)$/, "the open bot's colour, else the blue")
    const r = pairRatio('dark', {front: own ?? fill, ground: ['var(--bg-raised)', '.slider-wash background']})
    assert.ok(r >= 3, `${name} reads ${r.toFixed(2)}:1`)
  })
}
// Copy on a code block, light: its edge was the ink itself, near black. As soft as Cancel's, and its word still reads.
test("light: Copy on a code block has the soft edge of the other quiet buttons, and its word reads 4.5:1", () => {
  const edge = colour(value('light', '.bubble-text .code-copy', 'border-color'), tokens('light'))
  const cancel = all.find((r) => r.body.includes('inset') && r.selectors.some((s) => s.includes('.pill:not(.set-actions .pill)')))
  assert.deepEqual(edge, colour(/rgb\([^)]*\)/.exec(decl(cancel.body, 'box-shadow'))[0], tokens('light')))
  const r = pairRatio('light', {front: '.bubble-text .code-copy color', ground: ['var(--bg-raised)', '.bubble-text .code-copy background']})
  assert.ok(r >= 4.5, `Copy reads ${r.toFixed(2)}:1`)
})
test('light: the dark dot is not laid over the green of Online now', () => assert.equal(all.some((r) => r.selectors.includes(":root[data-theme='light'] .set-dot")), false))
test('a bot with no colour keeps the light knob', () => assert.equal(knobOn(undefined), undefined))

// Still a hierarchy: the faint and muted inks stay fainter than the words they sit beside.
for (const theme of ['dark', 'light']) {
  test(`${theme}: 40% ink stays under 54%, and 54% under full ink`, () => {
    const g = ['var(--bg)']
    const [r40, r54, rInk] = ['var(--ink-40)', 'var(--ink-54)', 'var(--ink)'].map((front) => pairRatio(theme, {front, ground: g}))
    assert.ok(r40 <= r54 && r54 < rInk, `${theme}: 40% ${r40.toFixed(2)}, 54% ${r54.toFixed(2)}, ink ${rInk.toFixed(2)}`)
  })
}

if (process.env.CONTRAST_REPORT) {
  for (const p of PAIRS) {
    const [d, l] = ['dark', 'light'].map((t) => pairRatio(t, p).toFixed(2))
    console.log(`${d}\t${l}\t${p.min}\t${p.fixed ?? ''}\t${p.where}`)
  }
}
