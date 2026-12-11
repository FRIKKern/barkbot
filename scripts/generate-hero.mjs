// The README hero: BarkBot's own window, with the Linjetegning bots (scripts/marks/), playing one calm turn.
// Writes docs/images/brand/hero-light.svg and hero-dark.svg (npm run hero). Never edit the SVGs by hand.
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
//
// Motion: shape moves only in whole stitches, as in the mark study; only light and the bubbles' 12 px slide ease.
// Pure CSS, no script, no foreignObject, so it plays inside GitHub's <img>. With reduced motion every timeline
// stops at STILL, the finished turn, and every mark holds its still frame.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { path } from './lib/data.mjs';
import { esc } from './lib/svg.mjs';

const { A, KF, trackHTML } = createRequire(import.meta.url)('./marks/marks.cjs');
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
  total: '$2,384.50',
};

// ---------- the inks (app/src/styles/base.css + light.css; marks as generate-marks.mjs) ----------
const THEMES = {
  dark: {
    ink: [245, 245, 245], bg: 'rgb(18 18 18)', rail: 'rgb(14 14 14)', raised: 'rgb(31 31 31)', fileBox: 'rgb(37 37 37)', screen: 'rgb(10 10 10)',
    user: 0.18, me: 'rgb(52 56 72)', meInk: 'rgb(86 90 108)',
    mk: 'rgb(245 245 245 / 0.94)', muted: 'rgb(245 245 245 / 0.5)', off: 'rgb(245 245 245 / 0.34)', shine: 'rgb(18 18 18)',
    warm: 'hsl(38 94% 56%)', ok: 'hsl(142 52% 52%)', okInk: 'hsl(142 45% 8%)',
    shadow: 0.07, edge: 0.12,
  },
  light: {
    ink: [17, 17, 17], bg: 'rgb(255 255 255)', rail: 'rgb(246 246 246)', raised: 'rgb(240 240 240)', fileBox: 'rgb(250 250 250)', screen: 'rgb(250 250 250)',
    user: 0.1, me: 'rgb(52 56 72)', meInk: 'rgb(86 90 108)',
    mk: 'rgb(17 17 17 / 0.9)', muted: 'rgb(17 17 17 / 0.5)', off: 'rgb(17 17 17 / 0.36)', shine: 'rgb(255 255 255)',
    warm: 'hsl(35 92% 44%)', ok: 'hsl(142 72% 26%)', okInk: 'rgb(255 255 255)',
    shadow: 0.016, edge: 0.1,
  },
};
const ROSE = '#e5577a';
// The bots: Barkbot's bot colours, as in the README's flock.
const BOTS = { lab: [246, 148, 18], corgi: [249, 103, 14], pug: [24, 132, 252], frog: [20, 195, 112], snail: [144, 90, 251] };
const WORK_PACE = 1.5; // working runs half again as slow as in the app's 20 px line, as the flock does
const KNOCK_REST = 3; // the waiting corgi rests 3 s more between its two hops: 5.96 s a knock, not 2.96

