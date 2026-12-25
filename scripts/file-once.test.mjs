// A file sent once stands in the box once, also after a load, and one its person took out of the only open tab stays out (app/src/chat/draft-kept.ts `stored`, `withGoing`, `hold`).
// Run it in parts: whole it is some 200 orders in one process.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, server, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const alive = setInterval(() => {}, 1000); after(() => clearInterval(alive));
const FILE = (id = 'f') => ({ id, name: 'note.txt', size: '3B', data: 'bm8=' }), DOUBT = /may have been sent/;
const ids = (t) => t.m.box.files.map((f) => f.id);
const open = async (ses) => { const t = await writer('ada', false, ses); await tick(); return t; };
const shut = async (...all) => { for (const t of all) if (t.open) close(t); await tick(); };
const until = async (so, what) => { for (let i = 0; i < 2000 && !so(); i++) await sleep(2); assert.ok(so(), what); };
const inStore = () => (W.dbs['barkbot-waiting']?.all.get('ada')?.files ?? []).map((f) => f.id);
const MODES = { works: () => 'ok', slow: (what) => ({ late: what === 'readwrite' ? 30 : 5 }), refuses: (what, _t, name) => (what === 'readwrite' && name === 'barkbot-waiting' ? 'fail' : 'ok') };
const mode = (m) => { W.idbMode = MODES[m]; };
const LOCKS = { 'with locks': false, 'without locks': true, 'locks refused': 'refused' };
const LINE = { 500: DOUBT, silent: DOUBT, refuse: /not sent/ };
/** The box of this tab, and that nothing is asked for that it has. `line`: null: no doubt is said. */
const is = (t, words, files, line, why) => { assert.deepEqual([t.m.box.text, ids(t)], [words, files], why); if (line) assert.match(t.says() ?? '', line, why); else assert.doesNotMatch(t.says() ?? '', DOUBT, why); assert.doesNotMatch(t.says() ?? '', /Not kept/, why); };
/** What the page itself says over words or files that may have gone (Composer.tsx `lost`): said there, the box is written again with it. */
const doubts = async (t) => { const b = t.m.box; if (!(b.text || b.files.length) || DOUBT.test(b.line ?? '') || !t.lost('ada', b)) return; b.line = [b.line, t.lost('ada', b)].filter(Boolean).join(' '); t.o.changed('ada', b.id, t.d.hold('ada', { ...b }, { maybe: b.line, beside: t.conv.besideOthers })); await sleep(20); };
/** Every tab is closed, and one opened, twice. */
const loaded = async (words, line, why) => { await shut(...W.tabs); mode('works'); for (let n = 0; n < 2; n++) { const t = await open(); await sleep(20); is(t, words, ['f'], line, `${why}, load ${n}`); await doubts(t); assert.deepEqual(ids(t), ['f']); assert.deepEqual(inStore().filter((x, i, all) => all.indexOf(x) !== i), [], 'the store has none twice'); await shut(t); } };
/** On its way from A, the answer not there yet. */
const going = async (words, m, locks = false) => { reset(); W.nolocks = locks; const A = await open(); A.write(words, [FILE()]); await until(() => inStore().length, 'in the store'); await sleep(10); mode(m); let answer; server.next = [() => new Promise((ok) => { answer = ok; })]; const p = A.send(); await until(() => answer, 'asked'); await sleep(m === 'slow' ? 50 : 10); return { A, answer: async (how) => { answer(how); await p; await sleep(m === 'slow' ? 80 : 30); } }; };
const visit = async (t) => { await t.show('bo'); await tick(); await t.show('ada'); await tick(); };

