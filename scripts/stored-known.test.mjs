// When the page may say a conversation holds nothing (app/src/chat/stored-known.ts): the words it says, in order, for
// the ways its stored rows can come, late, slowly, or not at all. No browser: a stand-in clock. The Library itself is
// held by scripts/lib/library-still.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { QUIET_MS, storedRows } from '../app/src/chat/stored-known.ts';

const start = (t, word) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const said = [];
  return { said, rows: storedRows((w) => said.push(w), word), wait: (ms = QUIET_MS) => t.mock.timers.tick(ms) };
};

test('the newest row heard, drawn and quiet after it: known, once', (t) => {
  const { said, rows, wait } = start(t);
  rows.newest(2); rows.opened(); rows.heard(1); rows.heard(2); rows.left(true); rows.left(false);
  wait(QUIET_MS - 1); assert.deepEqual(said, [], 'more may be on its way');
  wait(1); assert.deepEqual(said, ['known']);
});

test('a stream that gives up never makes it known, nor does Listen again before the rows are in', (t) => {
  const { said, rows, wait } = start(t);
  rows.newest(3); rows.gaveUp(); wait(60000);
  assert.deepEqual(said, ['failed']);
  rows.again(); assert.deepEqual(said, ['failed', 'waiting']);
  rows.opened(); rows.heard(1); wait(5000); assert.deepEqual(said, ['failed', 'waiting'], 'a pause before the newest row');
  rows.heard(3); wait(); assert.deepEqual(said, ['failed', 'waiting', 'known']);
});

test('the same with a newest row that could not be read: a stream that never opened is not quiet', (t) => {
  const { said, rows, wait } = start(t);
  rows.newest(null); rows.gaveUp(); wait(60000); rows.again(); wait(60000);
  assert.deepEqual(said, ['failed', 'waiting']);
});

test('known stays known through a new answer, a drop, a replay and a stream that gives up', (t) => {
  const { said, rows, wait } = start(t);
  rows.newest(1); rows.opened(); rows.heard(1); wait();
  rows.newest(9); rows.heard(9); rows.left(true); rows.dropped(); rows.gaveUp(); rows.again(); rows.opened(); wait(60000);
  assert.deepEqual(said, ['known']);
});

test('rows heard and not yet drawn are not known: not when quiet comes first, only as the last is drawn', (t) => {
  const { said, rows, wait } = start(t);
  rows.newest(6000); rows.opened(); rows.heard(6000); rows.left(true); wait(5000);
  assert.deepEqual(said, []);
  rows.left(false); assert.deepEqual(said, ['known']);
});

test('the newest row is read last, or cannot be read: then quiet decides, and a drop in the middle is not quiet', (t) => {
  const { said, rows, wait } = start(t);
  rows.opened(); rows.heard(1); wait(5000); assert.deepEqual(said, [], 'not read yet');
  rows.dropped(); rows.newest(null); wait(5000); assert.deepEqual(said, [], 'dropped');
  rows.opened(); wait(); assert.deepEqual(said, ['known']);
});

test('another conversation starts afresh; one with nothing stored is known from the start, its first message too', (t) => {
  const { said, rows, wait } = start(t, 'known');
  rows.opened(); rows.heard(1); wait(); assert.deepEqual(said, []);
  rows.reset(); assert.deepEqual(said, ['waiting']);
  rows.opened(); rows.heard(1); wait(); rows.newest(1); assert.deepEqual(said, ['waiting', 'known']);
});

// The wiring, read from the source: each word reaches the place it is for.
test('useConversation tells it what happens, and the Library says it is empty only in known', () => {
  const src = (f) => readFileSync(new URL(`../app/src/${f}`, import.meta.url), 'utf8');
  const hook = src('chat/useConversation.ts');
  assert.match(hook, /const fs = gathered\.current\.splice\(0, most\)[\s\S]{0,300}if \(fs\.length\) setNow\([^\n]*\n\s*stored\.left\(gathered\.current\.length > 0\)/, 'told in the draw that shows them');
  assert.match(hook, /s\.onopen = \(\) => \{\s+stored\.opened\(\)/);
  assert.match(hook, /s\.onerror = \(\) => \{\s+stored\.dropped\(\)/);
  assert.match(hook, /setStopped\(true\)\s+stored\.gaveUp\(\)/);
  assert.match(hook, /asleep = false\s+stored\.again\(\)/);
  assert.match(src('components/Details.tsx'), /const waits = library && listed\.length === 0 && \(\(stored !== undefined && stored !== 'known'\) \|\| between\)/);
});