// ---------- the turn, in seconds of one loop ----------
export const L = 20;
export const AT = {
  focus: 0.5, type: 0.8, send: 3.2, wake: 3.7,
  work: [3.7, 5.7, 8.2], // the working line's three labels
  screen2: 5.7, rows: 6.2, rowStep: 0.25, totalIn: 8.8, // Ada's screen: Mail, then the spreadsheet filling
  steps: [4.8, 8.0, 9.4], // the Activity list
  answer: 10.2, library: 10.5, sleep: 12.2, blur: 12.8,
  reset: 18.6, // everything the turn added leaves; the loop starts again at L
};
export const STILL = 15; // reduced motion: the finished turn
const RESET = { s: 0.6, lift: 6, ease: 'cubic-bezier(.65,0,.35,1)' };
const SLIDE = { px: 12, s: 0.24, ease: 'cubic-bezier(.23,1,.32,1)' }; // transcript.css bubble-in
const FADE = 0.3;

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
const key = (s, size, wt) => `${size}/${wt}/${s}`;
function tw(s, size, wt = 400) {
  const k = key(s, size, wt);
  need.add(k);
  return WIDTHS[k] ?? s.length * size * 0.55;
}
let th; // the theme being drawn
const ink = (a = 1) => (a === 1 ? `rgb(${th.ink.join(' ')})` : `rgb(${th.ink.join(' ')} / ${a})`);
const f2 = (v) => +v.toFixed(2);
// A line of text on a baseline. Weights: 400 body, 500 names. Sizes: 12, 13, 14, 15, 17 (the app's scale).
function text(x, y, s, { size = 15, wt = 400, fill, anchor, cls } = {}) {
  tw(s, size, wt);
  const a = [`x="${f2(x)}"`, `y="${f2(y)}"`, `font-size="${size}"`];
  if (wt !== 400) a.push(`font-weight="${wt}"`);
  if (fill) a.push(`fill="${fill}"`);
  if (anchor) a.push(`text-anchor="${anchor}"`);
  if (cls) a.push(`class="${cls}"`);
  return `<text ${a.join(' ')}>${esc(s)}</text>`;
}
const rect = (x, y, w, h, r, fill, more = '') => `<rect x="${f2(x)}" y="${f2(y)}" width="${f2(w)}" height="${f2(h)}"${r ? ` rx="${r}"` : ''} fill="${fill}"${more}/>`;
// A 0.5 hairline inside a box's edge: crisp on a 2x screen at the README width.
const ring = (x, y, w, h, r, a) => `<rect x="${f2(x + 0.25)}" y="${f2(y + 0.25)}" width="${f2(w - 0.5)}" height="${f2(h - 0.5)}" rx="${f2(Math.max(r - 0.25, 0))}" fill="none" stroke="${ink(a)}" stroke-width=".5"/>`;
// A rounded box with its own corner radii [tl, tr, br, bl].
function rr(x, y, w, h, [a, b, c, d]) {
  return `M${f2(x + a)} ${f2(y)}H${f2(x + w - b)}A${b} ${b} 0 0 1 ${f2(x + w)} ${f2(y + b)}V${f2(y + h - c)}A${c} ${c} 0 0 1 ${f2(x + w - c)} ${f2(y + h)}H${f2(x + d)}A${d} ${d} 0 0 1 ${f2(x)} ${f2(y + h - d)}V${f2(y + a)}A${a} ${a} 0 0 1 ${f2(x + a)} ${f2(y)}Z`;
}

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
const ty = (v) => `transform:translateY(${v}px)`;
// Shown from a to b, switched (a stitch's way: no fade).
const during = (a, b) => anim([[0, HID], [a - EPS, HID], [a, VIS], [b - EPS, VIS], [b, HID]], HID);
// Fades in at a, stays until the reset, then leaves with it.
const fadeIn = (a, s = FADE) => anim([[0, HID], [a, HID, 'ease-out'], [a + s, VIS], [AT.reset, VIS, RESET.ease], [AT.reset + RESET.s, HID]], HID);
// Fades in at a, fades out at b (a label that gives way to the next).
const fadeSpan = (a, b, s = 0.2) => anim([[0, HID], [a, HID, 'ease-out'], [a + s, VIS], [b, VIS, 'ease-in'], [b + s, HID]], HID);
// A bubble: slides up 12 px at a (no fade, as the app does), leaves with the reset.
const slideIn = (a) => anim([[0, `opacity:0;${ty(0)}`], [a - EPS, `opacity:0;${ty(0)}`], [a, `opacity:1;${ty(SLIDE.px)}`, SLIDE.ease], [a + SLIDE.s, `opacity:1;${ty(0)}`],
  [AT.reset, `opacity:1;${ty(0)}`, RESET.ease], [AT.reset + RESET.s, `opacity:0;${ty(-RESET.lift)}`]], 'opacity:0');
// A light that repeats on its own clock (the caret's blink); it stops with the timeline under reduced motion.
function ambient(period, frames, base) {
  if (Math.abs(L / period - Math.round(L / period)) > 1e-9) throw new Error(`period ${period}s does not divide the ${L}s loop`);
  const name = `t${(n++).toString(36)}`;
  css.push(`.${name}{${base};animation:${name} ${period}s step-end infinite}@keyframes ${name}{${frames}}`);
  return `t ${name}`;
}
const g = (cls, body, more = '') => `<g class="${cls}"${more}>${body}</g>`;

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

