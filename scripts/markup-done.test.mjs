// How the rule markup-full (scripts/lib/markup-full.mjs) waits for mark-up's Done: for its answer, not for a time. Node only: what the
// page shows is played here, one reading at a time.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { afterDone } from './lib/markup-full.mjs';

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
