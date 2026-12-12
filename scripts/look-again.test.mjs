// An avatar look Barkpark may not have kept (app/src/chat/look-again.ts, wired in
// app/src/components/Shell.tsx and overlays/Views.tsx): the pick stays on the face, the line says
// what a reload shows (sure only when nothing of the step was written), and Try again saves the same
// look once more. Before, the face went back to whatever it showed before the pick (after a timeout
// maybe not what Barkpark holds; after two quick picks a look never saved), the line always said
// "not saved", and it offered no next step. Each save here waits until the test answers it.
// Node only: no browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { focusAfterSaved, lookName, lookSaver, lookWords, LOOK_NOT_KEPT, COLOUR_REFUSED, SHAPE_REFUSED, surelyNotSaved } from '../app/src/chat/look-again.ts';
import { inOrder } from '../app/src/chat/in-order.ts';

const ID = 'b0000000-0000-4000-8000-000000000001';
const HEART = { shape: 'heart', colour: 'Orange' };
const SLOW = 'Barkpark did not answer the save within 10 s. Reload to see what was kept.';
const tick = () => new Promise((r) => setImmediate(r));

// A stand-in for Shell: `face` is the look the page shows for the bot (every put merged in),
// `lines` each line set (show), `focus` each time a kept Try again asked for the focus.
function page() {
  const calls = [];
  const lines = [];
  let focus = 0;
  let face = { ...HEART };
  const save = (id, field, value) => new Promise((ok, no) => calls.push({ id, field, value, ok, no }));
  const saver = lookSaver(save, (id, put) => { assert.equal(id, ID); face = { ...face, ...put }; }, (n) => lines.push(n), () => focus++);
  return { calls, lines, saver, face: () => face, focus: () => focus, pick: (...step) => saver.pick(ID, HEART, step.map(([field, value]) => ({ field, value }))) };
}

test('a save that may have landed keeps the pick on the face, and the line says to reload to see what was kept', async () => {
  const { calls, lines, face, pick } = page();
  const done = pick(['colour', 'Red']);
  assert.deepEqual(face(), { shape: 'heart', colour: 'Red' }, 'the pick shows at once');
  calls[0].no(new Error(SLOW));
  assert.equal(await done, false);
  assert.deepEqual(face(), { shape: 'heart', colour: 'Red' }, 'the pick stays: Barkpark may hold it');
  assert.equal(lines.at(-1).back, null);
  assert.equal(lookWords(lines.at(-1)), `“Red heart” may not have been saved; reload to see what was kept: ${SLOW}`);
});

test('a refusal made before anything is written is said for sure, with the look a reload shows', async () => {
  const { calls, lines, face, pick } = page();
  const done = pick(['shape', 'star']);
  calls[0].no(new Error(LOOK_NOT_KEPT));
  await done;
  assert.deepEqual(face(), { shape: 'star', colour: 'Orange' }, 'the pick stays on the face');
  assert.equal(lookWords(lines.at(-1)), `“Orange star” was not saved, so a reload will show “Orange heart”: ${LOOK_NOT_KEPT}`);
  assert.ok(surelyNotSaved(SHAPE_REFUSED) && !surelyNotSaved(SLOW) && !surelyNotSaved('fetch failed'));
});

test('partial: Reset whose shape was kept and whose colour was refused is not sure, and Try again saves only the colour', async () => {
  const { calls, lines, face, saver, pick } = page();
  const reset = pick(['shape', 'hex'], ['colour', 'Blue']);
  calls[0].ok();
  calls[1].no(new Error(COLOUR_REFUSED));
  assert.equal(await reset, false);
  assert.deepEqual(face(), { shape: 'hex', colour: 'Blue' });
  assert.deepEqual(lines.at(-1).changes, [{ field: 'colour', value: 'Blue' }]);
  assert.equal(lookWords(lines.at(-1)), `“Blue hex” may not have been saved; reload to see what was kept: ${COLOUR_REFUSED}`);
  saver.again();
  assert.equal(calls.length, 3, 'one more save');
  assert.deepEqual([calls[2].field, calls[2].value], ['colour', 'Blue']);
});

