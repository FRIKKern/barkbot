// The README hero: BarkBot's own window, with the Linjetegning bots (scripts/marks/), playing one calm turn.
// Writes docs/images/brand/hero-light.svg and hero-dark.svg for the README's <picture>, and docs/images/hero.svg,
// which follows the viewer's light or dark setting (the address other pages link to). npm run hero; never by hand.
//
// What it shows: a person asks Ada, a Labrador bot, to put last month's receipts in one spreadsheet. Ada wakes,
// works on its own computer (the Activity panel shows its screen and what it did), answers with the file and goes
// back to sleep. The rail holds four more bots: one waiting for you, two asleep, one away.
//
// Where the looks come from, so nothing here is a palette of its own:
// - Surfaces, inks, radii and type sizes: app/src/styles/ (base.css, light.css, rail.css, transcript.css,
//   composer.css, cards.css, details.css).
// - The faces: Geist and Geist Mono, BarkUI's fonts (Barkpark js/packages/barkui/fonts), embedded as data URIs so
//   every viewer sets the same widths. Licence: scripts/hero/Geist-OFL.txt. Widths: scripts/hero/text-widths.json,
//   measured in Chrome by scripts/hero/measure-text.mjs.
// - Amber and green: BarkUI's warning and success tokens (neutral skin). The marks' inks: generate-marks.mjs.
// - Motion: MOTION below, from Barkpark's design tokens and Barkbot's own curves.
//
// The motion rule: every move has a cause and a direction; nothing fades in from nothing. Things that arrive come
// from where they were made (the question rises out of the composer, the file card slides out from under the
// reply); words are written in reading direction; marks change in whole stitches, a frame at a time. Only
// transform, opacity, clip-path and a check's stroke offset animate: no filter, no blur. Pure CSS, no script and no
// foreignObject, so it plays inside GitHub's <img>. With reduced motion every timeline stops at T.still, the
// finished turn, and every mark holds its still frame.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { path } from './lib/data.mjs';
import { esc } from './lib/svg.mjs';

import { MARKS, turned } from './marks/glyphs.mjs';
import { CANON as DOG } from './marks/dogs.mjs';

const { A, ART, KF, frame, trackHTML } = createRequire(import.meta.url)('./marks/marks.cjs');
const FONT = readFileSync(path('scripts', 'hero', 'Geist-var-latin.woff2')).toString('base64');
const MONO = readFileSync(path('scripts', 'hero', 'GeistMono-var-latin.woff2')).toString('base64');
// How much of BarkUI the window wears: 1 knit corners, mono labels and pixel glyphs on Barkbot's own surfaces;
// 2 also BarkUI's surfaces, edges and stepped shadow, chips, underlined tabs and a solid ink send; 3 also the dotted
// ground, the Barkpark dog in the rail and a dotted line down the steps. Round 6's sketches compare them.
export const LEVEL = +(process.env.HERO_LEVEL || 2);
const WIDTHS_FILE = path('scripts', 'hero', 'text-widths.json');

// ---------- the words ----------
export const COPY = {
  bot: 'Ada',
  time: 'Today 9:41', // one time format with the steps' 9:41, 9:42, 9:43
  ask: 'Can you put last month’s receipts into one spreadsheet and add them up?',
  askLines: ['Can you put last month’s receipts into one', 'spreadsheet and add them up?'],
  working: ['Looking through Mail', 'Reading 23 receipts', 'Making november.xlsx'],
  answer: ['Done: the 23 receipts from your November mail', 'are in november.xlsx. They add up to $2,384.50.', 'Two had no date, so I marked them yellow.'],
  file: ['november.xlsx', 'Spreadsheet · 23 receipts'],
  placeholder: 'Message Ada',
  steps: [['Found 23 receipts', '9:41'], ['Read dates and totals', '9:42'], ['Made november.xlsx', '9:43']],
  // The sum as the sheet adds it, row by row (the last is the answer's total).
  count: ['$0.00', '$318.40', '$702.15', '$1,046.90', '$1,377.25', '$1,729.60', '$2,061.35', '$2,384.50'],
};

// ---------- motion ----------
// Durations: Barkpark's design tokens (design/tokens.json motion: dur-1 0.15, dur-2 0.18, dur-3 0.28) and Barkbot's
// panel (300 ms). Curves: `out` settles (Barkbot's unread dot and details), `pop` is Barkbot's working-mark spring.
// `glide` (ours) carries every hand-over from one object to the next (the question's flight, the screen coming on,
// Mail giving way to the sheet, the working line becoming the reply, the file card) and writes words: brisk, then
// gentle, peaking near 1,300 px/s on the question's 0.75 s flight. `exit` speeds up as things leave; `calm` is the reset.
export const MOTION = {
  quick: 0.15, short: 0.18, base: 0.28, panel: 0.3,
  press: 0.09, release: 0.16, // the send button: down, then back
  flight: 0.9, settle: 0.16, // the question's flight from the composer (peak about 1,000 px/s), then its last 3 px
  hand: 0.32, // a hand-over: screen on, Mail to sheet, the reply opening
  frame: 0.12, // one stitched frame of a mark's wake or sleep
  out: 'cubic-bezier(.22,1,.36,1)', pop: 'cubic-bezier(.34,1.56,.64,1)', glide: 'cubic-bezier(.3,0,.2,1)',
  exit: 'cubic-bezier(.5,0,.75,0)', calm: 'cubic-bezier(.65,0,.35,1)',
  step: 'step-end', line: 'linear',
};
const M = MOTION;

// ---------- the inks: CSS variables, so one drawing serves light, dark and both ----------
// app/src/styles/base.css + light.css; marks as generate-marks.mjs; a bot bubble is drawn opaque (its 4 % ink on the
// window's ground, worked out) so the file card can slide out from under it.
const BOTS = { lab: [246, 148, 18], corgi: [249, 103, 14], pug: [24, 132, 252], frog: [20, 195, 112], snail: [144, 90, 251] };
const over = (ink, bg, a) => `rgb(${ink.map((v, i) => Math.round(bg[i] + (v - bg[i]) * a)).join(' ')})`;
const THEME = {
  dark: (() => {
    const ink = [245, 245, 245], bg = [18, 18, 18];
    return { '--i': ink.join(' '), '--bg': 'rgb(18 18 18)', '--rail': 'rgb(14 14 14)', '--raised': 'rgb(31 31 31)', '--file': 'rgb(37 37 37)', '--screen': 'rgb(10 10 10)',
      '--bub': over(ink, bg, 0.04), '--ub': over(ink, bg, 0.18), '--me': 'rgb(52 56 72)', '--meI': 'rgb(86 90 108)',
      '--mk': 'rgb(245 245 245 / 0.94)', '--muted': 'rgb(245 245 245 / 0.5)', '--off': 'rgb(245 245 245 / 0.34)', '--shine': 'rgb(18 18 18)',
      '--warm': 'hsl(38 94% 56%)', '--ok': 'hsl(142 52% 52%)', '--okI': 'hsl(142 45% 8%)', '--sh': '0.07', '--edge': '0.12', ...botInks(ink) };
  })(),
  light: (() => {
    const ink = [17, 17, 17], bg = [255, 255, 255];
    return { '--i': ink.join(' '), '--bg': 'rgb(255 255 255)', '--rail': 'rgb(246 246 246)', '--raised': 'rgb(240 240 240)', '--file': 'rgb(250 250 250)', '--screen': 'rgb(250 250 250)',
      '--bub': over(ink, bg, 0.04), '--ub': over(ink, bg, 0.1), '--me': 'rgb(52 56 72)', '--meI': 'rgb(86 90 108)',
      '--mk': 'rgb(17 17 17 / 0.9)', '--muted': 'rgb(17 17 17 / 0.5)', '--off': 'rgb(17 17 17 / 0.36)', '--shine': 'rgb(255 255 255)',
      '--warm': 'hsl(35 92% 44%)', '--ok': 'hsl(142 72% 26%)', '--okI': 'rgb(255 255 255)', '--sh': '0.016', '--edge': '0.1', ...botInks(ink) };
  })(),
};
function botInks(ink) { // a bot's line: its colour, 72 %, over the ink (generate-marks.mjs)
  return Object.fromEntries(Object.entries(BOTS).map(([k, c]) => [`--ln-${k}`, `rgb(${c.map((v, i) => Math.round(v * 0.72 + ink[i] * 0.28)).join(' ')})`]));
}
// BarkUI's surfaces and edges (level 2 and up): Owner Studio's BarkUI theme, p-neutral (pilot-kit panel/v2/barkui/
// themes.css): base, sunken, raised, muted and selected grounds, a border and an input edge, the solid ink primary,
// and the stepped shadow's grey. The bots' amber and green stay BarkUI's official warning and success.
const BARKUI = {
  light: { '--i': '22 22 22', '--bg': '#ffffff', '--rail': '#f8f8f8', '--raised': '#ffffff', '--file': '#ffffff', '--screen': '#f8f8f8', '--bub': '#f5f5f5', '--ub': '#ebebeb',
    '--bd': '#c1c1c1', '--in': '#828282', '--mf': '#4a4a4a', '--pr': '#121212', '--prp': '#343434', '--pf': '#ffffff', '--sel': '#ebebeb', '--shc': '#cacaca', '--dot': 'rgb(0 0 0 / 0.05)' },
  dark: { '--i': '235 235 235', '--bg': '#141414', '--rail': '#0e0e0e', '--raised': '#1f1f1f', '--file': '#1f1f1f', '--screen': '#0e0e0e', '--bub': '#242424', '--ub': '#2e2e2e',
    '--bd': '#555555', '--in': '#7c7c7c', '--mf': '#c1c1c1', '--pr': '#dedede', '--prp': '#bbbbbb', '--pf': '#141414', '--sel': '#2e2e2e', '--shc': '#383838', '--dot': 'rgb(255 255 255 / 0.05)' },
};
// Level 1 keeps Barkbot's own surfaces; its edges and labels read from the same names.
const OWN = {
  light: { '--bd': 'rgb(17 17 17 / 0.16)', '--in': 'rgb(17 17 17 / 0.3)', '--mf': 'rgb(17 17 17 / 0.54)', '--pr': 'rgb(17 17 17)', '--prp': 'rgb(17 17 17 / 0.8)', '--pf': '#ffffff', '--sel': 'rgb(17 17 17 / 0.08)', '--shc': 'transparent', '--dot': 'rgb(0 0 0 / 0.05)' },
  dark: { '--bd': 'rgb(245 245 245 / 0.14)', '--in': 'rgb(245 245 245 / 0.3)', '--mf': 'rgb(245 245 245 / 0.54)', '--pr': 'rgb(245 245 245)', '--prp': 'rgb(245 245 245 / 0.8)', '--pf': '#121212', '--sel': 'rgb(245 245 245 / 0.08)', '--shc': 'transparent', '--dot': 'rgb(255 255 255 / 0.05)' },
};
const vars = (t) => Object.entries({ ...THEME[t], ...(LEVEL >= 2 ? { ...BARKUI[t], ...botInks(BARKUI[t]['--i'].split(' ').map(Number)) } : OWN[t]) }).map(([k, v]) => `${k}:${v}`).join(';');
const ink = (a = 1) => (a === 1 ? 'rgb(var(--i))' : `rgb(var(--i) / ${a})`);
const WARM = 'var(--warm)';

