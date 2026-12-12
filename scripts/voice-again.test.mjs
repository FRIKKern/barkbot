// A Voice chat pick Barkpark did not keep (app/src/chat/voice-again.ts, wired in
// app/src/routes/index.tsx): the card goes back to the last kept card, the line names both cards,
// and Try again shows and saves the same pick once more. Before, the card kept showing the pick a
// reload would not show, with no next step. Node only: no browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { cardWords, voiceSaver, voiceWords } from '../app/src/chat/voice-again.ts';

const HELIX = { voice: 'Helix', speed: 1, language: 'Auto-detect' };
const EVE = { voice: 'Eve', speed: 1, language: 'Auto-detect' };
const EVE_FAST = { voice: 'Eve', speed: 1.5, language: 'Auto-detect' };
const ID = 'b0000000-0000-4000-8000-000000000001';

// A stand-in for the in-order saveVoice: each save waits until the test answers it. `shown` is the
// card the page shows for the bot (put), `lines` each line set (show).
function page(kept = HELIX) {
  const calls = [];
  const shown = [];
  const lines = [];
  const save = (id, card) => new Promise((ok, no) => calls.push({ id, card, ok, no }));
  const saver = voiceSaver(kept, save, (id, card) => shown.push({ id, card }), (n) => lines.push(n));
  return { calls, shown, lines, saver };
}
const SLOW = 'Barkpark did not answer the save within 10 s. Reload to see what was kept.';

test('a pick that was not saved puts the card back to the kept one and says both, with why', async () => {
  const { calls, shown, lines, saver } = page();
  const done = saver.pick(ID, EVE);
  assert.deepEqual(shown.at(-1), { id: ID, card: EVE }, 'the pick shows at once');
  calls[0].no(new Error(SLOW));
  assert.equal(await done, false);
  assert.deepEqual(shown.at(-1), { id: ID, card: HELIX }, 'the card goes back to what a reload shows');
  const note = lines.at(-1);
  assert.deepEqual({ ...note }, { id: ID, wanted: EVE, back: HELIX, why: SLOW, tries: 1, trying: false });
  assert.equal(voiceWords(note), `“Eve 1.0x, Auto-detect” was not saved, so the card is back to Helix 1.0x, Auto-detect: ${SLOW}`);
});

test('Try again shows and saves the same pick once more, and a kept pick takes the line away', async () => {
  const { calls, shown, lines, saver } = page();
  const one = saver.pick(ID, EVE_FAST);
  calls[0].no(new Error('fetch failed'));
  await one;
  const again = saver.again();
  assert.equal(calls.length, 2, 'Try again saves without a new pick');
  assert.deepEqual([calls[1].id, calls[1].card], [ID, EVE_FAST]);
  assert.deepEqual(shown.at(-1).card, EVE_FAST, 'the pick shows again while it is tried');
  assert.equal(lines.at(-1).trying, true, 'Try again is marked busy while it runs');
  calls[1].ok();
  assert.equal(await again, true);
  assert.equal(lines.at(-1), null);
  assert.deepEqual(shown.at(-1).card, EVE_FAST);
});

test('once a pick was kept, a later failure goes back to that pick, not to the card the page read', async () => {
  const { calls, shown, lines, saver } = page();
  const one = saver.pick(ID, EVE);
  calls[0].ok();
  await one;
  const two = saver.pick(ID, EVE_FAST);
  calls[1].no(new Error('fetch failed'));
  await two;
  assert.deepEqual(shown.at(-1).card, EVE);
  assert.match(voiceWords(lines.at(-1)), /^“Eve 1\.5x, Auto-detect” was not saved, so the card is back to Eve 1\.0x, Auto-detect: fetch failed$/);
});

test('a Try again that fails again is said in new words, so the alert is heard again', async () => {
  const { calls, lines, saver } = page();
  const one = saver.pick(ID, EVE);
  calls[0].no(new Error('fetch failed'));
  await one;
  const said = [voiceWords(lines.at(-1))];
  for (let i = 1; i <= 2; i++) {
    const again = saver.again();
    calls[i].no(new Error('fetch failed'));
    await again;
    said.push(voiceWords(lines.at(-1)));
  }
  assert.equal(said[1], '“Eve 1.0x, Auto-detect” was still not saved after 2 tries, so the card is back to Helix 1.0x, Auto-detect: fetch failed');
  assert.equal(new Set(said).size, 3, `each failure reads differently: ${said.join(' | ')}`);
});

test('one press is one save: Try again does nothing while its try runs, or with no line', async () => {
  const { calls, saver } = page();
  assert.equal(await saver.again(), false);
  assert.equal(calls.length, 0);
  const one = saver.pick(ID, EVE);
  calls[0].no(new Error('fetch failed'));
  await one;
  saver.again();
  assert.equal(await saver.again(), false);
  assert.equal(calls.length, 2, 'a second press while the first try runs saves nothing more');
});

test('only the newest pick speaks: an older failure landing late neither puts a card back nor sets a line', async () => {
  const { calls, shown, lines, saver } = page();
  saver.pick(ID, EVE);
  const newer = saver.pick(ID, EVE_FAST);
  const before = shown.length;
  calls[0].no(new Error('fetch failed'));
  await new Promise((r) => setImmediate(r));
  assert.equal(shown.length, before, 'no card put back for the older pick');
  assert.ok(!lines.some(Boolean), 'no line for the older pick');
  calls[1].ok();
  assert.equal(await newer, true);
  assert.deepEqual(shown.at(-1).card, EVE_FAST);
});

test('a newer pick takes an older line away at once, so its Try again cannot save the older card', async () => {
  const { calls, lines, saver } = page();
  const one = saver.pick(ID, EVE);
  calls[0].no(new Error('fetch failed'));
  await one;
  assert.ok(lines.at(-1));
  saver.pick(ID, EVE_FAST);
  assert.equal(lines.at(-1), null);
  assert.equal(await saver.again(), false);
  assert.equal(calls.length, 2, 'only the newer pick was saved');
});

test('a reason Barkpark did not give is said plainly, and a pick back to the kept card names no card to go back to', async () => {
  const { calls, lines, saver } = page();
  const one = saver.pick(ID, HELIX);
  calls[0].no(new Error(''));
  await one;
  assert.equal(voiceWords(lines.at(-1)), '“Helix 1.0x, Auto-detect” was not saved: Barkpark gave no reason');
  assert.equal(cardWords(EVE_FAST), 'Eve 1.5x, Auto-detect');
});

test('the page wires it: a failed voice pick no longer only says a reload will not keep it, and the line offers Try again', () => {
  const home = readFileSync(new URL('../app/src/routes/index.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(home, /The voice pick was not saved, so a reload will not keep it/);
  assert.match(home, /voiceSaver\(/);
  assert.match(home, /className="chat-retry voice-again".*voiceSaves\.current!\.again\(\)\}>Try again<\/button>/);
  // Shell's row and the open Voice dialog follow the card the page puts back.
  const shell = readFileSync(new URL('../app/src/components/Shell.tsx', import.meta.url), 'utf8');
  assert.match(shell, /if \(given\) setVoice\(given\)/);
  const dialog = readFileSync(new URL('../app/src/components/overlays/VoiceDialog.tsx', import.meta.url), 'utf8');
  assert.match(dialog, /useEffect\(\(\) => setSpeed\(startSpeed\), \[startSpeed\]\)/);
});
