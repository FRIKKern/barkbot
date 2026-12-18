// Open work's pull request and issue numbers (app/src/chat/openWork.ts). Before, a number was read with
// Number(), which rounds past 2^53: a reply linking https://github.com/o/r/pull/99999999999999999999
// listed "o/r #100000000000000000000" and linked that other number, and two such numbers that round
// alike were one row. A number is now kept as written, leading zeros left out, so /pull/012 and o/r#12
// are still one row, #12.
// Node only: openWork.ts imports nothing at run time, so no browser and no installed packages.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openWork } from '../app/src/chat/openWork.ts';

const reply = (text, key = 'b1') => ({ key, role: 'assistant', text });

test('a number past 2^53 is listed and linked as written, not rounded', () => {
  const [row] = openWork([reply('Opened https://github.com/o/r/pull/99999999999999999999')]);
  assert.equal(row.label, 'o/r #99999999999999999999');
  assert.equal(row.href, 'https://github.com/o/r/pull/99999999999999999999');
  const [ref] = openWork([reply('See o/r#9007199254740993')]);
  assert.equal(ref.label, 'o/r #9007199254740993');
  assert.equal(ref.href, 'https://github.com/o/r/issues/9007199254740993');
});

test('two large numbers that round alike are two rows', () => {
  const rows = openWork([reply('https://github.com/o/r/issues/9007199254740992 and https://github.com/o/r/issues/9007199254740993')]);
  assert.deepEqual(rows.map((r) => r.label), ['o/r issue #9007199254740993', 'o/r issue #9007199254740992']);
});

test('leading zeros still name the same row as the plain number', () => {
  const rows = openWork([reply('https://github.com/o/r/pull/012 then o/r#12'), reply('https://github.com/o/r/issues/0', 'b2')]);
  assert.deepEqual(rows.map((r) => [r.label, r.href]), [
    ['o/r issue #0', 'https://github.com/o/r/issues/0'],
    ['o/r #12', 'https://github.com/o/r/issues/12'],
  ]);
});