const mixc = (c, t) => `rgb(${c.map((v, i) => Math.round(v * t + th.ink[i] * (1 - t))).join(' ')})`;
const alpha = (c, a) => `rgb(${c.join(' ')} / ${a})`;
const botVars = (k) => `--ln:${mixc(BOTS[k], 0.72)};--fl:${alpha(BOTS[k], 0.22)};--fl2:${alpha(BOTS[k], 0.55)}`;
// One bot in one state, N stitches (2 px each) at x, y; `beat` sets where in its own clock it starts.
function mark(k, state, N, x, y, { scale = 1, beat = 0, z = true } = {}) {
  const isZ = (tr) => state === 'asleep' && tr.fx && tr.slots?.length > 2;
  const tracks = A[k].draw(state, N).filter((tr) => z || !isZ(tr)).map((tr) => {
    const t = { ...tr, slots: tr.slots && tr.slots.map((s) => ({ ...s })) };
    if (state === 'working' && t.slots) for (const s of t.slots) s.d = +(s.d * WORK_PACE).toFixed(3);
    if (isZ(t)) t.stillSlot = 2; // the z's hold two stitches up, clear of the head
    if (state === 'waiting' && t.slots && t.slots.length > 4) t.slots[0].d = +(t.slots[0].d + KNOCK_REST).toFixed(3);
    if (state === 'waiting' && !t.slots && t.fx) t.fx = [t.fx[0], 2.96 + KNOCK_REST];
    t.delay = +((t.delay || 0) + beat).toFixed(3);
    if (t.fx && t.fxDelay == null) t.fxDelay = t.delay;
    return runs(trackHTML(t, 0, 0, 0));
  }).join('');
  return `<g transform="translate(${x} ${y})${scale !== 1 ? ` scale(${scale})` : ''}" style="${botVars(k)}">${tracks}</g>`;
}
// Ada in its two states over the turn: asleep, working from the wake to the sleep, asleep again.
const ada = (N, x, y, o = {}) => g(during(AT.wake, AT.sleep), mark('lab', 'working', N, x, y, o)) + g(anim([[0, VIS], [AT.wake - EPS, VIS], [AT.wake, HID], [AT.sleep - EPS, HID], [AT.sleep, VIS]], VIS), mark('lab', 'asleep', N, x, y, o));

// ---------- the parts ----------
function shadow() {
  // Calm depth without a blur filter (a filter repaints with every frame): eight faint steps out from the window,
  // each 4 px wider and 1.5 px lower, so the light falls from above.
  let b = '';
  for (let i = 8; i >= 1; i--) { // the widest reaches the picture's edge, 16 out
    const s = i * 4;
    b += `<rect x="${WIN.x - s / 2}" y="${WIN.y - s / 2 + i * 1.5}" width="${WIN.w + s}" height="${WIN.h + s}" rx="${WIN.r + s / 2}" fill="rgb(0 0 0 / ${th.shadow})"/>`;
  }
  return b;
}

function rail() {
  let b = `<path d="${rr(0, 0, RAIL, WIN.h, [WIN.r, 0, 0, WIN.r])}" fill="${th.rail}"/>`;
  b += rect(RAIL - 0.5, 0, 0.5, WIN.h, 0, ink(0.06));
  const tile = (i) => 16 + i * 56;
  b += rect(12, tile(0), 48, 48, 12, ink(0.08));
  b += ada(16, 20, tile(0) + 8, { beat: 1.2 });
  b += mark('corgi', 'waiting', 16, 20, tile(1) + 8, { beat: 0 });
  b += mark('pug', 'asleep', 16, 20, tile(2) + 8, { beat: 2.3 });
  b += mark('frog', 'asleep', 16, 20, tile(3) + 8, { beat: 0.4 });
  b += mark('snail', 'away', 16, 20, tile(4) + 8, { beat: 3.1 });
  // Foot: new bot, and you.
  const fy = WIN.h - 88;
  b += `<path d="M30 ${fy}h12M36 ${fy - 6}v12" fill="none" stroke="${ink(0.64)}" stroke-width="1.5" stroke-linecap="round"/>`;
  b += `<circle cx="36" cy="${WIN.h - 36}" r="16" fill="${th.me}"/><circle cx="36" cy="${WIN.h - 39}" r="5.5" fill="${th.meInk}"/><path d="M26.5 ${WIN.h - 24}c2.5-6.5 16.5-6.5 19 0" fill="${th.meInk}"/>`;
  return b;
}

