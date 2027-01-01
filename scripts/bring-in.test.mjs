// Where a message the keyboard reaches comes to stand (app/src/components/oneMessage.ts bringIn): the room is what is
// under the header (60) and over the edge (4), and the conversation has 76 of its own above the first message and 52 below
// the last. One taller than the room, already at the conversation's end or start, moves nothing: the end would be let go.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bringIn, bringOut } from '../app/src/components/oneMessage.ts';

globalThis.HTMLElement ??= class {}; // no page here
const HIGH = 700, ABOVE = 76, BELOW = 52;
/** A conversation of messages this tall, `at` scrolled, and what is under the last: brings `row` in, returns the scroll. `lines`: where the lines over the message box begin, when any lie there. */
const come = (heights, row, at, lines) => {
  const all = ABOVE + heights.reduce((a, b) => a + b, 0) + BELOW, box = { scrollTop: at === 'end' ? all - HIGH : at, scrollHeight: all, clientHeight: HIGH, getBoundingClientRect: () => ({ top: 0, bottom: HIGH }), closest: () => ({ querySelector: () => lines === undefined ? null : { getBoundingClientRect: () => ({ top: lines, height: HIGH - lines }) } }) };
  const start = ABOVE + heights.slice(0, row).reduce((a, b) => a + b, 0), was = box.scrollTop;
  bringIn(box, { matches: () => false, getBoundingClientRect: () => ({ top: start - box.scrollTop, bottom: start + heights[row] - box.scrollTop }) });
  return { was, now: box.scrollTop, start, all };
};

test('the newest message, taller than the window, in a conversation at its end: nothing moves', () => { const r = come([400, 1200], 1, 'end'); assert.equal(r.now, r.was); });
test('the first message, taller than the window, in a conversation at its start: nothing moves', () => { const r = come([1200, 400], 0, 0); assert.equal(r.now, 0); });
test('a tall one with a short answer under it, in a conversation at its end: nothing moves', () => { const r = come([400, 1200, 40], 1, 'end'); assert.equal(r.now, r.was); });
test('a tall one reached from above shows its start under the header', () => { const r = come([900, 1200, 900], 1, 0); assert.equal(r.now, r.start - 60); });
test('a tall one reached from below shows its end over the edge', () => { const r = come([900, 1200, 900], 1, 'end'); assert.equal(r.now, r.start + 1200 - HIGH + 4); });
test('one that has room comes in by the shortest way, and one in sight stays', () => {
  const down = come([900, 100, 900], 1, 0), up = come([900, 100, 900], 1, 'end');
  assert.equal(down.now, down.start + 100 - HIGH + 4);
  assert.equal(up.now, up.start - 60);
  assert.equal(come([900, 100, 900], 1, 600).now, 600);
});
test('with lines over the message box it comes to stand over them, and from above as before', () => {
  const down = come([900, 100, 900], 1, 0, 500), up = come([900, 100, 900], 1, 'end', 500);
  assert.equal(down.now, down.start + 100 - 500 + 4);
  assert.equal(up.now, up.start - 60);
});
test('lines that leave no room for a row of a message, or are empty, are not counted', () => {
  for (const lines of [100, HIGH]) { const r = come([900, 100, 900], 1, 0, lines); assert.equal(r.now, r.start + 100 - HIGH + 4); }
});

/** A link in a conversation 700 high, from `top` to `bottom` in the window, reached by Tab: how far the conversation goes up. */
const out = (top, bottom, lines) => {
  const box = { scrollTop: 1000, getBoundingClientRect: () => ({ top: 0, bottom: HIGH }), closest: () => ({ querySelector: () => (lines === undefined ? null : { getBoundingClientRect: () => ({ top: lines, height: HIGH - lines }) }) }) };
  bringOut(box, { getBoundingClientRect: () => ({ top, bottom }) });
  return box.scrollTop - 1000;
};
test('a link Tab leaves behind the lines over the message box comes up 4 above them; one in sight, and any with no lines there, stays', () => {
  assert.equal(out(670, 690, 600), 94);
  assert.equal(out(590, 610, 600), 14, 'half behind them');
  assert.deepEqual([out(570, 596, 600), out(20, 40, 600), out(670, 690)], [0, 0, 0]);
});
test('something taller than the room goes no further than to the header', () => { assert.equal(out(300, 1200, 600), 240); assert.equal(out(60, 1200, 600), 0); });

test('Shift+Tab brings a link out from behind the bot name and leaves a link beside it in place', () => {
  const pill = { getBoundingClientRect: () => ({ top: 10, bottom: 50, left: 260, right: 360 }) };
  const box = {
    scrollTop: 400,
    getBoundingClientRect: () => ({ top: 0, bottom: HIGH }),
    closest: () => ({ querySelector: () => null }),
    parentElement: { querySelectorAll: () => [pill] },
  };
  const link = (left) => ({ getBoundingClientRect: () => ({ top: 20, bottom: 40, left, right: left + 160 }) });
  bringOut(box, link(40));
  assert.equal(box.scrollTop, 400, 'clear of the name');
  bringOut(box, link(230));
  assert.equal(box.scrollTop, 360, 'the focused link starts below the 60 px header');
});
