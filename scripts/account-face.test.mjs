// The account's picture at the foot of the rail, for an account with no photo, against Grok Bot 1.11.1: read from a picture of
// the real app at 1x, dark, 22 December 2026, about ±1 px, on the 36 px disc. No browser: the drawing is reckoned from rail.css.
// That it is drawn, and stands out in both themes: scripts/lib/plain-faces.mjs, and the pairs in contrast.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { read } from './lib/data.mjs';

const DISC = 36;
const REAL = {
  ground: [160, 195, 255], person: [67, 116, 224],
  head: [11.5, 7.3, 13.4, 13.4],                                       // x, y, width, height
  // The shoulders' left edge by height in the disc, round above and straight below, and the right one down to the dot that lies there.
  left: [[24.5, 10.3], [25.5, 8.4], [26.5, 7.5], [28.5, 6.8], [30.5, 6.8]],
  right: [[24.5, 26.2], [25.5, 27.7]],
  top: 22.7,
};

const css = read('app/src/styles/rail.css').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (head) => {
  const found = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, h]) => h.trim() === head).map(([, , body]) => body).join(';');
  assert.ok(found, `no rule for ${head}`);
  return (prop) => new RegExp(`(?:^|[;\\s])${prop}:\\s*([^;]+)`).exec(found)?.[1].trim();
};
const rgb = (text) => /^rgb\((\d+) (\d+) (\d+)\)$/.exec(text).slice(1).map(Number);
const box = (head) => ['left', 'top', 'width', 'height'].map((p) => parseFloat(rule(head)(p)) * DISC / 100);
const near = (a, b, within, what) => assert.ok(Math.abs(a - b) <= within, `${what}: ${a.toFixed(1)}, the real app's ${b}`);
const lum = (c) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);

test('the disc is the real one\'s light blue, and the person its blue, darker by no more than 3:1 asks for', () => {
  assert.equal(rule('.me')('width'), `${DISC}px`);
  assert.deepEqual(rgb(rule('.me')('background')), REAL.ground);
  const ours = rgb(rule('.person')('--person'));
  ours.forEach((v, i) => near(v, REAL.person[i], 20, `the person's ${['red', 'green', 'blue'][i]}`));
  const ratio = (lum(REAL.ground) + 0.05) / (lum(ours) + 0.05);
  assert.ok(ratio >= 3 && ratio < 3.3, `${ratio.toFixed(2)}:1`);
});

test('the head is as large as the real one, and where it is', () => {
  box('.person::before').forEach((v, i) => near(v, REAL.head[i], 0.5, `the head's ${['left', 'top', 'width', 'height'][i]}`));
});

test('the shoulders have the real ones\' curve, and straight sides below it', () => {
  const [x, y, w, h] = box('.person::after');
  const round = /^50% 50% 0 0 \/ (\d+)% \1% 0 0$/.exec(rule('.person::after')('border-radius'));
  assert.ok(round, 'round above only');
  const curve = h * round[1] / 100;
  near(y, REAL.top, 0.5, 'their top');
  assert.ok(y + h >= DISC, 'they reach the foot of the disc');
  const half = (at) => (w / 2) * Math.sqrt(1 - (Math.max(0, y + curve - at) / curve) ** 2);
  for (const [at, edge] of REAL.left) near(x + w / 2 - half(at), edge, 0.7, `the left edge at ${at}`);
  for (const [at, edge] of REAL.right) near(x + w / 2 + half(at), edge, 0.7, `the right edge at ${at}`);
});

test('the unread dot has a ring of the rail round it: blue on light blue would be lost', () => {
  assert.equal(rule('.rail-me > .unread')('box-shadow'), '0 0 0 1.5px var(--bg-rail)');
});
