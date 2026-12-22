// When the page may say that a conversation holds nothing (app/src/chat/stored-known.ts): the words said, in order, for
// the ways its stored rows can come: late, slowly drawn, or not at all. No browser: a stand-in clock. The Library itself
// is held by scripts/lib/library-still.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { MOST_MS, PAUSE_MS, QUIET_MS, storedRows } from '../app/src/chat/stored-known.ts';

// `drawnTo(n)`: n rows heard are still to be drawn.
const start = (t, id = 'a') => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const said = [];
  let left = 0;
  const rows = storedRows((w) => said.push(w), () => left > 0, id, Date.now);
  return { said, rows, wait: (ms = QUIET_MS) => t.mock.timers.tick(ms), leaves: (n) => { left = n; rows.drawn(); } };
};

test('open, drawn, and a second with no row: known, not a moment before', (t) => {
  const { said, rows, wait } = start(t);
  rows.opened(); wait(QUIET_MS - 1); rows.heard(); wait(QUIET_MS - 1);
  assert.deepEqual(said, [], 'each row starts the second again');
  wait(1); assert.deepEqual(said, ['known']);
});

test('a stream that never opens, or gives up, never makes it known; Listen again starts anew', (t) => {
  const { said, rows, wait } = start(t);
  wait(60000); rows.dropped(); wait(60000); assert.deepEqual(said, []);
  rows.gaveUp(); wait(60000); assert.deepEqual(said, ['failed']);
  rows.trying(); wait(60000); assert.deepEqual(said, ['failed', 'waiting'], 'busy again as it is tried, and no more');
  rows.opened(); rows.heard(); assert.deepEqual(said, ['failed', 'waiting']);
  wait(); assert.deepEqual(said, ['failed', 'waiting', 'known']);
});

test('a drop in the middle of the rows is not their end', (t) => {
  const { said, rows, wait } = start(t);
  rows.opened(); rows.heard(); rows.dropped(); wait(60000); assert.deepEqual(said, []);
  rows.opened(); rows.heard(); wait(); assert.deepEqual(said, ['known']);
});

test('rows that come while the stream is down, asked for on another one, do not start the clock', (t) => {
  const { said, rows, wait } = start(t);
  rows.opened(); rows.heard(); rows.dropped(); rows.heard(); wait(60000); assert.deepEqual(said, []);
  rows.opened(); wait(QUIET_MS - 1); assert.deepEqual(said, []);
  wait(1); assert.deepEqual(said, ['known']);
});

test('one clock for a long conversation: 6,000 rows set two for it and two for a message that waits, and known comes a second after the last', (t) => {
  const { said, rows, wait } = start(t);
  let set = 0;
  const was = globalThis.setTimeout;
  globalThis.setTimeout = (...a) => (set++, was(...a));
  try {
    rows.opened(); wait(400);
    for (let i = 0; i < 6000; i++) rows.heard();
    wait(QUIET_MS - 1); assert.deepEqual(said, []);
    wait(1); assert.deepEqual(said, ['known']);
  } finally { globalThis.setTimeout = was; }
  assert.equal(set, 4);
});

test('known stays known through a new answer, a drop, a replay and a stream that gives up', (t) => {
  const { said, rows, wait, leaves } = start(t);
  rows.opened(); rows.heard(); wait();
  rows.heard(); leaves(3); rows.dropped(); rows.gaveUp(); rows.opened(); wait(60000);
  assert.deepEqual(said, ['known']);
});

test('rows heard and not yet drawn: known only as the last of them is drawn', (t) => {
  const { said, rows, wait, leaves } = start(t);
  rows.opened(); rows.heard(); leaves(400); wait(5000); leaves(200); assert.deepEqual(said, []);
  leaves(0); assert.deepEqual(said, ['known']);
});

test('a row written just after the stream opened, before any other answer the page waits for, does not hold it', (t) => {
  const { said, rows, wait } = start(t);
  // The stream opens and sends rows 1 to 3; row 4 is written at that moment and never sent on this stream.
  rows.opened(); rows.heard(); rows.heard(); rows.heard(); wait();
  assert.deepEqual(said, ['known']);
  assert.equal(storedRows.length, 3, 'it is told of nothing but the stream and the drawing');
});

test('in every order of five events, known comes within a second of an open stream with its rows drawn, and never before', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const events = ['opened', 'heard', 'dropped', 'gaveUp', 'trying', 'drawn', 'later'];
  let tried = 0;
  const walk = (list) => {
    if (list.length < 5) return events.forEach((e) => walk([...list, e]));
    const said = [];
    let left = false, open = false, last = 0;
    const rows = storedRows((w) => {
      said.push(w);
      if (w === 'known') assert.ok(open && !left && Date.now() - last >= QUIET_MS, `too early: ${list.join(' ')}: open ${open}, undrawn ${left}, ${Date.now() - last} ms`);
    }, () => left, 'a', Date.now);
    const act = (e) => {
      if (e === 'later') return t.mock.timers.tick(700);
      if (e === 'opened') (open = true), (last = Date.now());
      if (e === 'heard') (left = true), open && (last = Date.now());
      if (e === 'dropped' || e === 'gaveUp') open = false;
      if (e === 'drawn') left = false;
      rows[e]();
    };
    list.forEach(act);
    // In the end the stream is open and what was heard is drawn: at the latest a second on, it is known, and once.
    act('opened'); act('drawn'); t.mock.timers.tick(QUIET_MS);
    assert.equal(said.at(-1), 'known', list.join(' '));
    assert.equal(said.filter((w) => w === 'known').length, 1, `once: ${list.join(' ')}`);
    rows.dropped();
    tried++;
  };
  walk([]);
  assert.equal(tried, events.length ** 5);
});