// ---------- the grid: README width, one unit a CSS pixel ----------
const VW = 830, VH = 568;
const WIN = { x: 16, y: 16, w: 798, h: 512, r: 12 };
const RAIL = 72, PANEL = 248;
const COL = { x: RAIL, w: WIN.w - RAIL - PANEL }; // 478
const PX = WIN.w - PANEL; // the panel's left edge, 550

// ---------- text: Geist, measured ----------
let WIDTHS = {};
try { WIDTHS = JSON.parse(readFileSync(WIDTHS_FILE, 'utf8')); } catch {}
const need = new Set();
function tw(s, size, wt = 400, mono = false) {
  const k = `${mono ? 'M' : ''}${size}/${wt}/${s}`;
  need.add(k);
  return WIDTHS[k] ?? s.length * size * 0.55;
}
const f2 = (v) => +(+v).toFixed(2);
const sty = (o) => { const s = Object.entries(o).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => `${k}:${v}`).join(';'); return s ? ` style="${s}"` : ''; };
// A line of text on a baseline. Weights: 400 body, 500 names. Sizes: 9 (the tiny screen), 12, 13, 14, 15, 17.
function text(x, y, s, { size = 15, wt = 400, fill, anchor, cls, mono = false } = {}) {
  tw(s, size, wt, mono);
  if (mono) cls = cls ? `${cls} mo` : 'mo';
  const a = [`x="${f2(x)}"`, `y="${f2(y)}"`, `font-size="${size}"`];
  if (wt !== 400) a.push(`font-weight="${wt}"`);
  if (anchor) a.push(`text-anchor="${anchor}"`);
  if (cls) a.push(`class="${cls}"`);
  return `<text ${a.join(' ')}${sty({ fill })}>${esc(s)}</text>`;
}
const rect = (x, y, w, h, r, fill, more = '') => `<rect x="${f2(x)}" y="${f2(y)}" width="${f2(w)}" height="${f2(h)}"${r ? ` rx="${r}"` : ''}${sty({ fill })}${more}/>`;
// A 0.5 hairline inside a box's edge: crisp on a 2x screen at the README width.
const ring = (x, y, w, h, r, a) => `<rect x="${f2(x + 0.25)}" y="${f2(y + 0.25)}" width="${f2(w - 0.5)}" height="${f2(h - 0.5)}" rx="${f2(Math.max(r - 0.25, 0))}"${sty({ fill: 'none', stroke: ink(a), 'stroke-width': 0.5 })}/>`;
const line = (d, stroke, w = 1.3, more = '') => `<path d="${d}"${sty({ fill: 'none', stroke, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })}${more}/>`;
function rr(x, y, w, h, [a, b, c, d]) {
  return `M${f2(x + a)} ${f2(y)}H${f2(x + w - b)}A${b} ${b} 0 0 1 ${f2(x + w)} ${f2(y + b)}V${f2(y + h - c)}A${c} ${c} 0 0 1 ${f2(x + w - c)} ${f2(y + h)}H${f2(x + d)}A${d} ${d} 0 0 1 ${f2(x)} ${f2(y + h - d)}V${f2(y + a)}A${a} ${a} 0 0 1 ${f2(x + a)} ${f2(y)}Z`;
}

// ---------- BarkUI's shapes ----------
// A knit box: its corner steps in by c px in 2 px stitches (BarkUI's data-corner: stitch 2, soft 4, round 6).
function knitPts(x, y, w, h, c = 4, s = 2) {
  const tl = [];
  for (let i = 0; i < c / s; i++) tl.push([x + i * s, y + c - i * s], [x + (i + 1) * s, y + c - i * s]);
  tl.push([x + c, y]);
  const mx = ([a, b]) => [2 * x + w - a, b], my = ([a, b]) => [a, 2 * y + h - b];
  const tr = tl.map(mx).reverse(), br = tr.map(my).reverse(), bl = tl.map(my).reverse();
  return [...tl, ...tr, ...br, ...bl].map(([a, b]) => [f2(a), f2(b)]);
}
const ptsD = (pts) => `M${pts.map(([a, b]) => `${a} ${b}`).join('L')}Z`;
// The box filled, and its 1 px edge stitched along the cut (a 1 px line through the edge pixels' centres, miter
// joins: every edge pixel whole, at 1x and 2x).
const knit = (x, y, w, h, fill, { c = 4, edge, more = '' } = {}) => `<path d="${ptsD(knitPts(x, y, w, h, c))}"${sty({ fill })}${more}/>`
  + (edge ? `<path d="${ptsD(knitPts(x + 0.5, y + 0.5, w - 1, h - 1, c))}"${sty({ fill: 'none', stroke: edge, 'stroke-width': 1, 'stroke-linejoin': 'miter' })}/>` : '');
// The same cut as a CSS clip (on a box's own fill-box: x 0, y 0).
const knitClip = (w, h, c = 4) => `clip-path:polygon(${knitPts(0, 0, w, h, c).map(([a, b]) => `${a}px ${b}px`).join(',')})`;
// A pixel glyph from Barkpark's set (2 px a stitch), in a fill.
function glyph(rows, x, y, fill, cell = 2) {
  let d = '';
  rows.forEach((r, j) => { for (let i = 0; i < r.length;) { if (r[i] !== '#') { i++; continue; } let k = i; while (r[k] === '#') k++; d += `M${f2(x + i * cell)} ${f2(y + j * cell)}h${(k - i) * cell}v${cell}h-${(k - i) * cell}z`; i = k; } });
  return `<path d="${d}" shape-rendering="crispEdges"${sty({ fill })}/>`;
}
// Geist Mono micro-labels (Owner Studio: 12/16, the muted ink, tabular figures).
const mono = (x, y, s, { size = 12, fill = 'var(--mf)', anchor, wt = 400 } = {}) => text(x, y, s, { size, fill, anchor, wt, mono: true });

