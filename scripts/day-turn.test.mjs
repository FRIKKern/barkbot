// The local day as the page holds it (app/src/chat/when.ts watchDay, components/useLocalDay.ts): the
// transcript's time rows and the details panel's Turns card and Library rows are drawn again when the
// day turns, so "Today 11:58 PM" reads "Yesterday 11:58 PM" the next morning. Before, the panel read
// "Today" until something else drew it. Node only: a stand-in clock, timers and tab returns, no browser.
//
// Each guard has a test that fails with it taken out:
//   (b) the day is read from the clock when a timer or a return comes, and from the first draw's day;
//   (c) after the stop, nothing is called, not even by a timer or a return already on its way;
//   (d) one call per new day: a same-day return, or a second return on the new day, calls nothing.
// (a) and (e) do not apply: watchDay saves nothing and moves no focus.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { dayWord, watchDay } from '../app/src/chat/when.ts';

// A clock the test moves by hand. Timers wait in `timers` until the test fires one; `shown` holds
// the tab-return listeners. `fire(t)` runs a timer even after it was cancelled: one already on its way.
const standIn = (start) => {
  let now = new Date(start);
  const timers = [];
  const shown = new Set();
  return {
    set: (d) => { now = new Date(d); },
    timers,
    shown,
    last: () => timers.at(-1),
    fire: (t) => t.fn(),
    back: () => [...shown].forEach((fn) => fn()),
    clock: {
      now: () => new Date(now),
      later: (fn, ms) => { const t = { fn, ms, cancelled: false }; timers.push(t); return t; },
      cancel: (t) => { if (t) t.cancelled = true; },
      onShown: (fn) => { shown.add(fn); return () => shown.delete(fn); },
    },
  };
};
const local = (y, m, d, h = 0, min = 0, s = 0) => new Date(y, m - 1, d, h, min, s);
const day = (d) => d.toDateString();

test('a page drawn at 11:59:52 PM turns its day once, a second past midnight, and "Today 11:58 PM" then reads Yesterday', () => {
  const c = standIn(local(2026, 12, 11, 23, 59, 52));
  const said = [];
  watchDay((d) => said.push(d), day(c.clock.now()), c.clock);
  assert.deepEqual(said, [], 'nothing at the start: the first draw already has today');
  assert.equal(c.last().ms, 9000, 'the timer is set for a second past local midnight');
  const sent = local(2026, 12, 11, 23, 58);
  assert.equal(dayWord(sent, c.clock.now()), 'Today');
  c.set(local(2026, 12, 12, 0, 0, 1));
  c.fire(c.last());
  assert.deepEqual(said, [day(local(2026, 12, 12))]);
  assert.equal(dayWord(sent, c.clock.now()), 'Yesterday');
  assert.equal(c.last().ms, 86400000, 'the next one is set for the midnight after');
});

test('(d) a tab that comes back the same day, or twice on the new day, draws once: one write per day', () => {
  const c = standIn(local(2026, 12, 11, 22, 0));
  const said = [];
  watchDay((d) => said.push(d), day(c.clock.now()), c.clock);
  c.set(local(2026, 12, 11, 23, 0));
  c.back();
  assert.deepEqual(said, [], 'a same-day return draws nothing');
  c.set(local(2026, 12, 12, 7, 30));
  c.back();
  c.back();
  c.fire(c.timers[0]); // the old timer, late: the computer slept through midnight
  assert.deepEqual(said, [day(local(2026, 12, 12))], 'two returns and a late timer on the new day: one call');
});

test('(b) a timer that comes a day late says the day it is, not the day after the one it was set on', () => {
  const c = standIn(local(2026, 12, 10, 23, 0));
  const said = [];
  watchDay((d) => said.push(d), day(c.clock.now()), c.clock);
  // Asleep from Thursday night to Saturday morning: the Friday timer fires on Saturday.
  c.set(local(2026, 12, 12, 8, 0));
  c.fire(c.last());
  assert.deepEqual(said, [day(local(2026, 12, 12))]);
  assert.equal(dayWord(local(2026, 12, 10, 22, 0), c.clock.now()), 'Thursday');
});

test('(b) a midnight between the first draw and the start still turns the day: it starts from the drawn day', () => {
  // Drawn at 11:59:59 PM on the 11th; the effect starts the watch at 12:00:00 AM on the 12th.
  const c = standIn(local(2026, 12, 12, 0, 0, 0));
  const said = [];
  watchDay((d) => said.push(d), day(local(2026, 12, 11, 23, 59, 59)), c.clock);
  assert.deepEqual(said, [day(local(2026, 12, 12))], 'drawn on the 11th, so the 12th is said at once');
});

test('(c) after the stop nothing is called, even by a timer or a tab return already on its way', () => {
  const c = standIn(local(2026, 12, 11, 23, 59, 52));
  const said = [];
  const stop = watchDay((d) => said.push(d), day(c.clock.now()), c.clock);
  const timer = c.last();
  const [back] = c.shown;
  stop();
  assert.equal(timer.cancelled, true, 'the stop cancels the timer');
  assert.equal(c.shown.size, 0, 'and stops listening for the tab');
  c.set(local(2026, 12, 12, 0, 0, 1));
  c.fire(timer);
  back();
  assert.deepEqual(said, [], 'a timer and a return that were already on their way write nothing');
  assert.equal(c.timers.length, 1, 'and set no new timer');
});

test('the transcript and the details panel both hold the day through useLocalDay', () => {
  const src = (f) => readFileSync(new URL(`../app/src/components/${f}`, import.meta.url), 'utf8');
  assert.match(src('useLocalDay.ts'), /useEffect\(\(\) => watchDay\(setDay, day\), \[\]\)/, 'the hook starts watchDay from the first draw\'s day and returns its stop');
  for (const f of ['Transcript.tsx', 'Details.tsx']) {
    assert.match(src(f), /^import \{useLocalDay\} from '\.\/useLocalDay'$/m, `${f} imports useLocalDay once`);
    assert.match(src(f), /^\s+(const day = )?useLocalDay\(\)$/m, `${f} holds the local day`);
  }
  assert.doesNotMatch(src('Transcript.tsx'), /visibilitychange', back\)/, 'the transcript has no second day watcher of its own');
});
