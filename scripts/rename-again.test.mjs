// A rename Barkpark did not keep (app/src/chat/rename-again.ts, wired in app/src/routes/index.tsx):
// the line says what a reload will show and why, and Try again saves the same name once more, which
// retyping it in the Bot name field never did (the field saves only a change). Node only: no browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { renameWords, renamer } from '../app/src/chat/rename-again.ts';

// A stand-in for renameBot: each save waits until the test answers it.
function saves() {
  const calls = [];
  const save = (id, name) => new Promise((ok, no) => calls.push({ id, name, ok, no }));
  return { calls, save };
}
const tick = () => new Promise((r) => setImmediate(r));
const SLOW = 'Barkpark did not answer the save within 10 s. Reload to see what was kept.';

test('a failed rename says what a reload shows and why, and Try again saves that same name once more', async () => {
  const { calls, save } = saves();
  const shown = [];
  const r = renamer(save, (n) => shown.push(n));
  const first = r.rename('uma', 'Uma Two');
  calls[0].no(new Error(SLOW));
  assert.equal(await first, false);
  const note = shown.at(-1);
  assert.deepEqual({ ...note }, { id: 'uma', name: 'Uma Two', why: SLOW, tries: 1, trying: false });
  assert.equal(renameWords(note), `“Uma Two” was not saved, so a reload will show the old name: ${SLOW}`);

  const again = r.again();
  assert.equal(calls.length, 2, 'Try again saves without the name being typed again');
  assert.deepEqual([calls[1].id, calls[1].name], ['uma', 'Uma Two']);
  assert.equal(shown.at(-1).trying, true, 'Try again is marked busy while it runs');
  calls[1].ok({ name: 'Uma Two' });
  assert.equal(await again, true);
  assert.equal(shown.at(-1), null, 'a kept name takes the line away');
});

test('a Try again that fails again is said in new words, so the alert is heard again', async () => {
  const { calls, save } = saves();
  const shown = [];
  const r = renamer(save, (n) => shown.push(n));
  const one = r.rename('uma', 'Uma Two');
  calls[0].no(new Error('fetch failed'));
  await one;
  const lines = [renameWords(shown.at(-1))];
  for (let i = 1; i <= 2; i++) {
    const again = r.again();
    calls[i].no(new Error('fetch failed'));
    await again;
    lines.push(renameWords(shown.at(-1)));
  }
  assert.equal(lines[1], '“Uma Two” was still not saved after 2 tries, so a reload will show the old name: fetch failed');
  assert.equal(new Set(lines).size, 3, `each failure reads differently: ${lines.join(' | ')}`);
});

test('one press is one save: Try again does nothing while its try runs, or with no line', async () => {
  const { calls, save } = saves();
  const r = renamer(save, () => {});
  assert.equal(await r.again(), false);
  assert.equal(calls.length, 0, 'no line, no save');
  const one = r.rename('uma', 'Uma Two');
  calls[0].no(new Error('fetch failed'));
  await one;
  r.again();
  const second = await r.again();
  assert.equal(second, false);
  assert.equal(calls.length, 2, 'a second press while the first try runs saves nothing more');
});

test('a newer rename takes an older line away at once, and an older answer landing late says nothing', async () => {
  const { calls, save } = saves();
  const shown = [];
  const r = renamer(save, (n) => shown.push(n));
  const one = r.rename('uma', 'Older');
  calls[0].no(new Error('fetch failed'));
  await one;
  assert.equal(shown.at(-1).name, 'Older');
  // A newer name typed: the older line (and its Try again, which would save "Older" over it) goes.
  r.rename('uma', 'Newer');
  assert.equal(shown.at(-1), null);
  assert.equal(await r.again(), false, 'no Try again for the older name');
  assert.equal(calls.length, 2);
  // Two in flight: the newer saves, then the older fails; only the newest speaks.
  const held = r.rename('uma', 'Held');
  const newest = r.rename('uma', 'Newest');
  calls[3].ok({});
  await newest;
  calls[2].no(new Error('fetch failed'));
  await held;
  await tick();
  assert.equal(shown.at(-1), null, 'the older failure shows no line');
});

test('an error with no words still gives a reason', async () => {
  const { calls, save } = saves();
  const shown = [];
  const r = renamer(save, (n) => shown.push(n));
  const one = r.rename('uma', 'Uma Two');
  calls[0].no(new Error(''));
  await one;
  assert.match(renameWords(shown.at(-1)), /: Barkpark gave no reason$/);
});

test('the page wires it: the rename line is renamer\'s, with a Try again button', () => {
  const page = readFileSync(new URL('../app/src/routes/index.tsx', import.meta.url), 'utf8');
  assert.match(page, /renamer\(/);
  assert.match(page, /renameWords\(renameFailed\)/);
  assert.match(page, /className="chat-retry rename-again"[^>]*onClick=\{\(\) => void renames\.current!\.again\(\)\}>Try again</);
  assert.doesNotMatch(page, /The new name was not saved: /, 'the old line, with no next step, is gone');
});