// ---------- the turn, derived: each moment follows from the one before ----------
export const L = 25;
const typing = (() => { // a person's pace, a letter at a time: quicker inside words, a breath at each space
  let seed = 11, t = 0.8;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const at = [...COPY.ask].map((c) => { const now = t; t += 0.026 + rnd() * 0.02 + (c === ' ' ? 0.026 : 0); return +now.toFixed(3); });
  return { at, end: +t.toFixed(3) };
})();
// The sum's holds as the sheet adds it: quick at first, slower as it nears the total (s; the last value then stays).
const COUNT_HOLD = [0.07, 0.08, 0.095, 0.115, 0.14, 0.17, 0.22];
export const T = (() => {
  const t = { type: typing.at[0], typeEnd: typing.end };
  t.press = t.typeEnd + 0.3;                   // a beat to read it over, then the send button goes down
  t.send = t.press + M.press;                  // on its release the words become the bubble, on the same frame
  t.landed = t.send + M.flight + M.settle;     // the question in place
  t.swapBack = t.send + 0.12;                  // the button turns back to voice once the bubble has cleared it
  t.wake = t.send + 0.45;                      // Ada notices as it lands: half open, open, wide
  t.eyesOpen = t.wake + M.frame;               // the frame Ada's eyes open, its computer's screen comes on
  t.awake = t.wake + 3 * M.frame;              // and work starts
  t.mailUp = t.eyesOpen + 0.2;                 // Mail rises once the screen's face has dropped out
  t.scan = t.mailUp + M.hand + 0.25; t.scanStep = 0.26; // Mail, a message at a time
  t.step = [];
  t.step[0] = t.scan + 6 * t.scanStep + 0.1;   // found them
  t.sheet = t.step[0] + 0.3;                   // the spreadsheet slides in over Mail
  t.rows = t.sheet + M.hand + 0.15; t.rowStep = 0.22; t.cellStep = 0.05;
  t.step[1] = t.rows + 7 * t.rowStep + 2 * t.cellStep + M.base + 0.05; // read them all
  t.yellow = [t.step[1] + 0.25, t.step[1] + 0.5]; // the two undated rows mark themselves
  t.total = t.step[1] + 0.9;                   // the sum line draws, then the sum counts up and lands
  t.count = []; let c = t.total + 0.2;
  for (const h of COUNT_HOLD) { t.count.push(c); c += h; }
  t.count.push(c); t.counted = c;
  t.step[2] = t.counted + 0.3;                 // made the file
  t.labels = [t.awake, t.step[0], t.step[1]];
  t.bobs = [t.step[0], t.step[1], t.step[2]];  // Ada's one-stitch nod as each step completes
  t.answer = t.step[2] + 0.5;                  // the working line becomes the reply: its label has gone, its mark goes
  // The reply's first line is written from that frame, the bubble widening with it. Each further line waits for the
  // bubble to open a line (in whole stitches, on the same curve), then is written. Never text before its room.
  t.lines = []; t.opens = []; let at = t.answer;
  COPY.answer.forEach((l, i) => {
    if (i) { t.opens.push([at + 0.06, M.base]); at += 0.06 + M.base; }
    const d = +(0.22 + tw(l, 15) / 700).toFixed(3); t.lines.push([at, d]); at += d;
  });
  t.card = at + 0.08;                          // the file slides out below the reply
  t.library = t.card + 0.3;                    // and lands in Library
  t.sleep = t.card + 1.2;                      // work done: Ada goes back to sleep
  t.slept = t.sleep + 2 * M.frame;
  t.faceBack = t.sleep + 0.7;                  // the dimmed screen shows Ada asleep again
  t.still = 19;                                // reduced motion: the finished turn
  t.reset = 21;                                // the conversation scrolls away; then the panel clears
  t.panelReset = t.reset + 0.95;               // the panel clears once the conversation has scrolled away
  t.rest = t.panelReset + 1.0;                 // all clear: a calm rest until the next question
  return t;
})();
if (T.faceBack + 1 > T.still || T.still + 1 > T.reset || L + T.type - T.rest < 2.5) throw new Error('the turn does not fit the loop');

// ---------- the timeline ----------
const pct = (s) => `${+((Math.min(Math.max(s, 0), L) / L) * 100).toFixed(3)}%`;
const EPS = 0.002;
let css = [], n = 0;
// One element's track over the loop: [time, declarations, easing to the next point]. Between two points that differ,
// the easing must be named (M.line for an intended linear move): an unnamed one would fade or slide by accident.
function anim(points, base) {
  const name = `t${(n++).toString(36)}`;
  const pts = [...points].sort((p, q) => p[0] - q[0]);
  for (let i = 0; i + 1 < pts.length; i++) {
    if (pts[i][1] !== pts[i + 1][1] && !pts[i][2] && pts[i + 1][0] - pts[i][0] > 0.01) throw new Error(`unnamed easing between ${pts[i][0]} s and ${pts[i + 1][0]} s: ${pts[i][1]} -> ${pts[i + 1][1]}`);
  }
  // steps() takes a whole number; a fraction is invalid CSS, dropped by the browser, and the move runs linear.
  for (const [, , e] of pts) { const m = /steps\(([^,)]+)/.exec(e || ''); if (m && !/^[1-9]\d*$/.test(m[1].trim())) throw new Error(`steps(${m[1]}) is not a whole number of steps`); }
  const fr = [];
  if (pts[0][0] > 0) fr.push(`0%{${pts[0][1]}}`);
  for (const [t, d, e] of pts) fr.push(`${pct(t)}{${d}${e ? `;animation-timing-function:${e}` : ''}}`);
  if (pts.at(-1)[0] < L) fr.push(`100%{${pts.at(-1)[1]}}`);
  css.push(`.${name}{${base};animation:${name} ${L}s linear infinite}@keyframes ${name}{${fr.join('')}}`);
  return `t ${name}`;
}
const HID = 'opacity:0', VIS = 'opacity:1';
const tf = (x = 0, y = 0, sx = 1, sy = sx) => `transform:translate(${f2(x)}px,${f2(y)}px) scale(${sx},${sy})`;
const box = (origin) => `transform-box:fill-box;transform-origin:${origin}`;
const g = (cls, body) => `<g class="${cls}">${body}</g>`;
const S = M.step;
// Shown from a to b, switched: a stitched frame, a stepped count.
const during = (a, b) => anim([[0, HID, S], [a, VIS, S], [b, HID, S]], HID);
const OPEN = 'clip-path:inset(0 0 0 0)', SHUT = 'clip-path:inset(0 100% 0 0)';
// Written in reading direction: a clip opens left to right from a over d; it shuts again (hidden) at z.
const write = (a, d, z) => anim([[0, SHUT, S], [a, SHUT, M.glide], [a + d, OPEN, S], [z, SHUT, S]], SHUT);
// Grows from its left edge (a cell filling, a band marking): scaleX 0 -> 1, back to 0 (hidden) at z.
const grow = (a, d, z, ease = M.out) => anim([[0, tf(0, 0, 0, 1), S], [a, tf(0, 0, 0, 1), ease], [a + d, tf(), S], [z, tf(0, 0, 0, 1), S]], `${tf(0, 0, 0, 1)};${box('left center')}`);
// Rises into place from dy below at a (a label, a time), leaves up by `back` at z over `out`.
function riseIn(a, z, { dy = 4, d = M.base, out = M.short, back = dy } = {}) {
  const pts = [[0, `${HID};${tf(0, dy)}`, S], [a, `${HID};${tf(0, dy)}`, M.out], [a + d, `${VIS};${tf()}`, S]];
  if (z !== undefined) pts.push([z, `${VIS};${tf()}`, M.exit], [z + out, `${HID};${tf(0, -back)}`, S], [Math.min(z + out + 0.05, L), `${HID};${tf(0, dy)}`, S]);
  return anim(pts, `${HID};${tf(0, dy)}`);
}

// A knit edge moves only in whole 2 px stitches. An eased move (curve `glide` or `out`) is followed by six straight
// segments, each stepping a whole stitch at a time with steps(n): exact stitches, the curve's shape, few keyframes.
const bez = (x1, y1, x2, y2) => { const B = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3; return (x) => { let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (B(x1, x2, m) < x) lo = m; else hi = m; } return B(y1, y2, (lo + hi) / 2); }; };
const CURVES = { glide: bez(0.3, 0, 0.2, 1), out: bez(0.22, 1, 0.36, 1), exit: bez(0.5, 0, 0.75, 0) };
function stitched(from, to, t0, d, curve = 'glide', segs = 6) {
  if ((to - from) % 2) throw new Error(`a stitched move must cover whole 2 px stitches: ${from} -> ${to}`);
  const f = CURVES[curve], snap = (v) => from + Math.round((v - from) / 2) * 2, pts = [];
  let prev = from;
  for (let j = 1; j <= segs; j++) {
    const v = j === segs ? to : snap(from + (to - from) * f(j / segs)), n = Math.abs(v - prev) / 2;
    pts.push([t0 + (d * (j - 1)) / segs, prev, n ? `steps(${n},end)` : S]);
    prev = v;
  }
  pts.push([t0 + d, to, S]);
  return pts;
}

