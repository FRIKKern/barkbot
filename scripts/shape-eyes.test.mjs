// A bot with a chosen shape has two eyes inside it (app/src/components/eyes.ts), for all 13 shapes at every size the app
// draws one, and closed at the one it closes them: on whole pixels, apart, and wholly on the shape. And they read 3:1 or more on all 11
// colours in both themes. No browser: the shape's path is walked here (M L H V C S A and their small letters, Z).
import test from 'node:test';
import assert from 'node:assert/strict';
import { read } from './lib/data.mjs';

const { shapes, shapeRows, colours, eyeInk } = await import('../app/src/components/overlays/data.ts');
const { shapeEyes } = await import('../app/src/components/eyes.ts');
// The preview card, working line and computer card, name pill, tile, dialog grid, panel, dialog preview.
const SIZES = [16, 20, 24, 34, 36, 52, 96];
const CLOSED = 20; // the computer card, the one place they close

/** The path as polygons: a curve is 24 straight steps. */
function polygons(d) {
  const t = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)/g), out = [];
  let i = 0, x = 0, y = 0, start = [0, 0], last = null, c = '', at = null;
  const num = () => Number(t[i++]), to = (a, b) => { x = a; y = b; at.push([x, y]); };
  while (i < t.length) {
    if (/[a-zA-Z]/.test(t[i])) c = t[i++];
    const C = c.toUpperCase(), rel = c !== C, ox = rel ? x : 0, oy = rel ? y : 0;
    if (C === 'Z') { [x, y] = start; continue; }
    if (C === 'M') { x = ox + num(); y = oy + num(); start = [x, y]; at = [[x, y]]; out.push(at); c = rel ? 'l' : 'L'; continue; }
    if (C === 'L') to(ox + num(), oy + num());
    else if (C === 'H') to(ox + num(), y);
    else if (C === 'V') to(x, oy + num());
    else if (C === 'C' || C === 'S') {
      const p = [x, y, ...(C === 'S' ? [2 * x - last[0], 2 * y - last[1]] : [ox + num(), oy + num()]), ox + num(), oy + num(), ox + num(), oy + num()];
      const on = (u, k) => (1 - u) ** 3 * p[k] + 3 * (1 - u) ** 2 * u * p[k + 2] + 3 * (1 - u) * u * u * p[k + 4] + u ** 3 * p[k + 6];
      for (let k = 1; k <= 24; k++) to(on(k / 24, 0), on(k / 24, 1));
      last = [p[4], p[5]];
    } else if (C === 'A') {
      const r0 = num(); assert.equal(num(), r0, 'a round arc'); num();
      const big = num(), sweep = num(), x2 = ox + num(), y2 = oy + num(), dx = (x - x2) / 2, dy = (y - y2) / 2, q = Math.hypot(dx, dy), r = Math.max(r0, q);
      const f = (big === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (r * r - q * q) / (q * q))), cx = f * dy + (x + x2) / 2, cy = -f * dx + (y + y2) / 2;
      const a = Math.atan2(y - cy, x - cx); let b = Math.atan2(y2 - cy, x2 - cx);
      if (sweep && b < a) b += 2 * Math.PI; if (!sweep && b > a) b -= 2 * Math.PI;
      for (let k = 1; k <= 24; k++) to(cx + r * Math.cos(a + ((b - a) * k) / 24), cy + r * Math.sin(a + ((b - a) * k) / 24));
      x = x2; y = y2;
    } else throw new Error(`a path letter this test does not know: ${c}`);
  }
  return out;
}
const inside = (polys, [px, py]) => {
  let turns = 0;
  for (const p of polys) p.forEach(([x1, y1], i) => {
    const [x2, y2] = p[(i + 1) % p.length], side = (x2 - x1) * (py - y1) - (px - x1) * (y2 - y1);
    if (y1 <= py && y2 > py && side > 0) turns++;
    else if (y1 > py && y2 <= py && side < 0) turns--;
  });
  return turns !== 0;
};
const boxes = (d) => polygons(d).map((p) => ({ l: p[0][0], t: p[0][1], r: p[2][0], b: p[2][1] }));

test('all 13 shapes are here, and a name that is no shape has no eyes', () => {
  assert.equal(shapeRows.flat().length, 13);
  assert.deepEqual(Object.keys(shapes).sort(), shapeRows.flat().sort());
  assert.equal(shapeEyes('toString', 34), undefined);
  assert.equal(shapeEyes('cube', 34), undefined);
});

for (const name of shapeRows.flat()) test(`${name}: two eyes on it, open at ${SIZES.join(', ')} px and closed at ${CLOSED}`, () => {
  const shape = polygons(shapes[name]);
  assert.equal(inside(shape, [0.5, 0.5]), false, 'control: the corner of its box is off the shape');
  for (const [size, asleep] of [...SIZES.map((s) => [s, false]), [CLOSED, true]]) {
    const say = `${size} px${asleep ? ', closed' : ''}`, px = size / 36, eyes = boxes(shapeEyes(name, size, asleep));
    assert.equal(eyes.length, 2, say);
    for (const e of eyes) {
      for (const v of Object.values(e)) assert.ok(Math.abs(v * px - Math.round(v * px)) < 0.02, `${say}: on whole pixels`);
      for (let u = 0; u <= 1; u += 0.125) for (let v = 0; v <= 1; v += 0.125) assert.ok(inside(shape, [e.l + (e.r - e.l) * u, e.t + (e.b - e.t) * v]), `${say}: on the shape`);
      const [w, h] = [(e.r - e.l) * px, (e.b - e.t) * px];
      assert.ok(w > 1.9 && (asleep ? w > h + 0.5 : Math.abs(w - h) < 0.05), `${say}: ${w} x ${h}`);
    }
    assert.ok((eyes[1].l - eyes[0].r) * px > 0.95, `${say}: apart`);
  }
});

test('the eyes read 3:1 or more on all 11 colours, in both themes', () => {
  const css = (f) => read('app', 'src', 'styles', f), token = (t, k) => new RegExp(`${k}:\\s*(rgb\\([^)]*\\))`).exec(t)?.[1];
  const light = (c) => { const [r, g, b] = c.match(/\d+/g).slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [light(a) + 0.05, light(b) + 0.05]; return Math.max(x, y) / Math.min(x, y); };
  assert.equal(colours.length, 11);
  for (const theme of ['base.css', 'light.css']) {
    // A token as the theme has it, or as the dark one it leaves alone; a colour that is written out is itself.
    const as = (v) => { const k = /^var\((--[-\w]+)\)$/.exec(v)?.[1]; return k ? (token(css(theme), k) ?? token(css('base.css'), k)) : v; };
    for (const [name, c] of colours) assert.ok(ratio(as(c), as(eyeInk(name)?.['--eye'] ?? 'var(--eye)')) >= 3, `${name}, ${theme}`);
  }
});
