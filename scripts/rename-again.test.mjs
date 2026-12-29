// A rename Barkpark did not keep (app/src/chat/rename-again.ts, wired in app/src/routes/index.tsx):
// the line says what a reload will show and why, and Try again saves the same name once more, which
// retyping it in the Bot name field never did (the field saves only a change). Node only: no browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { inOrder } from '../app/src/chat/in-order.ts';
import { accountOf, focusAfterSaved, NAME_REFUSED, NOT_KEPT, NOT_SAME, noteTyped, renameWords, renamer, renamers, typedOn } from '../app/src/chat/rename-again.ts';
import { focusAfterSetting, settingNoted, settingWords } from '../app/src/chat/setting-again.ts';
import { NOT_SAVED_LINE } from './lib/rename-reach.mjs';

// The Settings switches have the same saver, one for each switch (app/src/chat/setting-again.ts).
test('a switch that was not saved keeps its line whatever another switch does, and lets go of it when it is flipped in another window', async () => {
  const { calls, save } = saves();
  const notes = {};
  const of = renamers(save, (field, note) => { if (note) notes[field] = note; else delete notes[field]; });
  // Flipped before the first one's answer is here, and saved: the first one's failure is still told.
  const cmd = of('sendWithCmdEnter').rename('sendWithCmdEnter', 'on');
  const spell = of('spellCheck').rename('spellCheck', 'off');
  calls[0].no(new Error('fetch failed'));
  await cmd;
  calls[1].ok();
  await spell;
  assert.deepEqual(Object.keys(notes), ['sendWithCmdEnter']);
  assert.equal(settingWords(notes.sendWithCmdEnter), 'The “Send with ⌘↵” setting may not have been saved, so a reload may not keep it: fetch failed');
  // Try again saves the same position, and a second failure reads differently.
  const again = of('sendWithCmdEnter').again();
  assert.deepEqual([calls[2].id, calls[2].name], ['sendWithCmdEnter', 'on']);
  calls[2].no(new Error('fetch failed'));
  await again;
  assert.equal(settingWords(notes.sendWithCmdEnter), 'The “Send with ⌘↵” setting may still not be saved after 2 tries, so a reload may not keep it: fetch failed');
  // Another window flips it: the line goes, Try again saves nothing over it, and a late failure here is not told.
  of('sendWithCmdEnter').forget();
  assert.deepEqual(notes, {});
  assert.equal(await of('sendWithCmdEnter').again(), false);
  assert.equal(calls.length, 3);
  const late = of('spellCheck').rename('spellCheck', 'on');
  of('spellCheck').forget();
  calls[3].no(new Error('fetch failed'));
  await late;
  assert.deepEqual(notes, {});
});

// As on the page, with each 'on' held until answered. Before renamer supplied still, every waiting flip went.
function switches() {
  const { calls, save } = saves(), writes = [], shown = [];
  const saveSetting = ({ data: { field, on } }) => {
    writes.push(on);
    return on ? save(field, 'on') : Promise.resolve();
  };
  const of = renamers(
    (field, to, still = () => true) => inOrder(`setting:${field}`, async () => still() ? saveSetting({ data: { field, on: to === 'on' } }) : undefined),
    (_, note) => shown.push(note),
  );
  const r = of('notify');
  return { calls, writes, shown, flip: (to) => r.rename('notify', to), r };
}

test('another tab chose again while off waited behind on: only on goes, then a fresh flip here still saves', async () => {
  const { calls, writes, shown, flip, r } = switches();
  const first = flip('on');
  await tick();
  const waiting = flip('off');
  assert.deepEqual(writes, [true]);
  r.forget();
  calls[0].ok();
  await Promise.all([first, waiting]);
  assert.deepEqual(writes, [true]);
  assert.deepEqual(shown, []);
  await flip('off');
  assert.deepEqual(writes, [true, false]);
});

test('two quick flips here write on and then off when no other tab chooses', async () => {
  const { calls, writes, flip } = switches();
  const first = flip('on');
  await tick();
  const waiting = flip('off');
  assert.deepEqual(writes, [true]);
  calls[0].ok();
  await Promise.all([first, waiting]);
  assert.deepEqual(writes, [true, false]);
});