function header() {
  const name = COPY.bot, w = Math.round(12 + 20 + 8 + tw(name, 14, 500) + 14);
  const x = COL.x + 16;
  return rect(x, 12, w, 32, 16, th.raised) + ring(x, 12, w, 32, 16, 0.06) + ada(10, x + 12, 18, { z: false }) + // inside the pill: no z's
     text(x + 40, 33, name, { size: 14, wt: 500 })
    + text(COL.x + COL.w / 2, 76, COPY.time, { size: 12, fill: ink(0.54), anchor: 'middle' });
}

// Bubbles: 15/22, 7 x 12 padding, radius 18 (transcript.css).
function bubble(side, lines, x, y, cls) {
  const w = Math.ceil(Math.max(...lines.map((l) => tw(l, 15))) + 24), h = 14 + 22 * lines.length;
  const bx = side === 'user' ? x - w : x;
  const fill = side === 'user' ? ink(th.user) : ink(0.04);
  const body = rect(bx, y, w, h, 18, fill) + ring(bx, y, w, h, 18, 0.06) + lines.map((l, i) => text(bx + 12, y + 7 + 22 * i + 16, l)).join('');
  return { w, h, svg: g(cls, body) };
}

const Y = { user: 92 };
function transcript() {
  const right = COL.x + COL.w - 16, left = COL.x + 16;
  const u = bubble('user', COPY.askLines, right, Y.user, slideIn(AT.send + 0.05));
  const yWork = Y.user + u.h + 16;
  // The working line: Ada working, and what it is doing, one label after the other.
  const labels = COPY.working.map((s, i) => g(fadeSpan(AT.work[i] + (i ? 0 : 0.2), i + 1 < AT.work.length ? AT.work[i + 1] - 0.2 : AT.answer - 0.15), text(left + 30, yWork + 22, s, { fill: ink(0.54) }))).join('');
  const line = g(anim([[0, HID], [AT.wake, HID, 'ease-out'], [AT.wake + 0.2, VIS], [AT.answer - 0.15, VIS, 'ease-in'], [AT.answer, HID]], HID), mark('lab', 'working', 10, left + 2, yWork + 6) + labels);
  const a = bubble('bot', COPY.answer, left, yWork, slideIn(AT.answer));
  // The file Ada made: the app's file card (cards.css: radius 22, 72 tall, 16 in, 40 icon, 14/500 and 13).
  const fy = yWork + a.h + 6, fw = 236;
  const icon = rect(left + 16, fy + 16, 40, 40, 10, th.ok) + `<path d="M${left + 26} ${fy + 28}h20M${left + 26} ${fy + 36}h20M${left + 26} ${fy + 44}h20M${left + 34} ${fy + 24}v24" fill="none" stroke="${th.okInk}" stroke-width="1.5" stroke-linecap="round"/>`;
  const card = g(slideIn(AT.answer + 0.12), rect(left, fy, fw, 72, 22, th.fileBox) + ring(left, fy, fw, 72, 22, 0.12) + icon
    + text(left + 66, fy + 33, COPY.file[0], { size: 14, wt: 500 }) + text(left + 66, fy + 51, COPY.file[1], { size: 13, fill: ink(0.66) }));
  return u.svg + line + a.svg + card;
}

