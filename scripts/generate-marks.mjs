// The README's flock: the five Barkbot marks («Linjetegning», scripts/marks/) in a row, each going through its
// states on its own clock. Writes docs/images/brand/marks-light.svg and marks-dark.svg; --check only compares.
// Also the still mark, BarkBot's face where it stands alone: favicon.svg, app/src/components/mark.ts for the
// rail's Main Bot and the browser tab's icon, and tui/mark.ts for the terminal demo.
//
// Shape moves only in whole stitches (frames swapped by opacity, step-end; offsets by translate); only light
// moves smoothly. Pure CSS in the SVG, no script and no font files, so it plays inside GitHub's <img>.
// With reduced motion every mark holds still in the state it shows at the start.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { path } from './lib/data.mjs';

const { A, ART, KF, frame, trackHTML } = createRequire(import.meta.url)('./marks/marks.cjs');

// The inks: BarkUI and Barkbot tokens, as the mark study uses them (app/src/styles/light.css and dark.css).
const THEMES = {
  light: { ink: [17, 17, 17], mk: 'rgb(17 17 17 / 0.9)', muted: 'rgb(17 17 17 / 0.5)', off: 'rgb(17 17 17 / 0.36)', label: 'rgb(17 17 17 / 0.54)', warm: 'hsl(35 92% 44%)', shine: 'rgb(255 255 255)', face: [160, 160, 160] },
  dark: { ink: [245, 245, 245], mk: 'rgb(245 245 245 / 0.94)', muted: 'rgb(245 245 245 / 0.5)', off: 'rgb(245 245 245 / 0.34)', label: 'rgb(245 245 245 / 0.54)', warm: 'hsl(38 94% 56%)', shine: 'rgb(18 18 18)', face: [108, 108, 108] },
};
const ROSE = '#e5577a';

// The flock, left to right, in Barkbot's bot colours (a yellow and an orange bot, so the waiting
// signal shows it holds on amber), and where in its day each one is when the picture starts.
const FLOCK = [
  { key: 'lab', colour: [246, 148, 18], at: 12 },
  { key: 'corgi', colour: [249, 103, 14], at: 18.2 },
  { key: 'pug', colour: [24, 132, 252], at: 3 },
  { key: 'frog', colour: [20, 195, 112], at: 31 },
  { key: 'snail', colour: [144, 90, 251], at: 26 },
];

// One day, in seconds. Waiting lasts exactly two of its knocks (2.96 s each), and the day is twelve
// knocks long, so a bot that starts waiting always pauses, then hops twice.
const KNOCK = 2.96;
const DAY = [['asleep', 9], ['working', 8.76], ['waiting', 2 * KNOCK], ['working', 2 * KNOCK], ['away', 2 * KNOCK]];
const C = +DAY.reduce((s, [, d]) => s + d, 0).toFixed(3);
const WORDS = { asleep: 'asleep', working: 'working', waiting: 'waiting for you', away: 'away' };
const STATES = Object.keys(WORDS);
const WORK_PACE = 1.5; // working runs half again as slow as in the app's 20 px line: calm at README size