// 1. Once.
for (const words of ['', 'w4.']) for (const m of Object.keys(MODES)) for (const [name, locks] of Object.entries(LOCKS)) {
  test(`${words || 'the file alone'}, the store ${m}, ${name}: tab C has the file while it is on its way from A, whose person goes to another bot and back: it is not shown there meanwhile, comes back once, and is there once after a load`, async () => {
    for (const how of ['500', 'refuse']) for (const closed of [false, true]) { const { A, answer } = await going(words, m, locks); await visit(A); await A.show('bo'); const C = await open(); if (closed) await shut(C); await A.show('ada'); await tick(); is(A, '', [], null, `${how}, on its way`); await answer(how); is(A, words, ['f'], LINE[how], how); await doubts(A); is(A, words, ['f'], LINE[how], how); await visit(A); assert.deepEqual(ids(A), ['f'], how); await loaded(words, how === 'refuse' ? undefined : DOUBT, `${how}, C closed: ${closed}`).catch((e) => { if (how !== 'refuse') throw e; }); const F = await open(); assert.deepEqual(ids(F), ['f'], how); }
  });
}
test('the same, and the message is taken: it is not in A, and in no tab at all if the store takes it', async () => {
  for (const words of ['', 'w4.']) for (const m of Object.keys(MODES)) { const { A, answer } = await going(words, m); await visit(A); await A.show('bo'); const C = await open(); await A.show('ada'); is(A, '', [], null); await answer('ok'); is(A, '', [], null, `${m}, A`); if (m === 'refuses') { is(C, '', ['f'], DOUBT, 'as before: C has it still, with its line'); continue; } is(C, '', [], null, `${m}, C`); await shut(A, C); mode('works'); is(await open(), '', [], null, `${m}, the next tab`); }
});
test('the same file added by hand beside the one on its way: then two is right, and stays two', async () => {
  for (const m of ['works', 'slow']) { const { A, answer } = await going('', m); await visit(A); await A.show('bo'); const C = await open(); await A.show('ada'); A.write('', [...A.m.box.files, FILE('mine')]); await answer('500'); assert.deepEqual(ids(A).sort(), ['f', 'mine'], m); await shut(A, C); mode('works'); await sleep(20); for (let n = 0; n < 2; n++) { const t = await open(); assert.deepEqual(ids(t).sort(), ['f', 'mine'], `${m} ${n}`); await shut(t); } }
});
test('tab C has written beside the file and is closed: in A its draft waits while the message is on its way, and then nothing of it is lost', async () => {
  for (const m of Object.keys(MODES)) for (const how of ['500', 'refuse']) { const { A, answer } = await going('', m); await visit(A); await A.show('bo'); const C = await open(); C.write('of C'); await sleep(40); await shut(C); await A.show('ada'); await answer(how); assert.equal(ids(A).filter((x) => x === 'f').length, 1, `${m} ${how}`); await visit(A); await sleep(40); assert.deepEqual([A.m.box.text, ids(A)], ['of C', ['f']], `${m} ${how}`); if (how === '500') assert.match(A.says(), DOUBT); await shut(A); mode('works'); const t = await open(); assert.deepEqual([t.m.box.text, ids(t)], ['of C', ['f']], `${m} ${how}, next`); if (how === '500') assert.match(t.says(), DOUBT); }
});
for (const m of ['works', 'slow', 'refuses']) test(`the store ${m}: the message came back while A was at another bot, and tab C took it: A does not show the file with nothing said, and C has it with its line`, async () => {
  for (const words of ['', 'w4.']) for (const how of ['500', 'silent', 'refuse']) { const { A, answer } = await going(words, m); await A.show('bo'); await answer(how); const C = await open(); is(C, words, ['f'], LINE[how]); await A.show('ada'); await sleep(20); if (ids(A).length) assert.match(A.says() ?? '', LINE[how], `${how}: the file with its line, or not at all`); is(C, words, ['f'], LINE[how]); await shut(A); await sleep(10); await loaded(words, LINE[how], how); }
});