// The composer: + , the words, the mic, the voice button that turns into send (composer.css).
function composer() {
  const x = COL.x + 16, w = COL.w - 32, h = 44, y = WIN.h - 16 - h, cy = y + h / 2, tx = x + 44;
  const focus = anim([[0, `stroke:${ink(0.1)}`], [AT.focus, `stroke:${ink(0.1)}`, 'ease'], [AT.focus + 0.15, `stroke:${ink(0.22)}`], [AT.blur, `stroke:${ink(0.22)}`, 'ease'], [AT.blur + 0.15, `stroke:${ink(0.1)}`]], `stroke:${ink(0.1)}`);
  let b = rect(x, y, w, h, 22, th.raised) + `<rect x="${x + 0.25}" y="${y + 0.25}" width="${w - 0.5}" height="${h - 0.5}" rx="21.75" fill="none" stroke-width=".5" class="${focus}"/>`;
  b += `<circle cx="${x + 22}" cy="${cy}" r="14" fill="${ink(0.04)}"/><path d="M${x + 16} ${cy}h12M${x + 22} ${cy - 6}v12" fill="none" stroke="${ink(0.66)}" stroke-width="1.3" stroke-linecap="round"/>`;
  b += g(anim([[0, VIS], [AT.type - EPS, VIS], [AT.type, HID], [AT.send - EPS, HID], [AT.send, VIS]], VIS), text(tx, cy + 5.4, COPY.placeholder, { fill: ink(0.36) }));
  // The words come in whole words, a person's pace: longer words take longer.
  const words = COPY.ask.split(' ');
  let t = AT.type;
  const times = words.map((wd) => { const at = t; t += 0.06 + wd.length * 0.02; return at; });
  if (t > AT.send - 0.2) throw new Error('the typing runs into the send');
  b += words.map((_, i) => {
    const s = words.slice(0, i + 1).join(' ');
    const full = tw(s, 15);
    // A long draft scrolls in the field: the words keep the caret in view, as an input does.
    const room = w - 44 - 80, shift = Math.max(0, full - room);
    const until = i + 1 < words.length ? times[i + 1] : AT.send;
    const edge = shift ? rect(tx - 2, y + 8, 26, h - 16, 0, 'url(#fieldEdge)') : '';
    return g(during(times[i], until), `<g clip-path="url(#field)">${text(tx - shift, cy + 5.4, s)}</g>${edge}<path d="M${f2(tx + full - shift + 1.5)} ${cy - 9}V${cy + 9}" stroke="${ink()}" stroke-width="1.5"/>`);
  }).join('');
  const blink = ambient(1, '0%,49.9%{opacity:1}50%,100%{opacity:0}', VIS);
  b += g(anim([[0, HID], [AT.focus - EPS, HID], [AT.focus, VIS], [AT.type - EPS, VIS], [AT.type, HID], [AT.send - EPS, HID], [AT.send, VIS], [AT.blur - EPS, VIS], [AT.blur, HID]], HID), `<path d="M${tx - 1} ${cy - 9}V${cy + 9}" stroke="${ink()}" stroke-width="1.5" class="${blink}"/>`);
  const mx = x + w - 58, vx = x + w - 22;
  b += `<rect x="${mx - 2.75}" y="${cy - 6.5}" width="5.5" height="9" rx="2.75" fill="none" stroke="${ink(0.66)}" stroke-width="1.3"/><path d="M${mx - 5} ${cy - 0.5}c0 5.5 10 5.5 10 0M${mx} ${cy + 4.5}v2" fill="none" stroke="${ink(0.66)}" stroke-width="1.3" stroke-linecap="round"/>`;
  b += `<circle cx="${vx}" cy="${cy}" r="14" fill="${ink(0.9)}"/>`;
  const sw = (a, b2) => anim([[0, `opacity:0;transform:scale(.5)`], [a, `opacity:0;transform:scale(.5)`, 'cubic-bezier(.22,1,.36,1)'], [a + 0.2, 'opacity:1;transform:scale(1)'], [b2, 'opacity:1;transform:scale(1)', 'cubic-bezier(.22,1,.36,1)'], [b2 + 0.2, 'opacity:0;transform:scale(.5)']], 'opacity:0;transform-box:fill-box;transform-origin:center');
  const voice = anim([[0, 'opacity:1;transform:scale(1)'], [AT.type, 'opacity:1;transform:scale(1)', 'cubic-bezier(.22,1,.36,1)'], [AT.type + 0.2, 'opacity:0;transform:scale(.5)'], [AT.send + 0.05, 'opacity:0;transform:scale(.5)', 'cubic-bezier(.22,1,.36,1)'], [AT.send + 0.25, 'opacity:1;transform:scale(1)']], 'opacity:1;transform-box:fill-box;transform-origin:center');
  b += g(voice, `<path d="M${vx - 6} ${cy - 2}v4M${vx - 3} ${cy - 5}v10M${vx} ${cy - 7}v14M${vx + 3} ${cy - 4.5}v9M${vx + 6} ${cy - 2}v4" stroke="${th.bg}" stroke-width="1.8" stroke-linecap="round"/>`);
  b += g(sw(AT.type, AT.send + 0.05), `<path d="M${vx} ${cy + 6}V${cy - 6}M${vx - 5} ${cy - 1}L${vx} ${cy - 6}L${vx + 5} ${cy - 1}" fill="none" stroke="${th.bg}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`);
  return { svg: b, clip: `<linearGradient id="fieldEdge"><stop offset="0" stop-color="${th.raised}"/><stop offset=".3" stop-color="${th.raised}"/><stop offset="1" stop-color="${th.raised}" stop-opacity="0"/></linearGradient><clipPath id="field"><rect x="${tx - 2}" y="${y}" width="${w - 44 - 80 + 4}" height="${h}"/></clipPath>` };
}

