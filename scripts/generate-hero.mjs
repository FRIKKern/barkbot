// The README hero: BarkBot's own window, with the Linjetegning bots (scripts/marks/), playing one calm turn.
// Writes docs/images/brand/hero-light.svg and hero-dark.svg for the README's <picture>, and docs/images/hero.svg,
// which follows the viewer's light or dark setting (the address other pages link to). npm run hero; never by hand.
//
// Ada wakes inside the display and dives through the bottom edge. Mail follows up from the same edge.
// After delivery, the whole sheet drops away and the dog sleeps in the center of the display.
//
// Where the looks come from, so nothing here is a palette of its own:
// - Surfaces, inks, radii and type sizes: app/src/styles/ (base.css, light.css, rail.css, transcript.css,
//   composer.css, cards.css, details.css).
// - The faces: Geist and Geist Mono, BarkUI's fonts (Barkpark js/packages/barkui/fonts), embedded as data URIs so
//   every viewer sets the same widths. Licence: scripts/hero/Geist-OFL.txt. Widths: scripts/hero/text-widths.json,
//   measured in Chrome by scripts/hero/measure-text.mjs; strings Chrome has not measured yet read
//   scripts/hero/text-widths-offline.json, worked out from the same font files by scripts/hero/measure-offline.mjs.
// - Amber and green: BarkUI's warning and success tokens (neutral skin). The marks' inks: generate-marks.mjs.
// - Motion: MOTION below, from Barkpark's design tokens and Barkbot's own curves.
//
// The motion rule: the chat moves as good chat apps do (a bottom-anchored list, small entrances, streamed replies);
// Ada's computer shows the work as a computer does (a typed search, rows written singly and in blocks, a sum that
// follows them at a pace one can read); marks change in whole stitches. Only transform, opacity and clip-path animate: no filter, no blur. Pure
// CSS, no script and no foreignObject, so it plays inside GitHub's <img>. With reduced motion every timeline stops
// at T.still, the finished turn, and every mark holds its still frame.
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
const WIDTHS_FILE = path('scripts', 'hero', 'text-widths.json'), OFFLINE_FILE = path('scripts', 'hero', 'text-widths-offline.json');

// ---------- the receipts: what Ada finds, reads and adds up ----------
// [the receipt's own date, who it is from, cents, the mail's subject, the mail's date]. Synthetic. Two carry no date
// of their own: Ada leaves that cell empty and marks the row. The last six are the ones Mail shows (newest first)
// and the ones the finished sheet shows; they add up, with the seventeen above them, to the answer's total.
export const RECEIPTS = [
  ['Nov 01', 'Harbor Parking', 2400], ['Nov 02', 'Fjord Bakery', 1840], ['Nov 03', 'Northwind Air', 41200], ['Nov 04', 'City Cabs', 2715],
  ['Nov 05', 'Parkside Hotel', 31840], ['Nov 06', 'Paper & Ink', 4690], ['Nov 08', 'Lumen Power', 12960], ['Nov 09', 'Corner Grocer', 5835],
  ['Nov 11', 'Rail Pass', 18400], ['Nov 12', 'Blue Door Cafe', 2175], ['Nov 13', 'Print House', 9250], ['Nov 14', 'Mobile Plan', 3900],
  ['Nov 15', 'Tool Shed', 6420], ['Nov 17', 'Night Bus', 1200], ['Nov 18', 'Lunch Counter', 1685], ['Nov 19', 'Northwind Air', 38900],
  ['Nov 20', 'Harbor Parking', 2400], ['Nov 21', 'Book Nook', 3345, 'Order receipt', 'Nov 21'],
  ['', 'City Cabs', 3160, 'Trip receipt', 'Nov 24'], ['Nov 25', 'Fjord Bakery', 1490, 'Your receipt', 'Nov 25'],
  ['Nov 26', 'Bike Repair', 8500, 'Repair receipt', 'Nov 26'], ['', 'Corner Grocer', 4725, 'Your receipt', 'Nov 28'],
  ['Nov 29', 'Parkside Hotel', 29420, 'Your stay', 'Nov 29'],
];
const money = (cents) => `$${Math.floor(cents / 100).toLocaleString('en')}.${String(cents % 100).padStart(2, '0')}`;
const SHOWN = 6; // the rows Ada's screen has room for, in Mail and in the sheet

// ---------- the words ----------
export const COPY = {
  bot: 'Ada',
  time: 'Today 9:41', // one time format with the steps' 9:41, 9:42, 9:43
  ask: 'Can you put last month’s receipts into one spreadsheet and add them up?',
  askLines: ['Can you put last month’s receipts into one', 'spreadsheet and add them up?'],
  working: ['Looking through Mail', 'Reading 23 receipts', 'Making november.xlsx'],
  answer: ['Done: the 23 receipts from your November mail', 'are in november.xlsx. They add up to $2,384.50.', 'Two had no date, so I marked them yellow.'],
  file: ['november.xlsx', 'Spreadsheet · 23 receipts'],
  placeholder: 'Message…',
  steps: [['Found 23 receipts', '9:41'], ['Read dates and totals', '9:42'], ['Made november.xlsx', '9:43']],
  // Ada's computer: the two programs, what Ada searches Mail for, the sheet's words.
  apps: ['Mail', 'Spreadsheet'],
  query: 'receipts in November',
  found: 'found',
  columns: ['Date', 'From', 'Amount'],
  idle: 'Nothing yet',
  untitled: 'Untitled',
  saved: 'Saved',
  total: 'Total',
  // Mail's results, newest first: [from, subject, the mail's date].
  mail: RECEIPTS.slice(-SHOWN).reverse().map(([, from, , subject, date]) => [from, subject, date]),
  // The sum as the sheet adds it, row by row (the last is the answer's total).
  count: RECEIPTS.reduce((sums, [, , cents]) => [...sums, sums.at(-1) + cents], [0]).map(money),
};
{ // The story's numbers agree with each other: 23 receipts, two without a date, one total.
  const said = COPY.answer.join(' '), n = RECEIPTS.length, total = COPY.count.at(-1);
  if (COPY.ask !== COPY.askLines.join(' ')) throw new Error('the question and its lines differ');
  if (!said.includes(`${n} receipts`) || !COPY.steps[0][0].includes(`${n} receipts`) || !COPY.file[1].includes(`${n} receipts`)) throw new Error(`the words do not say ${n} receipts`);
  if (!said.includes(`${total}.`)) throw new Error(`the receipts add up to ${total}, which the answer does not say`);
  if (RECEIPTS.filter(([date]) => !date).length !== 2 || RECEIPTS.slice(0, -SHOWN).some(([date]) => !date)) throw new Error('two receipts have no date, both among the last rows');
}

// ---------- motion ----------
// The chat moves as good chat apps do (iMessage, ChatGPT, Claude): messages enter at the bottom of a bottom-anchored
// list with a short, small rise; the list scrolls up smoothly as it grows; replies stream in word chunks. One curve
// for every entrance and scroll, `out`; durations are Barkpark's tokens (0.15, 0.18, 0.28 s) and nothing but a scroll or
// a stream runs past 0.4 s. `glide` moves windows on Ada's screen; `exit` speeds up as things leave; `calm` clears the
// turn at the loop's end.
export const MOTION = {
  quick: 0.15, short: 0.18, base: 0.28, panel: 0.3, enter: 0.22, scroll: 0.24, chunk: 0.12,
  press: 0.09, release: 0.16, // the send button: down (its pressed fill), then back
  hand: 0.32, // a hand-over on Ada's screen: screen on, Mail to sheet
  frame: 0.12, // one stitched frame of a mark's wake or sleep
  out: 'cubic-bezier(.2,.8,.2,1)', glide: 'cubic-bezier(.3,0,.2,1)',
  exit: 'cubic-bezier(.5,0,.75,0)', calm: 'cubic-bezier(.65,0,.35,1)',
  step: 'step-end', line: 'linear',
};
const M = MOTION;