test('a flip waiting for Try again also gives way to another tab', async () => {
  const { calls, writes, shown, flip, r } = switches();
  const first = flip('on');
  await tick();
  calls[0].no(new Error('fetch failed'));
  assert.equal(await first, false);
  const again = r.again();
  await tick();
  const waiting = flip('off');
  r.forget();
  assert.deepEqual(writes, [true, true]);
  const lines = shown.length;
  calls[1].ok();
  await Promise.all([again, waiting]);
  assert.deepEqual(writes, [true, true]);
  assert.equal(shown.length, lines);
});

test('the switch the conversation tells of stays there while it has a note, whatever another switch does; then the first in the order is told', () => {
  const note = (id, more) => ({ id, name: 'on', why: 'fetch failed', tries: 1, trying: false, ...more });
  let now = { notes: {}, shown: null };
  const told = (id, more) => { const was = now, held = JSON.stringify(was); now = settingNoted(was, id, more && note(id, more)); assert.equal(JSON.stringify(was), held, 'what was drawn is left as it is'); return now.shown; };
  assert.equal(told('spellCheck', {}), 'spellCheck');
  assert.equal(told('autoUpdates', {}), 'spellCheck', 'one later in the order fails');
  assert.equal(told('spellCheck', { trying: true }), 'spellCheck');
  assert.equal(told('notify', {}), 'spellCheck', 'one earlier in the order fails while this one is tried');
  assert.equal(told('spellCheck', { tries: 2 }), 'spellCheck', 'the try fails again');
  assert.equal(told('spellCheck', null), 'notify', 'saved: the first of the others');
  assert.deepEqual(Object.keys(now.notes).sort(), ['autoUpdates', 'notify']);
  assert.equal(told('notify', null), 'autoUpdates');
  assert.equal(told('autoUpdates', null), null);
  assert.deepEqual(now, { notes: {}, shown: null });
  const src = readFileSync(new URL('../app/src/routes/index.tsx', import.meta.url), 'utf8');
  assert.match(src, /if \(!note\) focusAfterSetting\(document, field\)\n +setFlipNotes\(\(had\) => settingNoted\(had, field, note\)\)/);
  assert.match(src, /const note = flipShown \? flipNotes\[flipShown\] : undefined\n/);
});

test("a switch's Try again gives the focus to the switch over its line, or to Prompt from the conversation, and only from its own button", () => {
  const got = [];
  const to = (name) => ({ focus: () => got.push(name) });
  const row = { querySelector: (s) => (s === '[role=switch]' ? to('switch') : null) }, bare = { querySelector: () => null };
  const doc = (line, field = 'notify') => ({ activeElement: { matches: (s) => s === '.setting-again', dataset: { field }, closest: (s) => (s === '.set-note' ? line : null) }, querySelector: (s) => (s === '.convo > .composer-wrap .prompt' ? to('prompt') : s === '.overlay .set-tab[tabindex="0"]' ? to('tab') : null) });
  focusAfterSetting(doc({ previousElementSibling: row }), 'notify');
  focusAfterSetting(doc({ previousElementSibling: bare }), 'notify');
  focusAfterSetting(doc(null), 'notify');
  focusAfterSetting(doc(null, 'spellCheck'), 'notify');
  assert.deepEqual(got, ['switch', 'tab', 'prompt']);
});