// ---------- the marks ----------
// The engine writes one square per stitch; runs in a row become one rectangle (same pixels, fewer bytes).
const runs = (html) => html.replace(/ d="([^"]*)"/g, (_, d) => {
  const rows = new Map();
  for (const [, x, y] of d.matchAll(/M(-?\d+) (-?\d+)h2v2h-2z/g)) (rows.get(+y) ?? rows.set(+y, []).get(+y)).push(+x);
  let out = '';
  for (const [y, xs] of [...rows].sort((p, q) => p[0] - q[0])) {
    xs.sort((p, q) => p - q);
    for (let i = 0; i < xs.length;) { let j = i; while (j + 1 < xs.length && xs[j + 1] === xs[j] + 2) j++; const w = xs[j] - xs[i] + 2; out += `M${xs[i]} ${y}h${w}v2h-${w}z`; i = j + 1; }
  }
  return ` d="${out}"`;
}).replace(/ data-still(?=[ >])/g, ' data-still=""');
const botStyle = (k) => `--ln:var(--ln-${k});--fl:rgb(${BOTS[k].join(' ')} / 0.22);--fl2:rgb(${BOTS[k].join(' ')} / 0.55)`;
const KNOCK_REST = 3; // the waiting corgi rests 3 s more between its two hops: 5.96 s a knock, not 2.96
const place = (k, x, y, scale, body) => `<g transform="translate(${x} ${y})${scale !== 1 ? ` scale(${scale})` : ''}" style="${botStyle(k)}">${body}</g>`;
const isZ = (state, tr) => Boolean(state === 'asleep' && tr.fx && tr.slots?.length > 2);
// Ada at work, calmly: the engine's working faces (eyes on the work, tongue, a look aside, a blink), held for
// seconds, with no trot. The story is on the screen; Ada only nods as each step completes (T.bobs).
const CALM_WORK = [{ f: 0, d: 1.2 }, { f: 1, d: 0.5 }, { f: 0, d: 0.9 }, { f: 2, d: 0.8 }, { f: 0, d: 0.6 }, { f: 3, d: 0.12 }, { f: 0, d: 0.4 }];
// One bot in one state: its tracks from the engine. part: 'all', 'body' (no z's) or 'z' (only the z's).
// The hero is calmer than the flock: a sleeping bot shows one z (or none), on a slower 7 s cycle, appearing and going
// in whole steps like every other mark; the waiting dot's pulse steps too.
const Z_CYCLE = 7, Z_FX = '0%{opacity:0}20%{opacity:1}80%{opacity:0}', DOT_FX = '0%{opacity:1}70%{opacity:.4}85%{opacity:1}';
function tracks(k, state, N, { beat = 0, part = 'all', z = 'one' } = {}) {
  return A[k].draw(state, N).filter((tr) => !(isZ(state, tr) && (z === 'none' || tr.so !== 1)))
    .filter((tr) => part === 'all' || (part === 'z') === isZ(state, tr)).map((tr) => {
    const t = { ...tr, slots: tr.slots && tr.slots.map((s) => ({ ...s })) };
    if (state === 'working' && k === 'lab' && t.frames.length === 4) { t.slots = CALM_WORK.map((s) => ({ ...s })); t.still = 0; }
    if (isZ(state, t)) { // the z holds two stitches up, clear of the head
      t.stillSlot = 2; const f = Z_CYCLE / t.slots.reduce((a, x) => a + x.d, 0);
      for (const sl of t.slots) sl.d = +(sl.d * f).toFixed(3);
      t.fx = [Z_FX, Z_CYCLE, 'step-end'];
    }
    if (state === 'waiting' && t.slots && t.slots.length > 4) t.slots[0].d = +(t.slots[0].d + KNOCK_REST).toFixed(3);
    if (state === 'waiting' && !t.slots && t.fx) t.fx = [DOT_FX, 2.96 + KNOCK_REST, 'step-end'];
    t.delay = +((t.delay || 0) + beat).toFixed(3);
    if (t.fx && t.fxDelay == null) t.fxDelay = t.delay;
    return runs(trackHTML(t, 0, 0, 0));
  }).join('');
}
const mark = (k, state, N, x, y, { scale = 1, beat = 0, z = 'one' } = {}) => place(k, x, y, scale, tracks(k, state, N, { beat, z }));
// One still frame of Ada: the stitched in-betweens of waking and falling asleep.
const adaFrame = (N, eyes) => runs(trackHTML({ frames: [frame(ART.lab[N], N, { eyes, parts: eyes === 'closed' ? {} : { tongue: 1 } })] }, 0, 0, 0));
const Z_LIFT = 8; // the z's lift away as Ada wakes (px, at any size: they stay inside the window)
// Ada over the turn, wherever it is drawn. Waking: half open -> open -> wide, a frame each, the z's lifting away;
// then working, with a one-stitch nod at each completed step. Falling asleep: open -> half open -> closed, the z's
// rising back. All four Adas together.
function ada(N, x, y, { scale = 1, beat = 0, z = true } = {}) {
  const asleep = anim([[0, VIS, S], [T.wake, HID, S], [T.slept, VIS, S]], VIS);
  let b = g(asleep, place('lab', x, y, scale, tracks('lab', 'asleep', N, { beat, part: 'body' })));
  [['blink', T.wake], ['open', T.wake + M.frame], ['wide', T.wake + 2 * M.frame], ['open', T.sleep], ['blink', T.sleep + M.frame]]
    .forEach(([eyes, a]) => { b += g(during(a, a + M.frame), place('lab', x, y, scale, adaFrame(N, eyes))); });
  const nod = 2 * scale, pts = [[0, tf(), S]];
  for (const t of T.bobs) pts.push([t, tf(0, -nod), S], [t + 0.07, tf(), S]);
  b += g(during(T.awake, T.sleep), g(anim(pts, tf()), place('lab', x, y, scale, tracks('lab', 'working', N, { beat }))));
  if (z) {
    const zs = anim([[0, `${VIS};${tf()}`, S], [T.eyesOpen, `${VIS};${tf()}`, M.out], [T.eyesOpen + 0.13, `${HID};${tf(0, -4)}`, S],
      [T.slept, `${HID};${tf(0, Z_LIFT / 2)}`, M.out], [T.slept + 0.5, `${VIS};${tf()}`, S]], VIS);
    b += g(zs, place('lab', x, y, scale, tracks('lab', 'asleep', N, { beat, part: 'z' })));
  }
  return b;
}

// ---------- the parts ----------
function shadow() {
  let b = '';
  // Level 3: BarkUI's dotted ground (Owner Studio: a 1 px dot every 16 px, 5 % ink) under the window.
  if (LEVEL >= 3) b += `<rect width="${VW}" height="${VH}" fill="url(#dots)"/>`;
  // BarkUI's overlays cast a crisp stepped shadow: the same knit box, 4 px down and right, in the shadow grey.
  // Level 1 keeps the soft one: eight faint steps out from the window, light from above, no blur filter.
  if (LEVEL >= 2) return b + knit(WIN.x + 4, WIN.y + 4, WIN.w, WIN.h, 'var(--shc)');
  for (let i = 8; i >= 1; i--) {
    const s = i * 4;
    b += `<rect x="${WIN.x - s / 2}" y="${WIN.y - s / 2 + i * 1.5}" width="${WIN.w + s}" height="${WIN.h + s}" rx="${WIN.r + s / 2}" style="fill:rgb(0 0 0 / var(--sh))"/>`;
  }
  return b;
}
const DOG_ROWS = DOG.map((r) => r.replace(/T/g, '.')), DOG_TONGUE = DOG.map((r) => r.replace(/[^T]/g, '.').replace(/T/g, '#'));
const ME = ['...##...', '..####..', '..####..', '...##...', '........', '.######.', '########', '########'];
const RAIL_TOP = LEVEL >= 3 ? 72 : 16; // level 3: the Barkpark dog heads the rail, the bots below a rule
function rail() {
  // The rail is the window's sunken strip: its left corners take the window's cut, its right edge a 1 px line.
  const k = knitPts(0, 0, RAIL, WIN.h), pts = [...k.slice(0, 5), [RAIL, 0], [RAIL, WIN.h], ...k.slice(-5)];
  let b = `<path d="${ptsD(pts)}" style="fill:var(--rail)"/>` + rect(RAIL - 1, 0, 1, WIN.h, 0, 'var(--bd)');
  if (LEVEL >= 3) b += glyph(DOG_ROWS, 20, 16, 'var(--pr)') + glyph(DOG_TONGUE, 20, 16, '#e5577a') + rect(16, 59, 40, 1, 0, 'var(--bd)');
  const tile = (i) => RAIL_TOP + i * 56;
  b += knit(12, tile(0), 48, 48, 'var(--sel)');
  b += ada(16, 20, tile(0) + 8, { beat: 1.2 });
  b += mark('corgi', 'waiting', 16, 20, tile(1) + 8, { beat: 0 });
  b += mark('pug', 'asleep', 16, 20, tile(2) + 8, { beat: 2.3 });
  b += mark('frog', 'asleep', 16, 20, tile(3) + 8, { beat: 0.4, z: 'none' }); // one sleeper in the rail shows its z
  b += mark('snail', 'away', 16, 20, tile(4) + 8, { beat: 3.1 });
  const fy = WIN.h - 92; // foot: new bot (the + glyph), and you
  b += glyph(MARKS.plus8, 28, fy - 8, 'var(--mf)');
  b += knit(20, WIN.h - 52, 32, 32, 'var(--sel)', { edge: 'var(--bd)' }) + glyph(ME, 28, WIN.h - 44, 'var(--mf)'); // you: BarkUI's selected ground, a pixel person
  return b;
}

function header() {
  const name = COPY.bot, w = Math.round(12 + 20 + 8 + tw(name, 14, 500) + 14);
  const x = COL.x + 16;
  return knit(x, 12, w, 32, 'var(--raised)', { edge: 'var(--bd)' }) + ada(10, x + 12, 18, { z: false }) // inside the chip: no z's
    + text(x + 40, 33, name, { size: 14, wt: 500 });
}

