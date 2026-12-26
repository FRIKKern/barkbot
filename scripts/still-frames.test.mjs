// What the browser rule still-frames says of frames (lib/jumps.mjs), on made-up ones, and what the page keeps of a bot's
// conversation as it is left (app/src/components/shownBefore.ts). Node only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { jumps } from './lib/jumps.mjs';
import { caughtUp, leftShowing, shownBefore } from '../app/src/components/shownBefore.ts';

const at = (...places) => places.map((y, i) => ({ n: i + 1, y })), why = (frames, way, more) => jumps(frames, (f) => f.y, way, more).map((j) => `${j.n} ${j.why}`);

test('a thing that stands, and one that goes there and back', () => {
  assert.deepEqual(why(at(10, 10.5, 10), 'still'), []);
  assert.deepEqual(why(at(10, 16, 10), 'still'), ['2 moved', '3 moved']);
  assert.deepEqual(why(at(10, 10.6, 11.2, 11.8), 'still'), ['3 moved'], 'a creep adds up');
  assert.deepEqual(why(at('a', 'a', 'b'), 'still'), ['3 changed']);
});

test('one way is one way', () => {
  assert.deepEqual(why(at(100, 80, 40), 'up'), []);
  assert.deepEqual(why(at(100, 40, 60), 'up'), ['3 moved back']);
  assert.deepEqual(why(at(100, 120), 'up'), ['2 moved back']);
  assert.deepEqual(why(at(40, 60, 90), 'down'), []);
  assert.deepEqual([why(at(1, 5, 9), 'one way'), why(at(9, 5, 1), 'one way'), why(at(1, 9, 5), 'one way')], [[], [], ['3 moved back']]);
  assert.deepEqual(why(at('Ada', 'Bea', 'Bea'), 'once'), []);
  assert.deepEqual(why(at('Ada', 'Bea', 'Ada'), 'once'), ['3 changed again']);
});

test('empty and then full: a jump once it was seen, or from the frame it was to be there', () => {
  assert.deepEqual(why(at(null, null, 5), 'still'), [], 'not known yet');
  assert.deepEqual(why(at(null, null, 5), 'still', { from: 2 }), ['2 empty, though it was kept', '3 back again']);
  assert.deepEqual(why(at(5, null, 5), 'still'), ['2 gone', '3 back again']);
  assert.deepEqual(why(at(null, null), 'still'), ['2 never seen'], 'nothing followed is no pass');
  assert.deepEqual(why([], 'still'), ['0 never seen']);
});

test('a movement that is named is left out, and only that one', () => {
  const meant = (_, now, by) => now.n === 3 && by === 49;
  assert.deepEqual(why(at(100, 40, 89, 89), 'up', { meant }), []);
  assert.deepEqual(why(at(100, 40, 89, 99), 'up', { meant }), ['4 moved back']);
});

const bot = (bubbles, sessionId = 's1') => ({ sessionId, hostId: 'h', startedAt: null, picture: () => null, bubbles });
const said = (seq, more = {}) => ({ key: `local-${seq}`, role: 'assistant', text: `t${seq}`, seq, ...more });

test('a bot left keeps its words under the keys its rows will have; one on its way is not kept', () => {
  leftShowing('a', bot([said(1), said(2), said(undefined), said(undefined), { ...said(undefined), role: 'user', sending: true }]));
  const was = shownBefore('a', 's1');
  assert.deepEqual(was.bubbles.map((b) => b.text), ['t1', 't2', 'tundefined', 'tundefined']);
  assert.deepEqual(was.bubbles.slice(0, 2).map((b) => b.key), ['seq-1', 'seq-2']);
  assert.ok(was.bubbles.slice(2).every((b) => b.key.startsWith('seq-') && b.seq > 2 && b.seq < 3), 'heard live: between its neighbours');
  assert.equal(new Set(was.bubbles.map((b) => b.key)).size, 4);
  assert.equal(shownBefore('a', 's2'), undefined, 'another conversation by now');
  assert.equal(shownBefore(null), undefined);
  assert.equal(caughtUp(was, [said(1), said(2), said(3)]), false);
  assert.equal(caughtUp(was, [said(1), said(2), said(3), said(undefined)]), false, 'only rows count');
  assert.equal(caughtUp(was, [said(1), said(2), said(3), said(4)]), true);
});

test('an empty one, a very long one and the ninth bot are not kept', () => {
  leftShowing('b', bot([said(1)])); leftShowing('b', bot([]));
  assert.equal(shownBefore('b'), undefined);
  leftShowing('b', bot(Array.from({ length: 401 }, (_, i) => said(i + 1))));
  assert.equal(shownBefore('b'), undefined);
  for (let i = 0; i < 9; i++) leftShowing(`c${i}`, bot([said(1)]));
  assert.deepEqual([shownBefore('c0'), shownBefore('c8')?.bubbles.length], [undefined, 1]);
});
