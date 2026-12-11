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
// panel (300 ms). Curves: `out` settles (Barkbot's unread dot and details), `pop` is Barkbot's working-mark spring.
// `glide` (ours) carries every hand-over from one object to the next (the question's flight, the screen coming on,
// Mail giving way to the sheet, the working line becoming the reply, the file card) and writes words: brisk, then
// gentle, peaking near 1,300 px/s on the question's 0.75 s flight. `exit` speeds up as things leave; `calm` is the reset.
export const MOTION = {
  quick: 0.15, short: 0.18, base: 0.28, panel: 0.3,
  press: 0.09, release: 0.16, // the send button: down, then back
  flight: 0.75, settle: 0.16, // the question's flight from the composer, then its last 3 px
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
export const L = 24;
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
  t.scan = t.eyesOpen + M.hand + 0.25; t.scanStep = 0.26; // Mail, a message at a time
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
  t.answer = t.step[2] + 0.5;                  // the working line becomes the reply
  t.lines = []; let at = t.answer + 0.06;      // the first words start as the line gives way
  for (const l of COPY.answer) { const d = +(0.22 + tw(l, 15) / 700).toFixed(3); t.lines.push([at, d]); at += d + 0.08; }
  t.card = at;                                 // the file slides out below the reply
  t.library = t.card + 0.3;                    // and lands in Library
  t.sleep = t.card + 1.2;                      // work done: Ada goes back to sleep
  t.slept = t.sleep + 2 * M.frame;
  t.faceBack = t.sleep + 0.7;                  // the dimmed screen shows Ada asleep again
  t.still = 18.5;                              // reduced motion: the finished turn
  t.reset = 20.6;                              // the conversation scrolls away; then the panel clears
  t.panelReset = t.reset + 0.5;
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
function tracks(k, state, N, { beat = 0, part = 'all' } = {}) {
  return A[k].draw(state, N).filter((tr) => part === 'all' || (part === 'z') === isZ(state, tr)).map((tr) => {
    const t = { ...tr, slots: tr.slots && tr.slots.map((s) => ({ ...s })) };
    if (state === 'working' && k === 'lab' && t.frames.length === 4) { t.slots = CALM_WORK.map((s) => ({ ...s })); t.still = 0; }
    if (isZ(state, t)) t.stillSlot = 2; // the z's hold two stitches up, clear of the head
    if (state === 'waiting' && t.slots && t.slots.length > 4) t.slots[0].d = +(t.slots[0].d + KNOCK_REST).toFixed(3);
    if (state === 'waiting' && !t.slots && t.fx) t.fx = [t.fx[0], 2.96 + KNOCK_REST];
    t.delay = +((t.delay || 0) + beat).toFixed(3);
    if (t.fx && t.fxDelay == null) t.fxDelay = t.delay;
    return runs(trackHTML(t, 0, 0, 0));
  }).join('');
}
const mark = (k, state, N, x, y, { scale = 1, beat = 0 } = {}) => place(k, x, y, scale, tracks(k, state, N, { beat }));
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
    const zs = anim([[0, `${VIS};${tf()}`, S], [T.wake, `${VIS};${tf()}`, M.exit], [T.wake + 0.4, `${HID};${tf(0, -Z_LIFT)}`, S],
      [T.slept, `${HID};${tf(0, Z_LIFT / 2)}`, M.out], [T.slept + 0.5, `${VIS};${tf()}`, S]], VIS);
    b += g(zs, place('lab', x, y, scale, tracks('lab', 'asleep', N, { beat, part: 'z' })));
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
const FIELD = (() => { const x = COL.x + 16, w = COL.w - 32, h = 44, y = WIN.h - 16 - h; return { x, y, w, h, cy: y + h / 2, tx: x + 44, room: w - 44 - 80, base: y + h / 2 + 5.4 }; })();
const caret = (x) => `<path d="M${f2(x)} ${FIELD.cy - 9}V${FIELD.cy + 9}"${sty({ stroke: ink(), 'stroke-width': 1.5 })}/>`;
function composer() {
  const { x, y, w, h, cy, tx, room } = FIELD;
  let b = rect(x, y, w, h, 22, 'var(--raised)') + ring(x, y, w, h, 22, 0.22); // focused the whole time, as after a send
  b += `<circle cx="${x + 22}" cy="${cy}" r="14"${sty({ fill: ink(0.04) })}/>` + line(`M${x + 16} ${cy}h12M${x + 22} ${cy - 6}v12`, ink(0.66));
  // The placeholder goes with the first letter, on the same frame (as an input does), and rises back once the
  // words have left as the bubble.
  const back = T.send + M.quick;
  b += g(anim([[0, `${VIS};${tf()}`, S], [T.type, `${HID};${tf(0, 4)}`, S], [back, `${HID};${tf(0, 4)}`, M.out], [back + M.base, `${VIS};${tf()}`, S]], VIS),
    text(tx, FIELD.base, COPY.placeholder, { fill: ink(0.36) }));
  // The words, a letter at a time: one line of text, opened by a clip that steps one letter wider each time, scrolled
  // left under a soft edge once it is longer than the field, with the caret at its end. Three stepped tracks; the
  // widths are each prefix's own, measured. They go on the send's release frame: the bubble carries them from there.
  const chars = [...COPY.ask], gone = T.send;
  const P = chars.map((_, i) => tw(chars.slice(0, i + 1).join(''), 15)), shiftOf = (p) => Math.max(0, p - room);
  const open = (p) => `clip-path:inset(-6px calc(100% - ${f2(p + 1)}px) -6px 0)`;
  const opened = anim([[0, open(0), S], ...P.map((p, i) => [typing.at[i], open(p), S]), [gone, open(0), S]], open(0));
  const scroll = anim([[0, tf(), S], ...P.map((p, i) => [typing.at[i], tf(-shiftOf(p), 0), S]), [gone, tf(), S]], tf());
  const caretAt = anim([[0, `${HID};${tf()}`, S], ...P.map((p, i) => [typing.at[i], `${VIS};${tf(p - shiftOf(p), 0)}`, S]), [gone, `${HID};${tf()}`, S]], HID);
  const firstShift = P.findIndex((p) => shiftOf(p) > 0);
  const edge = firstShift < 0 ? '' : g(anim([[0, HID, S], [typing.at[firstShift], VIS, S], [gone, HID, S]], HID), rect(tx - 2, y + 8, 26, h - 16, 0, 'url(#fieldEdge)'));
  b += `<g clip-path="url(#field)">${g(scroll, `<text x="${tx}" y="${f2(FIELD.base)}" font-size="15" class="${opened}">${esc(COPY.ask)}</text>`)}</g>${edge}${g(caretAt, caret(tx + 1.5))}`;
  // The empty field's caret blinks (0.5 s on, 0.5 s off); while typing the caret above holds still at the words' end.
  const pts = [];
  for (const [a, z] of [[0, T.type], [back, L]]) { for (let t = a; t < z - 0.01; t += 0.5) pts.push([t, Math.round((t - a) / 0.5) % 2 ? HID : VIS, S]); pts.push([z, HID, S]); }
  b += g(anim(pts, VIS), caret(tx - 1));
  const mx = x + w - 58, vx = x + w - 22;
  b += `<rect x="${mx - 2.75}" y="${cy - 6.5}" width="5.5" height="9" rx="2.75"${sty({ fill: 'none', stroke: ink(0.66), 'stroke-width': 1.3 })}/>` + line(`M${mx - 5} ${cy - 0.5}c0 5.5 10 5.5 10 0M${mx} ${cy + 4.5}v2`, ink(0.66));
  // The send button: it turns from voice to send as typing starts (the app's swap), is pressed down and released
  // (the send), and turns back to voice once the bubble has cleared it.
  const press = anim([[0, tf(), S], [T.press, tf(), M.out], [T.press + M.press, tf(0, 0, 0.88), M.out], [T.press + M.press + M.release, tf(), S]], `${tf()};${box('center')}`);
  const voice = anim([[0, `${VIS};${tf()}`, S], [T.type, `${VIS};${tf()}`, M.out], [T.type + 0.2, `${HID};${tf(0, 0, 0.5)}`, S], [T.swapBack, `${HID};${tf()}`, M.line], [T.swapBack + M.quick, `${VIS};${tf()}`, S]], box('center'));
  const send = anim([[0, `${HID};${tf(0, 0, 0.5)}`, S], [T.type, `${HID};${tf(0, 0, 0.5)}`, M.out], [T.type + 0.2, `${VIS};${tf()}`, S], [T.swapBack, `${VIS};${tf()}`, M.line], [T.swapBack + M.quick, `${HID};${tf()}`, S], [T.swapBack + M.quick + 0.01, `${HID};${tf(0, 0, 0.5)}`, S]], box('center'));
  b += g(press, `<circle cx="${vx}" cy="${cy}" r="14"${sty({ fill: ink(0.9) })}/>`
    + g(voice, line(`M${vx - 6} ${cy - 2}v4M${vx - 3} ${cy - 5}v10M${vx} ${cy - 7}v14M${vx + 3} ${cy - 4.5}v9M${vx + 6} ${cy - 2}v4`, 'var(--bg)', 1.8))
    + g(send, line(`M${vx} ${cy + 6}V${cy - 6}M${vx - 5} ${cy - 1}L${vx} ${cy - 6}L${vx + 5} ${cy - 1}`, 'var(--bg)', 2)));
  return b;
}

// ---------- the conversation ----------
const LEFT = COL.x + 16, RIGHT = COL.x + COL.w - 16;
const TALK_TOP = 86; // the conversation scrolls away under the time row at the reset
function bubbleBox(lines) { return { w: Math.ceil(Math.max(...lines.map((l) => tw(l, 15))) + 24), h: 14 + 22 * lines.length }; }
function transcript() {
  const R = T.reset, gone = R + 0.95; // everything here is out of sight by `gone`, and reset (hidden) just after
  // The question: on the send's release frame the bubble takes the words where they were, its first line on the
  // field's line, at full opacity; then it flies up to its place (0.75 s), overshoots 3 px and settles.
  const u = bubbleBox(COPY.askLines), uy = 92, ux = RIGHT - u.w;
  const dx = FIELD.tx - (ux + 12), dy = FIELD.base - (uy + 23);
  const fly = anim([[0, tf(dx, dy), S], [T.send, tf(dx, dy), M.glide], [T.send + M.flight, tf(0, -3), M.out], [T.landed, tf(), S], [gone + 0.01, tf(dx, dy), S]], tf(dx, dy));
  const show = anim([[0, HID, S], [T.send, VIS, S], [gone, HID, S]], HID);
  const user = g(fly, g(show, rect(ux, uy, u.w, u.h, 18, 'var(--ub)') + ring(ux, uy, u.w, u.h, 18, 0.06) + COPY.askLines.map((l, i) => text(ux + 12, uy + 23 + 22 * i, l)).join('')));

  const yWork = uy + u.h + 16;
  // The working line: the app's own entrance (row 0.92 -> 1 in 0.18 s; its label 4 px up, 0.22 s later), then each
  // new label rises in once the last has left upward: forward is up. At the answer its words fade in 0.12 s while
  // the reply opens from its left edge.
  const row = anim([[0, `${HID};${tf(0, 0, 0.92)}`, S], [T.awake, `${HID};${tf(0, 0, 0.92)}`, M.out], [T.awake + M.short, `${VIS};${tf()}`, S],
    [T.answer, `${VIS};${tf()}`, M.line], [T.answer + 0.12, `${HID};${tf()}`, S], [T.answer + 0.13, `${HID};${tf(0, 0, 0.92)}`, S]], `${HID};${box('left center')}`);
  const labels = COPY.working.map((s, i) => {
    const a = T.labels[i] + (i ? M.short : 0.22), z = i + 1 < COPY.working.length ? T.labels[i + 1] : T.answer + 1;
    return g(riseIn(a, z, { dy: i ? 6 : 4, back: 6 }), text(LEFT + 30, yWork + 22, s, { fill: ink(0.54) }));
  }).join('');
  const working = g(row, mark('lab', 'working', 10, LEFT + 2, yWork + 6) + labels);

  // The reply is the working line, opened: from the line's left edge a bubble as wide as nothing yet (its padding)
  // follows the first words as they are written (same start, same curve, so its edge stays 12 px past them), then
  // grows a line, with its rounded corners, as each further line starts. No empty bubble, no blank frame.
  const a = bubbleBox(COPY.answer), ay = yWork, w1 = tw(COPY.answer[0], 15);
  const [l0, d0] = T.lines[0];
  const shape = (w, k) => `clip-path:inset(0 ${f2(a.w - w)}px ${a.h - (14 + 22 * k)}px 0 round 18px)`;
  const opens = anim([[0, shape(24, 1), S], [l0, shape(24, 1), M.glide], [l0 + d0, shape(24 + w1, 1), M.out], [l0 + d0 + 0.2, shape(a.w, 1), S],
    ...T.lines.slice(1).flatMap(([s0], i) => [[s0 - 0.05, shape(a.w, i + 1), M.out], [s0 - 0.05 + M.base, shape(a.w, i + 2), S]]), [gone + 0.02, shape(24, 1), S]], shape(24, 1));
  const shown = anim([[0, HID, S], [T.answer, VIS, S], [gone, HID, S]], HID);
  const words = COPY.answer.map((l, i) => g(write(T.lines[i][0], T.lines[i][1], gone + 0.02), text(LEFT + 12, ay + 23 + 22 * i, l))).join('');
  const reply = g(shown, g(opens, rect(LEFT, ay, a.w, a.h, 18, 'var(--bub)') + ring(LEFT, ay, a.w, a.h, 18, 0.06) + words));

  // The file Ada made: the app's file card (cards.css: radius 22, 72 tall, 16 in, 40 icon, 14/500 and 13). It slides
  // down out of a slot 6 px under the reply (a clip at its own top edge), so it never crosses the reply's words.
  const fy = ay + a.h + 6, fw = 236;
  const slide = anim([[0, `${HID};${tf(0, -72)}`, S], [T.card, `${VIS};${tf(0, -72)}`, M.glide], [T.card + 0.5, `${VIS};${tf()}`, S], [gone, `${HID};${tf(0, -72)}`, S]], HID);
  const icon = rect(LEFT + 16, fy + 16, 40, 40, 10, 'var(--ok)') + line(`M${LEFT + 26} ${fy + 28}h20M${LEFT + 26} ${fy + 36}h20M${LEFT + 26} ${fy + 44}h20M${LEFT + 34} ${fy + 24}v24`, 'var(--okI)', 1.5);
  const card = `<g clip-path="url(#slot)">${g(slide, rect(LEFT, fy, fw, 72, 22, 'var(--file)') + ring(LEFT, fy, fw, 72, 22, 0.12) + icon
    + text(LEFT + 66, fy + 33, COPY.file[0], { size: 14, wt: 500 }) + text(LEFT + 66, fy + 51, COPY.file[1], { size: 13, fill: ink(0.66) }))}</g>`;
  const slotClip = `<clipPath id="slot"><rect x="${LEFT - 2}" y="${fy}" width="${fw + 4}" height="${74}"/></clipPath>`;

  // The reset: the whole conversation scrolls up and out under the time row, as a page does: one move, one direction.
  const away = anim([[0, tf(), S], [R, tf(), M.calm], [R + 0.9, tf(0, -440), S], [gone + 0.03, tf(), S]], tf());
  const talkClip = `<clipPath id="talk"><rect x="${COL.x}" y="${TALK_TOP}" width="${COL.w}" height="${WIN.h - TALK_TOP}"/></clipPath>`;
  return { svg: `<g clip-path="url(#talk)">${g(away, card + user + working + reply)}</g>`, defs: slotClip + talkClip };
}

// ---------- Ada's computer, as its screen shows it ----------
function screen(x, y, w, h) {
  const R = T.panelReset, Z = R + 1; // Z: everything here hidden and reset by then
  let b = rect(x, y, w, h, 6, 'var(--screen)') + ring(x, y, w, h, 6, 0.08);
  const fx = x + w / 2 - 16, fyy = y + h / 2 - 14;
  // Ada's face on the sleeping screen (the app draws the bot's face there). It wakes with Ada, on the same frames:
  // half open, then open, and on that frame the screen comes on: the face drops 6 px and goes (0.2 s) as Mail rises 8 px
  // and grows from 96 % out of the screen's middle. When Ada sleeps again the face rises back onto the dimmed screen.
  const asleepBody = anim([[0, `${VIS};${tf()}`, S], [T.wake, `${HID};${tf()}`, S], [T.faceBack, `${HID};${tf(0, 6)}`, M.out], [T.faceBack + 0.36, `${VIS};${tf()}`, S]], VIS);
  const zs = anim([[0, `${VIS};${tf()}`, S], [T.wake, `${VIS};${tf()}`, M.exit], [T.wake + 0.4, `${HID};${tf(0, -Z_LIFT)}`, S], [T.faceBack + 0.1, `${HID};${tf(0, 6)}`, M.out], [T.faceBack + 0.46, `${VIS};${tf()}`, S]], VIS);
  let face = g(asleepBody, place('lab', fx, fyy, 1, tracks('lab', 'asleep', 16, { beat: 0.6, part: 'body' })));
  face += g(zs, place('lab', fx, fyy, 1, tracks('lab', 'asleep', 16, { beat: 0.6, part: 'z' })));
  face += g(during(T.wake, T.eyesOpen), place('lab', fx, fyy, 1, adaFrame(16, 'blink')));
  face += g(anim([[0, `${HID};${tf()}`, S], [T.eyesOpen, `${VIS};${tf()}`, M.exit], [T.eyesOpen + 0.2, `${HID};${tf(0, 6)}`, S]], HID), place('lab', fx, fyy, 1, adaFrame(16, 'open')));
  const bar = (title) => rect(x + 1, y + 1, w - 2, 15, 0, ink(0.04)) + `<circle cx="${x + 9}" cy="${y + 8.5}" r="2"${sty({ fill: ink(0.2) })}/><circle cx="${x + 16}" cy="${y + 8.5}" r="2"${sty({ fill: ink(0.2) })}/>` + text(x + w / 2, y + 12, title, { size: 9, fill: ink(0.54), anchor: 'middle' });
  const win = (body) => rect(x + 1, y + 1, w - 2, h - 2, 5, 'var(--screen)') + body;
  // Mail: a selection steps down the list a message at a time, and each receipt it passes gets its clip.
  const hits = [0, 2, 3, 5];
  let mail = bar('Mail');
  const sel = anim([[0, `${HID};${tf()}`, S], ...[0, 1, 2, 3, 4, 5].map((i) => [T.scan + i * T.scanStep, `${VIS};${tf(0, i * 15)}`, S]),
    [T.step[0], `${VIS};${tf(0, 75)}`, M.out], [T.step[0] + M.base, `${HID};${tf(0, 75)}`, S]], HID);
  mail += g(sel, rect(x + 3, y + 19, w - 6, 13, 3, ink(0.07)));
  for (let i = 0; i < 6; i++) {
    const ry = y + 24 + i * 15;
    mail += rect(x + 10, ry, 34 + ((i * 11) % 18), 4, 1, ink(0.32)) + rect(x + 64, ry, 70 + ((i * 23) % 40), 4, 1, ink(0.16));
    if (hits.includes(i)) {
      const a = T.scan + i * T.scanStep + 0.08;
      mail += g(anim([[0, `${HID};${tf(0, 0, 0.4)}`, S], [a, `${HID};${tf(0, 0, 0.4)}`, M.pop], [a + 0.34, `${VIS};${tf()}`, S], [Z, `${HID};${tf(0, 0, 0.4)}`, S]], box('center')),
        rect(x + w - 22, ry - 1, 10, 6, 1.5, WARM));
    }
  }
  // Mail comes on as Ada's eyes open; when the sheet slides over it, it shifts 12 px left and dims underneath.
  const mailWin = anim([[0, `${HID};${tf(0, 8, 0.96)}`, S], [T.eyesOpen, `${HID};${tf(0, 8, 0.96)}`, M.glide], [T.eyesOpen + M.hand, `${VIS};${tf()}`, S],
    [T.sheet, `${VIS};${tf()}`, M.glide], [T.sheet + M.hand, `opacity:.4;${tf(-12, 0)}`, S], [T.sheet + M.hand + 0.05, `${HID};${tf(0, 8, 0.96)}`, S]], `${HID};${box('center')}`);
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
  sheet += g(write(T.total + 0.1, 0.3, Z), text(x + 8, y + h - 5, 'Total', { size: 9, wt: 500, fill: ink(0.66) }));
  COPY.count.forEach((v, i) => {
    const a = T.count[i], last = i + 1 === COPY.count.length;
    const num = text(x + w - 10, y + h - 5, v, { size: 9, wt: 500, anchor: 'end', cls: 'num' });
    // Each sum holds a little longer than the last; the total lands with a 1 px settle.
    sheet += last ? g(anim([[0, `${HID};${tf(0, 1)}`, S], [a, `${VIS};${tf(0, 1)}`, M.out], [a + M.short, `${VIS};${tf()}`, S], [Z, `${HID};${tf(0, 1)}`, S]], HID), num) : g(during(a, T.count[i + 1]), num);
  });
  const sheetWin = anim([[0, `${VIS};${tf(w, 0)}`, S], [T.sheet, `${VIS};${tf(w, 0)}`, M.glide], [T.sheet + M.hand, `${VIS};${tf()}`, S],
    [R, `${VIS};${tf()}`, M.exit], [R + 0.4, `${VIS};${tf(0, h)}`, S], [R + 0.41, `${VIS};${tf(w, 0)}`, S]], VIS);
  b += g(sheetWin, win(sheet));
  // Asleep after the work: the screen's light goes down (an overlay of the screen's own colour, so it changes
  // nothing once the sheet has gone), and Ada's face rises back onto it.
  b += g(anim([[0, HID, S], [T.sleep, HID, M.glide], [T.sleep + 0.8, 'opacity:.82', S], [R + 0.45, HID, S]], HID), rect(x + 1, y + 1, w - 2, h - 2, 5, 'var(--screen)')) + '</g>';
  // The face sits above the windows and the overlay, outside their clip (it never moves past the screen's edge).
  return { svg: b + face, clip: `<clipPath id="screen"><rect x="${x + 1}" y="${y + 1}" width="${w - 2}" height="${h - 2}" rx="5"/></clipPath>` };
}

// ---------- the Activity panel ----------
function panel() {
  const R = T.panelReset, cx = PX + PANEL / 2, D = 10; // D: the panel sits 10 lower, so Ada's z's stay inside the window
  let b = rect(PX, 0, 0.5, WIN.h, 0, ink(0.06));
  b += `<circle cx="${WIN.w - 28}" cy="28" r="14" style="fill:var(--raised)"/>` + line(`M${WIN.w - 32} 24l8 8m0-8l-8 8`, ink(0.66));
  b += ada(16, cx - 32, 26 + D, { scale: 2, beat: 0.2 });
  b += text(cx, 114 + D, COPY.bot, { size: 17, wt: 500, anchor: 'middle' });
  // Tabs: when the file lands, Library gains its count: the pair re-centres, the "1" rises in, the new-dot pops.
  const tA = tw('Activity', 13) + 16, tL0 = tw('Library', 13) + 16, tL1 = tw('Library 1', 13) + 16;
  const x1 = cx - (tA + 2 + tL1) / 2, x0 = cx - (tA + 2 + tL0) / 2, d = x0 - x1;
  const shiftRow = anim([[0, tf(d, 0), S], [T.library, tf(d, 0), M.out], [T.library + M.base, tf(), S], [R + 0.3, tf(), M.out], [R + 0.3 + M.base, tf(d, 0), S]], tf(d, 0));
  const one = tw('Library ', 13), lx = x1 + tA + 2 + 8, ty = 147.5 + D;
  b += g(shiftRow, rect(x1, 130 + D, tA, 26, 13, ink(0.06)) + text(x1 + tA / 2, ty, 'Activity', { size: 13, anchor: 'middle' }) + text(lx, ty, 'Library', { size: 13, fill: ink(0.66) })
    + g(riseIn(T.library + 0.04, R + 0.3, { dy: 6, back: -6 }), text(lx + one, ty, '1', { size: 13, fill: ink(0.66) }))
    + g(anim([[0, tf(0, 0, 0), S], [T.library + 0.2, tf(0, 0, 0), M.pop], [T.library + 0.2 + 0.34, tf(), S], [R + 0.3, tf(), M.exit], [R + 0.3 + M.quick, tf(0, 0, 0), S]], `${tf(0, 0, 0)};${box('center')}`),
      `<circle cx="${f2(x1 + tA + 2 + tL1 - 4)}" cy="${134 + D}" r="3"${sty({ fill: ink() })}/>`));
  // Bot's computer: the screen, the name, the state (a new state rises in once the old one has left upward).
  const L0 = PX + 16, W0 = PANEL - 32;
  b += text(L0 + 12, 189 + D, 'Bot’s computer', { size: 13, fill: ink(0.66) });
  b += rect(L0, 200 + D, W0, 182, 12, 'var(--raised)') + ring(L0, 200 + D, W0, 182, 12, 0.06);
  const scr = screen(L0 + 8, 208 + D, W0 - 16, 124);
  b += scr.svg;
  b += text(L0 + 12, 357 + D, 'Ada’s computer', { size: 13, wt: 500 });
  const st = (s, cls) => g(cls, text(L0 + 12, 373 + D, s, { size: 12, fill: ink(0.54) }));
  b += st('Asleep', anim([[0, `${VIS};${tf()}`, S], [T.wake, `${VIS};${tf()}`, M.exit], [T.wake + M.short, `${HID};${tf(0, -6)}`, S], [T.sleep + M.short, `${HID};${tf(0, 6)}`, M.out], [T.sleep + M.short + M.base, `${VIS};${tf()}`, S]], VIS));
  b += st('Working', riseIn(T.wake + M.short, T.sleep, { dy: 6, back: 6 })); // once Asleep has left
  // What Ada did: as each step completes its check draws, its words are written, and its time arrives.
  b += text(L0 + 12, 414 + D, 'What Ada did', { size: 13, fill: ink(0.66) });
  COPY.steps.forEach(([s, t], i) => {
    const y = 438 + D + i * 24, a = T.step[i], z = R + 0.62; // z: hidden again, after the clear
    const check = `<path d="M${L0 + 12} ${y - 4}l3 3 6-6.5" pathLength="1" class="${anim([[0, 'stroke-dashoffset:1', S], [a, 'stroke-dashoffset:1', M.out], [a + M.base, 'stroke-dashoffset:0', S], [z, 'stroke-dashoffset:1', S]], 'stroke-dashoffset:1')}"${sty({ fill: 'none', stroke: 'var(--ok)', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': 1 })}/>`;
    const words = g(write(a + 0.12, 0.36, z), text(L0 + 30, y, s, { size: 13 }));
    const time = g(riseIn(a + 0.12 + 0.36, z, { dy: 4, out: 0.01 }), text(L0 + W0 - 12, y, t, { size: 12, fill: ink(0.54), anchor: 'end' }));
    // The steps clear right to left, newest first, when the turn resets.
    const clear = anim([[0, OPEN, S], [R + 0.1 + 0.08 * (2 - i), OPEN, M.exit], [R + 0.4 + 0.08 * (2 - i), SHUT, S], [z + 0.03, OPEN, S]], OPEN);
    b += g(clear, check + words + time);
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
  const parts = [shadow(), `<g transform="translate(${WIN.x} ${WIN.y})">`, rect(0, 0, WIN.w, WIN.h, WIN.r, 'var(--bg)'), rail(), header(), composer(), talk.svg, side.svg,
    ring(0, 0, WIN.w, WIN.h, WIN.r, 'var(--edge)'), '</g>'];
  const defs = `<linearGradient id="fieldEdge"><stop offset="0" style="stop-color:var(--raised)"/><stop offset=".3" style="stop-color:var(--raised)"/><stop offset="1" style="stop-color:var(--raised);stop-opacity:0"/></linearGradient><clipPath id="field"><rect x="${FIELD.tx - 2}" y="${FIELD.y}" width="${FIELD.room + 4}" height="${FIELD.h}"/></clipPath>${talk.defs}${side.defs}`;
  return { svg: parts.join('\n'), defs, css: [MARK_CSS, ...[...KF].map(([b, k]) => `@keyframes ${k}{${b}}`), ...css].join('\n') };
}
const TITLE = 'BarkBot: Ada, a Labrador bot, puts last month’s receipts in one spreadsheet on its own computer';
const DESC = "BarkBot's window. On the left, a rail of five bots drawn in stitched lines: Ada the Labrador, a corgi waiting for you with an amber dot in a ring, a pug and a frog asleep, a dotted snail away. In the middle, a person types a question to Ada: put last month's receipts in one spreadsheet and add them up. They press send and the question flies up from the box into the conversation. Ada wakes, and so does its computer: the Activity panel on the right shows its screen as it goes through Mail and fills the sheet row by row, with each step checked off. Ada writes back with the total, $2,384.50, and the file, november.xlsx, and goes back to sleep. With reduced motion it shows the finished turn, still.";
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