// ---------- the composer: + , the words, the mic, the voice button that turns into send (composer.css) ----------
// The send button: level 1 a 28 px ink square with the enter glyph; level 2 up BarkUI's solid button, 32 tall, the
// enter glyph and "Send" (as Owner Studio's send).
const SEND = LEVEL >= 2 ? { w: 78, h: 32 } : { w: 28, h: 28 };
const FIELD = (() => { const x = COL.x + 16, w = COL.w - 32, h = 44, y = WIN.h - 16 - h; return { x, y, w, h, cy: y + h / 2, tx: x + 36, room: w - 36 - SEND.w - 20, base: y + h / 2 + 5 }; })(); // the baseline on a whole pixel
const caret = (x) => `<path d="M${f2(x)} ${FIELD.cy - 9}V${FIELD.cy + 9}"${sty({ stroke: ink(), 'stroke-width': 1.5 })}/>`;
function composer() {
  const { x, y, w, h, cy, tx, room } = FIELD;
  // BarkUI's text field: a knit box with the input edge (focused the whole time, as after a send), the + glyph.
  let b = knit(x, y, w, h, 'var(--raised)', { edge: 'var(--in)' });
  b += glyph(MARKS.plus8, x + 10, cy - 8, 'var(--mf)');
  // The placeholder goes with the first letter, on the same frame (as an input does), and rises back once the
  // words have left as the bubble.
  const back = T.send + 0.3; // once the leaving words are well out of the field
  b += g(anim([[0, `${VIS};${tf()}`, S], [T.type, `${HID};${tf(0, 4)}`, S], [back, `${HID};${tf(0, 4)}`, M.out], [back + M.base, `${VIS};${tf()}`, S]], VIS),
    text(tx, FIELD.base, COPY.placeholder, { fill: ink(0.36) }));
  // The words, a letter at a time: one line of text, opened by a clip that steps one letter wider each time, scrolled
  // left under a soft edge once it is longer than the field, with the caret at its end. Three stepped tracks; the
  // widths are each prefix's own, measured. They go on the send's release frame: the bubble carries them from there.
  const chars = [...COPY.ask], gone = T.send; // the field clears on the release frame, as an input does on send
  const P = chars.map((_, i) => tw(chars.slice(0, i + 1).join(''), 15)), shiftOf = (p) => Math.max(0, p - room);
  const open = (p) => `clip-path:inset(-6px calc(100% - ${f2(p + 1)}px) -6px 0)`;
  const opened = anim([[0, open(0), S], ...P.map((p, i) => [typing.at[i], open(p), S]), [gone, open(0), S]], open(0));
  const scroll = anim([[0, tf(), S], ...P.map((p, i) => [typing.at[i], tf(-shiftOf(p), 0), S]), [gone, tf(), S]], tf());
  const caretAt = anim([[0, `${HID};${tf()}`, S], ...P.map((p, i) => [typing.at[i], `${VIS};${tf(p - shiftOf(p), 0)}`, S]), [T.send, `${HID};${tf()}`, S]], HID);
  const firstShift = P.findIndex((p) => shiftOf(p) > 0);
  const edge = firstShift < 0 ? '' : g(anim([[0, HID, S], [typing.at[firstShift], VIS, S], [gone, HID, S]], HID), rect(tx - 2, y + 8, 26, h - 16, 0, 'url(#fieldEdge)'));
  b += `<g clip-path="url(#field)">${g(scroll, `<text x="${tx}" y="${f2(FIELD.base)}" font-size="15" class="${opened}">${esc(COPY.ask)}</text>`)}</g>${edge}${g(caretAt, caret(tx + 1.5))}`;
  // The empty field's caret blinks (0.5 s on, 0.5 s off); while typing the caret above holds still at the words' end.
  const pts = [];
  for (const [a, z] of [[0, T.type], [back, L]]) { for (let t = a; t < z - 0.01; t += 0.5) pts.push([t, Math.round((t - a) / 0.5) % 2 ? HID : VIS, S]); pts.push([z, HID, S]); }
  b += g(anim(pts, VIS), caret(tx - 1));
  // The send button is pressed down and released (the send): 0.88 for 90 ms, back in 160 ms.
  const bx = x + w - 6 - SEND.w, by = cy - SEND.h / 2;
  // Pressed, BarkUI's way: the button takes its pressed fill (--ui-primary-pressed) while held, then lets go.
  const press = anim([[0, HID, S], [T.press, HID, M.out], [T.press + M.press, VIS, M.out], [T.press + M.press + M.release, HID, S]], HID);
  const label = LEVEL >= 2 ? glyph(MARKS.enter8, bx + 12, cy - 8, 'var(--pf)') + text(bx + 34, cy + 5, 'Send', { size: 14, wt: 500, fill: 'var(--pf)' }) : glyph(MARKS.enter8, bx + 6, cy - 8, 'var(--pf)');
  b += knit(bx, by, SEND.w, SEND.h, 'var(--pr)') + g(press, knit(bx, by, SEND.w, SEND.h, 'var(--prp)')) + label;
  return b;
}

