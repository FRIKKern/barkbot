// The interaction table and its list of gaps (scripts/lib/interactions.mjs), with no browser: the recordings read
// into rows, and the verdict fails on a new difference, on a listed gap that matches again, and on an empty table.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KNOWN, ground, holds, judge, recorded, sameTip } from './lib/interactions.mjs';

const rows = recorded();
const row = (id) => rows.find((r) => r.id === id);

test('every listed gap names a recorded row, and each row is named once', () => {
  assert.ok(rows.length > 0);
  assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
  for (const id of Object.keys(KNOWN)) assert.ok(row(id), id);
});

test('Share lights up on the oracle: a Share that does not is a difference, one that does is not', () => {
  const share = row('ground Share');
  assert.equal(holds(share, { rest: [31, 31, 31], hover: [31, 31, 31] }), false);
  assert.equal(holds(share, { rest: [31, 31, 31], hover: [44, 44, 44] }), true);
  assert.equal(holds(share, undefined), false); // not on the page is no match
});

test('a new difference fails, a listed one does not, and a listed one that matches again does', () => {
  const share = [row('ground Share')], off = new Map([['ground Share', { rest: [31, 31, 31], hover: [31, 31, 31] }]]), on = new Map([['ground Share', { rest: [31, 31, 31], hover: [43, 43, 43] }]]);
  const gap = { 'ground Share': 'no hover look' };
  assert.match(judge(share, off, {}).join(), /ours differs/);
  assert.deepEqual(judge(share, off, gap), []);
  assert.match(judge(share, on, gap).join(), /take it off the list/);
  assert.deepEqual(judge(share, on, {}), []);
});

test('an empty table fails, and so does a gap nothing is recorded for', () => {
  assert.match(judge([], new Map(), {}).join(), /empty/);
  assert.match(judge([row('press Close')], new Map([['press Close', 'nothing changes']]), { 'press Clsoe': '' }).join(), /nothing by that name/);
});

test('a ground is what is drawn: washes and a one-colour gradient over the first solid one', () => {
  const state = { page: 'rgb(18, 18, 18)', elements: [
    { i: 0, tag: 'div', box: [0, 0, 100, 100], style: { 'background-color': 'rgb(31, 31, 31)' } },
    { i: 1, parent: 0, tag: 'button', label: 'Close', box: [0, 0, 36, 36], style: { 'background-image': 'linear-gradient(rgba(245, 245, 245, 0.06), rgba(245, 245, 245, 0.06))' } },
  ] };
  assert.deepEqual(ground(state, 'Close'), [44, 44, 44]);
});

test('a tooltip the oracle does not show is a difference', () => {
  assert.equal(sameTip(null, { words: 'Save', box: [0, 0, 1, 1] }), false);
  assert.equal(sameTip(null, null), true);
});
