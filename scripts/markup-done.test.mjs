// How markup-full and markup-done-focus wait for mark-up's Done. Node only: what the
// page shows is played here, one reading at a time.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { afterDone } from './lib/markup-full.mjs';
import { markupDoneFocus } from './lib/markup-done-focus.mjs';

const PRESSED = { open: true, done: { disabled: false }, said: '' }, AT_WORK = { ...PRESSED, done: { disabled: true } };
const LINE = { ...PRESSED, said: 'The message holds four' }, GONE = { open: false, done: null, said: null };
/** `shows`: what each reading finds; the last one stays. A reading every 200 ms, as behaviour.mjs's until. */
async function read(...shows) {
  let n = 0;
  const seen = async () => shows[Math.min(n++, shows.length - 1)];
  const until = async (ok, ms, what) => { for (let at = 0; at < ms; at += 200) if (await ok()) return; throw new Error(`timed out waiting for ${what}`); };
  return { found: await afterDone(seen, until), ms: (n - 1) * 200 };
}
test('Done at work for 5 s, longer than the rule once waited: the line is read when it is there', async () => {
  assert.deepEqual(await read(...Array(25).fill(AT_WORK), LINE), { found: LINE, ms: 5000 });
});
test('the viewer closed by Done is read as closed', async () => assert.deepEqual((await read(AT_WORK, GONE)).found, GONE));
test('Done is there to press again and no line came: read at once, and there is no line in it', async () => {
  assert.deepEqual(await read(PRESSED, AT_WORK, PRESSED), { found: PRESSED, ms: 400 });
});
test('Done that never answers is read as it stands, after 15 s', async () => {
  const { found, ms } = await read(AT_WORK);
  assert.deepEqual([found, ms >= 14000 && ms <= 15000], [AT_WORK, true]);
});

// Play the whole focus rule, including Back and the second visit. Only the wait after Done costs time.
async function focusRule(answer) {
  const tile = [1, 0], back = [2, 0], mark = [3, 0], done = [4, 0];
  const viewer = { open: true, loaded: true, back, mark, waiting: [] };
  let screen = tile, ms = 0;
  const checks = [], stub = { pictures: new Map() };
  const click = async (x) => {
    if (x === tile[0]) screen = viewer;
    if (x === back[0]) screen = { ...GONE, onTile: true, waiting: [] };
    if (x === mark[0]) screen = { ...viewer, canvas: { x: 0, y: 0, w: 120, h: 80 }, done: { at: done, disabled: false } };
    if (x === done[0]) screen = null;
  };
  const ev = async () => !stub.rows.length ? 'eA==' : screen ?? answer(ms);
  const until = async (ok, limit) => {
    for (const end = ms + limit; ms < end; ms += 200) if (await ok()) return;
    throw new Error('timed out');
  };
  await markupDoneFocus({ stub, ev, click, until, open: async () => {}, base: '', session: 'one', page: { send: async () => {} },
    precondition: (what, ok) => assert.ok(ok, what), check: (_, ok) => checks.push(ok) });
  return { checks, ms };
}
const busy = { ...AT_WORK, waiting: [] }, ready = { ...GONE, waiting: ['focus marked.png'], inPrompt: true };
test('focus: Done still busy at five seconds, then the viewer closes and the copy finishes loading', async () => {
  const result = await focusRule((ms) => ms < 6000 ? busy : ms < 6400 ? { ...ready, waiting: [] } : ready);
  assert.deepEqual(result, { checks: [true, true], ms: 6400 });
});
test('focus: a stuck Done, a refusal, a missing copy or focus back on the tile still fails the check', async () => {
  assert.deepEqual(await focusRule(() => busy), { checks: [true, false], ms: 15000 });
  assert.deepEqual(await focusRule(() => ({ ...LINE, waiting: [] })), { checks: [true, false], ms: 0 });
  assert.deepEqual(await focusRule(() => ({ ...ready, waiting: [] })), { checks: [true, false], ms: 5000 });
  assert.deepEqual(await focusRule(() => ({ ...ready, onTile: true, inPrompt: false })), { checks: [true, false], ms: 0 });
});