// ---------- the conversation ----------
const LEFT = COL.x + 16, RIGHT = COL.x + COL.w - 16;
const TALK_TOP = 62; // the conversation fades over the 24 px above this as it scrolls away at the reset
// A bubble's width is a whole number of stitches, so its edges move only in whole stitches.
// The question's flight: on the send's release frame the field clears, and the bubble rises out through the
// composer's top edge (a clip there: nothing of it ever shows over the field or below the window), its second line
// ending where the typed words ended.
function flight() {
  const u = bubbleBox(COPY.askLines), uy = 92, ux = LEFT + COL.w - 32 - u.w;
  const endX = FIELD.tx + Math.min(tw(COPY.ask, 15), FIELD.room);
  return { u, uy, ux, dx: Math.round(endX - (ux + 12 + tw(COPY.askLines[1], 15))), dy: FIELD.y - uy };
}
function bubbleBox(lines) { return { w: 2 * Math.ceil((Math.max(...lines.map((l) => tw(l, 15))) + 24) / 2), h: 14 + 22 * lines.length }; }
function transcript() {
  const R = T.reset, gone = R + 0.95; // everything here is out of sight by `gone`, and reset (hidden) just after
  // The question: on the send's release frame the bubble takes the words where they were, its first line on the
  // field's line, at full opacity; then it flies up to its place (0.75 s), overshoots 3 px and settles.
  const { u, uy, ux, dx, dy } = flight();
  const fly = anim([[0, tf(dx, dy), S], [T.send, tf(dx, dy), M.glide], [T.send + M.flight, tf(0, -3), M.out], [T.landed, tf(), S], [gone + 0.01, tf(dx, dy), S]], tf(dx, dy));
  const show = anim([[0, HID, S], [T.send, VIS, S], [gone, HID, S]], HID);
  const user = `<g clip-path="url(#aboveField)">` + g(fly, g(show, knit(ux, uy, u.w, u.h, 'var(--ub)') + COPY.askLines.map((l, i) => text(ux + 12, uy + 23 + 22 * i, l)).join(''))) + '</g>';

  const yWork = uy + u.h + 16;
  // The working line: the app's own entrance (row 0.92 -> 1 in 0.18 s; its label 4 px up, 0.22 s later), then each
  // new label rises in once the last has left upward: forward is up. At the answer its words fade in 0.12 s while
  // the reply opens from its left edge.
  // The line arrives without a fade: Ada's mark is wiped in from its left edge in stitches, then the first label is
  // written; each later label rises in once the last has left upward. The mark goes on the reply's first frame.
  const row = anim([[0, HID, S], [T.awake, VIS, S], [T.answer, HID, S]], HID);
  const markIn = anim([[0, 'clip-path:inset(0 20px 0 0)', S], ...stitched(20, 0, T.awake, M.short, 'out').map(([t, v, e]) => [t, `clip-path:inset(0 ${v}px 0 0)`, e])], 'clip-path:inset(0 20px 0 0)');
  const labels = COPY.working.map((s, i) => {
    const a = T.labels[i] + (i ? M.short : 0.22), z = i + 1 < COPY.working.length ? T.labels[i + 1] : T.answer - M.short; // the last has left by the answer
    const label = text(LEFT + 30, yWork + 22, s, { fill: ink(0.54) });
    if (i) return g(riseIn(a, z, { dy: 6, back: 6 }), label);
    return g(anim([[0, `${VIS};${tf()}`, S], [z, `${VIS};${tf()}`, M.exit], [z + M.short, `${HID};${tf(0, -6)}`, S], [z + M.short + 0.05, `${VIS};${tf()}`, S]], VIS), g(write(a, 0.36, z + M.short), label));
  }).join('');
  const working = g(row, g(markIn, mark('lab', 'working', 10, LEFT + 2, yWork + 6)) + labels);

  // The reply is the working line, opened. On the frame its mark goes, a bubble as wide as its own padding stands
  // where the mark was, and widens as the first line is written (same start, same curve). Then for each further line
  // the bubble first opens a line, and only then is the line written. The bubble's knit corners stay exact: its fill
  // is a box opened by a stepped clip, and its four cut corners are notches of the window's ground that move with
  // the edges, all in whole stitches.
  const a = bubbleBox(COPY.answer), ay = yWork, [l0, d0] = T.lines[0];
  const hs = COPY.answer.map((_, k) => 14 + 22 * (k + 1)); // the bubble's height with k + 1 lines
  const wTrack = stitched(24, a.w, l0, d0, 'glide');
  const hTrack = T.opens.flatMap(([o, d], i) => stitched(hs[i], hs[i + 1], o, d, 'glide'));
  const at = (pts, fmt) => pts.map(([t, v, e]) => [t, fmt(v), e]);
  const clip = (w, h) => `clip-path:inset(0 ${a.w - w}px ${a.h - h}px 0)`, H0 = hs[0];
  const box2 = anim([[0, clip(24, H0), S], ...at(wTrack, (w) => clip(w, H0)), ...at(hTrack, (h) => clip(a.w, h)), [gone + 0.02, clip(24, H0), S]], clip(24, H0));
  const notch = (cx, cy, fx, fy) => { // the ground outside one cut corner (fx, fy: which way the corner faces)
    const p = [[0, 0], [4, 0], [4, 2], [2, 2], [2, 4], [0, 4]].map(([px, py]) => [cx + fx * px, cy + fy * py]);
    return `<path d="${ptsD(p)}" style="fill:var(--bg)"/>`;
  };
  const right = anim([[0, tf(24 - a.w, 0), S], ...at(wTrack, (w) => tf(w - a.w, 0)), [gone + 0.02, tf(24 - a.w, 0), S]], tf(24 - a.w, 0));
  const down = anim([[0, tf(0, H0 - a.h), S], ...at(hTrack, (h) => tf(0, h - a.h)), [gone + 0.02, tf(0, H0 - a.h), S]], tf(0, H0 - a.h));
  const both = anim([[0, tf(24 - a.w, H0 - a.h), S], ...at(wTrack, (w) => tf(w - a.w, H0 - a.h)), ...at(hTrack, (h) => tf(0, h - a.h)), [gone + 0.02, tf(24 - a.w, H0 - a.h), S]], tf(24 - a.w, H0 - a.h));
  const shown = anim([[0, HID, S], [T.answer, VIS, S], [gone, HID, S]], HID);
  const words = COPY.answer.map((l, i) => g(write(T.lines[i][0], T.lines[i][1], gone + 0.02), text(LEFT + 12, ay + 23 + 22 * i, l))).join('');
  const reply = g(shown, g(box2, rect(LEFT, ay, a.w, a.h, 0, 'var(--bub)')) + notch(LEFT, ay, 1, 1)
    + g(right, notch(LEFT + a.w, ay, -1, 1)) + g(down, notch(LEFT, ay + a.h, 1, -1)) + g(both, notch(LEFT + a.w, ay + a.h, -1, -1)) + words);

  // The file Ada made: the app's file card (cards.css: radius 22, 72 tall, 16 in, 40 icon, 14/500 and 13). It slides
  // down out of a slot 6 px under the reply (a clip at its own top edge), so it never crosses the reply's words.
  const fy = ay + a.h + 6, fw = Math.ceil(66 + Math.max(tw(COPY.file[0], 14, 500), tw(COPY.file[1], 12, 400, true)) + 16); // as wide as its words
  const slide = anim([[0, `${HID};${tf(0, -74)}`, S], [T.card, `${VIS};${tf(0, -74)}`, M.glide], [T.card + 0.5, `${VIS};${tf()}`, S], [gone, `${HID};${tf(0, -74)}`, S]], HID);
  const icon = knit(LEFT + 16, fy + 16, 40, 40, 'var(--ok)') + line(`M${LEFT + 26} ${fy + 28}h20M${LEFT + 26} ${fy + 36}h20M${LEFT + 26} ${fy + 44}h20M${LEFT + 34} ${fy + 24}v24`, 'var(--okI)', 1.5);
  const card = `<g clip-path="url(#slot)">${g(slide, knit(LEFT, fy, fw, 72, 'var(--file)', { edge: 'var(--bd)' }) + icon
    + text(LEFT + 66, fy + 33, COPY.file[0], { size: 14, wt: 500 }) + mono(LEFT + 66, fy + 51, COPY.file[1]))}</g>`;
  const aboveClip = `<clipPath id="aboveField"><rect x="${COL.x}" y="-600" width="${COL.w}" height="${FIELD.y + 600}"/></clipPath>`;
  const slotClip = `<clipPath id="slot"><rect x="${LEFT - 2}" y="${fy}" width="${fw + 4}" height="${74}"/></clipPath>`;

  // The reset: the whole conversation, its day and time too, scrolls up and out as a page does, fading over the
  // 24 px under the header: one move, one direction, no hard line.
  const away = anim([[0, tf(), S], [R, tf(), M.calm], [R + 0.9, tf(0, -440), S], [gone + 0.03, tf(), S]], tf());
  const day = g(anim([[0, VIS, S], [gone, HID, S], [gone + 0.04, `${HID};${tf(0, 10)}`, S], [L - 0.6, `${HID};${tf(0, 10)}`, M.out], [L - 0.3, `${VIS};${tf()}`, S]], VIS), mono(COL.x + COL.w / 2, 76, COPY.time, { anchor: 'middle' }));
  const talkMask = `<linearGradient id="talkFade" gradientUnits="userSpaceOnUse" x1="0" y1="${TALK_TOP - 24}" x2="0" y2="${TALK_TOP}"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="talk" maskUnits="userSpaceOnUse" x="${COL.x}" y="0" width="${COL.w}" height="${WIN.h}"><rect x="${COL.x}" y="${TALK_TOP - 24}" width="${COL.w}" height="${WIN.h - TALK_TOP + 24}" fill="url(#talkFade)"/></mask>`;
  return { svg: `<g mask="url(#talk)">${g(away, day + card + user + working + reply)}</g>`, defs: slotClip + talkMask + aboveClip };
}

