// The gear at the panel's top left, the clock beside Create a routine and the paperclip before Attach files, against Grok Bot 1.11.1: read from pictures of the
// real app at 1x, dark, 22 December 2026, about ±0.2 of a pixel by how much of each edge pixel is inked. No browser: the
// drawings are read from Details.tsx, 16 by 16, with the icons' line of 1.3 (base.css .icon) round them; the clip's from menu-icons.tsx.
import test from 'node:test';
import assert from 'node:assert/strict';
import { read } from './lib/data.mjs';

const source = read('app/src/components/Details.tsx');
const line = Number(/\.icon \{[^}]*stroke-width: ([\d.]+)/.exec(read('app/src/styles/base.css'))[1]);
const near = (a, b, within, what) => assert.ok(Math.abs(a - b) <= within, `${what}: ${a.toFixed(2)}, the real app's ${b}`);

test('the gear is as large as the real one, with as large a hole, and even all round', () => {
  const d = /aria-label="Bot settings"[^\n]*\n\s*<Icon d="([^"]+)"/.exec(source)?.[1];
  assert.ok(d, 'no drawing for the gear');
  const [, hole, rim] = /^M8 [\d.]+a([\d.]+) .*?M([^M]+)z$/.exec(d);
  near(2 * Number(hole) + line, 5.7, 0.2, 'the hole\'s ring, across');
  const points = rim.split('L').map((p) => p.split(' ').map(Number));
  assert.equal(points.length, 24, 'six teeth of four corners');
  const across = (i) => Math.max(...points.map((p) => p[i])) - Math.min(...points.map((p) => p[i])) + line;
  near(across(1), 15.1, 0.2, 'top to bottom');
  near(across(0), 14.3, 0.2, 'side to side');
  // Each tooth is the one before it, a sixth of a turn on.
  points.forEach(([x, y], i) => {
    const [X, Y] = points[(i + 4) % 24], turn = Math.PI / 3;
    near(8 + (x - 8) * Math.cos(turn) - (y - 8) * Math.sin(turn), X, 0.02, `corner ${i}, across`);
    near(8 + (x - 8) * Math.sin(turn) + (y - 8) * Math.cos(turn), Y, 0.02, `corner ${i}, down`);
  });
});

test('the clock\'s hands stand at nine: one straight up, one straight to the left, as long as each other', () => {
  const d = /<Icon d="([^"]+)" \/>\} label="Create a routine"/.exec(source)?.[1];
  assert.ok(d, 'no drawing for the clock');
  const [, r, up, left] = /^M8 [\d.]+a([\d.]+) .*zM8 ([\d.]+)V8H([\d.]+)$/.exec(d) ?? assert.fail(`the hands of ${d}`);
  near(2 * Number(r) + line, 15.1, 0.2, 'the disc, across');
  near(8 - Number(up) + line / 2, 4, 0.2, 'the hand up');
  near(8 - Number(left) + line / 2, 4, 0.2, 'the hand to the left');
});

test('the paperclip before Attach files stands straight up, as large as the real one', () => {
  const [, box, d] = /export const attachIcon = \(\s*<svg className="icon clip" viewBox="([^"]+)"[^>]*>\s*<path d="([^"]+)"/.exec(read('app/src/components/menu-icons.tsx')) ?? assert.fail('no drawing for the paperclip');
  assert.match(read('app/src/components/overlays/Menus.tsx'), /icon=\{attachIcon\}\s*label="Attach files"/, 'the + menu draws it');
  // Only lines straight up or down and half rounds between them, so it leans neither way.
  const [, x, start, down, outer, across, top, bend, back] = /^M([\d.]+) ([\d.]+)v([\d.]+)a([\d.]+) \4 0 0 0 ([\d.]+) 0V([\d.]+)a([\d.]+) \7 0 0 0-([\d.]+) 0v[\d.]+a[\d.]+ [\d.]+ 0 0 0 [\d.]+ 0V[\d.]+$/.exec(d)?.map(Number) ?? assert.fail(`the clip leans: ${d}`);
  const overlays = read('app/src/styles/overlays.css');
  const [, thin] = /\.composer-menu \.clip \{ overflow: visible; stroke-width: ([\d.]+); \}/.exec(overlays) ?? assert.fail('no line for the clip');
  assert.deepEqual([across, back], [2 * outer, 2 * bend], 'half rounds');
  near(across + Number(thin), 9.8, 0.2, 'side to side');
  near(start + down + outer - (top - bend) + Number(thin), 13.15, 0.2, 'top to bottom');
  // One to one: 12 of the drawing in the 12 its box is wide, the box 3 in from the row's square of 18.
  const wide = /\.composer-menu \.menu-icon \.icon \{ width: ([\d.]+)px; height: \1px; \}/.exec(overlays)?.[1];
  assert.equal(box, `3 3 ${wide} ${wide}`);
  near(x - Number(thin) / 2, 4.1, 0.2, 'its left, in the square');
});