test('hedged then refused: a refusal after a failure that may have landed does not name the reload look', async () => {
  const { calls, lines, pick } = page();
  const one = pick(['colour', 'Red']);
  calls[0].no(new Error('fetch failed'));
  await one;
  const two = pick(['shape', 'star']);
  calls[1].no(new Error(LOOK_NOT_KEPT));
  await two;
  // Barkpark may hold Red: "a reload will show Orange heart" could be false.
  assert.equal(lookWords(lines.at(-1)), `“Red star” may not have been saved; reload to see what was kept: ${LOOK_NOT_KEPT}`);
});

test('the look a reload shows is the last one Barkpark answered as kept', async () => {
  const { calls, lines, pick } = page();
  const red = pick(['colour', 'Red']);
  calls[0].ok();
  await red;
  const green = pick(['colour', 'Green']);
  calls[1].no(new Error(LOOK_NOT_KEPT));
  await green;
  assert.equal(lookWords(lines.at(-1)), `“Green heart” was not saved, so a reload will show “Red heart”: ${LOOK_NOT_KEPT}`);
});

test('an older answer landing late never speaks for a look picked since', async () => {
  const { calls, lines, face, pick } = page();
  const red = pick(['colour', 'Red']);
  const green = pick(['colour', 'Green']);
  calls[0].no(new Error('fetch failed'));
  await red;
  assert.deepEqual(face(), { shape: 'heart', colour: 'Green' });
  assert.equal(lines.filter(Boolean).length, 0);
  calls[1].ok();
  assert.equal(await green, true);
  assert.equal(lines.filter(Boolean).length, 0);
});

test('Try again saves the same look once more, is busy while it runs, and a kept try takes the line away and asks for the focus', async () => {
  const { calls, lines, face, focus, saver, pick } = page();
  const one = pick(['colour', 'Red']);
  calls[0].no(new Error(SLOW));
  await one;
  const again = saver.again();
  assert.equal(lines.at(-1).trying, true, 'Try again is busy');
  assert.equal(await saver.again(), false, 'a second press does nothing');
  assert.equal(calls.length, 2, 'one press is one save');
  assert.deepEqual([calls[1].field, calls[1].value], ['colour', 'Red']);
  calls[1].ok();
  assert.equal(await again, true);
  assert.equal(lines.at(-1), null);
  assert.equal(focus(), 1);
  assert.deepEqual(face(), { shape: 'heart', colour: 'Red' });
});

test('a Try again that fails again says so in other words, so the alert is heard again', async () => {
  const { calls, lines, focus, saver, pick } = page();
  const one = pick(['colour', 'Red']);
  calls[0].no(new Error(LOOK_NOT_KEPT));
  await one;
  const first = lookWords(lines.at(-1));
  const again = saver.again();
  calls[1].no(new Error(LOOK_NOT_KEPT));
  await again;
  const second = lookWords(lines.at(-1));
  assert.notEqual(second, first);
  assert.equal(second, `“Red heart” was still not saved after 2 tries, so a reload will show “Orange heart”: ${LOOK_NOT_KEPT}`);
  assert.equal(lines.at(-1).trying, false);
  assert.equal(focus(), 0, 'no focus move while the line stays');
});

test('a newer pick takes an older line away at once, and its Try again does nothing', async () => {
  const { calls, lines, saver, pick } = page();
  const one = pick(['colour', 'Red']);
  calls[0].no(new Error('fetch failed'));
  await one;
  pick(['colour', 'Green']);
  assert.equal(lines.at(-1), null);
  assert.equal(await saver.again(), false);
  assert.equal(calls.length, 2, 'only the newer pick was saved');
});

test('remount: answers to a dropped saver write nothing and move no focus, and its Try again does nothing', async () => {
  const { calls, lines, face, focus, saver, pick } = page();
  const one = pick(['colour', 'Red']);
  calls[0].no(new Error('fetch failed'));
  await one;
  const again = saver.again();
  const seen = { lines: lines.length, face: face() };
  saver.drop(); // Home key={botId}: another bot's page, a new Shell
  calls[1].ok();
  await again;
  const late = pick(['colour', 'Green']);
  assert.equal(await late, false);
  assert.equal(calls.length, 2, 'a dropped saver saves nothing new');
  assert.equal(await saver.again(), false);
  assert.equal(lines.length, seen.lines, 'no line set or cleared after the drop');
  assert.deepEqual(face(), seen.face, 'no look put after the drop');
  assert.equal(focus(), 0, 'no focus moved after the drop');
});