// ---------- Ada's computer, as its screen shows it ----------
function screen(x, y, w, h) {
  const R = T.panelReset, Z = R + 1; // Z: everything here hidden and reset by then
  let b = knit(x, y, w, h, 'var(--screen)', { c: 2, edge: 'var(--bd)' });
  const fx = x + w / 2 - 16, fyy = y + h / 2 - 14;
  // Ada's face on the sleeping screen (the app draws the bot's face there). It wakes with Ada, on the same frames
  // (half open, then open), and on that frame it drops down and out of the screen in whole stitches (0.2 s, exit),
  // before Mail rises: the two never overlap. When Ada sleeps again it rises back from the screen's bottom edge in
  // stitches (out), the mirror of leaving. It sits inside the screen's clip, above the windows and the dim.
  const away = h / 2 + 22 + ((h / 2 + 22) % 2); // far enough down to be out of sight, in whole stitches
  const faceMove = anim([[0, tf(), S], ...stitched(0, away, T.eyesOpen, 0.2, 'exit').map(([t, v, e]) => [t, tf(0, v), e]),
    ...stitched(away, 0, T.faceBack, 0.5, 'out').map(([t, v, e]) => [t, tf(0, v), e])], tf());
  const asleepBody = anim([[0, VIS, S], [T.wake, HID, S], [T.faceBack, VIS, S]], VIS);
  const zs = anim([[0, `${VIS};${tf()}`, S], [T.eyesOpen, `${VIS};${tf()}`, M.out], [T.eyesOpen + 0.13, `${HID};${tf(0, -4)}`, S], [T.faceBack + 0.5, `${VIS};${tf()}`, S]], VIS);
  let face = g(asleepBody, place('lab', fx, fyy, 1, tracks('lab', 'asleep', 16, { beat: 0.6, part: 'body' })));
  face += g(zs, place('lab', fx, fyy, 1, tracks('lab', 'asleep', 16, { beat: 0.6, part: 'z' })));
  face += g(during(T.wake, T.eyesOpen), place('lab', fx, fyy, 1, adaFrame(16, 'blink')));
  face += g(during(T.eyesOpen, T.eyesOpen + 0.21), place('lab', fx, fyy, 1, adaFrame(16, 'open')));
  face = g(faceMove, face);
  const bar = (title) => rect(x + 1, y + 1, w - 2, 15, 0, ink(0.04)) + `<circle cx="${x + 9}" cy="${y + 8.5}" r="2"${sty({ fill: ink(0.2) })}/><circle cx="${x + 16}" cy="${y + 8.5}" r="2"${sty({ fill: ink(0.2) })}/>` + text(x + w / 2, y + 12, title, { size: 9, fill: ink(0.54), anchor: 'middle' });
  const win = (body) => knit(x + 1, y + 1, w - 2, h - 2, 'var(--screen)', { c: 2 }) + body;
  // Mail: a selection steps down the list a message at a time, and each receipt it passes gets its clip.
  const hits = [0, 2, 3, 5];
  let mail = bar('Mail');
  // The selection is wiped in from the left on the first message, steps down a message at a time, and is wiped
  // away to the right after the last; whole stitches throughout.
  const sw = w - 6, ins = (l, r) => `clip-path:inset(0 ${r}px 0 ${l}px)`;
  const sel = anim([[0, tf(), S], ...[1, 2, 3, 4, 5].map((i) => [T.scan + i * T.scanStep, tf(0, i * 15), S]), [Z, tf(), S]], tf());
  const selWipe = anim([[0, ins(0, sw), S], ...stitched(sw, 0, T.scan - 0.2, 0.2, 'out').map(([t, v, e]) => [t, ins(0, v), e]),
    ...stitched(0, sw, T.step[0], M.base, 'exit').map(([t, v, e]) => [t, ins(v, 0), e]), [Z, ins(0, sw), S]], ins(0, sw));
  mail += g(sel, g(selWipe, knit(x + 3, y + 19, sw, 13, ink(0.07), { c: 2 })));
  for (let i = 0; i < 6; i++) {
    const ry = y + 24 + i * 15;
    mail += rect(x + 10, ry, 34 + ((i * 11) % 18), 4, 1, ink(0.32)) + rect(x + 64, ry, 70 + ((i * 23) % 40), 4, 1, ink(0.16));
    if (hits.includes(i)) {
      const a = T.scan + i * T.scanStep + 0.08;
      // Each receipt's tag grows from its left edge in stitches, on the sheet's own curve: no bounce.
      mail += g(anim([[0, 'clip-path:inset(0 10px 0 0)', S], ...stitched(10, 0, a, M.base, 'out').map(([t, v, e]) => [t, `clip-path:inset(0 ${v}px 0 0)`, e]), [Z, 'clip-path:inset(0 10px 0 0)', S]], 'clip-path:inset(0 10px 0 0)'),
        knit(x + w - 22, ry - 1, 10, 6, WARM, { c: 2 }));
    }
  }
  // The screen comes on as Ada's eyes open: Mail slides up from the screen's bottom edge into place (a move, not a
  // fade), past the face as it drops away. When the sheet slides over it, it shifts 12 px left and dims underneath.
  const mailWin = anim([[0, `${VIS};${tf(0, h)}`, S], [T.mailUp, `${VIS};${tf(0, h)}`, M.glide], [T.mailUp + M.hand, `${VIS};${tf()}`, S],
    [T.sheet, `${VIS};${tf()}`, M.glide], [T.sheet + M.hand, `opacity:.4;${tf(-12, 0)}`, S], [T.sheet + M.hand + 0.05, `${VIS};${tf(0, h)}`, S]], `${VIS};${tf(0, h)}`);
  b += `<g clip-path="url(#screen)">${g(mailWin, win(mail))}`;
  // The spreadsheet slides in from the right over Mail. The header fills, then each row fills left to right, a cell
  // at a time; the two undated rows mark themselves yellow; the sum line draws and the sum counts up and lands.
  let sheet = bar('november.xlsx') + `<path d="M${x + 48} ${y + 16}V${y + h - 1}M${x + 128} ${y + 16}V${y + h - 1}"${sty({ stroke: ink(0.08), 'stroke-width': 1 })}/>`;
  const cell = (cx, cy, cw, a, alpha) => g(grow(a, M.base, Z), rect(cx, cy, cw, 3, 1, ink(alpha)));
  sheet += [[x + 8, 24], [x + 56, 30], [x + w - 40, 30]].map(([cx, cw], c) => g(grow(T.sheet + M.hand + c * T.cellStep, M.base, Z), rect(cx, y + 22, cw, 4, 1, ink(0.4)))).join('');
  for (let i = 0; i < 8; i++) {
    const ry = y + 32 + i * 9, yellow = i === 2 || i === 6, a = T.rows + i * T.rowStep;
    if (yellow) sheet += g(grow(T.yellow[i === 2 ? 0 : 1], 0.36, Z), `<rect x="${x + 2}" y="${ry - 2}" width="${w - 4}" height="8" rx="1"${sty({ fill: WARM, opacity: 0.28 })}/>`);
    const tw2 = 18 + ((i * 7) % 12);
    if (!yellow) sheet += cell(x + 8, ry, 26, a, 0.24); // the undated rows have no date to fill
    sheet += cell(x + 56, ry, 40 + ((i * 17) % 28), a + T.cellStep, 0.24) + cell(x + w - 10 - tw2, ry, tw2, a + 2 * T.cellStep, 0.32);
  }
  sheet += g(grow(T.total, M.base, Z), `<path d="M${x + 2} ${y + h - 15.5}H${x + w - 2}"${sty({ stroke: ink(0.2), 'stroke-width': 1 })}/>`);
  // The landing beat: as the total lands, the total row is marked, swept left to right, and the sum turns bold.
  sheet += g(grow(T.counted, 0.36, Z), rect(x + 2, y + h - 15, w - 4, 13, 0, 'var(--sel)'));
  sheet += g(write(T.total + 0.1, 0.3, Z), text(x + 8, y + h - 5, 'Total', { size: 9, wt: 500, fill: ink(0.66) }));
  COPY.count.forEach((v, i) => {
    const a = T.count[i], last = i + 1 === COPY.count.length;
    const num = text(x + w - 10, y + h - 5, v, { size: 9, wt: last ? 700 : 500, anchor: 'end', cls: 'num' });
    // Each sum holds a little longer than the last; the total lands with a 1 px settle.
    sheet += last ? g(anim([[0, `${HID};${tf(0, 2)}`, S], [a, `${VIS};${tf(0, 2)}`, M.out], [a + M.short, `${VIS};${tf()}`, S], [Z, `${HID};${tf(0, 2)}`, S]], HID), num) : g(during(a, T.count[i + 1]), num);
  });
  const sheetWin = anim([[0, `${VIS};${tf(w, 0)}`, S], [T.sheet, `${VIS};${tf(w, 0)}`, M.glide], [T.sheet + M.hand, `${VIS};${tf()}`, S],
    [R + 0.35, `${VIS};${tf()}`, M.exit], [R + 0.75, `${VIS};${tf(0, h)}`, S], [R + 0.76, `${VIS};${tf(w, 0)}`, S]], VIS);
  b += g(sheetWin, win(sheet));
  // Asleep after the work: the screen's light goes down (an overlay of the screen's own colour, so it changes
  // nothing once the sheet has gone), and Ada's face rises back onto it.
  b += g(anim([[0, HID, S], [T.sleep, HID, M.glide], [T.sleep + 0.8, 'opacity:.82', S], [R + 0.8, HID, S]], HID), knit(x + 1, y + 1, w - 2, h - 2, 'var(--screen)', { c: 2 })) + face + '</g>';
  // The face sits above the windows and the overlay, outside their clip (it never moves past the screen's edge).
  return { svg: b, clip: `<clipPath id="screen"><path d="${ptsD(knitPts(x + 1, y + 1, w - 2, h - 2, 2))}"/></clipPath>` };
}