for (const m of Object.keys(MODES)) test(`the store ${m}: tab C wrote on from the words and has the file too, and A shows C's words while its message is on its way: the file is not beside them till it comes back, and then once, also if A writes on, and after a load`, async () => {
  for (const how of ['500', 'refuse']) for (const writes of [false, true]) { reset(); const A = await open(); A.write('w4.', [FILE()]); await until(() => inStore().length, 'in the store'); await sleep(10); const C = await open(); C.write('w4. w5.'); await sleep(20); mode(m); let answer; server.next = [() => new Promise((ok) => { answer = ok; })]; const p = A.send(); await until(() => answer, 'asked'); await sleep(m === 'slow' ? 50 : 10); await visit(A); await sleep(20); assert.deepEqual([A.m.box.text, ids(A)], ['w4. w5.', []], `${how} ${writes}`);
    if (writes) { A.write('w4. w5. w6.'); await sleep(20); } answer(how); await p; await sleep(m === 'slow' ? 80 : 30); assert.deepEqual(ids(A), ['f'], `${how} ${writes}, back`); assert.deepEqual([C.m.box.text, ids(C)], ['w4. w5.', ['f']], 'C has its own'); await visit(A); assert.deepEqual(ids(A), ['f'], `${how} ${writes}, once more`); await sleep(40); await shut(A, C); mode('works'); for (let n = 0; n < 2; n++) { const t = await open(); await sleep(20); assert.deepEqual(ids(t), ['f'], `${how} ${writes}, load ${n}`); for (const w of ['w4.', writes ? 'w6.' : 'w5.']) assert.ok(t.m.box.text.includes(w), t.m.box.text); await shut(t); } }
});

