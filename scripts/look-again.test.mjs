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
import { focusAfterSaved, FOCUS_AFTER_SAVED, lineFor, lookName, lookSaver, lookWords, LOOK_GONE, LOOK_NOT_KEPT, COLOUR_REFUSED, SHAPE_REFUSED, surelyNotSaved } from '../app/src/chat/look-again.ts';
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
  saver.drop(); // Home key={botId}: another bot's page, a new Shell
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
      activeElement: { matches: (sel) => sel === '.avatar-failed .look-again' },
      querySelector: (sel) => (has.includes(sel) ? { focus: () => focused.push(sel) } : null),
    });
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

test('Shell wiring, mimicked: a kept Try again moves the focus, and only the open bot’s line is shown', async () => {
  const shell = readFileSync(new URL('../app/src/components/Shell.tsx', import.meta.url), 'utf8');
  // The saver's last argument as Shell writes it, run here against a stand-in document.
  const call = shell.match(/lookSaver\(([\s\S]*?)\n {2}\)\n/);
  assert.ok(call, 'Shell makes its saver with lookSaver(…)');
  const saved = call[1].trim().split('\n').at(-1).trim().replace(/,$/, '');
  assert.equal(saved, '() => focusAfterSaved(document)', 'a kept Try again asks focusAfterSaved for the focus');
  assert.match(shell, /const lookNote = lineFor\(lookNotes, active\)/);
  assert.match(shell, /const lookLine = useMemo\(\(\) => lookNote \? \{text: lookWords\(lookNote\), trying: lookNote\.trying, again: \(\) => void lookSaves\.current!\.again\(lookNote\.id\)\}/);
  assert.match(shell, /look=\{\{pick: pickLook, note: lookLine\}\}/);
  const focused = [];
  const doc = {
    activeElement: { matches: (sel) => sel === '.avatar-failed .look-again' },
    querySelector: (sel) => (sel === FOCUS_AFTER_SAVED[0] ? { focus: () => focused.push('shape') } : null),
  };
  const onSaved = new Function('focusAfterSaved', 'document', `return ${saved}`)(focusAfterSaved, doc);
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
  calls[2].ok();
  await again;
  assert.equal(lineFor(notes, ID), null);
  assert.deepEqual(focused, ['shape'], 'Shell’s saved callback moved the focus');
});