// ---------- the Activity panel ----------
function panel() {
  const R = T.panelReset, cx = PX + PANEL / 2, D = 10; // D: the panel sits 10 lower, so Ada's z's stay inside the window
  let b = rect(PX, 0, 1, WIN.h, 0, 'var(--bd)');
  // Close: BarkUI's quiet square button, its x a pixel glyph.
  b += knit(WIN.w - 44, 14, 28, 28, 'var(--bg)', { edge: 'var(--bd)' }) + glyph(MARKS.x8, WIN.w - 38, 20, 'var(--mf)');
  b += ada(16, cx - 32, 26 + D, { scale: 2, beat: 0.2 });
  b += text(cx, 114 + D, COPY.bot, { size: 17, wt: 500, anchor: 'middle' });
  // Tabs, BarkUI's way: words, the chosen one in ink over a 2 px edge. When the file lands, Library gains its count,
  // a small ink chip: the pair re-centres, and the chip rises in.
  const wA = tw('Activity', 13), wL = tw('Library', 13), chip = 18, gap = 20;
  const x1 = Math.round(cx - (wA + gap + wL + 6 + chip) / 2), x0 = Math.round(cx - (wA + gap + wL) / 2), d = x0 - x1, ty = 150 + D; // whole pixels
  const shiftRow = anim([[0, tf(d, 0), S], [T.library, tf(d, 0), M.out], [T.library + M.base, tf(), S], [R + 0.35, tf(), M.out], [R + 0.35 + M.base, tf(d, 0), S]], tf(d, 0));
  const lx = Math.round(x1 + wA + gap), chx = Math.round(lx + wL + 6);
  b += g(shiftRow, text(x1, ty, 'Activity', { size: 13, wt: 500 }) + rect(x1, ty + 6, Math.round(wA), 2, 0, 'var(--pr)') + text(lx, ty, 'Library', { size: 13, fill: 'var(--mf)' })
    // The count chip grows from its left edge in stitches as the tabs slide, and shrinks back the same way.
    + g(anim([[0, `clip-path:inset(0 ${chip}px 0 0)`, S], ...stitched(chip, 0, T.library, M.base, 'out').map(([t, v, e]) => [t, `clip-path:inset(0 ${v}px 0 0)`, e]),
      ...stitched(0, chip, R + 0.35, M.base, 'exit').map(([t, v, e]) => [t, `clip-path:inset(0 ${v}px 0 0)`, e])], `clip-path:inset(0 ${chip}px 0 0)`), knit(chx, ty - 12, chip, 16, 'var(--pr)', { c: 2 }) + mono(chx + chip / 2, ty, '1', { size: 11, fill: 'var(--pf)', anchor: 'middle', wt: 500 })));
  // Bot's computer: a raised knit card, the screen, the name, the state (a new state rises in once the old has left).
  const L0 = PX + 16, W0 = PANEL - 32;
  b += mono(L0 + 2, 189 + D, 'Computer'); // one name: the card below is Ada's computer
  b += knit(L0, 200 + D, W0, 182, 'var(--raised)', { edge: 'var(--bd)' });
  const scr = screen(L0 + 8, 208 + D, W0 - 16, 124);
  b += scr.svg;
  b += text(L0 + 12, 357 + D, 'Ada’s computer', { size: 13, wt: 500 });
  const st = (s, cls, x = L0 + 12) => g(cls, text(x, 374 + D, s, { size: 12, fill: 'var(--mf)' }));
  // The state changes on one frame, with the screen: Working as Ada's eyes open, Asleep as they close.
  b += st('Asleep', anim([[0, VIS, S], [T.eyesOpen, HID, S], [T.slept, VIS, S]], VIS));
  // Working: Owner Studio's pending mark, a pixel arc that turns in four drawn quarter steps, then the word.
  const spin = [0, 1, 2, 3].map((q) => `<g class="sp${q ? '' : ' sp0'}" style="animation-delay:-${(4 - q) * 0.12}s">${glyph(turned('arc8', q), L0 + 12, 366 + D, 'var(--pr)', 1)}</g>`).join('');
  b += g(during(T.eyesOpen, T.slept), spin + text(L0 + 24, 374 + D, 'Working', { size: 12, fill: 'var(--mf)' }));
  // What Ada did: as each step completes its pixel check is drawn a stitch at a time, left to right, its words are
  // written, and its time arrives.
  b += mono(L0 + 2, 414 + D, 'What Ada did');
  COPY.steps.forEach(([s, t], i) => {
    const y = 438 + D + i * 24, a = T.step[i], z = R + 0.62; // z: hidden again, after the clear
    const reveal = anim([[0, 'clip-path:inset(0 16px 0 0)', S], ...stitched(16, 0, a, M.base, 'out').map(([tt, v, e]) => [tt, `clip-path:inset(0 ${v}px 0 0)`, e]), [z, 'clip-path:inset(0 16px 0 0)', S]], 'clip-path:inset(0 16px 0 0)');
    const check = g(reveal, glyph(MARKS.check8, L0 + 8, y - 12, 'var(--ok)'));
    const words = g(write(a + 0.12, 0.36, z), text(L0 + 30, y, s, { size: 13 }));
    const time = g(riseIn(a + 0.12 + 0.36, z, { dy: 4, out: 0.01 }), mono(L0 + W0 - 8, y, t, { anchor: 'end' }));
    // Level 3: a dotted line down the steps, as Owner Studio's tree, drawn down to each step as it completes.
    const tree = LEVEL >= 3 && i ? g(anim([[0, 'clip-path:inset(0 0 100% 0)', S], [a - 0.1, 'clip-path:inset(0 0 100% 0)', M.out], [a, 'clip-path:inset(0 0 0 0)', S], [z, 'clip-path:inset(0 0 100% 0)', S]], 'clip-path:inset(0 0 100% 0)'),
      `<path d="M${L0 + 1.5} ${y - 30}V${y - 6}"${sty({ stroke: 'var(--in)', 'stroke-width': 1, 'stroke-dasharray': '1 3' })}/>`) : '';
    // The steps clear right to left, newest first, once the conversation has scrolled away.
    const clear = anim([[0, OPEN, S], [R + 0.08 * (2 - i), OPEN, M.exit], [R + 0.3 + 0.08 * (2 - i), SHUT, S], [z + 0.03, OPEN, S]], OPEN);
    b += g(clear, check + words + time) + tree;
  });
  return { svg: b, defs: scr.clip };
}

// ---------- the picture ----------
const MARK_CSS = '.c-a{fill:var(--ln)}.c-f{fill:var(--fl)}.c-F{fill:var(--fl2)}.c-e,.c-n,.c-k{fill:var(--mk)}.c-h{fill:var(--shine)}.c-r{fill:#e5577a}.c-w{fill:var(--warm)}.c-m{fill:var(--muted)}.c-o{fill:var(--off)}';
let BODY = null;
function body() {
  css = []; n = 0; KF.clear();
  // The composer comes before the conversation: the question's bubble starts on the field's line, over it.
  const talk = transcript(), side = panel();
  // The window is a knit box; the header comes after the conversation, so the page fades under its chip.
  const parts = [shadow(), `<g transform="translate(${WIN.x} ${WIN.y})">`, knit(0, 0, WIN.w, WIN.h, 'var(--bg)'), rail(), composer(), talk.svg, header(), side.svg,
    knit(0, 0, WIN.w, WIN.h, 'none', { edge: 'var(--bd)' }), '</g>'];
  const defs = `<pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="1" height="1" style="fill:var(--dot)"/></pattern><linearGradient id="fieldEdge"><stop offset="0" style="stop-color:var(--raised)"/><stop offset=".3" style="stop-color:var(--raised)"/><stop offset="1" style="stop-color:var(--raised);stop-opacity:0"/></linearGradient><clipPath id="field"><rect x="${FIELD.tx - 2}" y="${FIELD.y}" width="${FIELD.room + 4}" height="${FIELD.h}"/></clipPath>${talk.defs}${side.defs}`;
  return { svg: parts.join('\n'), defs, css: [MARK_CSS, ...[...KF].map(([b, k]) => `@keyframes ${k}{${b}}`), ...css].join('\n') };
}
const TITLE = 'BarkBot: Ada, a Labrador bot, puts last month’s receipts in one spreadsheet on its own computer';
const DESC = "BarkBot's window. On the left, a rail of five bots drawn in stitched lines: Ada the Labrador, a corgi waiting for you with an amber dot in a ring, a pug and a frog asleep, a dotted snail away. In the middle, a person types a question to Ada: put last month's receipts in one spreadsheet and add them up. They press send and the question flies up from the box into the conversation. Ada wakes, and so does its computer: the Activity panel on the right shows its screen as it goes through Mail and fills the sheet row by row, with each step checked off. Ada writes back with the total, $2,384.50, and the file, november.xlsx, and goes back to sleep. With reduced motion it shows the finished turn, still.";
function wrap(themeCss) {
  BODY ??= body();
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${VW}" height="${VH}" viewBox="0 0 ${VW} ${VH}" role="img" aria-labelledby="hero-title hero-desc">
<title id="hero-title">${esc(TITLE)}</title>
<desc id="hero-desc">${esc(DESC)}</desc>
<!-- Generated by scripts/generate-hero.mjs (npm run hero). Do not edit by hand. Fonts: Geist and Geist Mono, Copyright 2024 The Geist Project Authors (https://github.com/vercel/geist-font), SIL Open Font License 1.1 (https://openfontlicense.org); the licence is in scripts/hero/Geist-OFL.txt. -->
<style>
@font-face{font-family:"Geist";src:url(data:font/woff2;base64,${FONT}) format("woff2");font-weight:100 900}
${themeCss}
@font-face{font-family:"Geist Mono";src:url(data:font/woff2;base64,${MONO}) format("woff2");font-weight:100 900}
@keyframes sp{0%{opacity:1}25.5%,100%{opacity:0}}.sp{opacity:0;animation:sp .48s step-end infinite}
text{font-family:Geist,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;fill:rgb(var(--i))}.mo{font-family:"Geist Mono",ui-monospace,"SF Mono",Menlo,monospace}.num,.mo{font-variant-numeric:tabular-nums}
${BODY.css}
@media (prefers-reduced-motion:reduce){.t{animation-delay:-${T.still}s!important;animation-play-state:paused!important}.fx,.mv,.fr{animation:none!important}.fr:not([data-still]){opacity:0}.mv{transform:var(--st)}.fx{opacity:var(--so)}.sp{animation:none!important}.sp0{opacity:1}}
</style>
<defs>${BODY.defs}</defs>
${BODY.svg}
</svg>
`;
}

export const FILES = { light: 'docs/images/brand/hero-light.svg', dark: 'docs/images/brand/hero-dark.svg', auto: 'docs/images/hero.svg' };
export function heroSvgs() {
  need.clear(); BODY = null;
  const out = {
    light: wrap(`svg{${vars('light')}}`),
    dark: wrap(`svg{${vars('dark')}}`),
    auto: wrap(`svg{${vars('light')}}\n@media (prefers-color-scheme:dark){svg{${vars('dark')}}}`),
  };
  const missing = [...need].filter((k) => WIDTHS[k] === undefined);
  return { ...out, need: [...need], missing };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = heroSvgs();
  if (r.missing.length) { console.error(`${r.missing.length} strings have no measured width: run node scripts/hero/measure-text.mjs`); process.exit(1); }
  for (const t of ['light', 'dark', 'auto']) { writeFileSync(path(FILES[t]), r[t]); console.log(`${FILES[t]}  ${Buffer.byteLength(r[t]).toLocaleString('en')} bytes`); }
}