const N = 16, SLOT = 26, LEFT = 5, TOP = 8; // in stitches (2 px)
const W = FLOCK.length * SLOT * 2, H = 64, SCALE = 2;
const r3 = (x) => +x.toFixed(3);
const pc = (x) => r3((x / C) * 100) + '%';
const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v * t + b[i] * (1 - t))).join(' ')})`;
const alpha = (c, a) => `rgb(${c.join(' ')} / ${a})`;

// The engine draws one square per stitch; runs of stitches in a row become one rectangle (same pixels, a third the bytes).
const runs = (html) => html.replace(/ d="([^"]*)"/g, (_, d) => {
  const rows = new Map();
  for (const [, x, y] of d.matchAll(/M(-?\d+) (-?\d+)h2v2h-2z/g)) (rows.get(+y) ?? rows.set(+y, []).get(+y)).push(+x);
  let out = '';
  for (const [y, xs] of [...rows].sort((a, b) => a[0] - b[0])) {
    xs.sort((a, b) => a - b);
    for (let i = 0; i < xs.length;) { let j = i; while (j + 1 < xs.length && xs[j + 1] === xs[j] + 2) j++; const w = xs[j] - xs[i] + 2; out += `M${xs[i]} ${y}h${w}v2h-${w}z`; i = j + 1; }
  }
  return ` d="${out}"`;
}).replace(/ data-still(?=[ >])/g, ' data-still=""'); // the engine writes HTML; an SVG file is XML

const stateAt = (t) => { let acc = 0; for (const [s, d] of DAY) { if (t < acc + d) return s; acc += d; } return DAY[0][0]; };
const startOf = (state) => { let acc = 0; for (const [s, d] of DAY) { if (s === state) return acc; acc += d; } };

// Which state shows when, as a step-end opacity track over the whole day.
function visibility(state) {
  let acc = 0, body = '';
  for (const [s, d] of DAY) { body += `${pc(acc)}{opacity:${s === state ? 1 : 0}}`; acc += d; }
  return body + `100%{opacity:${DAY[0][0] === state ? 1 : 0}}`;
}

function svg(theme) {
  const T = THEMES[theme];
  KF.clear();
  let body = '';
  FLOCK.forEach(({ key, colour, at }, i) => {
    const bot = colour ?? T.face;
    const vars = `--ln:${mix(bot, T.ink, 0.72)};--fl:${alpha(bot, 0.22)};--fl2:${alpha(bot, 0.55)}`;
    const cx = (i * SLOT + LEFT + N / 2) * 2;
    let groups = '';
    for (const state of STATES) {
      const tracks = A[key].draw(state, N).map((tr) => {
        const t = { ...tr, slots: tr.slots && tr.slots.map((s) => ({ ...s })) };
        if (state === 'working' && t.slots) for (const s of t.slots) s.d = r3(s.d * WORK_PACE);
        // The z's hold still two stitches up, clear of the head (the engine starts them where they rise from).
        if (state === 'asleep' && t.fx && t.slots?.length > 2) t.stillSlot = 2;
        const period = t.slots ? t.slots.reduce((s, x) => s + x.d, 0) : 0;
        // Waiting: the knock starts with the state. Everything else: each bot on its own beat.
        if (state === 'waiting' && t.slots && Math.abs(period - KNOCK) < 1e-6) {
          const entry = (((startOf('waiting') - at) % C) + C) % C;
          t.delay = r3((KNOCK - (entry % KNOCK)) % KNOCK);
        } else t.delay = r3((t.delay || 0) + at);
        if (t.fx && t.fxDelay == null) t.fxDelay = t.delay;
        return runs(trackHTML(t, i * SLOT + LEFT, TOP, 0));
      }).join('');
      const label = `<text class="l${state === 'waiting' ? ' l-w' : ''}" x="${cx}" y="${H - 6}">${WORDS[state]}</text>`;
      const on = stateAt(at) === state ? ' on' : '';
      groups += `<g class="s${on}" style="animation:v-${state} ${C}s step-end -${at}s infinite">${tracks}${label}</g>`;
    }
    body += `<g class="b" data-bot="${A[key].name}" style="${vars}">${groups}</g>\n`;
  });
  const frames = [...KF].map(([b, n]) => `@keyframes ${n}{${b}}`).concat(STATES.map((s) => `@keyframes v-${s}{${visibility(s)}}`));
  const css = [
    `.c-a{fill:var(--ln)}.c-f{fill:var(--fl)}.c-F{fill:var(--fl2)}.c-e,.c-n,.c-k{fill:${T.mk}}.c-h{fill:${T.shine}}`,
    `.c-r{fill:${ROSE}}.c-w{fill:${T.warm}}.c-m{fill:${T.muted}}.c-o{fill:${T.off}}`,
    `.l{font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;font-size:6px;font-weight:500;text-anchor:middle;fill:${T.label}}.l-w{fill:${T.mk}}`,
    // Reduced motion: every mark holds the state it starts in, on its still frame.
    '@media (prefers-reduced-motion:reduce){.s,.fx,.mv,.fr{animation:none!important}.s{opacity:0}.s.on{opacity:1}.fr:not([data-still]){opacity:0}.mv{transform:var(--st)}.fx{opacity:var(--so)}}',
    ...frames,
  ].join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W * SCALE}" height="${H * SCALE}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="marks-title" shape-rendering="crispEdges">
<title id="marks-title">A Labrador, a corgi, a pug, a frog and a snail, drawn in stitches. Each in turn sleeps, works, waits for you with an amber dot inside a ring, and goes away as a dotted outline.</title>
<!-- Generated by scripts/generate-marks.mjs (npm run marks). Do not edit by hand. -->
<style>
${css}
</style>
${body}</svg>
`;
}