test('the page wires it: each switch has its own saver, its line is drawn under its row and in the conversation, and a flip from another window lets go of it', () => {
  const read = (f) => readFileSync(new URL(`../app/src/${f}`, import.meta.url), 'utf8');
  const page = read('routes/index.tsx');
  assert.match(page, /flips\.current \?\?= renamers\(\n\s*\(field, to, still\) => inOrder\(`setting:\$\{field\}`, async \(\) => still\(\) \? saveSetting\(\{data: \{field, on: to === 'on'\}\}\) : undefined\)\.then\(/);
  assert.match(page, /void flips\.current!\(field\)\.rename\(field, on \? 'on' : 'off'\)/);
  assert.match(page, /flips\.current!\(field\)\.forget\(\)/);
  assert.match(page, /<SwitchNotes\.Provider value=\{switchNotes\}><Home\n/);
  const parts = read('components/overlays/SettingsParts.tsx'), under = (f, name, field) => new RegExp(`<Switch label="${name}"[^\\n]*/>\\n\\s*</\\w+>\\n\\s*<SwitchNote field="${field}" />`).test(read(`components/overlays/${f}`));
  assert.match(parts, /className="chat-retry kept-again setting-again" data-field=\{field\}/);
  assert.ok(under('Settings.tsx', 'Check spelling while typing', 'spellCheck'));
  assert.ok(under('Settings.tsx', 'Send with ⌘↵', 'sendWithCmdEnter'));
  assert.ok(under('SettingsPages.tsx', 'Automatic updates', 'autoUpdates'));
  assert.match(read('components/overlays/Settings.tsx'), /<NotifyRow \/>\}\n\s*<SwitchNote field="notify" \/>/);
});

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
  // No answer within 10 s: Barkpark may have written the name, so the line does not say it did not.
  assert.equal(renameWords(note), `“Uma Two” may not have been saved, so a reload may show the old name: ${SLOW}`);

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
  assert.equal(lines[1], '“Uma Two” may still not be saved after 2 tries, so a reload may show the old name: fetch failed');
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

test('the page wires it: the rename line is renamer\'s, with a Try again button, and is held above the part that is made anew for each bot', () => {
  const page = readFileSync(new URL('../app/src/routes/index.tsx', import.meta.url), 'utf8');
  const [above, home] = page.split('\nfunction Home(');
  assert.ok(home, 'the page has its two parts');
  assert.match(above, /renames\.current \?\?= renamers\(\n\s*async \(id, name\) => \{\n\s*await renameBot\(\{data: \{id, name, account: typedOn\(id, name\)\}\}\)\n\s*const savedAt = performance\.now\(\)/);
  assert.equal(page.match(/renameBot\(/g).length, page.match(/renameBot\(\{data: \{id, name, [^\n]*account: typedOn\(id, name\)/g)?.length, 'every request that names a bot brings the mark noted with the name');
  assert.match(above, /if \(!note\) focusAfterSaved\(document, id\)\n\s*setRenameNotes\(/);
  assert.match(above, /return renames\.current!\(id\)\.rename\(id, name\)/);
  assert.match(above, /renameNote=\{renameNotes\[botId\]\}/);
  assert.match(above, /renameElsewhere=\{chat\.bots\.map\(\(b\) => renameNotes\[b\.id\]\)\.find\(\(n\) => n && n\.id !== botId\)\}/);
  assert.match(above, /onRenameAgain=\{\(id\) => void renames\.current!\(id\)\.again\(\)\}/);
  assert.doesNotMatch(home, /renamers?\(|renameBot\(/, 'nothing of it goes with one bot\'s page');
  assert.match(home, /await onRenamed\(id, next\)/);
  assert.match(home, /\{renameWords\(note\)\}/);
  assert.match(home, /className="chat-retry rename-again" data-bot=\{note\.id\}[^>]*onClick=\{\(\) => onRenameAgain\(note\.id\)\}>Try again</);
  assert.match(home, /\?\? renameNote \?\? .*\?\? elsewhereNote \?\? chat\.notice/);
  assert.doesNotMatch(page, /The new name was not saved: /, 'the old line, with no next step, is gone');
});

test('each bot has its own line: an answer that comes while another bot is open is told as its own, and the other bot takes nothing from it', async () => {
  const { calls, save } = saves();
  const notes = {};
  const of = renamers(save, (id, note) => { if (note) notes[id] = note; else delete notes[id]; });
  const uma = of('uma').rename('uma', 'Uma Two');
  // Val is opened and renamed too, before Uma's answer is here; hers is kept.
  const val = of('val').rename('val', 'Val Two');
  calls[1].ok({});
  assert.equal(await val, true);
  calls[0].no(new Error(SLOW));
  assert.equal(await uma, false);
  assert.deepEqual(Object.keys(notes), ['uma'], 'a newer save of another bot does not silence it');
  assert.equal(renameWords(notes.uma), `“Uma Two” may not have been saved, so a reload may show the old name: ${SLOW}`);
  // Another name for Val does not take Uma's line away; Uma's Try again is still hers.
  const more = of('val').rename('val', 'Val Three');
  calls[2].ok({});
  await more;
  assert.ok(notes.uma);
  assert.equal(of('uma'), of('uma'), 'asked for again it is the same one');
  const again = of('uma').again();
  assert.deepEqual([calls[3].id, calls[3].name], ['uma', 'Uma Two']);
  calls[3].ok({});
  assert.equal(await again, true);
  assert.deepEqual(notes, {});
});

test('the focus goes to Prompt only from the button of the bot whose name was saved', () => {
  const moved = [];
  const doc = { activeElement: { matches: (s) => s === '.chat-error .rename-again', dataset: { bot: 'uma' } }, querySelector: (s) => (s === '.convo > .composer-wrap .prompt' ? { focus: () => moved.push('prompt') } : null) };
  focusAfterSaved(doc, 'val');
  assert.deepEqual(moved, []);
  focusAfterSaved(doc, 'uma');
  assert.deepEqual(moved, ['prompt']);
});

// Each wording a failed rename's line can have, with the error behind it.
const SURE = [NAME_REFUSED, NOT_KEPT, NOT_SAME];
const UNSURE = [SLOW, 'fetch failed', 'Bad Gateway', "Barkpark's answer for barkbot.bot.x was not its preference", ''];
const wordings = (tries) => [...SURE, ...UNSURE].map((why) => [why, renameWords({ id: 'uma', name: 'Uma Two', why: why || 'Barkpark gave no reason', tries, trying: false })]);

test('only a refusal made before the write says for sure the name was not saved; no answer or a network failure says it may not have been', () => {
  for (const tries of [1, 3]) {
    for (const [why, line] of wordings(tries)) {
      if (SURE.includes(why)) {
        assert.match(line, tries > 1 ? /^“Uma Two” was still not saved after 3 tries, so a reload will show the old name: / : /^“Uma Two” was not saved, so a reload will show the old name: /, line);
      } else {
        assert.match(line, tries > 1 ? /^“Uma Two” may still not be saved after 3 tries, so a reload may show the old name: / : /^“Uma Two” may not have been saved, so a reload may show the old name: /, line);
        assert.doesNotMatch(line, /was (still )?not saved|will show the old name/, `an unsure failure claims nothing: ${line}`);
      }
    }
  }
});

test('the sure refusals are the very words renameBot throws', () => {
  const api = readFileSync(new URL('../app/src/chat/api.ts', import.meta.url), 'utf8');
  assert.match(api, /import \{NAME_REFUSED, NOT_KEPT, NOT_SAME\} from '\.\/rename-again'/);
  const handler = api.slice(api.indexOf('export const renameBot'), api.indexOf('return {name: data.name}'));
  assert.match(handler, /throw new Error\(NAME_REFUSED\)/);
  assert.equal(handler.match(/throw new Error\(NOT_KEPT\)/g)?.length, 2);
  assert.equal(handler.match(/throw new Error\(NOT_SAME\)/g)?.length, 1);
  assert.doesNotMatch(handler, /1 to 200 characters'|is not saved yet, so its name|this page is up to date/, 'no copy of the words that could drift');
});

test("rename-reach's not-saved pattern catches every wording, old and new, and nothing else", () => {
  const lines = ['The new name was not saved: fetch failed', ...wordings(1).map(([, l]) => l), ...wordings(2).map(([, l]) => l)];
  for (const line of lines) assert.match(line, NOT_SAVED_LINE, line);
  for (const other of ['', 'This conversation stopped listening. Listen again', '“Uma Two” saved']) assert.doesNotMatch(other, NOT_SAVED_LINE, other);
});

// A stand-in Barkpark that writes a name when its save is answered: `stored` is what a reload reads.
function barkpark() {
  const { calls, save } = saves();
  const store = { stored: 'Older' };
  const answer = (name, ok, why = SLOW) => {
    const c = calls.find((x) => x.name === name && !x.done);
    if (!c) return false;
    c.done = true;
    if (ok) { store.stored = name; c.ok({ name }); } else c.no(new Error(why));
    return true;
  };
  return { calls, save, store, answer };
}

test('a name typed while Try again runs is sent only after it answers, so the last name typed is the one stored', async () => {
  const { calls, save, store, answer } = barkpark();
  store.stored = 'Old';
  const shown = [];
  const r = renamer(save, (n) => shown.push(n));
  const first = r.rename('uma', 'Older');
  answer('Older', false);
  await first;
  const again = r.again();
  assert.equal(calls.length, 2, 'Try again saves "Older" once more');
  // The person types a newer name while the Try again runs.
  const newer = r.rename('uma', 'Newer');
  await tick();
  // If "Newer" went at once it saves now, before the Try again answers.
  answer('Newer', true);
  await tick();
  // The Try again lands later and writes "Older".
  answer('Older', true);
  assert.equal(await again, true);
  await tick();
  answer('Newer', true);
  assert.equal(await newer, true);
  assert.deepEqual(calls.map((c) => c.name), ['Older', 'Older', 'Newer'], '"Newer" went only after the Try again answered');
  assert.equal(store.stored, 'Newer', 'a reload reads the last name typed');
  assert.equal(shown.at(-1), null, 'no line: the name shown is the name kept');
});

test('a Try again that fails while a newer name waits says nothing, and the newer name still goes', async () => {
  const { calls, save, store, answer } = barkpark();
  const shown = [];
  const r = renamer(save, (n) => shown.push(n));
  const first = r.rename('uma', 'Older');
  answer('Older', false);
  await first;
  const again = r.again();
  const newer = r.rename('uma', 'Newer');
  assert.equal(shown.at(-1), null, 'the older line goes at once');
  answer('Older', false, 'fetch failed');
  assert.equal(await again, false);
  await tick();
  assert.equal(shown.at(-1), null, 'the older failure, landing while "Newer" waits, shows no line');
  assert.equal(calls.at(-1).name, 'Newer');
  answer('Newer', true);
  assert.equal(await newer, true);
  assert.equal(store.stored, 'Newer');
  assert.equal(shown.at(-1), null);
});

test("another bot's rename does not wait on this bot's Try again", async () => {
  const { calls, save, answer } = barkpark();
  const r = renamer(save, () => {});
  const first = r.rename('uma', 'Older');
  answer('Older', false);
  await first;
  r.again();
  r.rename('val', 'Vex');
  await tick();
  assert.deepEqual(calls.map((c) => [c.id, c.name]), [['uma', 'Older'], ['uma', 'Older'], ['val', 'Vex']]);
});

// Two names typed close together, as the page saves them. Each is sent at once; `answer` writes the name in `store` as it answers.
function quick() {
  const b = barkpark(), notes = {};
  const of = renamers(b.save, (id, note) => { if (note) notes[id] = note; else delete notes[id]; }, true);
  return { ...b, notes, uma: of('uma'), names: () => b.calls.map((c) => c.name) };
}

test('two quick names, and the older one lands last: the newer is sent and answered without waiting, and once more after the older, so it is the one kept', async () => {
  const { store, answer, notes, uma, names } = quick();
  const older = uma.rename('uma', 'Umaa'), newer = uma.rename('uma', 'Uma');
  assert.deepEqual(names(), ['Umaa', 'Uma'], 'both at once');
  answer('Uma', true);
  assert.equal(await newer, true, 'answered while the older one still hangs');
  assert.deepEqual(names(), ['Umaa', 'Uma'], 'nothing more while one is on its way');
  answer('Umaa', true);
  await older;
  assert.equal(store.stored, 'Umaa', 'the older one landed last');
  assert.deepEqual(names(), ['Umaa', 'Uma', 'Uma']);
  answer('Uma', true);
  await tick();
  assert.deepEqual([store.stored, notes, names().length], ['Uma', {}, 3], 'the last name typed is kept, with no line, and nothing more is sent');
});

test('the older one is answered first, or fails with no word of whether it landed: the newest is sent once more all the same; surely refused, or a name typed after the answer, it is not', async () => {
  for (const [ok, why, sent] of [[true, '', 3], [false, 'fetch failed', 3], [false, NAME_REFUSED, 2]]) {
    const { answer, notes, uma, names } = quick();
    const older = uma.rename('uma', 'Umaa'), newer = uma.rename('uma', 'Uma');
    answer('Umaa', ok, why);
    await older;
    assert.equal(names().length, 2);
    answer('Uma', true);
    await newer;
    assert.deepEqual([names().length, notes], [sent, {}], why || 'saved');
  }
  const { answer, uma, names } = quick();
  for (const n of ['One', 'Two']) { const done = uma.rename('uma', n); answer(n, true); await done; }
  assert.deepEqual(names(), ['One', 'Two']);
});

test('sent once more and not saved, the name has its line with Try again; the newest not saved at all has its own line and is not sent by itself; a third name goes last', async () => {
  let p = quick(), older = p.uma.rename('uma', 'Umaa'), newer = p.uma.rename('uma', 'Uma');
  p.answer('Uma', true); p.answer('Umaa', true);
  await older; await newer;
  p.answer('Uma', false);
  await tick();
  assert.equal(renameWords(p.notes.uma), `“Uma” may not have been saved, so a reload may show the old name: ${SLOW}`);
  const again = p.uma.again();
  p.answer('Uma', true);
  assert.equal(await again, true);
  assert.deepEqual([p.store.stored, p.notes], ['Uma', {}]);

  p = quick(); older = p.uma.rename('uma', 'Umaa'); newer = p.uma.rename('uma', 'Uma');
  p.answer('Uma', false); p.answer('Umaa', true);
  await older; await newer;
  assert.deepEqual([p.names(), p.notes.uma.name], [['Umaa', 'Uma'], 'Uma']);

  // A third one is typed while the second is sent once more.
  p = quick(); older = p.uma.rename('uma', 'Umaa'); newer = p.uma.rename('uma', 'Uma');
  p.answer('Uma', true); p.answer('Umaa', true);
  await older; await newer;
  const third = p.uma.rename('uma', 'Una');
  p.answer('Una', true); p.answer('Uma', true);
  await third; await tick();
  p.answer('Una', true);
  await tick();
  assert.deepEqual([p.names(), p.store.stored, p.notes], [['Umaa', 'Uma', 'Uma', 'Una', 'Una'], 'Una', {}]);
});

test('only names are sent once more: the settings go in order, and are written no oftener than before', async () => {
  const { calls, save } = saves();
  const r = renamer(save, () => {});
  const a = r.rename('notify', 'on'), b = r.rename('notify', 'off');
  calls[1].ok(); calls[0].ok();
  await a; await b; await tick();
  assert.equal(calls.length, 2);
  const page = readFileSync(new URL('../app/src/routes/index.tsx', import.meta.url), 'utf8');
  assert.match(page, /renames\.current \?\?= renamers\([\s\S]*?\n {4}true, \/\/ [^\n]*\n {2}\)/);
  assert.equal(page.match(/^ {4}true,/gm)?.length, 1);
});

test('a name goes with the mark of the page it was typed on in every try: at first, by Try again, and sent once more; with no mark known it goes with an empty one', async () => {
  const p = quick(), told = [], sends = () => p.calls.map((c) => c.name);
  const uma = renamers((id, name) => { told.push([name, typedOn(id, name)]); return p.save(id, name); }, (id, note) => { if (note) p.notes[id] = note; else delete p.notes[id]; }, true)('uma');
  noteTyped('uma', 'Umaa', 'mark-a');
  const first = uma.rename('uma', 'Umaa');
  p.answer('Umaa', false);
  await first;
  const again = uma.again();
  p.answer('Umaa', true);
  await again;
  noteTyped('uma', 'Una', null);
  const older = uma.rename('uma', 'Una');
  noteTyped('uma', 'Uma', 'mark-a');
  const newer = uma.rename('uma', 'Uma');
  p.answer('Uma', true); p.answer('Una', true);
  await older; await newer; await tick();
  assert.deepEqual(told, [['Umaa', 'mark-a'], ['Umaa', 'mark-a'], ['Una', ''], ['Uma', 'mark-a'], ['Uma', 'mark-a']]);
  assert.equal(sends().length, 5);
  assert.equal(typedOn('val', 'Uma'), undefined, 'nothing was noted for another bot with that name');
  noteTyped('uma', 'Uma', null);
  assert.equal(typedOn('uma', 'Uma'), '', 'an older mark does not stay');
  assert.deepEqual([accountOf({ account: 'mark-a' }), accountOf({}), accountOf({ account: '' }), accountOf({ account: 7 })], ['mark-a', undefined, undefined, undefined]);
});

test('a saved Try again moves the focus to Prompt only while the Try again button still has it', () => {
  const doc = (focused) => {
    const prompt = { focused: false, focus() { this.focused = true; } };
    return {
      prompt,
      activeElement: { matches: (sel) => sel === '.chat-error .rename-again' && focused === 'try-again' },
      querySelector: (sel) => (sel === '.convo > .composer-wrap .prompt' ? prompt : null),
    };
  };
  const onButton = doc('try-again');
  focusAfterSaved(onButton);
  assert.equal(onButton.prompt.focused, true, 'the button goes with its line: focus to Prompt');
  const moved = doc('bot-name');
  focusAfterSaved(moved);
  assert.equal(moved.prompt.focused, false, 'focus the person moved elsewhere stays there');
  const none = { activeElement: null, querySelector: () => { throw new Error('not looked up'); } };
  focusAfterSaved(none);
});
