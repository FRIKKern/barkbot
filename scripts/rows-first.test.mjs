// Which rows of a long conversation are built in a drawing (app/src/components/rowsFirst.ts): the last first, then the rest from
// the end up, and what stands is never taken away. Node only; that nothing is seen of it: scripts/lib/rows-first.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LITTLE, STEP, firstRows, rowsNow } from '../app/src/components/rowsFirst.ts';

const rows = (n, from = 1) => Array.from({ length: n }, (_, i) => ({ key: `seq-${from + i}` }));
const none = new Set();
const FIRST = 40;
/** The drawings till all stand, as the page makes them. */
const drawings = (all, stand = none) => {
  const out = [];
  for (let more = 0; ; more = STEP) {
    const now = rowsNow(all, stand, FIRST, Infinity, more);
    out.push(now ? now.size : all.length);
    if (!now) return out;
    for (const k of stand) assert.ok(now.has(k), `${k} stood and stays`);
    stand = now;
  }
};

test('a long conversation: the last rows first, then steps, then all', () => {
  assert.deepEqual([...rowsNow(rows(400), none, FIRST)], rows(40, 361).map((r) => r.key));
  assert.deepEqual(drawings(rows(400)), [40, 160, 280, 400]);
});

test('the rest is built from the end up, with no gap under it', () => {
  const now = rowsNow(rows(400), rowsNow(rows(400), none, FIRST), FIRST, Infinity, STEP);
  assert.deepEqual([...now].map((k) => Number(k.slice(4))).sort((a, b) => a - b), Array.from({ length: 160 }, (_, i) => 241 + i));
});

test('a short conversation, and a few rows more, are built at once', () => {
  assert.equal(rowsNow(rows(LITTLE), none, FIRST), null);
  assert.notEqual(rowsNow(rows(LITTLE + 1), none, FIRST), null);
  assert.equal(rowsNow(rows(2001), new Set(rows(2000).map((r) => r.key)), FIRST), null, 'a reply to a conversation that stands');
});

test('a reply that comes while the rest is being built stands at once, and nothing goes', () => {
  const was = rowsNow(rows(400), none, FIRST), now = rowsNow(rows(401), was, FIRST);
  assert.ok(now.has('seq-401'));
  assert.equal(now.size, 41);
});

test('rows that come in two frames: the last of all are built next, and the first ones stay', () => {
  const was = rowsNow(rows(200), none, FIRST), now = rowsNow(rows(400), was, FIRST);
  assert.equal(now.size, 80);
  for (const k of [...was, 'seq-361', 'seq-400']) assert.ok(now.has(k));
});

test('a drawing that is no step leaves the rows put off where they are, however few: a first scroll up is one', () => {
  const all = rows(90), was = rowsNow(all, none, FIRST), late = new Set(all.map((r) => r.key).filter((k) => !was.has(k)));
  assert.equal(late.size, 50);
  assert.deepEqual(rowsNow(all, was, FIRST, undefined, 0, late), was);
  // A reply stands at once, and so does a row that comes higher up; neither brings the late ones with it.
  assert.deepEqual([...rowsNow(rows(91), was, FIRST, undefined, 0, late)], [...was, 'seq-91']);
  const read = [...all.slice(0, 45), { key: 'new' }, ...all.slice(45)];
  assert.deepEqual([...rowsNow(read, was, FIRST, undefined, 0, late)], ['new', ...was]);
  // Control: a step does, and so does whoever needs them all.
  assert.equal(rowsNow(all, was, FIRST, undefined, STEP, late), null);
  assert.equal(rowsNow(all, was, FIRST, undefined, Infinity, late), null);
});

test('with a New line higher up, everything from it down is built first', () => {
  const now = rowsNow(rows(400), none, FIRST, 200);
  assert.equal(now.size, 200);
  assert.ok(now.has('seq-201') && !now.has('seq-200'));
  assert.equal(rowsNow(rows(400), none, FIRST, 0), null);
});

test('all of them when somebody needs them, and enough for a high window', () => {
  assert.equal(rowsNow(rows(2000), none, FIRST, Infinity, Infinity), null);
  assert.equal(firstRows(800), 40);
  assert.ok(firstRows(2160) * 30 > 2160);
});