test('another conversation starts anew; a bot with none, and its first message, have nothing to wait for', (t) => {
  const { said, rows, wait } = start(t, null);
  rows.of('a'); rows.opened(); rows.heard(); wait(); assert.deepEqual(said, []);
  rows.of('b'); assert.deepEqual(said, ['waiting']);
  rows.of('b'); rows.opened(); wait(); assert.deepEqual(said, ['waiting', 'known']);
});

// ── A message that waits for the older ones (routes/index.tsx): when it may go. ──
const going = (t, id = 'a') => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const may = [];
  const rows = storedRows(() => {}, () => false, id, Date.now, (yes) => may.push(yes));
  return { may, rows, wait: (ms) => t.mock.timers.tick(ms) };
};

test('it goes 300 ms after the last row, each row starting them again', (t) => {
  const { may, rows, wait } = going(t);
  rows.opened(); wait(500); assert.deepEqual(may, [], 'the first row is waited for');
  for (let i = 0; i < 5; i++) { rows.heard(); wait(PAUSE_MS - 1); }
  assert.deepEqual(may, []);
  wait(1); assert.deepEqual(may, [true]);
  rows.heard(); wait(60000); assert.deepEqual(may, [true], 'and an open, quiet conversation keeps nobody waiting');
});

test('no row at all: 1 s. Rows without end: 3 s after the stream opened', (t) => {
  const { may, rows, wait } = going(t);
  rows.opened(); wait(QUIET_MS - 1); assert.deepEqual(may, []); wait(1); assert.deepEqual(may, [true]);
  rows.dropped(); rows.anew(); rows.opened();
  for (let ms = 0; ms < MOST_MS - 100; ms += 100) { rows.heard(); wait(100); }
  assert.deepEqual(may, [true, false]);
  rows.heard(); wait(100); assert.deepEqual(may, [true, false, true]);
});

test('a drop keeps it back, and the stream that goes on after it 300 ms more; a new one is waited for as the first', (t) => {
  const { may, rows, wait } = going(t);
  rows.opened(); rows.heard(); wait(PAUSE_MS);
  rows.dropped(); wait(60000); assert.deepEqual(may, [true, false]);
  rows.opened(); wait(PAUSE_MS - 1); assert.deepEqual(may, [true, false]); wait(1); assert.deepEqual(may, [true, false, true]);
  rows.dropped(); rows.anew(); rows.opened(); wait(QUIET_MS - 1); assert.equal(may.at(-1), false); wait(1); assert.equal(may.at(-1), true);
});

test('a conversation this page began: at once, as its stream opens; after a drop as any other', (t) => {
  const { may, rows, wait } = going(t, null);
  rows.of('a'); rows.anew(); rows.opened(); assert.deepEqual(may, [true]);
  rows.heard(); rows.dropped(); rows.opened(); assert.deepEqual(may, [true, false]);
  wait(PAUSE_MS); assert.deepEqual(may, [true, false, true]);
});

test('the page waits for it, and shows the message meanwhile', () => {
  const page = readFileSync(new URL('../app/src/routes/index.tsx', import.meta.url), 'utf8');
  assert.match(page, /if \(sessionId && convo\.ready && convo\.rowsIn\) return goes\(/);
  assert.match(page, /if \(waiting && convo\.ready && convo\.rowsIn && !gaveUp/);
  assert.match(page, /<Transcript [^\n]*bubbles=\{bubbles\}/);
});

// The wiring, read from the source: each event reaches it, and the Library says it is empty only in known.
test('useConversation tells it what happens, and the Library waits for known', () => {
  const src = (f) => readFileSync(new URL(`../app/src/${f}`, import.meta.url), 'utf8');
  const hook = src('chat/useConversation.ts'), details = src('components/Details.tsx');
  assert.match(hook, /if \(fs\.length\) setNow\([^\n]*\n\s*stored\.drawn\(\)/);
  assert.match(hook, /s\.onopen = \(\) => \{\s+stored\.opened\(\)/);
  assert.match(hook, /s\.onerror = \(\) => \{\s+stored\.dropped\(\)/);
  assert.match(hook, /setStopped\(true\)\s+stored\.gaveUp\(\)/);
  assert.match(hook, /on\('message', \(e\) => \(stored\.heard\(\), taken\(e, its\.row\(\)\)\)\)/, 'the main stream\'s rows');
  assert.equal(hook.split('stored.heard').length, 2, 'and no other stream\'s');
  assert.match(hook, /asleep = false\s+stored\.trying\(\)/);
  assert.match(details, /const waits = library && listed\.length === 0 && \(\(stored !== undefined && stored !== 'known'\) \|\| between\)/);
  assert.match(details, /role="tabpanel" aria-busy=\{\(waits && stored !== 'failed'\) \|\| undefined\} aria-labelledby=\{`\$\{ids\}-library`\}/);
});
