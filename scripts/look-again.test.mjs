// An avatar look Barkpark may not have kept (app/src/chat/look-again.ts, wired in
// LoadedPage, Shell, Transcript and overlays/Views.tsx): the pick stays on the face, the line says
// what a reload shows (sure only when nothing of the step was written), and Try again saves the same
// look once more. Before, the face went back to whatever it showed before the pick (after a timeout
// maybe not what Barkpark holds; after two quick picks a look never saved), the line always said
// "not saved", and it offered no next step. Each save here waits until the test answers it.
// Node only: no browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { focusAfterSaved, FOCUS_AFTER_SAVED, lineFor, lookName, lookSaver, lookWords, LOOK_GONE, LOOK_NOT_KEPT, COLOUR_REFUSED, SHAPE_REFUSED, surelyNotSaved } from '../app/src/chat/look-again.ts';
import { inOrder } from '../app/src/chat/in-order.ts';
import { pages } from './lib/home-page.mjs';

const ID = 'b0000000-0000-4000-8000-000000000001';
const HEART = { shape: 'heart', colour: 'Orange' };
const SLOW = 'Barkpark did not answer the save within 10 s. Reload to see what was kept.';
const tick = () => new Promise((r) => setImmediate(r));

// A stand-in for LoadedPage: `face` is the look the page shows for the bot (every put merged in),
// `lines` each line set (show), `focus` each time a kept Try again asked for the focus.
function page() {
  const calls = [];
  const lines = [];
  let focus = 0;
  let face = { ...HEART };
  const stamps = [];
  const save = (id, field, value) => new Promise((ok, no) => calls.push({ id, field, value, ok: (actual = value) => ok({ field, value: actual }), no }));
  const saver = lookSaver(save, (id, put, at) => {
    assert.equal(id, ID);
    face = { ...face, ...put };
    if (Number.isFinite(at)) stamps.push(put);
  }, (n) => lines.push(n), () => focus++);
  return { calls, lines, saver, stamps, face: () => face, focus: () => focus, pick: (...step) => saver.pick(ID, HEART, step.map(([field, value]) => ({ field, value }))) };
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

test('Reset offers a shape-only retry while colour still waits, and its late success leaves the warning gone', async () => {
  const { calls, lines, stamps, face, saver, pick } = page();
  const reset = pick(['shape', ''], ['colour', '']);
  try {
    assert.deepEqual(calls.map(({ field, value }) => [field, value]), [['shape', ''], ['colour', '']]);
    assert.deepEqual(lines, []);
    calls[0].no(new Error(SHAPE_REFUSED));
    await tick();
    assert.equal(lines.length, 1, 'the refusal is shown before colour answers');
    assert.equal(lookWords(lines[0]), `The shape of the original picture may not have been saved; reload to see what was kept: ${SHAPE_REFUSED}`);
    assert.deepEqual(lines[0].changes, [{ field: 'shape', value: '' }]);
    assert.equal(lines[0].trying, false);
    assert.deepEqual(face(), { shape: '', colour: '' });
    const again = saver.again(ID);
    assert.deepEqual(calls.slice(2).map(({ id, field, value }) => [id, field, value]), [[ID, 'shape', '']]);
    assert.equal(lines.at(-1).trying, true);
    calls[2].ok();
    assert.equal(await again, true);
    assert.deepEqual(stamps, [{ shape: '' }]);
    assert.equal(lines.at(-1), null);
  } finally {
    calls[0]?.ok();
    calls[1]?.ok();
    calls[2]?.ok();
  }
  assert.equal(await reset, false);
  assert.deepEqual(stamps, [{ shape: '' }, { colour: '' }]);
  assert.equal(lines.at(-1), null);
  assert.equal(calls.length, 3);
});

test('Reset with both saves kept stamps both fields without a warning', async () => {
  const { calls, lines, stamps, pick } = page();
  const reset = pick(['shape', ''], ['colour', '']);
  try {
    assert.equal(calls.length, 2);
    calls[1].ok();
  } finally {
    calls[0]?.ok();
  }
  assert.equal(await reset, true);
  assert.deepEqual(stamps, [{ colour: '' }, { shape: '' }]);
  assert.deepEqual(lines, []);
});

test('Reset reports two refusals together once, in step order even if colour answers first', async () => {
  const { calls, lines, pick } = page();
  const reset = pick(['shape', ''], ['colour', '']);
  try {
    assert.equal(calls.length, 2);
    calls[1].no(new Error(COLOUR_REFUSED));
  } finally {
    calls[0]?.no(new Error(SHAPE_REFUSED));
  }
  assert.equal(await reset, false);
  assert.equal(lines.length, 1);
  assert.deepEqual(lines[0].changes, [{ field: 'shape', value: '' }, { field: 'colour', value: '' }]);
  assert.deepEqual(lines[0].back, HEART);
  assert.equal(lines[0].why, COLOUR_REFUSED);
});

test('Reset keeps the same warning without repeating it when the slow colour is saved', async () => {
  const { calls, lines, stamps, pick } = page();
  const reset = pick(['shape', ''], ['colour', '']);
  try {
    calls[0].no(new Error(SHAPE_REFUSED));
    await tick();
    assert.equal(lines.length, 1);
    assert.equal(lines[0].only, 'shape');
    assert.equal(lines[0].back, null);
  } finally {
    calls[1].ok();
  }
  assert.equal(await reset, false);
  assert.deepEqual(stamps, [{ colour: '' }]);
  assert.equal(lines.length, 1);
});

test('Reset expands the colour warning when shape is refused later, keeping the original step order', async () => {
  const { calls, lines, pick } = page();
  const reset = pick(['shape', ''], ['colour', '']);
  try {
    calls[1].no(new Error(COLOUR_REFUSED));
    await tick();
    assert.equal(lines.length, 1);
    assert.equal(lines[0].only, 'colour');
    assert.equal(lines[0].back, null);
  } finally {
    calls[0].no(new Error(SHAPE_REFUSED));
  }
  assert.equal(await reset, false);
  assert.equal(lines.length, 2);
  assert.deepEqual(lines[1].changes, [{ field: 'shape', value: '' }, { field: 'colour', value: '' }]);
  assert.equal(lines[1].why, COLOUR_REFUSED);
  assert.deepEqual(lines[1].back, HEART);
});

test('partial: Reset whose shape was kept and whose colour was refused is not sure, names the colour, and Try again saves only the colour', async () => {
  const { calls, lines, face, saver, pick } = page();
  const reset = pick(['shape', ''], ['colour', '']);
  calls[0].ok();
  calls[1].no(new Error(COLOUR_REFUSED));
  assert.equal(await reset, false);
  assert.deepEqual(face(), { shape: '', colour: '' });
  assert.deepEqual(lines.at(-1).changes, [{ field: 'colour', value: '' }]);
  assert.equal(lookWords(lines.at(-1)), `The colour of the original picture may not have been saved; reload to see what was kept: ${COLOUR_REFUSED}`);
  saver.again(ID);
  assert.equal(calls.length, 3, 'one more save');
  assert.deepEqual([calls[2].field, calls[2].value], ['colour', '']);
});

test('a Reset refused before anything was written says a reload shows the look it had; on a bot with none it names no other look', async () => {
  const { calls, lines, pick } = page();
  const reset = pick(['shape', ''], ['colour', '']);
  calls[0].no(new Error(LOOK_NOT_KEPT));
  calls[1].no(new Error(LOOK_NOT_KEPT));
  await reset;
  assert.equal(lookWords(lines.at(-1)), `the original picture was not saved, so a reload will show “Orange heart”: ${LOOK_NOT_KEPT}`);
  assert.equal(lookWords({ ...lines.at(-1), back: {} }), `the original picture was not saved: ${LOOK_NOT_KEPT}`);
});

test('hedged then refused: a refusal after a failure that may have landed does not name the reload look', async () => {
  const { calls, lines, pick } = page();
  const one = pick(['colour', 'Red']);
  calls[0].no(new Error('fetch failed'));
  await one;
  const two = pick(['shape', 'star']);
  calls[1].no(new Error(LOOK_NOT_KEPT));
  await two;
  // Barkpark may hold Red: "a reload will show Orange heart" could be false. Both looks stay on the
  // line, and the reason given is the one that makes it unsure.
  assert.equal(lookWords(lines.at(-1)), '“Red star” may not have been saved; reload to see what was kept: fetch failed');
  assert.deepEqual(lines.at(-1).changes, [{ field: 'colour', value: 'Red' }, { field: 'shape', value: 'star' }]);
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
  const again = saver.again(ID);
  assert.equal(lines.at(-1).trying, true, 'Try again is busy');
  assert.equal(await saver.again(ID), false, 'a second press does nothing');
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
  const again = saver.again(ID);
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
  assert.equal(await saver.again(ID), false);
  assert.equal(calls.length, 2, 'only the newer pick was saved');
});

test('remount: answers to a dropped saver write nothing and move no focus, and its Try again does nothing', async () => {
  const { calls, lines, face, focus, saver, pick } = page();
  const one = pick(['colour', 'Red']);
  calls[0].no(new Error('fetch failed'));
  await one;
  const again = saver.again(ID);
  const seen = { lines: lines.length, face: face() };
  saver.drop(); // LoadedPage itself went away
  calls[1].ok();
  await again;
  const late = pick(['colour', 'Green']);
  assert.equal(await late, false);
  assert.equal(calls.length, 2, 'a dropped saver saves nothing new');
  assert.equal(await saver.again(ID), false);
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

test('a bot with no look reads as the original picture, and a reason Barkpark did not give is said plainly', async () => {
  const lines = [];
  const calls = [];
  const saver = lookSaver(() => new Promise((ok, no) => calls.push({ ok, no })), () => {}, (n) => lines.push(n));
  const one = saver.pick(ID, {}, [{ field: 'colour', value: 'Red' }]);
  calls[0].no(new Error(LOOK_NOT_KEPT));
  await one;
  assert.equal(lookWords(lines.at(-1)), `“Red” was not saved, so a reload will show the original picture: ${LOOK_NOT_KEPT}`);
  const two = saver.pick(ID, {}, [{ field: 'shape', value: 'star' }]);
  calls[1].no(new Error(''));
  await two;
  assert.equal(lookWords(lines.at(-1)), '“Red star” may not have been saved; reload to see what was kept: Barkpark gave no reason');
  assert.equal(lookName({ shape: 'star', colour: 'Red' }), '“Red star”');
});

test('with the in-order saves the page uses, the last look picked is the last one written', async () => {
  const written = [], stamped = [];
  const save = (id, field, value) => inOrder(`look:${id}:${field}`, async () => { written.push(value); return { field, value }; });
  const saver = lookSaver(save, (_, put, at) => { if (Number.isFinite(at)) stamped.push(put); }, () => {});
  const done = ['Red', 'Green', 'Blue'].map((value) => saver.pick(ID, HEART, [{ field: 'colour', value }]));
  await Promise.all(done);
  assert.deepEqual(written, ['Red', 'Blue']);
  assert.deepEqual(stamped, [{ colour: 'Blue' }]);
});

test('Red, Green, Red: neither older answer timestamps the new Red, and a late failure cannot revive Green', async () => {
  const { calls, lines, stamps, pick } = page();
  const first = pick(['colour', 'Red']), green = pick(['colour', 'Green']), last = pick(['colour', 'Red']);
  calls[0].ok();
  await first;
  assert.deepEqual(stamps, []);
  calls[1].no(new Error(SLOW));
  await green;
  assert.deepEqual(lines, []);
  calls[2].ok();
  await last;
  assert.deepEqual(stamps, [{ colour: 'Red' }]);
  assert.deepEqual(lines, []);
});

test('a slow half of Reset cannot undo the saved colour or lend certainty to a partial Undo', async () => {
  const { calls, lines, stamps, pick } = page();
  const reset = pick(['shape', ''], ['colour', '']);
  calls[1].ok();
  await tick();
  const red = pick(['colour', 'Red']);
  calls[2].ok();
  await red;
  calls[0].no(new Error(SHAPE_REFUSED));
  await reset;
  const undo = pick(['shape', 'heart'], ['colour', 'Orange']);
  calls[3].ok();
  calls[4].no(new Error(COLOUR_REFUSED));
  await undo;
  assert.equal(lines.at(-1).back, null, 'a partial Undo');
  const green = pick(['colour', 'Green']);
  calls[5].no(new Error(COLOUR_REFUSED));
  await green;
  assert.deepEqual(lines.at(-1).back, { shape: 'heart', colour: 'Red' });
  assert.deepEqual(stamps, [{ colour: '' }, { colour: 'Red' }, { shape: 'heart' }]);
});

test('a coalesced answer gives the baseline actually written, even if the next pick is refused', async () => {
  const { calls, lines, pick } = page();
  const skipped = pick(['shape', 'star'], ['colour', 'Green']), red = pick(['colour', 'Red']);
  calls[1].ok('Red'); // Green's slot answered with the Red that replaced it
  calls[2].ok();
  await red;
  calls[0].ok();
  await skipped;
  const blue = pick(['colour', 'Blue']);
  calls[3].no(new Error(COLOUR_REFUSED));
  await blue;
  assert.equal(lines.at(-1).back.colour, 'Red');
});

test('an answer for a different colour cannot confirm the current pick', async () => {
  const { calls, lines, stamps, pick } = page();
  const green = pick(['colour', 'Green']);
  calls[0].ok('Red');
  assert.equal(await green, false);
  assert.deepEqual(stamps, []);
  assert.equal(lines.at(-1).back, null);
  assert.deepEqual(lines.at(-1).changes, [{ field: 'colour', value: 'Green' }]);
});

test('a refusal while the other field is pending cannot promise a reload face, and later reads change only settled fields', async () => {
  const { calls, lines, pick, saver } = page();
  const star = pick(['shape', 'star']), reset = pick(['colour', '']);
  calls[0].no(new Error(SHAPE_REFUSED));
  await star;
  assert.equal(lines.at(-1).back, null);
  calls[1].ok();
  await reset;
  assert.deepEqual(lines.at(-1).back, { shape: 'heart', colour: '' });
  saver.read(ID, { shape: 'star', colour: 'Green' });
  assert.equal(lookWords(lines.at(-1)), `The shape of “Green star” was not saved, so a reload will show “Green heart”: ${SHAPE_REFUSED}`);
  const again = saver.again(ID);
  assert.deepEqual(calls.slice(2).map((c) => [c.field, c.value]), [['shape', 'star']]);
  calls[2].ok();
  assert.equal(await again, true);
  assert.equal(lines.at(-1), null);
});

test('a kept Try again moves the focus to the pressed shape only while the button still has it', () => {
  const focused = [];
  const shape = { focus: () => focused.push('shape') };
  const doc = (active) => ({ activeElement: { dataset: { bot: ID }, matches: (sel) => sel === '.avatar-failed .look-again' && active }, querySelector: (sel) => (sel === '.avatar-editor .shape-btn[aria-pressed=true]' ? shape : null) });
  focusAfterSaved(doc(true), ID);
  focusAfterSaved(doc(false), ID);
  focusAfterSaved(doc(true), 'other');
  assert.deepEqual(focused, ['shape']);
});

test('the page wires it: the old line is gone, the editor offers Try again, and the server says the sure refusals in these words', () => {
  const shell = readFileSync(new URL('../app/src/components/Shell.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(shell, /The new look was not saved, so the old one is back/);
  const route = readFileSync(new URL('../app/src/routes/index.tsx', import.meta.url), 'utf8');
  const [above, home] = route.split('\nfunction Home(');
  assert.ok(home);
  assert.doesNotMatch(shell + home, /lookSaver\(/);
  assert.match(above, /function LoadedPage\([^]*lookSaves\.current \?\?= lookSaver\([^]*<Home[^]*key=\{botId\}/);
  assert.match(above, /inOrder\(`look:\$\{id\}:\$\{field\}`/);
  assert.match(above, /lookSaves\.current\?\.revive\(\)\s+return \(\) => lookSaves\.current\?\.drop\(\)/);
  for (const f of ['shape', 'colour']) assert.ok(above.includes(f + ': shownLine(looks[b.id]?.' + f + ', b.' + f + ', readAt)'));
  assert.match(above, /lookSaves\.current\?\.read\(b\.id, b\)/);
  assert.match(shell, /avatar\.pick\(active, step\)/);
  assert.match(shell, /opened === 'edit-avatar' \? lineFor\(avatar\.notes, active\)/);
  assert.match(shell, /look=\{\{pick: pickLook, note: lookLine\}\}/);
  assert.match(home, /lineFor\(avatar\.notes, chat\.botId\)/);
  assert.match(home, /const lookAlert = useMemo\(\(\) => lookNote && !editingLook/);
  assert.match(home, /className="chat-retry look-again" data-bot=\{lookNote\.id\} aria-disabled=\{lookNote\.trying \|\| undefined\}/);
  const views = readFileSync(new URL('../app/src/components/overlays/Views.tsx', import.meta.url), 'utf8');
  assert.match(views, /className="chat-retry look-again" data-bot=\{note\.id\} aria-disabled=\{note\.trying \|\| undefined\} onClick=\{note\.again\}/);
  const looks = readFileSync(new URL('../app/src/chat/looks.ts', import.meta.url), 'utf8');
  for (const word of ['NO_BOT', 'SHAPE_REFUSED', 'COLOUR_REFUSED', 'NOT_A_LOOK']) assert.match(looks, new RegExp(`throw new Error\\(${word}\\)`));
  assert.match(looks, /const NOT_KEPT = LOOK_NOT_KEPT/);
});

// One line per bot, made of every look that may not be kept (review of f6dc786: the line was one
// failure only, so a later answer of the other look cleared or replaced it).
test('A: a failed shape stays on the line when a colour picked after it is saved, and Try again saves the shape', async () => {
  const { calls, lines, face, focus, saver, pick } = page();
  const star = pick(['shape', 'star']);
  calls[0].no(new Error('fetch failed'));
  await star;
  const red = pick(['colour', 'Red']);
  assert.notEqual(lines.at(-1), null, 'a pick of the other look leaves the line');
  calls[1].ok();
  assert.equal(await red, true);
  assert.deepEqual(face(), { shape: 'star', colour: 'Red' });
  assert.deepEqual(lines.at(-1).changes, [{ field: 'shape', value: 'star' }]);
  assert.equal(lookWords(lines.at(-1)), 'The shape of “Red star” may not have been saved; reload to see what was kept: fetch failed');
  const again = saver.again(ID);
  assert.equal(calls.length, 3);
  assert.deepEqual([calls[2].field, calls[2].value], ['shape', 'star']);
  calls[2].ok();
  assert.equal(await again, true);
  assert.equal(lines.at(-1), null);
  assert.equal(focus(), 1);
});

test('B: two picks that both fail make one line naming both, and Try again saves both before the line goes', async () => {
  const { calls, lines, face, focus, saver, pick } = page();
  const star = pick(['shape', 'star']);
  const red = pick(['colour', 'Red']);
  calls[0].no(new Error('fetch failed'));
  await star;
  calls[1].no(new Error(LOOK_NOT_KEPT));
  await red;
  assert.deepEqual(face(), { shape: 'star', colour: 'Red' });
  assert.deepEqual(lines.at(-1).changes, [{ field: 'shape', value: 'star' }, { field: 'colour', value: 'Red' }]);
  // The star may have landed: not sure, whatever the colour's refusal says.
  assert.equal(lookWords(lines.at(-1)), '“Red star” may not have been saved; reload to see what was kept: fetch failed');
  const again = saver.again(ID);
  assert.deepEqual(calls.slice(2).map((c) => [c.field, c.value]), [['shape', 'star'], ['colour', 'Red']], 'one press saves every missed look');
  calls[2].ok();
  await tick();
  assert.notEqual(lines.at(-1), null, 'the line stays until every look is saved');
  assert.equal(focus(), 0);
  calls[3].ok();
  assert.equal(await again, true);
  assert.equal(lines.at(-1), null);
  assert.equal(focus(), 1);
});

test('B, Try again where one look fails again: the line names only the look still missed', async () => {
  const { calls, lines, focus, saver, pick } = page();
  const star = pick(['shape', 'star']);
  const red = pick(['colour', 'Red']);
  calls[0].no(new Error('fetch failed'));
  calls[1].no(new Error('fetch failed'));
  await Promise.all([star, red]);
  const again = saver.again(ID);
  calls[2].ok();
  calls[3].no(new Error(SLOW));
  assert.equal(await again, false);
  assert.deepEqual(lines.at(-1).changes, [{ field: 'colour', value: 'Red' }]);
  assert.equal(lookWords(lines.at(-1)), `The colour of “Red star” may still not be saved after 2 tries; reload to see what was kept: ${SLOW}`);
  assert.equal(lines.at(-1).trying, false);
  assert.equal(focus(), 0, 'no focus move while the line stays');
  const last = saver.again(ID);
  assert.deepEqual(calls.slice(4).map((c) => [c.field, c.value]), [['colour', 'Red']], 'the saved star is not sent again');
  calls[4].ok();
  assert.equal(await last, true);
  assert.equal(lines.at(-1), null);
  assert.equal(focus(), 1);
});

test('B, both refused before anything was written: one sure line with the look a reload shows', async () => {
  const { calls, lines, pick } = page();
  const both = [pick(['shape', 'star']), pick(['colour', 'Red'])];
  calls[0].no(new Error(LOOK_NOT_KEPT));
  calls[1].no(new Error(LOOK_NOT_KEPT));
  await Promise.all(both);
  assert.equal(lookWords(lines.at(-1)), `“Red star” was not saved, so a reload will show “Orange heart”: ${LOOK_NOT_KEPT}`);
});

test('a new pick takes only its own look off the line, and a late answer for it changes nothing', async () => {
  const { calls, lines, saver, pick } = page();
  const both = [pick(['shape', 'star']), pick(['colour', 'Red'])];
  calls[0].no(new Error('fetch failed'));
  calls[1].no(new Error('fetch failed'));
  await Promise.all(both);
  const again = saver.again(ID);
  const green = pick(['colour', 'Green']);
  assert.deepEqual(lines.at(-1).changes, [{ field: 'shape', value: 'star' }], 'the colour is the newer pick’s now');
  calls[3].no(new Error('fetch failed')); // the Try again's Red, answered after Green was picked
  calls[2].no(new Error('fetch failed'));
  await again;
  assert.deepEqual(lines.at(-1).changes, [{ field: 'shape', value: 'star' }], 'the older Red does not come back');
  calls[4].ok();
  await green;
  assert.deepEqual(lines.at(-1).changes, [{ field: 'shape', value: 'star' }]);
});

test('a save whose bot record was gone after the write is its own failure, said as maybe kept', () => {
  assert.equal(surelyNotSaved(LOOK_GONE), false);
  assert.notEqual(LOOK_GONE, LOOK_NOT_KEPT);
  const looks = readFileSync(new URL('../app/src/chat/looks.ts', import.meta.url), 'utf8');
  assert.match(looks, /setBotField\(data\.id, data\.field, data\.value, signal\)\)\)\) throw new Error\(LOOK_GONE\)/);
});

test('a kept Try again with no shape button (Generate or Upload open) focuses the open tab, else the editor, never the body', () => {
  const run = (has) => {
    const focused = [];
    focusAfterSaved({
      activeElement: { dataset: { bot: ID }, matches: (sel) => sel === '.avatar-failed .look-again' },
      querySelector: (sel) => (has.includes(sel) ? { focus: () => focused.push(sel) } : null),
    }, ID);
    return focused;
  };
  const [shape, tab, first] = FOCUS_AFTER_SAVED;
  assert.match(tab, /\[role=tab\]\[aria-selected=true\]/);
  assert.match(first, /:not\(\.look-again\)/);
  assert.deepEqual(run([shape, tab, first]), [shape]);
  assert.deepEqual(run([tab, first]), [tab]);
  assert.deepEqual(run([first]), [first]);
  assert.deepEqual(run([]), [], 'nothing to focus: the focus is not thrown to the body');
});

test('LoadedPage keeps both failures and only the retiring bot’s own button may move focus', async () => {
  const route = readFileSync(new URL('../app/src/routes/index.tsx', import.meta.url), 'utf8');
  const saved = route.match(/\n +([^\n]+ => focusAfterLookSaved\(document, id, promptHere\(\)\)),\n/);
  assert.ok(saved, 'the saver passes its own bot id');
  const focused = [];
  const button = (bot, inChat) => ({ dataset: { bot }, matches: (s) => s === (inChat ? '.chat-error .look-again' : '.avatar-failed .look-again') });
  const doc = { activeElement: button(ID, true), querySelector: (s) => s === FOCUS_AFTER_SAVED[0] ? { focus: () => focused.push('shape') } : null };
  const box = () => ({ focus: () => focused.push('prompt') });
  const onSaved = new Function('focusAfterLookSaved', 'document', 'promptHere', 'return ' + saved[1])(focusAfterSaved, doc, box);
  const OTHER = 'b0000000-0000-4000-8000-000000000002';
  let notes = {};
  const calls = [];
  const saver = lookSaver((id, field, value) => new Promise((ok, no) => calls.push({ id, field, value, ok, no })), () => {}, (note, id) => {
    const next = { ...notes };
    if (note) next[id] = note;
    else delete next[id];
    notes = next;
  }, onSaved);
  const other = saver.pick(OTHER, HEART, [{ field: 'colour', value: 'Red' }]);
  calls[0].no(new Error('fetch failed'));
  await other;
  assert.equal(lineFor(notes, ID), null, 'another bot’s line is not shown on the open bot');
  assert.equal(lineFor(notes, OTHER)?.id, OTHER);
  assert.equal(lineFor({ [ID]: notes[OTHER] }, ID), null, 'a line filed under the wrong bot is not shown');
  const mine = saver.pick(ID, HEART, [{ field: 'shape', value: 'star' }]);
  calls[1].no(new Error('fetch failed'));
  await mine;
  assert.equal(lineFor(notes, ID)?.id, ID);
  assert.equal(lineFor(notes, OTHER)?.id, OTHER, 'one bot’s failure leaves the other bot’s line');
  const again = saver.again(ID);
  doc.activeElement = button(OTHER, false);
  calls[2].ok({ field: 'shape', value: 'star' });
  await again;
  assert.equal(lineFor(notes, ID), null);
  assert.deepEqual(focused, [], 'another bot is editing its own missed look');
  const otherAgain = saver.again(OTHER);
  doc.activeElement = button(OTHER, true);
  calls[3].ok({ field: 'colour', value: 'Red' });
  await otherAgain;
  assert.deepEqual(notes, {});
  assert.deepEqual(focused, ['prompt']);
  doc.activeElement = { dataset: {}, matches: () => false };
  onSaved(OTHER);
  assert.deepEqual(focused, ['prompt'], 'focus moved away');
});

test('one look alert beside a failed send, none under the editor or during a switch, one even without a computer', async (t) => {
  const none = () => {}, retried = [];
  const p = await pages(t, {
    lineFor, lookWords, createFileRoute: () => () => ({}), useRouter: () => ({}), useNavigate: () => none,
    useConversation: () => ({ bubbles: [], ready: true, error: 'Failed send', retry: none, turn: () => ({}), botState: 'idle' }),
    plainLine: (x) => x, draftKept: { load: async () => null, placed: none }, isMuted: () => true, computerOnline: async () => ({ online: true }),
    firstUnseen: () => null, seenSeq: () => null, seenAt: () => null, useLocalDay: () => 'today', keptAt: () => null, topOf: () => null,
  });
  const home = await p.mount('routes/index.tsx');
  const note = { id: ID, wanted: HEART, back: null, why: SLOW, tries: 1, trying: false };
  const chat = { botId: ID, bot: 'Ada', bots: [{ id: ID, name: 'Ada' }, { id: 'b', name: 'Ada' }], sessions: {}, sessionId: 's', host: { id: 'h', online: true } };
  const shell = (props) => home.draw(props).part('Shell');
  const first = shell({ chat, avatar: { notes: { [ID]: note }, again: (id) => retried.push(id) }, described: { notes: {} },
    openBox: { current: null }, prefs: {}, voice: {}, previews: {}, previewTimes: {}, working: [], waitingBots: [], unread: [], state: 'idle', onPick: none });
  const props = first.transcript.props, alert = props.lookAlert;
  assert.equal(props.error, 'Failed send');
  assert.equal(typeof props.onRetry, 'function');
  assert.equal(alert?.props.role, 'alert', 'the closed editor leaves an independent alert in the conversation');
  assert.equal(alert.props.children[0], lookWords(note));
  assert.equal(shell().transcript.props.lookAlert, alert, 'same alert on redraw');
  alert.props.children[1].props.onClick();
  assert.deepEqual(retried, [ID]);
  first.avatar.editing(true);
  assert.ok(!shell().transcript.props.lookAlert);
  first.avatar.editing(false);
  assert.ok(shell({ chat: { ...chat, host: null } }).transcript.props.children.some((child) => child?.props?.role === 'alert'));
  shell({ chat }).onPickBot('b');
  const held = shell();
  assert.equal(held.picked, 'b');
  assert.equal(held.transcript.props.children, undefined);
  (await import('react')).reset();
  const transcript = await p.mount('components/Transcript.tsx');
  const lines = transcript.draw(props).all.filter((x) => x.props?.className === 'chat-error');
  assert.equal(lines.length, 2);
  assert.equal(lines[1], alert);
  assert.equal(lines[0].props.children[0], 'Failed send');
  assert.match(JSON.stringify(lines[0].props.children), /Send again/);
  assert.doesNotMatch(JSON.stringify(alert.props.children), /Send again/);
});
