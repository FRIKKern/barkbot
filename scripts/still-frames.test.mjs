// What the browser rule still-frames says of frames (lib/jumps.mjs), on made-up ones, and what the page keeps of a bot's
// conversation as it is left (app/src/components/shownBefore.ts), and of the place in it (chat/scroll-kept.ts). Node only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { jumps } from './lib/jumps.mjs';
import { OPENING } from './lib/still-frames.mjs';
import { caughtUp, leftShowing, shownBefore } from '../app/src/components/shownBefore.ts';
const { bubbleAt, namesOf, renamed } = await import('../app/src/chat/scroll-kept.ts');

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

test('a page that opens has its name pill and its message box from the first frame looked at: one that comes late is told', () => {
  const pill = [400, 12, 90], box = [700, 748], page = (...frames) => frames.map((f, i) => ({ n: i + 4, panel: null, rail: '80 140', ...f }));
  const told = (frames) => Object.fromEntries(OPENING.slice(0, 2).map(([thing, read, way, more]) => [thing, jumps(frames, read, way, more).map((j) => `${j.n} ${j.why}`)]));
  assert.deepEqual(told(page({ pill, box }, { pill, box })), { 'the name pill': [], 'the box': [] });
  assert.deepEqual(told(page({ pill, box: null }, { pill, box })), { 'the name pill': [], 'the box': ['4 empty, though it was kept', '5 back again'] }, 'the pill first, the box late');
  assert.deepEqual(told(page({ pill: null, box }, { pill, box })), { 'the name pill': ['4 empty, though it was kept', '5 back again'], 'the box': [] }, 'the box first, the pill late');
  assert.deepEqual(told(page({ pill, box: null }, { pill, box: null }))['the box'], ['4 empty, though it was kept'], 'a box that never comes');
});

test('what is to be something is that on every frame: one that stands still and is another is told', () => {
  assert.deepEqual(why(at(0, 0), 'still', { is: 0 }), []);
  assert.deepEqual(why(at(1, 1), 'still'), [], 'it stands');
  assert.deepEqual(why(at(1, 1), 'still', { is: 0 }), ['1 not 0'], 'one message, all the way, where none is to be');
  assert.deepEqual(why(at(0, 1, 1, 0), 'still', { is: 0 }), ['2 not 0'], 'told once, for as long as it is so');
  assert.deepEqual(why(at(null, 0), 'still', { is: 0 }), ['1 not 0'], 'not looked at is not none');
  assert.deepEqual(why([], 'still', { is: 0 }), ['0 never seen'], 'no frame is no pass');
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

// What a kept place calls a bubble (app/src/chat/scroll-kept.ts), before and after its bot was left.
const look = (bubbles) => { const names = namesOf(bubbles); return { of: (b) => names.get(b.key), at: (name) => bubbleAt(bubbles, names, name)?.text, names }; };
const left = (bubbles) => { leftShowing('p', bot(bubbles)); return shownBefore('p').bubbles; };
const part = (key, text, more = {}) => ({ key, role: 'assistant', text, ...more });

test('two parts of one row have a name each, the one they have when their bot was left, and that once more', () => {
  const page = [said(4, { key: 'seq-4' }), part('local-a', 'one', { seq: 5 }), part('local-b', 'two', { seq: 5 })], here = look(page);
  assert.deepEqual(page.map(here.of), ['seq-4', 'seq-5', 'seq-5-2']);
  let was = left(page);
  for (const time of ['first', 'second']) {
    assert.deepEqual(was.map((b) => b.key), page.map(here.of), `${time} return`);
    assert.deepEqual([look(was).at('seq-5'), look(was).at('seq-5-2'), was.map(look(was).of)], ['one', 'two', page.map(here.of)], `${time} return`);
    was = left(was);
  }
  assert.equal(look([part('seq-5', 'one two', { seq: 5 })]).at('seq-5-2'), 'one two', 'a row that has become one bubble');
  assert.equal(look([said(4, { key: 'seq-4' })]).at('seq-5-2'), undefined, 'and none where the row is not there');
  assert.equal(look([said(4, { key: 'seq-4' })]).at(undefined), undefined);
});

test('a part heard live is found by the name it had then, and a kept place goes along as its row is read', () => {
  const heard = [said(4, { key: 'seq-4' }), part('local-a', 'one'), part('local-b', 'two')], at = { key: look(heard).of(heard[2]), offset: -40, last: 'local-b' };
  assert.deepEqual(at, { key: 'local-b', offset: -40, last: 'local-b' });
  const early = left(heard);
  assert.equal(look(early).at('local-b'), 'two', 'left before its row came');
  // Its row comes while the page is open, and nobody scrolls: its number is on it, and the page it is left for has no other word of it.
  const read = heard.map((b) => (b.seq ? b : { ...b, seq: 5 })), was = left(read);
  assert.equal(look(was).at('local-b'), undefined);
  renamed(at, read, namesOf(read));
  assert.deepEqual(at, { key: 'seq-5-2', offset: -40, last: 'seq-5-2' });
  assert.equal(look(was).at(at.key), 'two');
  // Left before, and its row read on the page it came back on: its key there is of its place, its name of its row.
  const back = { key: 'local-b', offset: 0 };
  renamed(back, early, namesOf(early));
  assert.equal(back.key, early[2].key);
  const more = [...early.map((b) => (b.key === 'seq-4' ? b : { ...b, seq: 5 })), part('seq-5', 'three', { seq: 5 })];
  renamed(back, more, namesOf(more));
  assert.deepEqual([back.key, look(more).at('seq-5'), look(more).at('seq-5-3')], ['seq-5-2', 'one', 'three'], "a part's name comes before another part's key");
  const gone = { key: 'seq-5-2', offset: 0 };
  renamed(gone, [part('seq-5', 'one two', { seq: 5 })], namesOf([part('seq-5', 'one two', { seq: 5 })]));
  assert.equal(gone.key, 'seq-5-2', 'a row not yet in its parts takes no name away');
});

test('an answered card goes by its own key, also two cards of one row', () => {
  const cards = [0, 1].map((i) => ({ key: `answered-x-${i}`, role: 'assistant', text: `card ${i}`, seq: 7, answered: {} }));
  assert.deepEqual(cards.map(look(cards).of), ['answered-x-0', 'answered-x-1']);
  assert.deepEqual(left(cards).map((b) => b.key), ['answered-x-0', 'answered-x-1']);
});

test('an empty one, a very long one and the ninth bot are not kept', () => {
  leftShowing('b', bot([said(1)])); leftShowing('b', bot([]));
  assert.equal(shownBefore('b'), undefined);
  leftShowing('b', bot(Array.from({ length: 401 }, (_, i) => said(i + 1))));
  assert.equal(shownBefore('b'), undefined);
  for (let i = 0; i < 9; i++) leftShowing(`c${i}`, bot([said(1)]));
  assert.deepEqual([shownBefore('c0'), shownBefore('c8')?.bubbles.length], [undefined, 1]);
});
