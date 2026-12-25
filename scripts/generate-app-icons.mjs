// The icons of BarkBot in a window of its own (app/public/barkbot.webmanifest, linked in app/src/routes/__root.tsx): what
// Chrome and Edge install, and what Safari's Add to Dock takes. The picture is the still Labrador of app/src/components/mark.ts
// (generate-marks.mjs), stitch for stitch, in the tab icon's dark inks on the app's dark ground: an icon in the Dock stands on
// any colour, so it brings its own ground.
//   icon-*      a rounded tile with air around it, as the Mac's own icons have
//   maskable-*  the ground to every edge and the dog inside the middle circle: the system cuts the shape itself
//   apple-*     the same, for Safari
// node scripts/generate-app-icons.mjs writes them; --check compares the pixels (not the bytes: zlib packs differently from
// one Node to the next).
import { readFileSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync, inflateSync } from 'node:zlib';
import { path } from './lib/data.mjs';

// stitch: pixels a side of one of the mark's 16 stitches, a whole number. tile: the rounded tile's side; none is the whole square.
const ICONS = [
  { file: 'icon-192.png', size: 192, stitch: 7, tile: 154 },
  { file: 'icon-512.png', size: 512, stitch: 18, tile: 412 },
  { file: 'maskable-192.png', size: 192, stitch: 8 },
  { file: 'maskable-512.png', size: 512, stitch: 20 },
  { file: 'apple-touch-icon.png', size: 180, stitch: 8 },
];
const GROUND = [18, 18, 18]; // --bg, styles/base.css
const ROUND = 0.225; // the corner of a Mac icon's tile, as a part of its side

// Read as text: the file is the app's own, and what is wanted is three paths and their dark inks.
const mark = readFileSync(path('app', 'src', 'components', 'mark.ts'), 'utf8');
const need = (re) => { const m = mark.match(re); if (!m) throw new Error(`mark.ts does not hold ${re}`); return m; };
const over = (css) => { const [r, g, b, a = 1] = css.match(/[\d.]+/g).map(Number); return [r, g, b].map((v, i) => Math.round(v * a + GROUND[i] * (1 - a))); };
const dark = need(/dark\)\{\.l\{fill:([^}]+)\}\.k\{fill:([^}]+)\}/);
const inks = { fill: over(need(/\.f\{fill:([^}]+)\}/)[1]), line: over(dark[1]), ink: over(dark[2]) };
const stitches = Object.entries(inks).flatMap(([name, colour]) =>
  [...need(new RegExp(`^  ${name}: '([^']+)'`, 'm'))[1].matchAll(/M(\d+) (\d+)h(\d+)/g)].flatMap(([, x, y, w]) => Array.from({ length: w / 2 }, (_, i) => ({ x: x / 2 + i, y: y / 2, colour }))));
const span = (k) => { const v = stitches.map((s) => s[k]); return [Math.min(...v), Math.max(...v) + 1]; };

function draw({ size, stitch, tile }) {
  const px = Buffer.alloc(size * size * 4);
  // How much of a pixel the tile covers, from 8 x 8 points in it. The ground's colour is there also where it covers nothing.
  const half = (tile ?? 0) / 2, r = half * 2 * ROUND, inside = (x, y) => { const dx = Math.max(0, Math.abs(x - size / 2) - half + r), dy = Math.max(0, Math.abs(y - size / 2) - half + r); return dx * dx + dy * dy <= r * r; };
  const covers = (x, y) => { if (!tile) return 255; let n = 0; for (let i = 0; i < 64; i++) n += inside(x + ((i % 8) + 0.5) / 8, y + ((i >> 3) + 0.5) / 8); return Math.round((n / 64) * 255); };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) px.set([...GROUND, covers(x, y)], (y * size + x) * 4);
  // The dog in the middle: the middle of what is drawn, not of the grid, which has more air under it than over.
  const [left, top] = ['x', 'y'].map((k) => { const [a, b] = span(k); return Math.round((size - (a + b) * stitch) / 2); });
  for (const s of stitches) for (let j = 0; j < stitch; j++) for (let i = 0; i < stitch; i++) px.set([...s.colour, 255], ((top + s.y * stitch + j) * size + left + s.x * stitch + i) * 4);
  return px;
}
function png(size, px) {
  const chunk = (type, data) => { const out = Buffer.alloc(data.length + 12); out.writeUInt32BE(data.length); out.write(type, 4, 'latin1'); data.copy(out, 8); out.writeUInt32BE(crc32(out.subarray(4, data.length + 8)), data.length + 8); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head.set([8, 6], 8); // 8 bits, red green blue alpha
  const rows = Buffer.concat(Array.from({ length: size }, (_, y) => Buffer.concat([Buffer.of(0), px.subarray(y * size * 4, (y + 1) * size * 4)])));
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// What png() made, unpacked: its head and its rows.
const unpack = (b) => { const long = b.readUInt32BE(33); return Buffer.concat([b.subarray(0, 33), inflateSync(b.subarray(41, 41 + long)), b.subarray(45 + long)]); };

const args = process.argv.slice(2), check = args[0] === '--check';
if (args.length > 1 || (args.length && !check)) { console.error(`usage: node scripts/generate-app-icons.mjs [--check] (got ${args.join(' ')})`); process.exit(2); }
let stale = 0;
for (const icon of ICONS) {
  const file = path('app', 'public', icon.file), out = png(icon.size, draw(icon));
  if (!check) { writeFileSync(file, out); console.log(`app/public/${icon.file}  ${out.length} bytes`); continue; }
  let same = false;
  try { same = unpack(readFileSync(file)).equals(unpack(out)); } catch {}
  if (!same) { stale++; console.error(`app/public/${icon.file} is not what scripts/generate-app-icons.mjs draws: run it`); }
}
if (check) { if (stale) process.exit(1); console.log(`app icons: ${ICONS.length} files match scripts/generate-app-icons.mjs`); }