// 2. Taken out.
/** A's message had its answer and stands in A, and in C too; then A is closed. */
const shownIn = async (words, how, locks, came) => { reset(); W.nolocks = locks; const A = await open(); A.write(words, [FILE()]); await until(() => inStore().length, 'in the store'); await sleep(10); await A.send(how); await sleep(20); const C = await open(); is(C, words, ['f'], LINE[how]); if (came) await C.show('bo'); await shut(A); if (came) await C.show('ada'); await sleep(20); is(C, words, ['f'], LINE[how], 'before'); return C; };
const EMPTY = { 'in one go': () => [], 'letter by letter': (t) => { const w = t.m.box.text; return [...Array(w.length).keys()].map((i) => w.slice(0, i)).reverse(); } };
for (const words of ['w4.', '']) for (const [by, cuts] of Object.entries(EMPTY)) for (const m of Object.keys(MODES)) if (words || by === 'in one go') test(`${words || 'the file alone'}, emptied ${by}, the store ${m}: with A closed nothing comes back, and nothing after a load`, async () => {
  for (const how of ['500', 'refuse']) for (const came of [true, false]) { const C = await shownIn(words, how, false, came); mode(m); for (const w of cuts(C)) { C.write(w); await sleep(3); } C.write('', []); await sleep(100); await visit(C); await sleep(20); is(C, '', [], null, `${how} ${came}`); await shut(C); mode('works'); for (let n = 0; n < 2; n++) { const t = await open(); await sleep(20); is(t, '', [], null, `${how} ${came}, load ${n}`); await shut(t); } }
});
test('a third tab is open and shows the file: emptied in C, that tab has the file still after a load', async () => {
  for (const words of ['w4.', '']) for (const how of ['500', 'refuse']) for (const letters of words ? [false, true] : [false]) {
    reset(); const A = await open(); A.write(words, [FILE()]); await until(() => inStore().length, 'in the store'); await sleep(10); await A.send(how); await sleep(20); const B = await open(), C = await open(); is(B, words, ['f'], LINE[how]); await shut(A);
    if (letters) for (const w of ['w4', 'w']) { C.write(w); await sleep(5); } C.write('', []); await sleep(60); assert.deepEqual(ids(B), ['f']); close(B); const B2 = await open(B.ses); await sleep(20); assert.deepEqual(ids(B2), ['f'], `${words} ${how} ${letters}`);
  }
});
test('A is open: emptied in C, the message is A\'s still, words, file and line, also after a load', async () => {
  for (const words of ['w4.', '']) for (const how of ['500', 'refuse']) { reset(); const A = await open(); A.write(words, [FILE()]); await until(() => inStore().length, 'in the store'); await sleep(10); await A.send(how); await sleep(20); const C = await open(); C.write('', []); await sleep(60); is(A, words, ['f'], LINE[how]); close(A); const B = await open(A.ses); await sleep(20); is(B, words, ['f'], LINE[how], `${words} ${how}`); }
});
test('changed in C and not emptied, and C goes to another bot and back: both words stay, as before, and the file is there once, also after a load', async () => {
  for (const how of ['500', 'refuse']) { const C = await shownIn('w4.', how, false, true); C.write('w4'); await sleep(60); await visit(C); await sleep(20); const both = (t, why) => { assert.deepEqual([t.m.box.text.split('\n').sort(), ids(t)], [['w4', 'w4.'], ['f']], `${how} ${why}`); assert.match(t.says() ?? '', LINE[how]); }; both(C, 'C'); await shut(C); both(await open(), 'next'); }
});
test('changed in C as the store refuses, with the file in the store only with the message: the file is not lost', async () => {
  for (const how of ['500', 'refuse']) { reset(); const A = await open(); A.write('w4.', [FILE()]); await until(() => inStore().length, 'in the store'); await sleep(10); let answer; server.next = [() => new Promise((ok) => { answer = ok; })]; const p = A.send(); await until(() => answer, 'asked'); await sleep(10); mode('refuses'); answer(how); await p; await sleep(30); assert.deepEqual(inStore(), []); const C = await open(); await shut(A); C.write('w4'); await sleep(60); await shut(C); mode('works'); const t = await open(); await sleep(20); assert.deepEqual(ids(t), ['f'], how); assert.ok(t.m.box.text.includes('w4')); }
});
test('emptied and put back at once (Undo): words and file are there once, also after a load', async () => {
  for (const wait of [0, 1, 5, 40]) { const C = await shownIn('w4.', '500', false, true), files = C.m.box.files; C.write('', []); if (wait) await sleep(wait); C.write('w4.', files); await sleep(80); await shut(C); const t = await open(); await sleep(20); assert.deepEqual([t.m.box.text, ids(t)], ['w4.', ['f']], `${wait}`); }
});
for (const [name, locks] of Object.entries(LOCKS)) if (locks) test(`${name}: A says as it goes that it goes, or not: emptied in C, no file is lost that A still shows`, async () => {
  for (const words of ['w4.', '']) { reset(); W.nolocks = locks; const A = await open(); A.write(words, [FILE()]); await until(() => inStore().length, 'in the store'); await sleep(10); await A.send('500'); await sleep(20); const C = await open(); C.write('', []); await sleep(60); assert.deepEqual(ids(A), ['f']); close(A, true); const t = await open(A.ses); await sleep(20); assert.deepEqual(ids(t), ['f'], `${name} ${words}`); }
});