// The still mark: the flock's first bot, the Labrador in its colour, open-eyed and at rest. No part moves and
// nothing animates, so it reads the same as a 16 px tab icon, a favicon and the rail's 34 px Main Bot face.
// One path per ink, each run of stitches in a row one rectangle, on a 32 x 32 grid (16 stitches of 2 px).
// The app also draws the engine's own 12 and 10 stitch Labradors, where 16 would not land on whole pixels.
const STILL = FLOCK[0];
const INK = { f: 'fill', a: 'line', e: 'ink', n: 'ink' };
function still(N = 16, eyes = 'open') {
  const rows = { fill: new Map(), line: new Map(), ink: new Map() };
  for (const [, [x, y, k]] of frame(ART[STILL.key][N], N, { eyes })) {
    if (!INK[k]) throw new Error(`the still mark draws a stitch of class ${k}, which has no ink`);
    if (x < 0 || y < 0 || x >= N || y >= N) throw new Error(`the still mark draws a stitch at ${x},${y}, outside its ${N} stitches`);
    const at = rows[INK[k]];
    (at.get(y) ?? at.set(y, []).get(y)).push(x);
  }
  const d = {};
  for (const [ink, at] of Object.entries(rows)) {
    d[ink] = '';
    for (const [y, xs] of [...at].sort((a, b) => a[0] - b[0])) {
      xs.sort((a, b) => a - b);
      for (let i = 0; i < xs.length;) { let j = i; while (j + 1 < xs.length && xs[j + 1] === xs[j] + 1) j++; const w = (j - i + 1) * 2; d[ink] += `M${xs[i] * 2} ${y * 2}h${w}v2h-${w}z`; i = j + 1; }
    }
  }
  return d;
}
// The still mark inside a 32 x 32 svg, with the flock's light inks, and its dark ones where the system is dark
// (the browser's tab strip follows the system, not the app's theme).
function icon(d) {
  const inks = (T) => `.l{fill:${mix(STILL.colour, T.ink, 0.72)}}.k{fill:${T.mk}}`;
  return `<style>.f{fill:${alpha(STILL.colour, 0.22)}}${inks(THEMES.light)}@media (prefers-color-scheme:dark){${inks(THEMES.dark)}}</style>` +
    `<g shape-rendering="crispEdges"><path class="f" d="${d.fill}"/><path class="l" d="${d.line}"/><path class="k" d="${d.ink}"/></g>`;
}
function favicon(d) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" role="img" aria-labelledby="mark-title">
<title id="mark-title">BarkBot</title>
<!-- Generated by scripts/generate-marks.mjs (npm run marks). Do not edit by hand. -->
${icon(d)}
</svg>
`;
}
// A single-quoted TypeScript string: the svg's own quotes are double, and nothing in it needs escaping.
const quoted = (s) => { if (/['\\\n]/.test(s)) throw new Error(`mark.ts cannot quote ${s.slice(0, 40)}`); return `'${s}'`; };
function markTs(d) {
  return `// BarkBot's mark, still: the «Linjetegning» Labrador (scripts/marks/) in the README flock's colour, open-eyed,
// 16 stitches of 2 px on a 32 x 32 grid. The app draws it as the Main Bot's picture (parts.tsx MainFace); the browser tab's
// icon (chat/tab-icon.ts) is MARK_ICON, the same picture as favicon.svg.
// Generated by scripts/generate-marks.mjs (npm run marks). Do not edit by hand.
export const MARK = {
  colour: ${quoted(`rgb(${STILL.colour.join(' ')})`)},
  fill: ${quoted(d.fill)},
  line: ${quoted(d.line)},
  ink: ${quoted(d.ink)},
} as const

