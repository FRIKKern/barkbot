// A bubble scrolled partly above the window (scripts/lib/transcript.mjs hiddenAbove): collect.mjs keeps
// no box that ends above the window, so the paragraphs out of sight are not in the capture, and a scene
// built from the captured ones alone is short by their height. Pinned at its end, our bubble's top then
// sits that much lower than the oracle's (Gate A's bubble:assistant#1 place in oracle-pictures-waiting:
// "top off by 173.5"). Node only: reads the captures, starts no browser.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { path, readState } from './lib/data.mjs';
import { bubbles, hiddenAbove, transcriptOf } from './lib/transcript.mjs';

const states = readdirSync(path('fixtures', 'states')).filter((f) => f.endsWith('.json')).map((f) => readState(f));
const GAP = 10, INSET = 7, TOL = 1;
// How tall our bubble is for a scene's paragraphs: its insets, the paragraphs and the gaps between them.
const tall = (paras) => 2 * INSET + paras.reduce((n, p) => n + p.height, 0) + GAP * (paras.length - 1);

test('oracle-pictures-waiting: the long answer\'s scene is as tall as the oracle\'s bubble, so its top lands on the oracle\'s', () => {
  const s = states.find((x) => x.id === 'oracle-pictures-waiting');
  assert.ok(s, 'the capture is there');
  const [first] = bubbles(s);
  assert.deepEqual([first.role, first.box[1], first.box[3], first.paras.length], ['assistant', -245.5, 538, 3]);
  assert.equal(hiddenAbove(s, first), 164);
  const [scene] = transcriptOf(s);
  assert.deepEqual(scene.paras.map((p) => p.height), [164, 110, 110, 110]);
  assert.ok(Math.abs(tall(scene.paras) - first.box[3]) <= TOL, `scene ${tall(scene.paras)} tall, oracle ${first.box[3]}`);
  // Before: the captured paragraphs alone made it 364, 174 short (Gate A: top off by 173.5).
  assert.equal(tall(scene.paras.slice(1)), 364);
  // The stand-in reads like its neighbours: as many letters per point as the captured paragraphs.
  assert.equal(scene.paras[0].len, Math.round((164 * (270 + 289 + 303)) / 330));
});

test('a bubble wholly on screen holds nothing out of sight, in every capture', () => {
  const clipped = [];
  for (const s of states) for (const b of bubbles(s)) {
    const h = hiddenAbove(s, b);
    if (h) clipped.push(`${s.id} ${b.role} ${h}`);
    else if (b.box[1] >= 0 && b.paras.length) assert.ok(Math.abs(b.paras[0].box[1] - b.box[1] - INSET) <= TOL, `${s.id}: ${b.role} at ${b.box[1]} has its first paragraph ${INSET} in`);
  }
  assert.deepEqual(clipped, ['oracle-pictures-waiting assistant 164']);
});

test('hiddenAbove: nothing missing, one paragraph captured, no paragraphs', () => {
  const state = (ps) => ({ elements: [{ i: 0, tag: 'div', box: [0, -200, 400, 300] }, ...ps.map((box, k) => ({ i: k + 1, tag: 'p', parent: 0, box }))] });
  const of = (s) => ({ paras: s.elements.slice(1) });
  const none = state([[0, -200, 400, 22], [0, -168, 400, 22]]);
  assert.equal(hiddenAbove(none, of(none)), 0);
  // Within the gate's 1 pt is nothing missing either.
  const near = state([[0, -199.2, 400, 22]]);
  assert.equal(hiddenAbove(near, of(near)), 0);
  // Two captured: the gap is the one they show.
  const two = state([[0, -100, 400, 22], [0, -66, 400, 22]]);
  assert.equal(hiddenAbove(two, of(two)), 100 - 12);
  // One captured: the gap is the reply's own 10.
  const one = state([[0, -100, 400, 22]]);
  assert.equal(hiddenAbove(one, of(one)), 90);
  assert.equal(hiddenAbove(none, { paras: [] }), 0);
});