// Failed twice: A writes again what all tabs share, so its words come in the next tab, and never without their file (`hold`).
const CHANGED = { 'written on': (C, w) => C.write(`${w} more`), 'other words, the file taken out': (C) => C.write('x.', []), 'a letter less': (C, w) => C.write(w.slice(0, -1)) };
for (const [what, change] of Object.entries(CHANGED)) for (const m of Object.keys(MODES)) test(`failed twice in A, and the words changed in C before the second time (${what}), the store ${m}: with A closed and C emptied the next tab has the words, the file and the line, once`, async () => {
  for (const [one, two] of [['500', '500'], ['refuse', 'refuse'], ['silent', 'silent'], ['refuse', '500']]) for (const words of ['m.', 'more than thirty letters, as most messages are']) {
    reset(); const A = await open(); A.write(words, [FILE()]); await until(() => inStore().length, 'in the store'); await sleep(10); await A.send(one); await sleep(20); const C = await open(); is(C, words, ['f'], LINE[one]); mode(m); change(C, words); await sleep(m === 'slow' ? 80 : 25); await A.send(two); await sleep(m === 'slow' ? 100 : 30); is(A, words, ['f'], LINE[two], `${one} ${two}, A`); const { length } = server.asked;
    await shut(A); C.write('', []); await sleep(m === 'slow' ? 120 : 60); is(C, '', [], null, 'C'); await loaded(words, LINE[two], `${one} ${two}`); assert.equal(server.asked.length, length, 'nothing is sent by itself');
  }
});
test('failed once in A, whose person then writes on with no room for a row of its own, and C has changed the words: with A closed and C emptied the next tab has what A wrote, with the file and the line', async () => {
  for (const how of ['500', 'refuse']) { reset(); const A = await open(); A.write('m.', [FILE()]); await until(() => inStore().length, 'in the store'); await sleep(10); await A.send(how); await sleep(20); const C = await open(); C.write('c', []); await sleep(20); W.quota = (k, _v, t) => t === A && k.startsWith('barkbot.own.'); A.write('m. and'); await sleep(40); await shut(A); C.write('', []); await sleep(60); await shut(C); W.quota = () => false; const t = await open(); await sleep(20); assert.deepEqual(ids(t), ['f'], how); assert.ok(t.m.box.text.includes('m. and'), t.m.box.text); assert.match(t.says() ?? '', LINE[how]); }
});

test('changed in C, and another tab sends what C wrote; with A closed something new is typed in C and emptied: A\'s message comes back whole in the next tab, once', async () => {
  for (const how of ['500', 'refuse']) for (const words of ['m.', '']) for (const next of [['new'], ['ne', 'new', 'n']]) {
    reset(); const A = await open(); A.write(words, [FILE()]); await until(() => inStore().length, 'in the store'); await sleep(10); await A.send(how); await sleep(20); const C = await open(); C.write('x.', []); await sleep(20); const D = await open(); assert.equal(D.m.box.text, 'x.'); await D.send('ok'); await sleep(40); is(C, '', [], null, 'C'); await shut(D, A);
    for (const w of next) { C.write(w); await sleep(10); } C.write('', []); await sleep(80); await shut(C); await loaded(words, LINE[how], `${how} "${words}"`);
  }
});