// ---------- the inks: CSS variables, so one drawing serves light, dark and both ----------
// app/src/styles/base.css + light.css; marks as generate-marks.mjs; a bot bubble is drawn opaque (its 4 % ink on the
// window's ground, worked out) so the file card can slide out from under it. Ada's screen has two grounds of its
// own: --win, a lit window (brighter than the lid in both themes), and --soff, the screen switched off. --hl is the
// sheet's yellow, a cell fill and so a true yellow, not the warning amber; --hlE is its deeper edge, a 1 px line
// above and below the band, so the band is a shape on a white sheet too, where yellow alone is nearly as light as
// the paper; --hi is the ink that sits on it (dark in both themes, as on a highlighter's stripe).
const BOTS = { lab: [246, 148, 18], corgi: [249, 103, 14], pug: [24, 132, 252], frog: [20, 195, 112], snail: [144, 90, 251] };
const over = (ink, bg, a) => `rgb(${ink.map((v, i) => Math.round(bg[i] + (v - bg[i]) * a)).join(' ')})`;
const THEME = {
  dark: (() => {
    const ink = [245, 245, 245], bg = [18, 18, 18];
    return { '--i': ink.join(' '), '--bg': 'rgb(18 18 18)', '--rail': 'rgb(14 14 14)', '--raised': 'rgb(31 31 31)', '--file': 'rgb(37 37 37)', '--screen': 'rgb(10 10 10)',
      '--bub': over(ink, bg, 0.04), '--ub': over(ink, bg, 0.18), '--me': 'rgb(52 56 72)', '--meI': 'rgb(86 90 108)',
      '--mk': 'rgb(245 245 245 / 0.94)', '--muted': 'rgb(245 245 245 / 0.5)', '--off': 'rgb(245 245 245 / 0.34)', '--shine': 'rgb(18 18 18)',
      '--warm': 'hsl(38 94% 56%)', '--ok': 'hsl(142 52% 52%)', '--okI': 'hsl(142 45% 8%)', '--sh': '0.07', '--edge': '0.12', '--win': 'rgb(38 38 38)', '--soff': 'rgb(8 8 8)', '--hl': 'hsl(49 94% 55%)', '--hlE': 'hsl(45 92% 44%)', '--hi': '30 25 4', ...botInks(ink) };
  })(),
  light: (() => {
    const ink = [17, 17, 17], bg = [255, 255, 255];
    return { '--i': ink.join(' '), '--bg': 'rgb(255 255 255)', '--rail': 'rgb(246 246 246)', '--raised': 'rgb(240 240 240)', '--file': 'rgb(250 250 250)', '--screen': 'rgb(250 250 250)',
      '--bub': over(ink, bg, 0.04), '--ub': over(ink, bg, 0.1), '--me': 'rgb(52 56 72)', '--meI': 'rgb(86 90 108)',
      '--mk': 'rgb(17 17 17 / 0.9)', '--muted': 'rgb(17 17 17 / 0.5)', '--off': 'rgb(17 17 17 / 0.36)', '--shine': 'rgb(255 255 255)',
      '--warm': 'hsl(35 92% 44%)', '--ok': 'hsl(142 72% 26%)', '--okI': 'rgb(255 255 255)', '--sh': '0.016', '--edge': '0.1', '--win': 'rgb(255 255 255)', '--soff': 'rgb(228 228 228)', '--hl': 'hsl(50 100% 56%)', '--hlE': 'hsl(45 100% 40%)', '--hi': '30 25 4', ...botInks(ink) };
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
  dark: { '--i': '235 235 235', '--bg': '#141414', '--rail': '#0e0e0e', '--raised': '#1f1f1f', '--file': '#1f1f1f', '--screen': '#0e0e0e', '--bub': '#1f1f1f', '--ub': '#333333',
    '--bd': '#555555', '--in': '#7c7c7c', '--mf': '#c1c1c1', '--pr': '#dedede', '--prp': '#bbbbbb', '--pf': '#141414', '--sel': '#2e2e2e', '--shc': '#383838', '--dot': 'rgb(255 255 255 / 0.05)' },
};
// Level 1 keeps Barkbot's own surfaces; its edges and labels read from the same names.
const OWN = {
  light: { '--bd': 'rgb(17 17 17 / 0.16)', '--in': 'rgb(17 17 17 / 0.3)', '--mf': 'rgb(17 17 17 / 0.54)', '--pr': 'rgb(17 17 17)', '--prp': 'rgb(17 17 17 / 0.8)', '--pf': '#ffffff', '--sel': 'rgb(17 17 17 / 0.08)', '--shc': 'transparent', '--dot': 'rgb(0 0 0 / 0.05)' },
  dark: { '--bd': 'rgb(245 245 245 / 0.14)', '--in': 'rgb(245 245 245 / 0.3)', '--mf': 'rgb(245 245 245 / 0.54)', '--pr': 'rgb(245 245 245)', '--prp': 'rgb(245 245 245 / 0.8)', '--pf': '#121212', '--sel': 'rgb(245 245 245 / 0.08)', '--shc': 'transparent', '--dot': 'rgb(255 255 255 / 0.05)' },
};
const vars = (t) => Object.entries({ ...THEME[t], ...(LEVEL >= 2 ? { ...BARKUI[t], ...botInks(BARKUI[t]['--i'].split(' ').map(Number)) } : OWN[t]) }).map(([k, v]) => `${k}:${v}`).join(';');
const ink = (a = 1) => (a === 1 ? 'rgb(var(--i))' : `rgb(var(--i) / ${a})`);
const WARM = 'var(--warm)', YELLOW = 'var(--hl)';
const onYellow = (a = 1) => (a === 1 ? 'rgb(var(--hi))' : `rgb(var(--hi) / ${a})`);

// ---------- the grid: README width, one unit a CSS pixel ----------
// The chat leads: it is wide enough for the reply's three lines, as the app sets them. Beside it, Ada with its
// computer, in a panel a little wider than the app's.
const WIN = { x: 16, y: 16, w: 798, h: 492, r: 12 };
const VW = 830, VH = WIN.y + WIN.h + 24;
const RAIL = 72, PANEL = 300;
const COL = { x: RAIL, w: WIN.w - RAIL - PANEL }; // 426
const PX = WIN.w - PANEL; // the panel's left edge, 498
const PL = PX + 18, PR = WIN.w - 18; // the panel's text edges
const LID = { x: PX + 16, y: 92, w: PANEL - 32, h: 180 };
const SCR = { x: LID.x + 6, y: LID.y + 6, w: LID.w - 12, h: 168 };
const DECK = { x: PX + 8, y: LID.y + LID.h - 1, w: PANEL - 16, h: 11 };

// ---------- text: Geist, measured ----------
// A width is Chrome's own where Chrome has measured the string (text-widths.json), else the offline one.
let WIDTHS = {}, OFFLINE = {};
try { WIDTHS = JSON.parse(readFileSync(WIDTHS_FILE, 'utf8')); } catch {}
try { OFFLINE = JSON.parse(readFileSync(OFFLINE_FILE, 'utf8')); } catch {}
const need = new Set();
function tw(s, size, wt = 400, mono = false) {
  const k = `${mono ? 'M' : ''}${size}/${wt}/${s}`;
  need.add(k);
  return WIDTHS[k] ?? OFFLINE[k] ?? s.length * size * 0.55;
}
// What must fit where: [what, where it ends, the limit]. Checked once every width is known (heroSvgs).
const fits = [];
const fit = (what, end, limit) => fits.push([what, end, limit]);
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
const typing = (() => { // a person typing: 35-70 ms a letter with jitter, longer after a space, longer after punctuation
  let seed = 11, t = 0.8;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const at = [...COPY.ask].map((c) => { const now = t; t += 0.035 + rnd() * 0.035 + (c === ' ' ? 0.05 + rnd() * 0.04 : 0) + (/[,.?]/.test(c) ? 0.16 : 0); return +now.toFixed(3); });
  return { at, end: +t.toFixed(3) };
})();
// The reply streams as chat apps stream: word chunks of one to three words, about 25 words a second in small bursts.
const stream = (() => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, sizes = [2, 1, 3, 2, 2, 3, 1, 2, 3, 2];
  const chunks = []; let k = 0;
  COPY.answer.forEach((line, li) => {
    const words = line.split(' ');
    for (let w = 0; w < words.length;) {
      const n = Math.min(sizes[k++ % sizes.length], words.length - w), from = words.slice(0, w).join(' ').length + (w ? 1 : 0);
      const to = words.slice(0, w + n).join(' ').length;
      chunks.push({ li, from, to, pause: n * 0.04 + rnd() * 0.035 }); w += n;
    }
  });
  return chunks;
})();
// Ada types its search faster and more evenly than a person: 22 to 38 ms a letter.
const querying = (() => {
  let seed = 5, t = 0;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const at = [...COPY.query].map((c) => { const now = t; t += 0.022 + rnd() * 0.016 + (c === ' ' ? 0.02 : 0); return +now.toFixed(3); });
  return { at, end: +t.toFixed(3) };
})();
// How Ada writes the sheet: [how many receipts land together, how long the sheet then holds (s)]. Three rows one at
// a time, carefully; then the middle in blocks, as one pastes a run of rows (the sheet scrolls once a block and the
// sum changes once a block, so each sum can be read); then the last five one at a time again. A receipt with no date
// takes longer: Ada stops on the empty date cell, then marks the row.
const BLOCKS = [[1, 0.3], [1, 0.26], [1, 0.24], [3, 0.4], [4, 0.42], [4, 0.42], [4, 0.42], [1, 0.24], [1, 0.24], [1, 0.24], [1, 0.24], [1, 0.36]];
const NO_DATE = 0.46;                          // the stop on an empty date cell, and the mark
const ROW_EACH = 0.05, ROW_WRITE = 0.14;       // inside a block the rows follow each other 50 ms apart; a row is written in 140 ms
const SUM_GAP = 0.2;                           // no two sums closer than this: at most five changes a second
if (BLOCKS.reduce((n, [k]) => n + k, 0) !== RECEIPTS.length) throw new Error('the blocks hold every receipt once');
export const T = (() => {
  const t = { type: typing.at[0], typeEnd: typing.end };
  t.press = t.typeEnd + 0.35;                  // a beat to read it over, then the send button goes down
  t.send = t.press + M.press;                  // on its release the field clears and the question enters the list
  t.wake = t.send + 0.4;                       // Ada notices: half open, open, wide, inside the screen
  t.eyesOpen = t.wake + M.frame;               // the frame Ada's eyes open, its computer's screen comes on
  t.awake = t.wake + 3 * M.frame;              // and work starts: the working indicator enters under the question
  t.mailUp = t.eyesOpen + 0.3;                 // Mail rises once the screen is lit
  t.query = t.mailUp + M.hand + 0.15;          // Ada types its search, a letter at a time
  t.queryAt = querying.at.map((v) => +(t.query + v).toFixed(3));
  t.results = t.query + querying.end + 0.22; t.resultStep = 0.06; // the results load, top to bottom
  t.step = [];
  t.step[0] = t.results + (SHOWN - 1) * t.resultStep + M.chunk + 0.3; // found them
  t.sheet = t.step[0] + 0.5;                   // the spreadsheet slides in over Mail
  t.rows = t.sheet + M.hand + 0.22;            // and Ada writes the receipts in
  // Each block: when it starts (the sheet scrolls, the selection moves), its rows, when its last row is written (the
  // sum changes then), and for an undated receipt when its yellow mark starts.
  t.blocks = []; t.rowAt = []; t.markAt = []; let r = t.rows, row = 0;
  for (const [k, hold] of BLOCKS) {
    const undated = RECEIPTS.slice(row, row + k).some(([date]) => !date);
    if (undated && k > 1) throw new Error('a receipt with no date is written alone, so its mark can be seen');
    for (let j = 0; j < k; j++) t.rowAt.push(+(r + 0.04 + j * ROW_EACH).toFixed(3));
    if (undated) t.markAt[row] = +(r + 0.34).toFixed(3);
    t.blocks.push({ at: +r.toFixed(3), from: row, to: row + k, written: +(t.rowAt.at(-1) + ROW_WRITE).toFixed(3) });
    row += k; r += hold + (undated ? NO_DATE : 0);
  }
  t.blocks.forEach((b, i) => { if (i && b.written - t.blocks[i - 1].written < SUM_GAP - 1e-6) throw new Error(`the sum changes twice within ${SUM_GAP} s, at ${b.written} s`); });
  t.step[1] = r;                               // read them all
  t.total = t.step[1] + 0.4;                   // the sum, which has followed every block, is marked as the total
  t.save = t.total + 0.5;                      // the sheet gets its name
  t.step[2] = t.save + 0.5;                    // made the file
  t.clock = [t.blocks[5].at, t.total];         // the screen's clock turns 9:42, then 9:43, before each step's time
  t.labels = [t.awake, t.step[0], t.step[1]];
  t.bobs = [t.step[0], t.step[1], t.step[2]];  // Ada's one-stitch nod as each step completes
  t.answer = t.step[2] + 0.4;                  // the reply replaces the working indicator, in place
  let at = t.answer; t.chunks = stream.map((ch) => { const c2 = { ...ch, t: +at.toFixed(3) }; at += ch.pause; return c2; });
  t.lineStart = COPY.answer.map((_, li) => t.chunks.find((ch) => ch.li === li).t);
  t.streamEnd = at;
  t.card = t.streamEnd + 0.25;                 // the file follows the text
  t.library = t.card + 0.3;                    // and the file is in Library
  t.sleep = t.card + 1.3;                      // work done: Ada goes back to sleep
  t.slept = t.sleep + 2 * M.frame;
  t.dim = t.sleep + 0.8;                       // the face has settled at the center of the screen
  t.still = Math.ceil(t.dim + 1);              // reduced motion: the finished turn
  t.reset = t.still + 2;                       // the conversation clears; then the panel, and the screen goes off
  t.panelReset = t.reset + 0.5;
  t.rest = t.panelReset + 1.0;                 // all clear: a calm rest until the next question
  return t;
})();
export const L = Math.ceil(T.rest + 2.2 - T.type); // the loop: the turn, then a little over 2 s of rest
if (T.dim + 1 > T.still || T.still + 1 > T.reset || L + T.type - T.rest < 2.2) throw new Error('the turn does not fit the loop');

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
// Shown in each [from, to) stretch, switched; stretches that touch are one.
function shown(stretches) {
  const merged = [];
  for (const [a, b] of stretches.filter(([a, b]) => b - a > 1e-6).sort((p, q) => p[0] - q[0])) {
    const last = merged.at(-1);
    if (last && a - last[1] < 1e-6) last[1] = Math.max(last[1], b); else merged.push([a, b]);
  }
  return anim([[0, HID, S], ...merged.flatMap(([a, b]) => [[a, VIS, S], [b, HID, S]])], HID);
}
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
const CURVES = { glide: bez(0.3, 0, 0.2, 1), out: bez(0.2, 0.8, 0.2, 1), exit: bez(0.5, 0, 0.75, 0) };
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
const Z_CYCLE = 7, Z_FX = '0%{opacity:0}20%{opacity:1}70%{opacity:.5}80%{opacity:0}', DOT_FX = '0%{opacity:1}70%{opacity:.4}85%{opacity:1}';
const AWAY_FX = '0%{opacity:.6}50%{opacity:.85}'; // the away bot's dotted outline breathes in two steps
function tracks(k, state, N, { beat = 0, part = 'all', z = 'one' } = {}) {
  return A[k].draw(state, N).filter((tr) => !(isZ(state, tr) && (z === 'none' || tr.so !== 1)))
    .filter((tr) => part === 'all' || (part === 'z') === isZ(state, tr)).map((tr) => {
    const t = { ...tr, slots: tr.slots && tr.slots.map((s) => ({ ...s })) };
    if (state === 'working' && k === 'lab' && t.frames.length === 4) { t.slots = CALM_WORK.map((s) => ({ ...s })); t.still = 0; }
    if (isZ(state, t)) { // the z holds two stitches up, clear of the head
      t.stillSlot = 2; const f = Z_CYCLE / t.slots.reduce((a, x) => a + x.d, 0);
      for (const sl of t.slots) { sl.d = +(sl.d * f).toFixed(3); sl.dy = (sl.dy || 0) - 2; } // starts two stitches up, above the head
      t.fx = [Z_FX, Z_CYCLE, 'step-end'];
    }
    if (state === 'waiting' && t.slots && t.slots.length > 4) t.slots[0].d = +(t.slots[0].d + KNOCK_REST).toFixed(3);
    if (state === 'waiting' && !t.slots && t.fx) t.fx = [DOT_FX, 2.96 + KNOCK_REST, 'step-end'];
    if (state === 'away' && t.fx) t.fx = [AWAY_FX, t.fx[1], 'step-end'];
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
// rising back. All sizes share one clock.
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
  const back = T.send; // the input empties on send and shows its placeholder at once, as an input does
  b += g(anim([[0, VIS, S], [T.type, HID, S], [back, VIS, S]], VIS),
    text(tx, FIELD.base, COPY.placeholder, { fill: ink(0.36) }));
  // The words, a letter at a time: one line of text, opened by a clip that steps one letter wider each time, scrolled
  // left under a soft edge once it is longer than the field, with the caret at its end. Three stepped tracks; the
  // widths are each prefix's own, measured. They go on the send's release frame: the bubble carries them from there.
  const chars = [...COPY.ask], gone = T.send; // the field clears on the release frame, as an input does on send
  const P = chars.map((_, i) => tw(chars.slice(0, i + 1).join(''), 15)), shiftOf = (p) => Math.max(0, p - room);
  const open = (p) => (p ? `clip-path:inset(-6px calc(100% - ${f2(p + 1)}px) -6px 0)` : 'clip-path:inset(-6px 100% -6px 0)'); // shut is wholly shut
  const opened = anim([[0, open(0), S], ...P.map((p, i) => [typing.at[i], open(p), S]), [gone, open(0), S]], open(0));
  const scroll = anim([[0, tf(), S], ...P.map((p, i) => [typing.at[i], tf(-shiftOf(p), 0), S]), [gone, tf(), S]], tf());
  const caretAt = anim([[0, `${HID};${tf()}`, S], ...P.map((p, i) => [typing.at[i], `${VIS};${tf(p - shiftOf(p), 0)}`, S]), [T.send, `${HID};${tf()}`, S]], HID);
  const firstShift = P.findIndex((p) => shiftOf(p) > 0);
  const edge = firstShift < 0 ? '' : g(anim([[0, HID, S], [typing.at[firstShift], VIS, S], [gone, HID, S]], HID), rect(tx - 2, y + 8, 26, h - 16, 0, 'url(#fieldEdge)'));
  b += `<g clip-path="url(#field)">${g(scroll, `<text x="${tx}" y="${f2(FIELD.base)}" font-size="15" class="${opened}">${esc(COPY.ask)}</text>`)}</g>${edge}${g(caretAt, caret(tx + 1.5))}`;
  // The empty field's caret blinks; while typing the caret above holds still at the words' end.
  const pts = [];
  const BLINK = 0.53; // a caret's blink: 530 ms on, 530 ms off
  for (const [a, z] of [[0, T.type], [back, L]]) { for (let t = a; t < z - 0.01; t += BLINK) pts.push([t, Math.round((t - a) / BLINK) % 2 ? HID : VIS, S]); pts.push([z, HID, S]); }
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
// The conversation is a list anchored to the bottom, just above the composer, as in a chat app: a new message enters
// at the bottom with a short, small rise, and the list scrolls up smoothly to make room. Nothing crosses the window,
// and nothing crosses the composer: the list is clipped 8 px above the field (transcript()).
const LIST_BOTTOM = () => FIELD.y - 16;
// The spreadsheet, as a pixel glyph: a header row, then a grid (8 x 6 stitches). On Ada's screen it is the
// program's own small icon. The file card's is the file itself: four rows of cells, two of them yellow, as in the
// sheet Ada made (10 x 10 stitches, 2 px each).
const SHEET = ['########', '########', '#..#...#', '########', '#..#...#', '########'];
const FILE_GRID = ['##########', '##########', '#..#.....#', '##########', '#..#.....#', '##########', '#..#.....#', '##########', '#..#.....#', '##########'];
const FILE_MARKS = FILE_GRID.map((r, j) => (j === 4 || j === 8 ? [...r].map((c) => (c === '.' ? '#' : '.')).join('') : '..........'));
// A bubble's width is a whole number of stitches.
function bubbleBox(lines) { return { w: 2 * Math.ceil((Math.max(...lines.map((l) => tw(l, 15))) + 24) / 2), h: 14 + 22 * lines.length }; }
const enter = (a, z, { dy = 8, from = 0.98, origin = 'center bottom' } = {}) => anim([[0, `${HID};${tf(0, dy, from)}`, S], [a, `${HID};${tf(0, dy, from)}`, M.out], [a + M.enter, `${VIS};${tf()}`, S], [z, `${HID};${tf(0, dy, from)}`, S]], `${HID};${box(origin)}`);
function transcript() {
  const R = T.reset, gone = R + 0.32; // the turn clears in 0.3 s, then everything here is reset, out of sight
  // List coordinates, top to bottom: the day, the question, a 16 px gap, the working indicator or the reply, the file.
  const u = bubbleBox(COPY.askLines), a = bubbleBox(COPY.answer), uy = 28, ux = RIGHT - u.w, slot = uy + u.h + 16;
  const ROW = 28, hs = COPY.answer.map((_, k) => 14 + 22 * (k + 1)), fy = slot + a.h + 6, FH = 72;
  // The list's height over the turn; at each change the list scrolls up by the difference, on `out`, in 0.24 s.
  const heights = [[T.send, slot - 16], [T.awake, slot + ROW], [T.answer, slot + hs[0]], ...T.lineStart.slice(1).map((t, i) => [t, slot + hs[i + 1]]), [T.card, fy + FH]];
  const B = LIST_BOTTOM(), pts = [[0, tf(0, B - heights[0][1]), S]];
  heights.forEach(([t, h], i) => { if (i) pts.push([t, tf(0, B - heights[i - 1][1]), M.out], [t + M.scroll, tf(0, B - h), S]); });
  pts.push([gone + 0.01, tf(0, B - heights[0][1]), S]);
  const scroll = anim(pts, tf(0, B - heights[0][1]));
  const clear = anim([[0, VIS, S], [R, VIS, M.calm], [R + 0.3, HID, S], [gone + 0.02, VIS, S]], VIS);

  // The day, and the question: they enter together on the send's release frame (the field clears at once).
  const day = g(enter(T.send, gone, { dy: 8, from: 1 }), mono(COL.x + COL.w / 2, 14, COPY.time, { anchor: 'middle' }));
  const user = g(enter(T.send, gone, { origin: 'right bottom' }), knit(ux, uy, u.w, u.h, 'var(--ub)') + COPY.askLines.map((l, i) => text(ux + 12, uy + 23 + 22 * i, l)).join(''));

  // The working indicator, where the reply will appear: Ada at work and a quiet status line under a soft shimmer.
  // A new status rolls up a little as the last leaves. The reply replaces it in place.
  const indicator = anim([[0, `${HID};${tf(0, 8)}`, S], [T.awake, `${HID};${tf(0, 8)}`, M.out], [T.awake + M.enter, `${VIS};${tf()}`, S], [T.answer, `${VIS};${tf()}`, M.out], [T.answer + M.chunk, `${HID};${tf()}`, S], [T.answer + M.chunk + 0.01, `${HID};${tf(0, 8)}`, S]], HID);
  const shims = [];
  const labels = COPY.working.map((st, i) => {
    const a0 = T.labels[i] + (i ? 0.1 : 0.05), z = i + 1 < COPY.working.length ? T.labels[i + 1] : T.answer + 1, x = LEFT + 30, y = slot + 19, w = tw(st, 15);
    const id = `shim${i}`;
    shims.push(`<clipPath id="${id}">${text(x, y, st)}</clipPath>`);
    const band = `<g clip-path="url(#${id})"><g class="shim" style="--sw:${Math.round(w + 120)}px">${`<rect x="${f2(x - 60)}" y="${y - 14}" width="60" height="18" fill="url(#shimBand)"/>`}</g></g>`;
    return g(riseIn(a0, z, { dy: 4, d: M.enter, out: M.quick, back: 4 }), text(x, y, st, { fill: ink(0.5) }) + band);
  }).join('');
  const working = g(indicator, mark('lab', 'working', 10, LEFT + 2, slot + 4) + labels);

  // The reply streams in word chunks, each fading in over 0.12 s. Its bubble is laid out again as the text arrives,
  // as a chat app does: as wide as the first line so far, then full width, a line taller as each new line starts.
  const L0 = COPY.answer[0], shapes = [];
  T.chunks.forEach((ch, i) => { if (ch.li === 0) shapes.push([ch.t, 2 * Math.ceil((tw(L0.slice(0, ch.to), 15) + 24) / 2), hs[0]]); });
  T.lineStart.slice(1).forEach((t, i) => shapes.push([t, a.w, hs[i + 1]]));
  const bubble = shapes.map(([t, w, h], i) => g(during(t, i + 1 < shapes.length ? shapes[i + 1][0] : gone), knit(LEFT, slot, w, h, 'var(--bub)'))).join('');
  const bubbleIn = anim([[0, HID, S], [T.answer, HID, M.out], [T.answer + M.chunk, VIS, S], [gone, HID, S]], HID);
  const words = T.chunks.map((ch) => {
    const line = COPY.answer[ch.li], x = LEFT + 12 + tw(line.slice(0, ch.from), 15);
    return g(anim([[0, HID, S], [ch.t, HID, M.out], [ch.t + M.chunk, VIS, S], [gone, HID, S]], HID), text(x, slot + 23 + 22 * ch.li, line.slice(ch.from, ch.to)));
  }).join('');
  const reply = g(bubbleIn, bubble) + words;

  // The file Ada made, after the text: the app's file card, entering as a message does.
  const fw = Math.ceil(66 + Math.max(tw(COPY.file[0], 14, 500), tw(COPY.file[1], 12, 400, true)) + 16);
  const icon = knit(LEFT + 16, fy + 16, 40, 40, 'var(--ok)') + glyph(FILE_GRID, LEFT + 26, fy + 26, 'var(--okI)') + glyph(FILE_MARKS, LEFT + 26, fy + 26, YELLOW); // a pixel sheet, 2 px cells
  const card = g(enter(T.card, gone, { origin: 'left bottom' }), knit(LEFT, fy, fw, FH, 'var(--file)', { edge: 'var(--bd)' }) + icon
    + text(LEFT + 66, fy + 33, COPY.file[0], { size: 14, wt: 500 }) + mono(LEFT + 66, fy + 51, COPY.file[1]));

  const band = `<linearGradient id="shimBand"><stop offset="0" style="stop-color:rgb(var(--i));stop-opacity:0"/><stop offset=".5" style="stop-color:rgb(var(--i));stop-opacity:.85"/><stop offset="1" style="stop-color:rgb(var(--i));stop-opacity:0"/></linearGradient>`;
  // The list ends 8 px above the field, as a chat's list ends at its composer: what is still on its way up (the
  // file card while the list makes room for it, a reply's new line) is cut there and never crosses the field.
  const cut = `<clipPath id="talk"><rect x="${COL.x}" y="0" width="${COL.w}" height="${FIELD.y - 8}"/></clipPath>`;
  return { svg: `<g clip-path="url(#talk)">${g(clear, g(scroll, day + user + working + reply + card))}</g>`, defs: band + shims.join('') + cut };
}

// ---------- Ada's computer, as its screen shows it ----------
// A desktop: a top bar (a paw, the program's name, the clock) over one program at a time. One type size, 12 (the
// labels' size), but for the finished total, which is set in 14: Geist for words, Geist Mono for dates and money.
// Everything is real: Mail's results are the last six receipts, the sheet's rows are all 23, and the sum under them
// is the sum of the rows written so far.
function screen(x, y, w, h) {
  const P = T.panelReset, Z = P + 0.55; // Z: the screen is off again, and everything on it has reset behind that
  const MB = 16, ay = y + MB, H = h - MB, SIZE = 12; // the top bar; then the program's own room, H tall
  const appear = (a) => anim([[0, HID, S], [a, HID, M.out], [a + M.chunk, VIS, S], [Z, HID, S]], HID);
  const rise = (a, dy = 4) => anim([[0, `${HID};${tf(0, dy)}`, S], [a, `${HID};${tf(0, dy)}`, M.out], [a + M.enter, `${VIS};${tf()}`, S], [Z, `${HID};${tf(0, dy)}`, S]], `${HID};${tf(0, dy)}`);
  let b = knit(x, y, w, h, 'var(--screen)', { c: 2, edge: 'var(--bd)' }) + '<g clip-path="url(#screen)">';

  const bezel = b; b = '';
  // The top bar. The program's name changes on the frame its window is halfway in; the clock turns as the work
  // goes on (9:41, 9:42, 9:43: the times the steps are stamped with), so the two minutes are honestly a time-lapse.
  const named = [T.mailUp, T.sheet + M.hand / 2];
  b += rect(x + 1, y + 1, w - 2, MB - 1, 0, ink(0.05)) + glyph(MARKS.paw, x + 7, y + 3, ink(0.7));
  b += g(during(named[0], named[1]), text(x + 24, y + 12, COPY.apps[0], { size: SIZE, wt: 600 })) + g(during(named[1], Z), text(x + 24, y + 12, COPY.apps[1], { size: SIZE, wt: 600 }));
  const clock = (i) => mono(x + w - 7, y + 12, COPY.steps[i][1], { size: SIZE, anchor: 'end', fill: ink(0.8) });
  b += g(anim([[0, VIS, S], [T.clock[0], HID, S], [Z, VIS, S]], VIS), clock(0)) + g(during(T.clock[0], T.clock[1]), clock(1)) + g(during(T.clock[1], Z), clock(2));
  const win = (body) => rect(x + 1, ay, w - 2, H - 1, 0, 'var(--win)') + rect(x + 1, ay, w - 2, 1, 0, ink(0.1)) + body;

  // Mail. Ada types a search into the field, a letter at a time (a clip that steps one letter wider, as the
  // composer's), and the results load top to bottom, the count beside the field keeping up with them.
  const qx = x + 8, qy = ay + 5, qw = w - 84, tx0 = qx + 18;
  let mail = knit(qx, qy, qw, 18, 'var(--screen)', { c: 2, edge: 'var(--bd)' }) + glyph(MARKS.search, qx + 6, qy + 5, 'var(--mf)', 1);
  const chars = [...COPY.query], Pq = chars.map((_, i) => tw(chars.slice(0, i + 1).join(''), SIZE));
  const openTo = (p) => (p ? `clip-path:inset(-4px calc(100% - ${f2(p + 1)}px) -4px 0)` : 'clip-path:inset(-4px 100% -4px 0)');
  const typed = anim([[0, openTo(0), S], ...Pq.map((p, i) => [T.queryAt[i], openTo(p), S]), [Z, openTo(0), S]], openTo(0));
  const caretAt = anim([[0, `${HID};${tf()}`, S], [T.query - 0.12, `${VIS};${tf()}`, S], ...Pq.map((p, i) => [T.queryAt[i], `${VIS};${tf(p, 0)}`, S]), [T.results + 0.3, `${HID};${tf()}`, S]], HID);
  mail += `<text x="${tx0}" y="${qy + 13}" font-size="${SIZE}" class="${typed}">${esc(COPY.query)}</text>` + g(caretAt, `<path d="M${tx0 + 1.5} ${qy + 4}V${qy + 14}"${sty({ stroke: ink(), 'stroke-width': 1 })}/>`);
  fit('the search in its field', tx0 + Pq.at(-1), qx + qw - 6);
  fit('the count beside the field', qx + qw + 6, x + w - 8 - tw(`${RECEIPTS.length} ${COPY.found}`, SIZE, 400, true));
  const counts = COPY.mail.map((_, i) => Math.round(((i + 1) * RECEIPTS.length) / SHOWN)); // the count runs on to all 23
  COPY.mail.forEach(([from, subject, date], i) => {
    const ry = ay + 28 + i * 20, a = T.results + i * T.resultStep;
    mail += g(appear(a), rect(x + 8, ry, w - 16, 1, 0, ink(0.08)) + text(x + 10, ry + 14, from, { size: SIZE, wt: 500 }) + text(x + 104, ry + 14, subject, { size: SIZE, fill: ink(0.6) }) + mono(x + w - 8, ry + 14, date, { size: SIZE, anchor: 'end' }));
    mail += g(i + 1 < counts.length ? during(a, a + T.resultStep) : during(a, Z), mono(x + w - 8, qy + 13, `${counts[i]} ${COPY.found}`, { size: SIZE, anchor: 'end' }));
    fit(`Mail: ${from}`, x + 10 + tw(from, SIZE, 500), x + 98);
    fit(`Mail: ${subject}`, x + 104 + tw(subject, SIZE), x + w - 8 - tw(date, SIZE, 400, true) - 8);
    if (i === SHOWN - 1) fit('Mail’s last result inside the screen', ry + 18, y + h - 2);
  });
  // The screen is lit by then: Mail slides up from the screen's bottom edge into place (a move, not a fade). When
  // the sheet slides over it, it shifts 12 px left and dims underneath.
  const mailWin = anim([[0, `${VIS};${tf()}`, S],
    [T.sheet, `${VIS};${tf()}`, M.glide], [T.sheet + M.hand, `opacity:.4;${tf(-12, 0)}`, S], [T.sheet + M.hand + 0.05, `${VIS};${tf(0, H)}`, S]], `${VIS};${tf(0, H)}`);
  b += g(mailWin, win(mail));

  // The spreadsheet slides in from the right over Mail, and Ada writes the receipts in (BLOCKS): the first three a
  // row at a time, the middle in blocks, the last five a row at a time. The rows being written carry the selection;
  // once the sheet is full it scrolls up, once a block, in a short glide the eye can follow; the sum under the rows
  // changes once a block, when the block's last row is written. A receipt with no date: the cell cursor stops on
  // its empty date cell, then the row is marked yellow, swept from that side. Then the total is marked and the
  // sheet gets its name.
  const ROW = 16, top = ay + 38, foot = top + SHOWN * ROW, cNum = x + 19, cDate = x + 28, cFrom = x + 82, cEnd = x + w - 8;
  const rules = [x + 23.5, x + 76.5, x + 180.5];
  let sheet = knit(x + 8, ay + 4, 14, 14, 'var(--ok)', { c: 2 }) + glyph(SHEET, x + 11, ay + 8, 'var(--okI)', 1); // the program's icon, small
  sheet += g(anim([[0, VIS, S], [T.save, VIS, M.exit], [T.save + M.quick, HID, S], [Z, VIS, S]], VIS), text(x + 28, ay + 15, COPY.untitled, { size: SIZE, wt: 500, fill: ink(0.5) }));
  sheet += g(write(T.save + 0.1, 0.32, Z), text(x + 28, ay + 15, COPY.file[0], { size: SIZE, wt: 500 })) + g(rise(T.save + 0.4), mono(cEnd, ay + 15, COPY.saved, { size: SIZE, anchor: 'end' }));
  sheet += mono(cDate, ay + 33, COPY.columns[0], { size: SIZE }) + mono(cFrom, ay + 33, COPY.columns[1], { size: SIZE }) + mono(cEnd, ay + 33, COPY.columns[2], { size: SIZE, anchor: 'end' });
  sheet += rect(x + 1, top - 1, w - 2, 1, 0, ink(0.12)) + `<path d="${rules.map((rx) => `M${rx} ${ay + 22}V${foot}`).join('')}"${sty({ stroke: ink(0.08), 'stroke-width': 1 })}/>`;
  // The selection: the rows of the block being written, until the next block starts.
  let under = T.blocks.map((bl, i) => g(during(bl.at, i + 1 < T.blocks.length ? T.blocks[i + 1].at : T.total), rect(x + 1, top + bl.from * ROW, w - 2, (bl.to - bl.from) * ROW, 0, ink(0.07)))).join(''), over = '';
  RECEIPTS.forEach(([date, from, cents], i) => {
    const ry = top + i * ROW, a = T.rowAt[i];
    const cells = (on, num = 0.45) => mono(cNum, ry + 12, String(i + 1), { size: SIZE, anchor: 'end', fill: on(num) }) + (date ? mono(cDate, ry + 12, date, { size: SIZE, fill: on() }) : '')
      + text(cFrom, ry + 12, from, { size: SIZE, fill: on() }) + mono(cEnd, ry + 12, money(cents), { size: SIZE, anchor: 'end', fill: on() });
    over += g(write(a, ROW_WRITE, Z), cells(ink));
    if (!date) {
      // The cell cursor on the empty date cell (the program's green, as its icon), then the mark: a yellow band
      // with the row's words in the dark ink that sits on yellow, opened left to right over the plain row.
      const m = T.markAt[i];
      over += g(write(m, 0.26, Z), rect(x + 1, ry, w - 2, ROW, 0, YELLOW) + rect(x + 1, ry, w - 2, 1, 0, 'var(--hlE)') + rect(x + 1, ry + ROW - 1, w - 2, 1, 0, 'var(--hlE)') + cells(onYellow, 0.7));
      over += g(during(a + 0.02, m + 0.26), `<rect x="${rules[0] + 1.25}" y="${ry + 0.75}" width="${rules[1] - rules[0] - 2.5}" height="${ROW - 1.5}"${sty({ fill: 'none', stroke: 'var(--ok)', 'stroke-width': 1.5 })}/>`);
    }
    fit(`sheet: ${from}`, cFrom + tw(from, SIZE), rules[2] - 4);
    fit(`sheet: ${money(cents)}`, rules[2] + 4, cEnd - tw(money(cents), SIZE, 400, true));
  });
  // The sheet's scroll: where the newest block ends, less the rows the screen has room for.
  const offset = (rows) => Math.max(0, rows - SHOWN) * ROW, scrollPts = [[0, tf(), S]];
  T.blocks.forEach((bl) => { if (offset(bl.to) !== offset(bl.from)) scrollPts.push([bl.at, tf(0, -offset(bl.from)), M.out], [bl.at + M.short, tf(0, -offset(bl.to)), S]); });
  const scroll = anim([...scrollPts, [Z, tf(), S]], tf());
  sheet += `<g clip-path="url(#rows)">${g(scroll, under + over)}</g>`;
  // Under the rows: the sum line, and the sum of what is written so far. As the total it is marked (the row swept
  // left to right) and set a size larger and bold, with a 1 px settle: the one number the reply repeats.
  sheet += rect(x + 1, foot, w - 2, 1, 0, ink(0.2)) + g(grow(T.total, 0.36, Z), rect(x + 1, foot + 1, w - 2, H - (foot - ay) - 2, 0, 'var(--sel)')) + text(cFrom, foot + 13, COPY.total, { size: SIZE, wt: 600 });
  const sum = (rows) => mono(cEnd, foot + 13, COPY.count[rows], { size: SIZE, anchor: 'end', fill: ink(), wt: 500 });
  sheet += g(anim([[0, VIS, S], [T.blocks[0].written, HID, S], [Z, VIS, S]], VIS), sum(0));
  T.blocks.forEach((bl, i) => { sheet += g(during(bl.written, i + 1 < T.blocks.length ? T.blocks[i + 1].written : T.total), sum(bl.to)); });
  sheet += g(anim([[0, `${HID};${tf(0, 1)}`, S], [T.total, `${VIS};${tf(0, 1)}`, M.out], [T.total + M.short, `${VIS};${tf()}`, S], [Z, `${HID};${tf(0, 1)}`, S]], HID), mono(cEnd, foot + 14, COPY.count.at(-1), { size: 14, anchor: 'end', fill: ink(), wt: 700 }));
  fit('the total beside its word', cFrom + tw(COPY.total, SIZE, 600) + 8, cEnd - tw(COPY.count.at(-1), 14, 700, true));
  b += g(anim([[0, tf(w, 0), S], [T.sheet, tf(w, 0), M.glide], [T.sheet + M.hand, tf(), S], [Z, tf(w, 0), S]], tf(w, 0)), win(sheet));

  // The entire desktop slides under the bezel before the dog reappears.
  const bg = rect(x+1,y+1,w-2,h-2,0,'var(--soff)');
  const back = T.sleep + M.hand + .04, away = 136;
  const desktop = anim([[0,tf(0,h),S],[T.mailUp,tf(0,h),M.glide],[T.mailUp+M.hand,tf(),S],
    [T.sleep,tf(),M.glide],[T.sleep+M.hand,tf(0,h),S]],tf(0,h));
  b = bezel + bg + g(desktop,b);
  const move=(from,to,t,d,curve)=>stitched(from,to,t,d,curve).map(([a,v,e])=>[a,tf(0,v),e]);
  const slide = anim([[0,tf(),S],...move(0,-6,T.wake,.12,'out'),...move(-6,away,T.eyesOpen+.035,.235,'exit'),
    ...move(away,0,back,.44,'out')],tf());
  const zz = anim([[0,VIS,S],[T.wake,VIS,M.exit],[T.eyesOpen,HID,S],[T.dim,HID,M.out],[T.dim+.18,VIS,S]],VIS);
  const centerX = x + w / 2, centerY = y + h / 2;
  const dog = ada(16, centerX - 48, centerY - 48, { scale: 3, beat: .6, z: false })
    + g(zz, place('lab', centerX + 10, centerY - 32, 1.5, tracks('lab', 'asleep', 16, { beat: .6, part: 'z' })));
  b += `<g transform="translate(${centerX} ${centerY}) scale(0.5) translate(${-centerX} ${-centerY})">${g(slide, dog)}</g></g>`;
  return { svg: b, clip: `<clipPath id="screen"><path d="${ptsD(knitPts(x + 1, y + 1, w - 2, h - 2, 2))}"/></clipPath><clipPath id="rows"><rect x="${x + 1}" y="${top}" width="${w - 2}" height="${SHOWN * ROW}"/></clipPath>` };
}

// ---------- the Activity panel ----------
function panel() {
  const P = T.panelReset, cx = LID.x + LID.w / 2;
  let b = rect(PX, 0, 1, WIN.h, 0, 'var(--bd)');
  // Close: BarkUI's quiet square button, its x a pixel glyph.
  b += knit(WIN.w - 44, 14, 28, 28, 'var(--bg)', { edge: 'var(--bd)' }) + glyph(MARKS.x8, WIN.w - 38, 20, 'var(--mf)');
  b += knit(LID.x, LID.y, LID.w, LID.h, 'var(--bub)', { edge: 'var(--bd)' });
  const scr = screen(SCR.x, SCR.y, SCR.w, SCR.h);
  b += scr.svg;
  b += knit(DECK.x, DECK.y, DECK.w, DECK.h, 'var(--bub)', { c: 2, edge: 'var(--bd)' }) + rect(cx - 22, DECK.y + 1, 44, 3, 0, 'var(--bd)');
  const light = (fill, cls) => `<rect x="${DECK.x + DECK.w - 18}" y="${DECK.y + 5}" width="4" height="2"${cls ? ` class="${cls}"` : ''}${sty({ fill })}/>`;
  const asleep = anim([[0, VIS, S], [T.eyesOpen, HID, S], [T.slept, VIS, S]], VIS);
  b += g(asleep, light(WARM, 'led')) + g(during(T.eyesOpen, T.slept), light('var(--ok)'));
  // Its name, and its state: the state changes on one frame, with the screen: Working as Ada's eyes open, Asleep as
  // they close. Working carries Owner Studio's pending mark, a pixel arc that turns in four drawn quarter steps.
  const cy = 78, wW = tw('Working', 12);
  b += text(PL, cy, 'Computer', { size: 14, wt: 500 }) + g(asleep, text(PR, cy, 'Asleep', { size: 12, fill: 'var(--mf)', anchor: 'end' }));
  const spin = [0, 1, 2, 3].map((q) => `<g class="sp${q ? '' : ' sp0'}" style="animation-delay:-${(4 - q) * 0.12}s">${glyph(turned('arc8', q), Math.round(PR - wW) - 13, cy - 8, 'var(--pr)', 1)}</g>`).join('');
  b += g(during(T.eyesOpen, T.slept), spin + text(PR, cy, 'Working', { size: 12, fill: 'var(--mf)', anchor: 'end' }));
  fit('the computer’s name before its state', PL + tw('Computer', 14, 500), PR - wW - 13 - 12);
  const wA = tw('Activity', 14, 500), wL = tw('Library', 14), chip = 18, ty = 34, lx = Math.round(PL + wA + 20), chx = Math.round(lx + wL + 6);
  const cut = (v) => `clip-path:inset(0 ${v}px 0 0)`;
  b += text(PL, ty, 'Activity', { size: 14, wt: 500 }) + rect(PL, ty + 6, Math.round(wA), 2, 0, 'var(--pr)') + text(lx, ty, 'Library', { size: 14, fill: 'var(--mf)' })
    + g(anim([[0, cut(chip), S], ...stitched(chip, 0, T.library, M.base, 'out').map(([t, v, e]) => [t, cut(v), e]), ...stitched(0, chip, P + 0.35, M.base, 'exit').map(([t, v, e]) => [t, cut(v), e])], cut(chip)),
      knit(chx, ty - 12, chip, 16, 'var(--pr)', { c: 2 }) + mono(chx + chip / 2, ty - 1, '1', { size: 12, fill: 'var(--pf)', anchor: 'middle', wt: 500 }));
  fit('the tabs inside the panel', chx + chip, PR);
  // What Ada did: as each step completes its pixel check is drawn a stitch at a time, left to right, its words are
  // written, and its time arrives.
  const sy = DECK.y + 51;
  b += mono(PL, sy, 'Activity log');
  // Before the first step there is nothing to list, and the list says so; the words leave as the first check starts
  // and are back once the steps have cleared.
  b += g(anim([[0, `${VIS};${tf()}`, S], [T.step[0] - M.quick, `${VIS};${tf()}`, M.exit], [T.step[0], `${HID};${tf(0, -4)}`, S], [P + 0.7, `${HID};${tf(0, 4)}`, M.out], [P + 0.7 + M.base, `${VIS};${tf()}`, S]], VIS),
    text(PL, sy + 30, COPY.idle, { size: 14, fill: 'var(--mf)' }));
  COPY.steps.forEach(([words, time], i) => {
    const y = sy + 30 + i * 32, a = T.step[i], z = P + 0.62; // z: hidden again, after the clear
    const reveal = anim([[0, 'clip-path:inset(0 16px 0 0)', S], ...stitched(16, 0, a, M.base, 'out').map(([tt, v, e]) => [tt, `clip-path:inset(0 ${v}px 0 0)`, e]), [z, 'clip-path:inset(0 16px 0 0)', S]], 'clip-path:inset(0 16px 0 0)');
    const check = g(reveal, glyph(MARKS.check8, PL + 2, y - 12, 'var(--ok)'));
    const said = g(write(a + 0.12, 0.36, z), text(PL + 26, y, words, { size: 14 }));
    const stamp = g(riseIn(a + 0.12 + 0.36, z, { dy: 4, out: 0.01 }), mono(PR, y, time, { anchor: 'end' }));
    // Level 3: a dotted line down the steps, as Owner Studio's tree, drawn down to each step as it completes.
    const tree = LEVEL >= 3 && i ? g(anim([[0, 'clip-path:inset(0 0 100% 0)', S], [a - 0.1, 'clip-path:inset(0 0 100% 0)', M.out], [a, 'clip-path:inset(0 0 0 0)', S], [z, 'clip-path:inset(0 0 100% 0)', S]], 'clip-path:inset(0 0 100% 0)'),
      `<path d="M${PL - 4.5} ${y - 30}V${y - 6}"${sty({ stroke: 'var(--in)', 'stroke-width': 1, 'stroke-dasharray': '1 3' })}/>`) : '';
    // The steps clear right to left, newest first, once the conversation has gone.
    const clear = anim([[0, OPEN, S], [P + 0.08 * (2 - i), OPEN, M.exit], [P + 0.3 + 0.08 * (2 - i), SHUT, S], [z + 0.03, OPEN, S]], OPEN);
    b += g(clear, check + said + stamp) + tree;
    fit(`step: ${words}`, PL + 26 + tw(words, 14), PR - tw(time, 12, 400, true) - 8);
    if (i === 2) fit('the steps inside the window', y + 8, WIN.h - 12);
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
const DESC = "Ada wakes inside the display and dives down. Mail slides up. The Labrador finds 23 November receipts and writes them into a spreadsheet, marking two missing dates yellow. The reply attaches november.xlsx with a total of $2,384.50. The spreadsheet slides away and the dog sleeps alone in the center of the display. Reduced motion shows the completed turn." ;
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
@keyframes shim{0%{transform:translateX(0)}100%{transform:translateX(var(--sw))}}.shim{animation:shim 1.8s linear infinite}
@keyframes sp{0%{opacity:1}25.5%,100%{opacity:0}}.sp{opacity:0;animation:sp .48s step-end infinite}
@keyframes led{0%{opacity:1}50%{opacity:.35}}.led{animation:led ${Z_CYCLE}s step-end infinite}
text{font-family:Geist,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;fill:rgb(var(--i))}.mo{font-family:"Geist Mono",ui-monospace,"SF Mono",Menlo,monospace}.num,.mo{font-variant-numeric:tabular-nums}
${BODY.css}
@media (prefers-reduced-motion:reduce){.t{animation-delay:-${T.still}s!important;animation-play-state:paused!important}.fx,.mv,.fr{animation:none!important}.fr:not([data-still]){opacity:0}.mv{transform:var(--st)}.fx{opacity:var(--so)}.sp{animation:none!important}.shim{animation:none!important}.led{animation:none!important}.sp0{opacity:1}}
</style>
<defs>${BODY.defs}</defs>
${BODY.svg}
</svg>
`;
}

export const FILES = { light: 'docs/images/brand/hero-light.svg', dark: 'docs/images/brand/hero-dark.svg', auto: 'docs/images/hero.svg' };
export function heroSvgs() {
  need.clear(); fits.length = 0; BODY = null;
  const out = {
    light: wrap(`svg{${vars('light')}}`),
    dark: wrap(`svg{${vars('dark')}}`),
    auto: wrap(`svg{${vars('light')}}\n@media (prefers-color-scheme:dark){svg{${vars('dark')}}}`),
  };
  const missing = [...need].filter((k) => WIDTHS[k] === undefined && OFFLINE[k] === undefined);
  const offline = [...need].filter((k) => WIDTHS[k] === undefined && OFFLINE[k] !== undefined); // not yet measured in Chrome
  if (!missing.length) for (const [what, end, limit] of fits) if (end > limit + 0.01) throw new Error(`${what} does not fit: it ends at ${f2(end)}, the limit is ${f2(limit)}`);
  return { ...out, need: [...need], missing, offline };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = heroSvgs();
  if (r.missing.length) { console.error(`${r.missing.length} strings have no measured width: run node scripts/hero/measure-text.mjs (Chrome), or node scripts/hero/measure-offline.mjs`); process.exit(1); }
  if (r.offline.length) console.log(`${r.offline.length} of ${r.need.length} widths are offline ones (scripts/hero/text-widths-offline.json): run node scripts/hero/measure-text.mjs where Chrome is allowed`);
  for (const t of ['light', 'dark', 'auto']) { writeFileSync(path(FILES[t]), r[t]); console.log(`${FILES[t]}  ${Buffer.byteLength(r[t]).toLocaleString('en')} bytes`); }
}