// Ada's computer, as its screen shows it: asleep, Mail, then the spreadsheet filling row by row.
function screen(x, y, w, h) {
  let b = rect(x, y, w, h, 6, th.screen) + ring(x, y, w, h, 6, 0.08);
  // Asleep: Ada's face on a dark screen (the app draws the bot's face there while it sleeps).
  b += g(anim([[0, VIS], [AT.wake - EPS, VIS], [AT.wake, HID], [AT.reset + RESET.s, HID], [AT.reset + RESET.s + EPS, VIS]], VIS), mark('lab', 'asleep', 16, x + w / 2 - 16, y + h / 2 - 14, { beat: 0.6 }));
  const bar = (title) => rect(x + 1, y + 1, w - 2, 15, 0, ink(0.04)) + `<circle cx="${x + 9}" cy="${y + 8.5}" r="2" fill="${ink(0.2)}"/><circle cx="${x + 16}" cy="${y + 8.5}" r="2" fill="${ink(0.2)}"/>` + text(x + w / 2, y + 12, title, { size: 9, fill: ink(0.54), anchor: 'middle' });
  // Mail: a list of messages, the receipts among them marked with a clip.
  let mail = bar('Mail');
  for (let i = 0; i < 6; i++) {
    const ry = y + 24 + i * 15, hit = i !== 1 && i !== 4;
    mail += rect(x + 10, ry, 34 + ((i * 11) % 18), 4, 1, ink(0.32)) + rect(x + 64, ry, 70 + ((i * 23) % 40), 4, 1, ink(0.16)) + (hit ? rect(x + w - 22, ry - 1, 10, 6, 1.5, th.warm) : '');
  }
  b += g(during(AT.wake, AT.screen2), mail);
  // The spreadsheet: a header, eight rows coming in one by one, two marked yellow, then the total.
  let sheet = bar('november.xlsx') + `<path d="M${x + 48} ${y + 16}V${y + h - 1}M${x + 128} ${y + 16}V${y + h - 1}" stroke="${ink(0.08)}" stroke-width="1"/>`;
  sheet += rect(x + 8, y + 22, 24, 4, 1, ink(0.4)) + rect(x + 56, y + 22, 30, 4, 1, ink(0.4)) + rect(x + w - 40, y + 22, 30, 4, 1, ink(0.4));
  for (let i = 0; i < 8; i++) {
    const ry = y + 32 + i * 9, yellow = i === 2 || i === 6, at = AT.rows + i * AT.rowStep;
    const row = (yellow ? rect(x + 2, ry - 2, w - 4, 8, 1, th.warm, ' opacity=".28"') : '')
      + rect(x + 8, ry, yellow ? 0 : 26, 3, 1, ink(0.24)) + rect(x + 56, ry, 40 + ((i * 17) % 28), 3, 1, ink(0.24)) + rect(x + w - 10 - (18 + ((i * 7) % 12)), ry, 18 + ((i * 7) % 12), 3, 1, ink(0.32));
    sheet += g(anim([[0, HID], [at - EPS, HID], [at, VIS], [AT.reset, VIS, RESET.ease], [AT.reset + RESET.s, HID]], HID), row);
  }
  sheet += g(anim([[0, HID], [AT.totalIn - EPS, HID], [AT.totalIn, VIS], [AT.reset, VIS, RESET.ease], [AT.reset + RESET.s, HID]], HID), `<path d="M${x + 2} ${y + h - 15.5}H${x + w - 2}" stroke="${ink(0.2)}" stroke-width="1"/>` + text(x + 8, y + h - 5, 'Total', { size: 9, wt: 500, fill: ink(0.66) }) + text(x + w - 10, y + h - 5, COPY.total, { size: 9, wt: 500, anchor: 'end' }));
  // Asleep after the work: the screen keeps the sheet, dimmed.
  const dim = anim([[0, HID], [AT.screen2 - EPS, HID], [AT.screen2, VIS], [AT.sleep, VIS, 'ease'], [AT.sleep + 0.6, 'opacity:.5'], [AT.reset, 'opacity:.5', RESET.ease], [AT.reset + RESET.s, HID]], HID);
  b += g(dim, sheet);
  return b;
}