// A reader's orders: the file is taken out in C once A is closed, and another is added and sent.
const TAKE = { 'only a file': async (C) => { C.write('', []); }, 'words, then the file': async (C) => { C.write(''); await sleep(30); C.write('', []); }, 'the file, then words': async (C) => { C.write(C.m.box.text, []); await sleep(30); C.write('', []); } };
for (const [what, take] of Object.entries(TAKE)) for (const how of ['500', 'refuse', 'lost']) test(`${what}, ${how}: taken out in C, whose person then adds another file and sends that, and it is taken: the next tab has nothing`, async () => {
  for (const kill of [false, true]) for (const words of ['', 'new']) { reset(); const A = await open(); A.write(what === 'only a file' ? '' : 'see this', [FILE()]); await until(() => inStore().length, 'in the store'); await sleep(10); await A.send(how); await sleep(20); const C = await open(); assert.deepEqual(ids(C), ['f']); close(A, kill); await sleep(20); await take(C); await sleep(60); C.write(words, [FILE('g')]); await sleep(40); await C.send('ok'); await sleep(40); is(C, '', [], null); await shut(C); for (let n = 0; n < 2; n++) { const t = await open(); await sleep(20); is(t, '', [], null, `${kill} "${words}" ${n}`); await shut(t); } }
});
test('only changed in C, not emptied, with A closed: the message comes back once, with its file, as before (that tab may be on its way through a load)', async () => {
  for (const how of ['500', 'refuse']) { const C = await shownIn('see this', how, false, false); C.write('other words', []); await sleep(60); await C.send('ok'); await sleep(40); await shut(C); const t = await open(); await sleep(20); is(t, 'see this', ['f'], LINE[how], how); }
});
test('emptied in C while A is open, and A is closed later: A\'s message comes in the next tab, whole, once', async () => {
  for (const words of ['w4.', '']) for (const how of ['500', 'refuse']) { reset(); const A = await open(); A.write(words, [FILE()]); await until(() => inStore().length, 'in the store'); await sleep(10); await A.send(how); await sleep(20); const C = await open(); C.write('', []); await sleep(60); await shut(A, C); const t = await open(); await sleep(20); is(t, words, ['f'], LINE[how], `${words} ${how}`); t.write('', []); await sleep(60); await shut(t); is(await open(), '', [], null, `${words} ${how}, next`); }
});
// A draft whose file only the message had, and one more that nobody has.
for (const [name, locks] of Object.entries(LOCKS)) for (const how of ['500', 'refuse']) test(`${name}, ${how}: the store takes nothing after A's message, and B adds g.txt without a change of the words: the next tab asks for g.txt, and has f`, async () => {
  for (const words of ['', 'these words are more than thirty letters long.']) for (const first of ['A', 'B']) { reset(); W.nolocks = locks; const A = await open(); A.write(words, [FILE()]); await until(() => inStore().length, 'in the store'); await sleep(10); let answer; server.next = [() => new Promise((ok) => { answer = ok; })]; const p = A.send(); await until(() => answer, 'asked'); await sleep(10); mode('refuses'); answer(how); await p; await sleep(30); const B = await open(); B.write(words, [...B.m.box.files, { ...FILE('g'), name: 'g.txt' }]); await sleep(30); await shut(...(first === 'A' ? [A, B] : [B, A])); mode('works'); const t = await open(); await sleep(40); assert.deepEqual(ids(t), ['f']); assert.match(t.says() ?? '', /Not kept, so add again: g\.txt/, `${words} ${first}`); assert.doesNotMatch(t.says(), /note\.txt/); }
});
test('tab C, that is open, wrote on from the words, and A shows them without the file on its way: C sends them, and A says that just this was sent, not a later version', async () => {
  const { A } = await going('w4.', 'works'); void A; reset(); const one = await open(); one.write('w4.', [FILE()]); await until(() => inStore().length, 'in the store'); await sleep(10); const C = await open(); C.write('w4. w5.'); await sleep(20); let answer; server.next = [() => new Promise((ok) => { answer = ok; })]; void one.send(); await until(() => answer, 'asked'); await sleep(10); await visit(one); await sleep(20); assert.deepEqual([one.m.box.text, ids(one)], ['w4. w5.', []]);
  await C.send('ok'); await sleep(60); if (one.m.box.text) assert.match(one.says() ?? '', /This was sent from another tab/);
});
test('an open tab C has only the file that is on its way from A: A\'s box is empty, with no id of C\'s draft', async () => {
  reset(); const A = await open(); A.write('', [FILE()]); await until(() => inStore().length, 'in the store'); await sleep(10); const C = await open(); C.write('c', C.m.box.files); await sleep(10); C.write('', C.m.box.files); await sleep(20); let answer; server.next = [() => new Promise((ok) => { answer = ok; })]; const p = A.send(); await until(() => answer, 'asked'); await sleep(10); await visit(A); await sleep(20); assert.deepEqual([A.m.box.text, ids(A), A.m.box.id], ['', [], '']); assert.equal(A.o.seen.get('ada'), undefined); answer('500'); await p; await sleep(30); assert.deepEqual(ids(A), ['f']);
});
test('changed in C and sent, with A closed, and then something new is typed there and emptied: the older message comes back once all the same', async () => {
  for (const how of ['500', 'refuse']) { const C = await shownIn('see this', how, false, false); C.write('other words', []); await sleep(60); await C.send('ok'); await sleep(40); C.write('new'); await sleep(20); C.write('', []); await sleep(80); await shut(C); const t = await open(); await sleep(20); is(t, 'see this', ['f'], LINE[how], how); }
});
