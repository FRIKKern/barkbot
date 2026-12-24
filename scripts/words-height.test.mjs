// How words-height.mjs reads a picture: the row the words stand on, also with tails under it, and the bubble's own size.
// Drawn here, so it holds without a browser; what the page draws is the rule's own to say.
import assert from 'node:assert/strict';
import test from 'node:test';
import { bubbleRows } from './lib/words-height.mjs';

// A bubble 200 wide at 20, 10 on a page of `page`; each line has letters 8 tall that stand on `rows`, every fifth with a tail of 3.
const draw = (k, tall, rows, { page = 18, ground = 31, ink = 245 } = {}) => {
  const width = 240 * k, height = (tall + 20) * k;
  const tone = (x, y) => {
    const [px, py] = [x / k - 20, y / k - 10];
    if (px < 0 || px >= 200 || py < 0 || py >= tall) return page;
    const n = Math.floor((px - 12) / 8), letter = px >= 12 && px < 172 && (px - 12) % 8 < 5;
    return letter && rows.some((r) => (py >= r - 8 && py < r) || (n % 5 === 0 && (px - 12) % 8 < 1 && py >= r && py < r + 3)) ? ink : ground;
  };
  return { width, height, at: (x, y) => { const v = tone(x, y); return [v, v, v]; } };
};
const box = (tall) => ({ x: 20, y: 10, w: 200, h: tall, x0: 32, x1: 192 });

test('the row the words stand on is read under the bubble\'s top, and one row lower is one more', () => {
  assert.deepEqual(bubbleRows(draw(1, 36, [23]), 1, box(36), 18), { tall: 36, rows: [23] });
  assert.deepEqual(bubbleRows(draw(1, 36, [24]), 1, box(36), 18), { tall: 36, rows: [24] });
});
test('two lines, each on its own row', () => {
  assert.deepEqual(bubbleRows(draw(1, 58, [23, 45]), 1, box(58), 18), { tall: 58, rows: [23, 45] });
  assert.deepEqual(bubbleRows(draw(1, 58, [23, 46]), 1, box(58), 18), { tall: 58, rows: [23, 46] });
});
test('at two pixels to a point the numbers are the picture\'s pixels', () => {
  assert.deepEqual(bubbleRows(draw(2, 36, [23.5]), 2, box(36), 18), { tall: 72, rows: [47] });
});
test('dark words on a light ground are read the same', () => {
  assert.deepEqual(bubbleRows(draw(1, 36, [23], { page: 255, ground: 245, ink: 17 }), 1, box(36), 255), { tall: 36, rows: [23] });
});
test('a bubble that has grown says so, though the words stand right', () => {
  assert.deepEqual(bubbleRows(draw(1, 37, [23]), 1, box(37), 18), { tall: 37, rows: [23] });
});
