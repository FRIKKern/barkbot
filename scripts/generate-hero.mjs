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
// - The face: Geist, BarkUI's interface font (Barkpark js/packages/barkui/fonts), embedded as a data URI so every
//   viewer sets the same widths. Licence: scripts/hero/Geist-OFL.txt. Widths: scripts/hero/text-widths.json,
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

const { A, ART, KF, frame, trackHTML } = createRequire(import.meta.url)('./marks/marks.cjs');
const FONT = readFileSync(path('scripts', 'hero', 'Geist-var-latin.woff2')).toString('base64');
const WIDTHS_FILE = path('scripts', 'hero', 'text-widths.json');

// ---------- the words ----------
export const COPY = {
  bot: 'Ada',
  time: 'Today 9:41',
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
// panel (300 ms). Curves: Barkbot's own (app/src/styles): `out` settles (unread dot, details), `bubble` is the
// transcript's bubble-in, `travel` is the panel's (--ease-panel), `pop` is the working mark's spring. `exit` and
// `calm` are ours: leaving speeds up, the reset moves both ways.
export const MOTION = {
  quick: 0.15, short: 0.18, base: 0.28, panel: 0.3,
  travel: 0.64, settle: 0.16, // the question's flight from the composer, then its last 3 px
  frame: 0.12, // one stitched frame of a mark's wake or sleep
  out: 'cubic-bezier(.22,1,.36,1)', bubble: 'cubic-bezier(.23,1,.32,1)', travelEase: 'cubic-bezier(.2,0,0,1)',
  pop: 'cubic-bezier(.34,1.56,.64,1)', exit: 'cubic-bezier(.5,0,.75,0)', calm: 'cubic-bezier(.65,0,.35,1)',
  write: 'cubic-bezier(.3,0,.2,1)', // a line written in reading direction: starts briskly, ends gently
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
const vars = (t) => Object.entries(THEME[t]).map(([k, v]) => `${k}:${v}`).join(';');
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
function tw(s, size, wt = 400) {
  const k = `${size}/${wt}/${s}`;
  need.add(k);
  return WIDTHS[k] ?? s.length * size * 0.55;
}
const f2 = (v) => +(+v).toFixed(2);
const sty = (o) => { const s = Object.entries(o).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => `${k}:${v}`).join(';'); return s ? ` style="${s}"` : ''; };
// A line of text on a baseline. Weights: 400 body, 500 names. Sizes: 9 (the tiny screen), 12, 13, 14, 15, 17.
function text(x, y, s, { size = 15, wt = 400, fill, anchor, cls } = {}) {
  tw(s, size, wt);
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

// ---------- the turn, derived: each moment follows from the one before ----------
export const L = 22;
const typing = (() => { // a person's pace, a letter at a time: quicker inside words, a breath at each space
  let seed = 11, t = 0.6;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const at = [...COPY.ask].map((c) => { const now = t; t += 0.026 + rnd() * 0.02 + (c === ' ' ? 0.026 : 0); return +now.toFixed(3); });
  return { at, end: +t.toFixed(3) };
})();
export const T = (() => {
  const t = { type: typing.at[0], typeEnd: typing.end };
  t.send = t.typeEnd + 0.3;                    // a beat to read it over, then send
  t.landed = t.send + M.travel + M.settle;     // the question in place
  t.wake = t.send + 0.45;                      // Ada notices while it lands: blink, open, wide
  t.awake = t.wake + 3 * M.frame;              // and starts work
  t.screenOn = t.wake + M.frame;               // its computer wakes with it
  t.scan = t.screenOn + 0.5; t.scanStep = 0.26; // Mail, a message at a time
  t.step = [];
  t.step[0] = t.scan + 6 * t.scanStep + 0.1;   // found them
  t.sheet = t.step[0] + 0.3;                   // the spreadsheet opens
  t.rows = t.sheet + 0.45; t.rowStep = 0.22; t.cellStep = 0.05;
  t.step[1] = t.rows + 7 * t.rowStep + 2 * t.cellStep + M.base + 0.05; // read them all
  t.yellow = [t.step[1] + 0.25, t.step[1] + 0.5]; // the two undated rows mark themselves
  t.total = t.step[1] + 0.9; t.countStep = 0.1; // the sum line draws, then the sum counts up
  t.step[2] = t.total + 0.2 + COPY.count.length * t.countStep + 0.1; // made the file
  t.labels = [t.awake, t.step[0], t.step[1]];
  t.answer = t.step[2] + 0.5;                  // the working line hands over to the reply
  t.lines = []; let at = t.answer + 0.14; // writing starts while the bubble settles
  for (const l of COPY.answer) { const d = +(0.22 + tw(l, 15) / 700).toFixed(3); t.lines.push([at, d]); at += d + 0.08; }
  t.card = at;                                 // the file slides out from under the reply
  t.library = t.card + 0.3;                    // and lands in Library
  t.sleep = t.card + 1.2;                      // work done: Ada goes back to sleep
  t.slept = t.sleep + 2 * M.frame;
  t.still = 18;                                // reduced motion: the finished turn
  t.reset = 20;                                // the turn clears, calmly, newest last
  return t;
})();
if (T.slept + 1 > T.still || T.still + 1 > T.reset || T.reset + 1.5 > L) throw new Error('the turn does not fit the loop');

// ---------- the timeline ----------
const pct = (s) => `${+((Math.min(Math.max(s, 0), L) / L) * 100).toFixed(3)}%`;
const EPS = 0.002;
let css = [], n = 0;
// One element's track over the loop: [time, declarations, easing to the next point].
function anim(points, base) {
  const name = `t${(n++).toString(36)}`;
  const pts = [...points].sort((p, q) => p[0] - q[0]);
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
// Shown from a to b, switched: a stitched frame, a stepped count.
const during = (a, b) => anim([[0, HID], [a - EPS, HID], [a, VIS], [b - EPS, VIS], [b, HID]], HID);
const OPEN = 'clip-path:inset(0 0 0 0)', SHUT = 'clip-path:inset(0 100% 0 0)', SHUT_L = 'clip-path:inset(0 0 0 100%)';
// Written in reading direction: a clip opens left to right from a over d; it shuts again (hidden) at z.
const write = (a, d, z) => anim([[0, SHUT], [a, SHUT, M.write], [a + d, OPEN], [z - EPS, OPEN], [z, SHUT]], SHUT);
// Grows from its left edge (a cell filling, a band marking): scaleX 0 -> 1, back to 0 (hidden) at z.
const grow = (a, d, z, ease = M.out) => anim([[0, tf(0, 0, 0, 1)], [a, tf(0, 0, 0, 1), ease], [a + d, tf()], [z - EPS, tf()], [z, tf(0, 0, 0, 1)]], `${tf(0, 0, 0, 1)};${box('left center')}`);
// Rises into place from dy below at a (a label, a time, a count), leaves up by -dy at z over `out`.
function riseIn(a, z, { dy = 4, d = M.base, out = M.short, back = dy } = {}) {
  const pts = [[0, `${HID};${tf(0, dy)}`], [a, `${HID};${tf(0, dy)}`, M.out], [a + d, `${VIS};${tf()}`]];
  if (z !== undefined) pts.push([z, `${VIS};${tf()}`, M.exit], [z + out, `${HID};${tf(0, -back)}`], [Math.min(z + out + 0.05, L), `${HID};${tf(0, dy)}`]);
  return anim(pts, `${HID};${tf(0, dy)}`);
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
const WORK_PACE = 1.5; // working runs half again as slow as in the app's 20 px line, as the flock does
const KNOCK_REST = 3; // the waiting corgi rests 3 s more between its two hops: 5.96 s a knock, not 2.96
const at = (k, x, y, scale, body) => `<g transform="translate(${x} ${y})${scale !== 1 ? ` scale(${scale})` : ''}" style="${botStyle(k)}">${body}</g>`;
const isZ = (state, tr) => Boolean(state === 'asleep' && tr.fx && tr.slots?.length > 2);
// One bot in one state: its tracks from the engine. part: 'all', 'body' (no z's) or 'z' (only the z's).
function tracks(k, state, N, { beat = 0, part = 'all' } = {}) {
  return A[k].draw(state, N).filter((tr) => part === 'all' || (part === 'z') === isZ(state, tr)).map((tr) => {
    const t = { ...tr, slots: tr.slots && tr.slots.map((s) => ({ ...s })) };
    if (state === 'working' && t.slots) for (const s of t.slots) s.d = +(s.d * WORK_PACE).toFixed(3);
    if (isZ(state, t)) t.stillSlot = 2; // the z's hold two stitches up, clear of the head
    if (state === 'waiting' && t.slots && t.slots.length > 4) t.slots[0].d = +(t.slots[0].d + KNOCK_REST).toFixed(3);
    if (state === 'waiting' && !t.slots && t.fx) t.fx = [t.fx[0], 2.96 + KNOCK_REST];
    t.delay = +((t.delay || 0) + beat).toFixed(3);
    if (t.fx && t.fxDelay == null) t.fxDelay = t.delay;
    return runs(trackHTML(t, 0, 0, 0));
  }).join('');
}
const mark = (k, state, N, x, y, { scale = 1, beat = 0 } = {}) => at(k, x, y, scale, tracks(k, state, N, { beat }));
// One still frame of Ada: the stitched in-betweens of waking and falling asleep.
const adaFrame = (N, eyes) => runs(trackHTML({ frames: [frame(ART.lab[N], N, { eyes, parts: eyes === 'closed' ? {} : { tongue: 1 } })] }, 0, 0, 0));
// Ada over the turn, wherever it is drawn. Waking: closed -> half open -> open -> wide, a frame each, the z's lifting
// away; then working. Falling asleep: open -> half open -> closed, the z's rising back. All four Adas together.
function ada(N, x, y, { scale = 1, beat = 0, z = true } = {}) {
  const asleep = anim([[0, VIS], [T.wake - EPS, VIS], [T.wake, HID], [T.slept - EPS, HID], [T.slept, VIS]], VIS);
  let b = g(asleep, at('lab', x, y, scale, tracks('lab', 'asleep', N, { beat, part: 'body' })));
  [['blink', T.wake], ['open', T.wake + M.frame], ['wide', T.wake + 2 * M.frame], ['open', T.sleep], ['blink', T.sleep + M.frame]]
    .forEach(([eyes, a]) => { b += g(during(a, a + M.frame), at('lab', x, y, scale, adaFrame(N, eyes))); });
  b += g(during(T.awake, T.sleep), at('lab', x, y, scale, tracks('lab', 'working', N, { beat })));
  if (z) {
    const lift = 8 * scale;
    const zs = anim([[0, `${VIS};${tf()}`], [T.wake, `${VIS};${tf()}`, M.exit], [T.wake + 0.4, `${HID};${tf(0, -lift)}`],
      [T.slept, `${HID};${tf(0, lift / 2)}`, M.out], [T.slept + 0.5, `${VIS};${tf()}`]], VIS);
    b += g(zs, at('lab', x, y, scale, tracks('lab', 'asleep', N, { beat, part: 'z' })));
  }
  return b;
}

// ---------- the parts ----------
function shadow() {
  // Calm depth without a blur filter (a filter repaints with every frame): eight faint steps out from the window,
  // each 4 px wider and 1.5 px lower, so the light falls from above. The widest reaches the picture's edge.
  let b = '';
  for (let i = 8; i >= 1; i--) {
    const s = i * 4;
    b += `<rect x="${WIN.x - s / 2}" y="${WIN.y - s / 2 + i * 1.5}" width="${WIN.w + s}" height="${WIN.h + s}" rx="${WIN.r + s / 2}" style="fill:rgb(0 0 0 / var(--sh))"/>`;
  }
  return b;
}

function rail() {
  let b = `<path d="${rr(0, 0, RAIL, WIN.h, [WIN.r, 0, 0, WIN.r])}" style="fill:var(--rail)"/>`;
  b += rect(RAIL - 0.5, 0, 0.5, WIN.h, 0, ink(0.06));
  const tile = (i) => 16 + i * 56;
  b += rect(12, tile(0), 48, 48, 12, ink(0.08));
  b += ada(16, 20, tile(0) + 8, { beat: 1.2 });
  b += mark('corgi', 'waiting', 16, 20, tile(1) + 8, { beat: 0 });
  b += mark('pug', 'asleep', 16, 20, tile(2) + 8, { beat: 2.3 });
  b += mark('frog', 'asleep', 16, 20, tile(3) + 8, { beat: 0.4 });
  b += mark('snail', 'away', 16, 20, tile(4) + 8, { beat: 3.1 });
  const fy = WIN.h - 88; // foot: new bot, and you
  b += line(`M30 ${fy}h12M36 ${fy - 6}v12`, ink(0.64), 1.5);
  b += `<circle cx="36" cy="${WIN.h - 36}" r="16" style="fill:var(--me)"/><circle cx="36" cy="${WIN.h - 39}" r="5.5" style="fill:var(--meI)"/><path d="M26.5 ${WIN.h - 24}c2.5-6.5 16.5-6.5 19 0" style="fill:var(--meI)"/>`;
  return b;
}

function header() {
  const name = COPY.bot, w = Math.round(12 + 20 + 8 + tw(name, 14, 500) + 14);
  const x = COL.x + 16;
  return rect(x, 12, w, 32, 16, 'var(--raised)') + ring(x, 12, w, 32, 16, 0.06) + ada(10, x + 12, 18, { z: false }) // inside the pill: no z's
    + text(x + 40, 33, name, { size: 14, wt: 500 }) + text(COL.x + COL.w / 2, 76, COPY.time, { size: 12, fill: ink(0.54), anchor: 'middle' });
}

// ---------- the composer: + , the words, the mic, the voice button that turns into send (composer.css) ----------
const FIELD = (() => { const x = COL.x + 16, w = COL.w - 32, h = 44, y = WIN.h - 16 - h; return { x, y, w, h, cy: y + h / 2, tx: x + 44, room: w - 44 - 80 }; })();
function composer() {
  const { x, y, w, h, cy, tx, room } = FIELD;
  let b = rect(x, y, w, h, 22, 'var(--raised)') + ring(x, y, w, h, 22, 0.22); // focused the whole time, as after a send
  b += `<circle cx="${x + 22}" cy="${cy}" r="14"${sty({ fill: ink(0.04) })}/>` + line(`M${x + 16} ${cy}h12M${x + 22} ${cy - 6}v12`, ink(0.66));
  // The placeholder goes the moment a letter is typed (as an input does) and rises back once the words have left.
  const back = T.send + M.quick;
  b += g(anim([[0, `${VIS};${tf()}`], [T.type - EPS, `${VIS};${tf()}`], [T.type, `${HID};${tf(0, 4)}`], [back, `${HID};${tf(0, 4)}`, M.out], [back + M.base, `${VIS};${tf()}`]], VIS),
    text(tx, cy + 5.4, COPY.placeholder, { fill: ink(0.36) }));
  // The words, a letter at a time: one line of text, opened by a clip that steps one letter wider each time, scrolled
  // left under a soft edge once it is longer than the field, with the caret at its end. Three stepped tracks; the
  // widths are each prefix's own, measured. Everything holds until the send has carried the words away.
  const chars = [...COPY.ask], S = 'step-end', gone = T.send + M.quick;
  const P = chars.map((_, i) => tw(chars.slice(0, i + 1).join(''), 15)), shiftOf = (p) => Math.max(0, p - room);
  const open = (p) => `clip-path:inset(-6px calc(100% - ${f2(p + 1)}px) -6px 0)`;
  const opened = anim([[0, open(0)], ...P.map((p, i) => [typing.at[i], open(p), S]), [gone, open(0)]], open(0));
  const scroll = anim([[0, tf()], ...P.map((p, i) => [typing.at[i], tf(-shiftOf(p), 0), S]), [gone, tf()]], tf());
  const caretAt = anim([[0, `${HID};${tf()}`], ...P.map((p, i) => [typing.at[i], `${VIS};${tf(p - shiftOf(p), 0)}`, S]), [gone, `${HID};${tf()}`]], HID);
  const firstShift = P.findIndex((p) => shiftOf(p) > 0);
  const edge = firstShift < 0 ? '' : g(anim([[0, HID], [typing.at[firstShift], VIS, S], [gone, HID]], HID), rect(tx - 2, y + 8, 26, h - 16, 0, 'url(#fieldEdge)'));
  const typed = `<g clip-path="url(#field)">${g(scroll, `<text x="${tx}" y="${f2(cy + 5.4)}" font-size="15" class="${opened}">${esc(COPY.ask)}</text>`)}</g>${edge}${g(caretAt, caret(tx + 1.5))}`;
  // At the send the words leave upwards, toward the bubble that carries them.
  b += g(anim([[0, `${VIS};${tf()}`], [T.send, `${VIS};${tf()}`, M.exit], [T.send + M.quick, `${HID};${tf(0, -8)}`], [T.send + M.quick + EPS, `${VIS};${tf()}`]], VIS), typed);
  // The empty field's caret blinks; while typing it holds still at the end of the words (above).
  const idle = [[0, T.type], [T.send + M.quick, L]];
  const pts = [];
  for (const [a, z] of idle) { for (let t = a; t < z - EPS; t += 0.5) pts.push([t, Math.round((t - a) / 0.5) % 2 ? HID : VIS]); pts.push([z - EPS, HID]); }
  b += g(anim(pts, VIS), caret(tx - 1));
  const mx = x + w - 58, vx = x + w - 22;
  b += `<rect x="${mx - 2.75}" y="${cy - 6.5}" width="5.5" height="9" rx="2.75"${sty({ fill: 'none', stroke: ink(0.66), 'stroke-width': 1.3 })}/>` + line(`M${mx - 5} ${cy - 0.5}c0 5.5 10 5.5 10 0M${mx} ${cy + 4.5}v2`, ink(0.66));
  b += `<circle cx="${vx}" cy="${cy}" r="14"${sty({ fill: ink(0.9) })}/>`;
  // Voice <-> send: the app's own swap (scale 0.5 and back, 0.2 s).
  const swap = (a, z, on) => anim(on ? [[0, `${HID};${tf(0, 0, 0.5)}`], [a, `${HID};${tf(0, 0, 0.5)}`, M.out], [a + 0.2, `${VIS};${tf()}`], [z, `${VIS};${tf()}`, M.out], [z + 0.2, `${HID};${tf(0, 0, 0.5)}`]]
    : [[0, `${VIS};${tf()}`], [a, `${VIS};${tf()}`, M.out], [a + 0.2, `${HID};${tf(0, 0, 0.5)}`], [z, `${HID};${tf(0, 0, 0.5)}`, M.out], [z + 0.2, `${VIS};${tf()}`]], box('center'));
  b += g(swap(T.type, T.send, false), line(`M${vx - 6} ${cy - 2}v4M${vx - 3} ${cy - 5}v10M${vx} ${cy - 7}v14M${vx + 3} ${cy - 4.5}v9M${vx + 6} ${cy - 2}v4`, 'var(--bg)', 1.8));
  b += g(swap(T.type, T.send, true), line(`M${vx} ${cy + 6}V${cy - 6}M${vx - 5} ${cy - 1}L${vx} ${cy - 6}L${vx + 5} ${cy - 1}`, 'var(--bg)', 2));
  return b;
}
const caret = (x) => `<path d="M${f2(x)} ${FIELD.cy - 9}V${FIELD.cy + 9}"${sty({ stroke: ink(), 'stroke-width': 1.5 })}/>`;

// ---------- the conversation ----------
const LEFT = COL.x + 16, RIGHT = COL.x + COL.w - 16;
function bubbleBox(lines) { return { w: Math.ceil(Math.max(...lines.map((l) => tw(l, 15))) + 24), h: 14 + 22 * lines.length }; }
function transcript() {
  const R = T.reset;
  // The question: it rises out of the composer where it was typed, flies to its place and settles.
  const u = bubbleBox(COPY.askLines), uy = 92, ux = RIGHT - u.w;
  const dx = FIELD.tx - 12 - ux, dy = FIELD.y - (uy + u.h);
  const fly = anim([[0, tf(dx, dy, 0.96)], [T.send, tf(dx, dy, 0.96), M.travelEase], [T.send + M.travel, tf(0, -3)], [T.send + M.travel + 0.001, tf(0, -3), M.out], [T.landed, tf()],
    [R, tf(), M.exit], [R + 0.42, tf(0, -12)], [R + 0.43, tf(dx, dy, 0.96)]], `${tf(dx, dy, 0.96)};${box('left bottom')}`);
  const show = anim([[0, HID], [T.send, HID], [T.send + 0.1, VIS], [R, VIS, M.exit], [R + 0.42, HID]], HID);
  const user = g(fly, g(show, rect(ux, uy, u.w, u.h, 18, 'var(--ub)') + ring(ux, uy, u.w, u.h, 18, 0.06) + COPY.askLines.map((l, i) => text(ux + 12, uy + 23 + 22 * i, l)).join('')));

  const yWork = uy + u.h + 16;
  // The working line: the app's own entrance (row 0.92 -> 1 in 0.18 s; its label 4 px up, 0.22 s later), then each
  // new label rises in as the last one leaves upward: forward is up. It hands over to the reply by the app's exit.
  const row = anim([[0, `${HID};${tf(0, 0, 0.92)}`], [T.awake, `${HID};${tf(0, 0, 0.92)}`, M.out], [T.awake + M.short, `${VIS};${tf()}`],
    [T.answer - 0.14, `${VIS};${tf()}`, M.out], [T.answer, `${HID};${tf(0, 0, 0.92)}`]], `${HID};${box('left center')}`);
  const labels = COPY.working.map((s, i) => {
    const a = T.labels[i] + (i ? M.short : 0.22), z = i + 1 < COPY.working.length ? T.labels[i + 1] : T.answer + 1; // the next rises once this one has left
    return g(riseIn(a, z, { dy: i ? 6 : 4, back: 6 }), text(LEFT + 30, yWork + 22, s, { fill: ink(0.54) }));
  }).join('');
  const working = g(row, mark('lab', 'working', 10, LEFT + 2, yWork + 6) + labels);

  // The working line widens into the reply: a bubble as wide as the line and one line tall appears under it as the
  // line leaves, opens to its full width, and grows a line, with its rounded corners, as each new line is written.
  const a = bubbleBox(COPY.answer), ay = yWork;
  const w0 = Math.round(30 + tw(COPY.working.at(-1), 15) + 12);
  const shape = (w, k) => `clip-path:inset(0 ${f2(a.w - w)}px ${a.h - (14 + 22 * k)}px 0 round 18px)`;
  const grow3 = anim([[0, shape(w0, 1)], [T.answer, shape(w0, 1), M.out], [T.answer + 0.36, shape(a.w, 1)],
    ...T.lines.slice(1).flatMap(([s0], i) => [[s0 - 0.05, shape(a.w, i + 1), M.out], [s0 - 0.05 + M.base, shape(a.w, i + 2)]]), [R + 0.6, shape(a.w, 3)], [R + 0.61, shape(w0, 1)]], shape(w0, 1));
  const grows = anim([[0, `${HID};${tf()}`], [T.answer, `${HID};${tf()}`], [T.answer + 0.12, `${VIS};${tf()}`],
    [R + 0.12, `${VIS};${tf()}`, M.exit], [R + 0.54, `${HID};${tf(0, -12)}`], [R + 0.55, `${HID};${tf()}`]], HID);
  const words = COPY.answer.map((l, i) => g(write(T.lines[i][0], T.lines[i][1], R + 0.6), text(LEFT + 12, ay + 23 + 22 * i, l))).join('');
  const reply = g(grows, g(grow3, rect(LEFT, ay, a.w, a.h, 18, 'var(--bub)') + ring(LEFT, ay, a.w, a.h, 18, 0.06) + words));

  // The file Ada made: the app's file card (cards.css: radius 22, 72 tall, 16 in, 40 icon, 14/500 and 13). It slides
  // down out from under the reply (drawn first, so the reply covers it until it is clear).
  const fy = ay + a.h + 6, fw = 236, lift = 80; // lifted 80 it lies wholly under the reply
  if (fw > a.w || 72 > a.h - 2) throw new Error('the file card must fit under the reply');
  const slide = anim([[0, `${HID};${tf(0, -lift)}`], [T.card - EPS, `${HID};${tf(0, -lift)}`], [T.card, `${VIS};${tf(0, -lift)}`, M.travelEase], [T.card + 0.5, `${VIS};${tf()}`],
    [R + 0.24, `${VIS};${tf()}`, M.exit], [R + 0.66, `${HID};${tf(0, -12)}`], [R + 0.67, `${HID};${tf(0, -lift)}`]], HID);
  const icon = rect(LEFT + 16, fy + 16, 40, 40, 10, 'var(--ok)') + line(`M${LEFT + 26} ${fy + 28}h20M${LEFT + 26} ${fy + 36}h20M${LEFT + 26} ${fy + 44}h20M${LEFT + 34} ${fy + 24}v24`, 'var(--okI)', 1.5);
  const card = g(slide, rect(LEFT, fy, fw, 72, 22, 'var(--file)') + ring(LEFT, fy, fw, 72, 22, 0.12) + icon
    + text(LEFT + 66, fy + 33, COPY.file[0], { size: 14, wt: 500 }) + text(LEFT + 66, fy + 51, COPY.file[1], { size: 13, fill: ink(0.66) }));
  return card + user + working + reply;
}

// The loop's reset: the conversation lifts away top first, then the panel clears, newest first.
const RESET_PANEL = 0.45;

// ---------- Ada's computer, as its screen shows it ----------
function screen(x, y, w, h) {
  const R = T.reset + RESET_PANEL; // the panel clears after the conversation
  let b = rect(x, y, w, h, 6, 'var(--screen)') + ring(x, y, w, h, 6, 0.08);
  // Asleep: Ada's face (the app draws the bot's face there while it sleeps). It lifts away as the screen wakes and
  // rises back once the turn has cleared.
  const face = anim([[0, `${VIS};${tf()}`], [T.screenOn, `${VIS};${tf()}`, M.exit], [T.screenOn + M.base, `${HID};${tf(0, -8)}`],
    [R + 0.45, `${HID};${tf(0, 6)}`, M.out], [R + 0.45 + 0.36, `${VIS};${tf()}`]], VIS);
  b += g(face, mark('lab', 'asleep', 16, x + w / 2 - 16, y + h / 2 - 14, { beat: 0.6 }));
  const bar = (title) => rect(x + 1, y + 1, w - 2, 15, 0, ink(0.04)) + `<circle cx="${x + 9}" cy="${y + 8.5}" r="2"${sty({ fill: ink(0.2) })}/><circle cx="${x + 16}" cy="${y + 8.5}" r="2"${sty({ fill: ink(0.2) })}/>` + text(x + w / 2, y + 12, title, { size: 9, fill: ink(0.54), anchor: 'middle' });
  const win = (body) => rect(x + 1, y + 1, w - 2, h - 2, 5, 'var(--screen)') + body;
  // Mail: the window rises in as the computer wakes; a selection steps down the list a message at a time, and each
  // receipt it passes gets its clip.
  const hits = [0, 2, 3, 5];
  let mail = bar('Mail');
  const sel = anim([[0, `${HID};${tf()}`], [T.scan - EPS, `${HID};${tf()}`], ...[0, 1, 2, 3, 4, 5].map((i) => [T.scan + i * T.scanStep, `${VIS};${tf(0, i * 15)}`, 'step-end']),
    [T.step[0], `${VIS};${tf(0, 75)}`, M.out], [T.step[0] + M.base, `${HID};${tf(0, 75)}`]], HID);
  mail += g(sel, rect(x + 3, y + 19, w - 6, 13, 3, ink(0.07)));
  for (let i = 0; i < 6; i++) {
    const ry = y + 24 + i * 15;
    mail += rect(x + 10, ry, 34 + ((i * 11) % 18), 4, 1, ink(0.32)) + rect(x + 64, ry, 70 + ((i * 23) % 40), 4, 1, ink(0.16));
    if (hits.includes(i)) {
      const a = T.scan + i * T.scanStep + 0.08;
      mail += g(anim([[0, `${HID};${tf(0, 0, 0.4)}`], [a, `${HID};${tf(0, 0, 0.4)}`, M.pop], [a + 0.34, `${VIS};${tf()}`], [R + 0.6, `${VIS};${tf()}`], [R + 0.61, `${HID};${tf(0, 0, 0.4)}`]], box('center')),
        rect(x + w - 22, ry - 1, 10, 6, 1.5, WARM));
    }
  }
  const m0 = T.screenOn + M.base; // once the face has lifted away
  const mailWin = anim([[0, `${HID};${tf(0, 10)}`], [m0, `${HID};${tf(0, 10)}`, M.travelEase], [m0 + 0.12, `opacity:1;${tf(0, 6)}`, M.travelEase], [m0 + 0.36, `${VIS};${tf()}`],
    [T.sheet, `${VIS};${tf()}`, M.exit], [T.sheet + M.base, `${HID};${tf(-8, 0)}`], [T.sheet + M.base + 0.01, `${HID};${tf(0, 10)}`]], HID);
  b += g(mailWin, win(mail));
  // The spreadsheet opens over Mail from the right. The header fills, then each row fills left to right, a cell at
  // a time; the two undated rows mark themselves yellow; the sum line draws and the sum counts up.
  const cols = [[8, 26], [56, null], [w - 10, null]]; // date, shop, total (right aligned)
  let sheet = bar('november.xlsx') + `<path d="M${x + 48} ${y + 16}V${y + h - 1}M${x + 128} ${y + 16}V${y + h - 1}"${sty({ stroke: ink(0.08), 'stroke-width': 1 })}/>`;
  const Z = R + 0.6; // cells empty again, hidden by then
  const cell = (cx, cy, cw, a, alpha) => g(grow(a, M.base, Z), rect(cx, cy, cw, 3, 1, ink(alpha)));
  sheet += [[x + 8, 24], [x + 56, 30], [x + w - 40, 30]].map(([cx, cw], c) => g(grow(T.sheet + 0.2 + c * T.cellStep, M.base, Z), rect(cx, y + 22, cw, 4, 1, ink(0.4)))).join('');
  for (let i = 0; i < 8; i++) {
    const ry = y + 32 + i * 9, yellow = i === 2 || i === 6, a = T.rows + i * T.rowStep;
    if (yellow) sheet += g(grow(T.yellow[i === 2 ? 0 : 1], 0.36, Z), `<rect x="${x + 2}" y="${ry - 2}" width="${w - 4}" height="8" rx="1"${sty({ fill: WARM, opacity: 0.28 })}/>`);
    const tw2 = 18 + ((i * 7) % 12);
    if (!yellow) sheet += cell(x + 8, ry, 26, a, 0.24); // the undated rows have no date to fill
    sheet += cell(x + 56, ry, 40 + ((i * 17) % 28), a + T.cellStep, 0.24) + cell(x + w - 10 - tw2, ry, tw2, a + 2 * T.cellStep, 0.32);
  }
  sheet += g(grow(T.total, M.base, Z), `<path d="M${x + 2} ${y + h - 15.5}H${x + w - 2}"${sty({ stroke: ink(0.2), 'stroke-width': 1 })}/>`);
  sheet += g(write(T.total + 0.1, 0.3, Z), text(x + 8, y + h - 5, 'Total', { size: 9, wt: 500, fill: ink(0.66) }));
  COPY.count.forEach((v, i) => {
    const a = T.total + 0.2 + i * T.countStep, z = i + 1 < COPY.count.length ? a + T.countStep : Z;
    sheet += g(during(a, z), text(x + w - 10, y + h - 5, v, { size: 9, wt: 500, anchor: 'end', cls: 'num' }));
  });
  const sheetWin = anim([[0, `${HID};${tf(14, 0)}`], [T.sheet, `${HID};${tf(14, 0)}`, M.travelEase], [T.sheet + 0.1, `opacity:1;${tf(8, 0)}`, M.travelEase], [T.sheet + 0.36, `${VIS};${tf()}`],
    [R + 0.2, `${VIS};${tf()}`, M.exit], [R + 0.56, `${HID};${tf(0, 10)}`], [R + 0.57, `${HID};${tf(14, 0)}`]], HID);
  b += g(sheetWin, win(sheet));
  // Asleep after the work: the screen's light goes down, slowly; it comes back up as the sheet leaves.
  b += g(anim([[0, HID], [T.sleep, HID, M.travelEase], [T.sleep + 0.8, 'opacity:.5'], [R + 0.2, 'opacity:.5', M.exit], [R + 0.56, HID]], HID), rect(x + 1, y + 1, w - 2, h - 2, 5, 'var(--screen)'));
  return b;
}

// ---------- the Activity panel ----------
function panel() {
  const R = T.reset + RESET_PANEL, cx = PX + PANEL / 2; // the panel clears after the conversation
  let b = rect(PX, 0, 0.5, WIN.h, 0, ink(0.06));
  b += `<circle cx="${WIN.w - 28}" cy="28" r="14" style="fill:var(--raised)"/>` + line(`M${WIN.w - 32} 24l8 8m0-8l-8 8`, ink(0.66));
  b += ada(16, cx - 32, 26, { scale: 2, beat: 0.2 });
  b += text(cx, 114, COPY.bot, { size: 17, wt: 500, anchor: 'middle' });
  // Tabs: when the file lands, Library gains its count: the pair re-centres, the "1" rises in, the new-dot pops.
  const tA = tw('Activity', 13) + 16, tL0 = tw('Library', 13) + 16, tL1 = tw('Library 1', 13) + 16;
  const x1 = cx - (tA + 2 + tL1) / 2, x0 = cx - (tA + 2 + tL0) / 2, d = x0 - x1;
  const shiftRow = anim([[0, tf(d, 0)], [T.library, tf(d, 0), M.out], [T.library + M.base, tf()], [R + 0.3, tf(), M.out], [R + 0.3 + M.base, tf(d, 0)]], tf(d, 0));
  const one = tw('Library ', 13), lx = x1 + tA + 2 + 8;
  b += g(shiftRow, rect(x1, 130, tA, 26, 13, ink(0.06)) + text(x1 + tA / 2, 147.5, 'Activity', { size: 13, anchor: 'middle' }) + text(lx, 147.5, 'Library', { size: 13, fill: ink(0.66) })
    + g(riseIn(T.library + 0.04, R + 0.3, { dy: 6, back: -6 }), text(lx + one, 147.5, '1', { size: 13, fill: ink(0.66) }))
    + g(anim([[0, tf(0, 0, 0)], [T.library + 0.2, tf(0, 0, 0), M.pop], [T.library + 0.2 + 0.34, tf()], [R + 0.3, tf(), M.exit], [R + 0.3 + M.quick, tf(0, 0, 0)]], `${tf(0, 0, 0)};${box('center')}`),
      `<circle cx="${f2(x1 + tA + 2 + tL1 - 4)}" cy="134" r="3"${sty({ fill: ink() })}/>`));
  // Bot's computer: the screen, the name, the state (a new state rises in as the old one leaves upward).
  const L0 = PX + 16, W0 = PANEL - 32;
  b += text(L0 + 12, 189, 'Bot’s computer', { size: 13, fill: ink(0.66) });
  b += rect(L0, 200, W0, 182, 12, 'var(--raised)') + ring(L0, 200, W0, 182, 12, 0.06);
  b += screen(L0 + 8, 208, W0 - 16, 124);
  b += text(L0 + 12, 357, 'Ada’s computer', { size: 13, wt: 500 });
  const st = (s, cls) => g(cls, text(L0 + 12, 373, s, { size: 12, fill: ink(0.54) }));
  b += st('Asleep', anim([[0, `${VIS};${tf()}`], [T.wake, `${VIS};${tf()}`, M.exit], [T.wake + M.short, `${HID};${tf(0, -6)}`], [T.sleep + M.short, `${HID};${tf(0, 6)}`, M.out], [T.sleep + M.short + M.base, `${VIS};${tf()}`]], VIS));
  b += st('Working', riseIn(T.wake + M.short, T.sleep, { dy: 6, back: 6 })); // once Asleep has left
  // What Ada did: as each step completes its check draws, its words are written, and its time arrives.
  b += text(L0 + 12, 414, 'What Ada did', { size: 13, fill: ink(0.66) });
  COPY.steps.forEach(([s, t], i) => {
    const y = 438 + i * 24, a = T.step[i], z = R + 0.62; // z: hidden again, after the clear
    const check = `<path d="M${L0 + 12} ${y - 4}l3 3 6-6.5" pathLength="1" class="${anim([[0, 'stroke-dashoffset:1'], [a, 'stroke-dashoffset:1', M.out], [a + M.base, 'stroke-dashoffset:0'], [z, 'stroke-dashoffset:0'], [z + EPS, 'stroke-dashoffset:1']], 'stroke-dashoffset:1')}"${sty({ fill: 'none', stroke: 'var(--ok)', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': 1 })}/>`;
    const words = g(write(a + 0.12, 0.36, z), text(L0 + 30, y, s, { size: 13 }));
    const time = g(riseIn(a + 0.12 + 0.36, z, { dy: 4, out: 0.01 }), text(L0 + W0 - 12, y, t, { size: 12, fill: ink(0.54), anchor: 'end' }));
    // The steps clear right to left, newest first, when the turn resets.
    const clear = anim([[0, OPEN], [R + 0.1 + 0.08 * (2 - i), OPEN, M.exit], [R + 0.4 + 0.08 * (2 - i), SHUT], [z + 0.02, SHUT], [z + 0.03, OPEN]], OPEN);
    b += g(clear, check + words + time);
  });
  return b;
}

// ---------- the picture ----------
const MARK_CSS = '.c-a{fill:var(--ln)}.c-f{fill:var(--fl)}.c-F{fill:var(--fl2)}.c-e,.c-n,.c-k{fill:var(--mk)}.c-h{fill:var(--shine)}.c-r{fill:#e5577a}.c-w{fill:var(--warm)}.c-m{fill:var(--muted)}.c-o{fill:var(--off)}';
let BODY = null;
function body() {
  css = []; n = 0; KF.clear();
  const parts = [shadow(), `<g transform="translate(${WIN.x} ${WIN.y})">`, rect(0, 0, WIN.w, WIN.h, WIN.r, 'var(--bg)'), rail(), header(), transcript(), composer(), panel(),
    ring(0, 0, WIN.w, WIN.h, WIN.r, 'var(--edge)'), '</g>'];
  const defs = `<linearGradient id="fieldEdge"><stop offset="0" style="stop-color:var(--raised)"/><stop offset=".3" style="stop-color:var(--raised)"/><stop offset="1" style="stop-color:var(--raised);stop-opacity:0"/></linearGradient><clipPath id="field"><rect x="${FIELD.tx - 2}" y="${FIELD.y}" width="${FIELD.room + 4}" height="${FIELD.h}"/></clipPath>`;
  return { svg: parts.join('\n'), defs, css: [MARK_CSS, ...[...KF].map(([b, k]) => `@keyframes ${k}{${b}}`), ...css].join('\n') };
}
const TITLE = 'BarkBot: Ada, a Labrador bot, puts last month’s receipts in one spreadsheet on its own computer';
const DESC = "BarkBot's window. On the left, a rail of five bots drawn in stitched lines: Ada the Labrador, a corgi waiting for you with an amber dot in a ring, a pug and a frog asleep, a dotted snail away. In the middle, a person types a question to Ada: put last month's receipts in one spreadsheet and add them up. The question rises from the box into the conversation. Ada wakes, and its Activity panel on the right shows its computer's screen as it goes through Mail and fills the sheet row by row, with each step checked off. Ada writes back with the total and the file, november.xlsx, and goes back to sleep. With reduced motion it shows the finished turn, still.";
function wrap(themeCss) {
  BODY ??= body();
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${VW}" height="${VH}" viewBox="0 0 ${VW} ${VH}" role="img" aria-labelledby="hero-title hero-desc">
<title id="hero-title">${esc(TITLE)}</title>
<desc id="hero-desc">${esc(DESC)}</desc>
<!-- Generated by scripts/generate-hero.mjs (npm run hero). Do not edit by hand. Font: Geist, Copyright 2024 The Geist Project Authors (https://github.com/vercel/geist-font), SIL Open Font License 1.1 (https://openfontlicense.org); the licence is in scripts/hero/Geist-OFL.txt. -->
<style>
@font-face{font-family:"Geist";src:url(data:font/woff2;base64,${FONT}) format("woff2");font-weight:100 900}
${themeCss}
text{font-family:Geist,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;fill:rgb(var(--i))}.num{font-variant-numeric:tabular-nums}
${BODY.css}
@media (prefers-reduced-motion:reduce){.t{animation-delay:-${T.still}s!important;animation-play-state:paused!important}.fx,.mv,.fr{animation:none!important}.fr:not([data-still]){opacity:0}.mv{transform:var(--st)}.fx{opacity:var(--so)}}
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