function panel() {
  const cx = PX + PANEL / 2;
  let b = rect(PX, 0, 0.5, WIN.h, 0, ink(0.06));
  b += `<circle cx="${WIN.w - 28}" cy="28" r="14" fill="${th.raised}"/><path d="M${WIN.w - 32} 24l8 8m0-8l-8 8" fill="none" stroke="${ink(0.66)}" stroke-width="1.3" stroke-linecap="round"/>`;
  b += ada(16, cx - 32, 26, { scale: 2, beat: 0.2 });
  b += text(cx, 114, COPY.bot, { size: 17, wt: 500, anchor: 'middle' });
  // Tabs: Activity, and Library, which gets the file (a count and a dot for something new).
  const tA = tw('Activity', 13) + 16, lib0 = 'Library', lib1 = 'Library 1';
  const tL0 = tw(lib0, 13) + 16, tL1 = tw(lib1, 13) + 16;
  const tabs = (lw) => { const total = tA + 2 + lw; return cx - total / 2; };
  const before = tabs(tL0), after = tabs(tL1);
  const tabRow = (x0, lw, lab, dot) => rect(x0, 130, tA, 26, 13, ink(0.06)) + text(x0 + tA / 2, 147.5, 'Activity', { size: 13, anchor: 'middle' }) + text(x0 + tA + 2 + lw / 2, 147.5, lab, { size: 13, anchor: 'middle', fill: ink(0.66) }) + (dot ? `<circle cx="${f2(x0 + tA + 2 + lw - 4)}" cy="134" r="3" fill="${ink()}"/>` : '');
  b += g(anim([[0, VIS], [AT.library - EPS, VIS], [AT.library, HID], [AT.reset + RESET.s, HID], [AT.reset + RESET.s + EPS, VIS]], VIS), tabRow(before, tL0, lib0, false));
  b += g(anim([[0, HID], [AT.library - EPS, HID], [AT.library, VIS], [AT.reset + RESET.s, VIS], [AT.reset + RESET.s + EPS, HID]], HID), tabRow(after, tL1, lib1, true));
  // Bot's computer: the screen, the name, the state.
  const L0 = PX + 16, W0 = PANEL - 32;
  b += text(L0 + 12, 189, 'Bot’s computer', { size: 13, fill: ink(0.66) });
  b += rect(L0, 200, W0, 182, 12, th.raised) + ring(L0, 200, W0, 182, 12, 0.06);
  b += screen(L0 + 8, 208, W0 - 16, 124);
  b += text(L0 + 12, 357, 'Ada’s computer', { size: 13, wt: 500 });
  const st = (s, cls) => g(cls, text(L0 + 12, 373, s, { size: 12, fill: ink(0.54) }));
  b += st('Asleep', anim([[0, VIS], [AT.wake - EPS, VIS], [AT.wake, HID], [AT.sleep - EPS, HID], [AT.sleep, VIS]], VIS)) + st('Working', during(AT.wake, AT.sleep));
  // What Ada did: one line per step, as it happens.
  b += text(L0 + 12, 414, 'What Ada did', { size: 13, fill: ink(0.66) });
  COPY.steps.forEach(([s, t], i) => {
    const y = 438 + i * 24;
    b += g(fadeIn(AT.steps[i]), `<path d="M${L0 + 12} ${y - 4}l3 3 6-6.5" fill="none" stroke="${th.ok}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>` + text(L0 + 30, y, s, { size: 13 }) + text(L0 + W0 - 12, y, t, { size: 12, fill: ink(0.54), anchor: 'end' }));
  });
  return b;
}