test('remount: a failure that answers after the drop sets no line', async () => {
  const { calls, lines, saver, pick } = page();
  const one = pick(['colour', 'Red']);
  saver.drop();
  calls[0].no(new Error('fetch failed'));
  assert.equal(await one, false);
  assert.deepEqual(lines, []);
  saver.revive(); // StrictMode's second run
  pick(['colour', 'Blue']);
  assert.equal(calls.length, 2);
});

test('a bot with no look reads as the plain face, and a reason Barkpark did not give is said plainly', async () => {
  const lines = [];
  const calls = [];
  const saver = lookSaver(() => new Promise((ok, no) => calls.push({ ok, no })), () => {}, (n) => lines.push(n));
  const one = saver.pick(ID, {}, [{ field: 'colour', value: 'Red' }]);
  calls[0].no(new Error(LOOK_NOT_KEPT));
  await one;
  assert.equal(lookWords(lines.at(-1)), `“Red” was not saved, so a reload will show the plain face: ${LOOK_NOT_KEPT}`);
  const two = saver.pick(ID, {}, [{ field: 'shape', value: 'star' }]);
  calls[1].no(new Error(''));
  await two;
  assert.equal(lookWords(lines.at(-1)), '“Red star” may not have been saved; reload to see what was kept: Barkpark gave no reason');
  assert.equal(lookName({ shape: 'star', colour: 'Red' }), '“Red star”');
});

test('with the in-order saves Shell uses, the last look picked is the last one written', async () => {
  const written = [];
  const answers = [];
  const save = (id, field, value) => inOrder(`look:${id}:${field}`, () => new Promise((ok) => answers.push(() => { written.push(value); ok(); })));
  const saver = lookSaver(save, () => {}, () => {});
  const done = ['Red', 'Green', 'Blue'].map((value) => saver.pick(ID, HEART, [{ field: 'colour', value }]));
  // inOrder starts each save a tick later: answer each one as it starts.
  for (let i = 0; i < 5; i++) { await tick(); while (answers.length) answers.shift()(); }
  await Promise.all(done);
  assert.deepEqual(written, ['Red', 'Blue']);
});

test('a kept Try again moves the focus to the pressed shape only while the button still has it', () => {
  const focused = [];
  const shape = { focus: () => focused.push('shape') };
  const doc = (active) => ({ activeElement: { matches: (sel) => sel === '.avatar-failed .look-again' && active }, querySelector: (sel) => (sel === '.avatar-editor .shape-btn[aria-pressed=true]' ? shape : null) });
  focusAfterSaved(doc(true));
  focusAfterSaved(doc(false));
  assert.deepEqual(focused, ['shape']);
});

test('the page wires it: the old line is gone, the editor offers Try again, and the server says the sure refusals in these words', () => {
  const shell = readFileSync(new URL('../app/src/components/Shell.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(shell, /The new look was not saved, so the old one is back/);
  assert.match(shell, /lookSaver\(/);
  assert.match(shell, /inOrder\(`look:\$\{id\}:\$\{field\}`/);
  assert.match(shell, /return \(\) => saves\.drop\(\)/);
  const views = readFileSync(new URL('../app/src/components/overlays/Views.tsx', import.meta.url), 'utf8');
  assert.match(views, /className="chat-retry look-again" aria-disabled=\{note\.trying \|\| undefined\} onClick=\{note\.again\}/);
  const looks = readFileSync(new URL('../app/src/chat/looks.ts', import.meta.url), 'utf8');
  for (const word of ['NO_BOT', 'SHAPE_REFUSED', 'COLOUR_REFUSED', 'NOT_A_LOOK']) assert.match(looks, new RegExp(`throw new Error\\(${word}\\)`));
  assert.match(looks, /const NOT_KEPT = LOOK_NOT_KEPT/);
});