// The same Labrador by stitches a side: MARK, and the engine's own smaller drawings, where 16 stitches would
// not land on whole pixels (24 px is 12 stitches of 2, 20 px is 10). Each is on a grid of 2 a stitch.
export const MARKS = {
  16: MARK,
${[12, 10].map((n) => { const s = still(n); return `  ${n}: {fill: ${quoted(s.fill)}, line: ${quoted(s.line)}, ink: ${quoted(s.ink)}},`; }).join('\n')}
} as const
// The 10-stitch one with its eyes closed, for the computer card while the computer is asleep.
export const MARK_ASLEEP = ${((s) => `{fill: ${quoted(s.fill)}, line: ${quoted(s.line)}, ink: ${quoted(s.ink)}} as const`)(still(10, 'closed'))}

// The picture inside a 32 x 32 svg, its inks set for a light and a dark tab strip.
export const MARK_ICON = ${quoted(icon(d))}
`;
}

// The terminal's mark (tui/mark.ts): the same Labrador, one character per stitch, which the TUI demo draws two
// stitches to a cell in half blocks. A terminal cell has no alpha, so each ink is the favicon's dark one laid on
// the app's dark ground (rgb 18), the ground the TUI draws on. MARK_SMALL is the engine's own 10-stitch drawing.
const TUI_INK = { a: 'a', f: 'f', e: 'k', n: 'k' };
const DARK_GROUND = [18, 18, 18];
function chart(n) {
  const rows = Array.from({ length: n }, () => Array(n).fill('.'));
  for (const [, [x, y, k]] of frame(ART[STILL.key][n], n, { eyes: 'open' })) {
    if (!TUI_INK[k]) throw new Error(`the terminal mark draws a stitch of class ${k}, which has no ink`);
    if (x < 0 || y < 0 || x >= n || y >= n) throw new Error(`the terminal mark draws a stitch at ${x},${y}, outside its ${n} stitches`);
    rows[y][x] = TUI_INK[k];
  }
  return rows.map((row) => row.join(''));
}
const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const over = (c, a, ground) => c.map((v, i) => v * a + ground[i] * (1 - a));
function tuiTs() {
  const T = THEMES.dark;
  const mk = +T.mk.match(/\/ ([\d.]+)\)$/)[1];
  const inks = { a: hex(over(STILL.colour, 0.72, T.ink)), f: hex(over(STILL.colour, 0.22, DARK_GROUND)), k: hex(over(T.ink, mk, DARK_GROUND)) };
  const list = (rows) => rows.map((row) => `  "${row}",`).join('\n');
  return `// BarkBot's mark in the terminal: the «Linjetegning» Labrador, the same still picture as favicon.svg and the app's
// MARK (app/src/components/mark.ts), one character per stitch: a line, f fill, k ink (eyes and nose), . nothing.
// The demo stacks two stitches in a cell as half blocks. MARK is 16 stitches (16 columns, 8 rows); MARK_SMALL,
// for a short panel, is the engine's own 10-stitch drawing. The inks are the favicon's dark ones on rgb 18.
// Generated by scripts/generate-marks.mjs (npm run marks). Do not edit by hand.
export const MARK_INKS: Record<string, string> = { a: "${inks.a}", f: "${inks.f}", k: "${inks.k}" }

export const MARK = [
${list(chart(N))}
]

export const MARK_SMALL = [
${list(chart(10))}
]
`;
}

// Only --check, or nothing: anything else (a typo like --chek) used to fall through to a write.
const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== '--check')) {
  console.error(`usage: node scripts/generate-marks.mjs [--check] (got ${args.join(' ')})`);
  process.exit(2);
}
const check = args[0] === '--check';
const d = still();
const outputs = [
  ...Object.keys(THEMES).map((theme) => [`docs/images/brand/marks-${theme}.svg`, svg(theme)]),
  ['favicon.svg', favicon(d)],
  ['app/src/components/mark.ts', markTs(d)],
  ['tui/mark.ts', tuiTs()],
];
let stale = 0;
for (const [name, out] of outputs) {
  const file = path(...name.split('/'));
  if (!check) { writeFileSync(file, out); console.log(`${name}  ${Buffer.byteLength(out).toLocaleString('en')} bytes`); continue; }
  let now = null;
  try { now = readFileSync(file, 'utf8'); } catch {}
  if (now !== out) { stale++; console.error(`${name} is not what scripts/generate-marks.mjs draws: run npm run marks`); }
}
if (check) { if (stale) process.exit(1); console.log(`marks: ${outputs.length} files match scripts/generate-marks.mjs`); }