// ---------- the picture ----------
function heroSvg(theme) {
  th = THEMES[theme]; css = []; n = 0; KF.clear();
  const comp = composer();
  const body = [shadow(), `<g transform="translate(${WIN.x} ${WIN.y})" fill="${ink()}">`, rect(0, 0, WIN.w, WIN.h, WIN.r, th.bg), rail(), header(), transcript(), comp.svg, panel(), ring(0, 0, WIN.w, WIN.h, WIN.r, th.edge), '</g>'].join('\n');
  const marks = [`.c-a{fill:var(--ln)}.c-f{fill:var(--fl)}.c-F{fill:var(--fl2)}.c-e,.c-n,.c-k{fill:${th.mk}}.c-h{fill:${th.shine}}`,
    `.c-r{fill:${ROSE}}.c-w{fill:${th.warm}}.c-m{fill:${th.muted}}.c-o{fill:${th.off}}`, ...[...KF].map(([b, k]) => `@keyframes ${k}{${b}}`)];
  const title = 'BarkBot: Ada, a Labrador bot, puts last month’s receipts in one spreadsheet on its own computer';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${VW}" height="${VH}" viewBox="0 0 ${VW} ${VH}" role="img" aria-labelledby="hero-title hero-desc">
<title id="hero-title">${esc(title)}</title>
<desc id="hero-desc">BarkBot's window. On the left, a rail of five bots drawn in stitched lines: Ada the Labrador, a corgi waiting for you with an amber dot in a ring, a pug and a frog asleep, a dotted snail away. In the middle, a person asks Ada to put last month's receipts in one spreadsheet and add them up. Ada wakes and works, and its Activity panel on the right shows its computer's screen as it looks through Mail and fills the sheet, with each step listed. Ada answers with the total and the file, november.xlsx, and goes back to sleep. With reduced motion it shows the finished turn, still.</desc>
<!-- Generated by scripts/generate-hero.mjs (npm run hero). Do not edit by hand. Font: Geist, Copyright 2024 The Geist Project Authors (https://github.com/vercel/geist-font), SIL Open Font License 1.1 (https://openfontlicense.org); the licence is in scripts/hero/Geist-OFL.txt. -->
<style>
@font-face{font-family:"Geist";src:url(data:font/woff2;base64,${FONT}) format("woff2");font-weight:100 900}
text{font-family:Geist,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
${marks.join('\n')}
${css.join('\n')}
@media (prefers-reduced-motion:reduce){.t{animation-delay:-${STILL}s!important;animation-play-state:paused!important}.fx,.mv,.fr{animation:none!important}.fr:not([data-still]){opacity:0}.mv{transform:var(--st)}.fx{opacity:var(--so)}}
</style>
<defs>${comp.clip}</defs>
${body}
</svg>
`;
}

export function heroSvgs() {
  need.clear();
  const out = { light: heroSvg('light'), dark: heroSvg('dark') };
  const missing = [...need].filter((k) => WIDTHS[k] === undefined);
  return { ...out, need: [...need], missing };
}
export const FILES = { light: 'docs/images/brand/hero-light.svg', dark: 'docs/images/brand/hero-dark.svg' };

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = heroSvgs();
  if (r.missing.length) { console.error(`${r.missing.length} strings have no measured width: run node scripts/hero/measure-text.mjs`); process.exit(1); }
  for (const t of ['light', 'dark']) { writeFileSync(path(FILES[t]), r[t]); console.log(`${FILES[t]}  ${Buffer.byteLength(r[t]).toLocaleString('en')} bytes`); }
}
