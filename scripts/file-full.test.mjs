// In a browser that is nearly full, what a person emptied, took out or sent does not come back by itself with nothing said, and never twice in one box
// (app/src/chat/draft-kept.ts `cameBack`, `hold`, own-draft.ts `holdsAll`). Which tabs had a file in their box can't be known then, so it stays, and its line says so. `room`: the letters the browser takes yet; 'no row': it takes no tab's own row.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const alive = setInterval(() => {}, 1000); after(() => clearInterval(alive));
const FILE = (id = 'f') => ({ id, name: `${id}.txt`, size: '3B', data: 'bm8=' }), DOUBT = /may have been sent/, LINE = { 500: DOUBT, refuse: /not sent/ };
const ids = (t) => t.m.box.files.map((f) => f.id), box = (t) => [t.m.box.text, ids(t)];
const open = async () => { const t = await writer('ada'); await tick(); await sleep(10); return t; };
const inStore = () => (W.dbs['barkbot-waiting']?.all.get('ada')?.files ?? []).map((f) => f.id);
const size = () => Object.entries(W.disk).reduce((n, [k, v]) => n + k.length + v.length, 0);
const full = (room) => { const most = size() + room; W.quota = room === 'no row' ? (k) => k.startsWith('barkbot.own.') : (k, v) => size() - (W.disk[k] === undefined ? 0 : k.length + W.disk[k].length) + k.length + String(v).length > most; };
const ROOMS = ['no row', 0, 40, 200, 300];
/** A's message with a file did not go, and stands in C as well. */
const failed = async (words, how, room, files = [FILE()]) => { reset(); const A = await open(); A.write(words, files); for (let i = 0; i < 500 && !inStore().length; i++) await sleep(2); await sleep(10); await A.send(how); await sleep(20); const C = await open(); assert.deepEqual(box(C), [words, files.map((f) => f.id)], 'it stands in C'); full(room); return { A, C }; };
/** All tabs are closed, and there is room again. What the next tab has, and the one after it. */
const next = async (f) => { for (const t of W.tabs) if (t.open) close(t); await sleep(20); W.quota = () => false; for (let n = 0; n < 2; n++) { const t = await open(); await sleep(20); f(t, `load ${n}`); close(t); await sleep(10); } };
const none = (t, why) => { assert.deepEqual(box(t), ['', []], why); assert.equal(t.says(), undefined, why); };
const TOOK = /A file you took out or sent may have come back\./;
/** The file is gone, or it is there with its line, and nothing else is. */
const said = (t, why) => { assert.equal(t.m.box.text, '', why); if (ids(t).length) assert.match(t.says() ?? '', TOOK, why); else none(t, why); };
const EMPTY = { 'in one go': async (t) => t.write('', []), 'letter by letter': async (t) => { let s = t.m.box.text.slice(0, 6); while (s.length > 1) { t.write(s); await sleep(3); s = s.slice(0, -1).trim(); } t.write('', []); } };

for (const words of ['w1.', '']) for (const how of ['500', 'refuse']) for (const [name, empty] of Object.entries(EMPTY)) test(`"${words}" and a file, ${how}: C has no room for its own row as its person writes on, A is closed, and C is emptied ${name}: it does not come back with nothing said`, async () => {
  for (const room of ROOMS) for (const killed of [false, true]) { const why = `room ${room}, killed ${killed}`, { A, C } = await failed(words, how, room); C.write(`${words} more`.trim()); await sleep(20); close(A, killed); await sleep(5); await empty(C); await sleep(40); none(C, why); await next((t, n) => said(t, `${why}, ${n}`)); }
});
test('the same with one more file in C: neither comes back with nothing said', async () => {
  for (const room of ROOMS) { const { A, C } = await failed('w1.', '500', room); C.write('w1.', [...C.m.box.files, FILE('g')]); await sleep(20); close(A); await sleep(5); C.write('', []); await sleep(40); await next((t, n) => said(t, `room ${room}, ${n}`)); }
});
test('C is closed a moment after it was emptied, and the store of files is slow: the file does not come back with nothing said', async () => {
  for (const room of ROOMS) { const { A, C } = await failed('w1.', '500', room); C.write('w1. more'); await sleep(20); close(A); await sleep(5); W.idbMode = (what) => ({ late: what === 'readwrite' ? 60 : 5 }); C.write('', []); await tick(4); close(C); await sleep(80); W.idbMode = () => 'ok'; await next((t, n) => said(t, `room ${room}, ${n}`)); }
});
test('with room enough: C is emptied in the only open tab, and the bot has nothing: its tile does not say Draft, and the store has no file', async () => {
  for (const words of ['w1.', '']) { const { A, C } = await failed(words, '500', 1e6); C.write(`${words} more`); await sleep(20); close(A); await sleep(5); C.write('', []); await sleep(40); assert.deepEqual(inStore(), []); assert.equal(W.disk['barkbot.waiting.ada'], undefined); await next((t, n) => none(t, n)); }
});
test('the line goes with the file and never stands over words alone, and it is not said of a file that was put back', async () => {
  const { A, C } = await failed('w1.', '500', 'no row'); C.write('w1. more'); await sleep(20); close(A); await sleep(5); C.write('', []); await sleep(40); close(C); W.quota = () => false; const D = await open(); assert.match(D.says() ?? '', TOOK); D.write('', []); await sleep(40); assert.equal(D.says(), undefined); await next((t, n) => none(t, n));
});
test('a closed tab had the file in its box, and the browser refused every word of it: the file stays, with the line', async () => {
  for (const words of ['w1.', '']) { const { A, C } = await failed(words, '500', 'no row'), B = await open(); C.write(`${words} more`); await sleep(20); const was = W.quota; W.quota = (k, v, t) => t === B || was(k, v, t); B.write('of B'); await sleep(20); close(A); close(B); await sleep(5); C.write('', []); await sleep(40); await next((t, n) => { assert.deepEqual(ids(t), ['f'], n); assert.match(t.says() ?? '', TOOK, n); }); }
});
test('emptied and put back (Undo), at once or later: words and file are there, once, also after a load', async () => {
  for (const room of ROOMS) for (const wait of [0, 1, 40]) { const { A, C } = await failed('w1.', '500', room); C.write('w1. more'); await sleep(20); close(A); await sleep(5); const was = C.m.box.files; C.write('', []); if (wait) await sleep(wait); C.write('w1. more', was); await sleep(60); const why = `room ${room}, after ${wait}`; assert.deepEqual(box(C), ['w1. more', ['f']], why); await next((t, n) => { assert.ok(t.m.box.text.includes('w1. more'), `${why}, ${n}: ${t.m.box.text}`); assert.deepEqual(ids(t), ['f'], `${why}, ${n}`); }); }
});
test('another tab is still open and shows the file: it has it after C was emptied, and after a load', async () => {
  for (const room of ROOMS) { const { A, C } = await failed('w1.', '500', room), B = await open(); C.write('w1. more'); await sleep(20); close(A); await sleep(5); C.write('', []); await sleep(40); assert.deepEqual(ids(B), ['f'], `room ${room}`); await next((t, n) => assert.deepEqual(ids(t), ['f'], `room ${room}, ${n}`)); }
});
test('a tab that is closed wrote words beside the file last, with no room for its row: they stay with their file as C is emptied', async () => {
  const { A, C } = await failed('w1.', '500', 'no row'), B = await open(); C.write('w1. more'); await sleep(20); B.write('of B'); await sleep(20); close(A); close(B); await sleep(5); C.write('', []); await sleep(40);
  await next((t, n) => { assert.ok(t.m.box.text.includes('of B'), `${n}: ${t.m.box.text}`); assert.deepEqual(ids(t), ['f'], n); });
});

for (const words of ['w1.', '', 'a message of more than thirty letters, as most are']) for (const [one, two] of [['refuse', '500'], ['refuse', 'refuse'], ['500', '500']]) test(`"${words.slice(0, 9)}" ${one} and ${two}: A writes on with no room for its row, C goes to another bot and back, A sends again: the words are in the next tab once, with their file and line`, async () => {
  for (const room of ROOMS) { reset(); const A = await open(); A.write(words, [FILE()]); await sleep(40); const C = await open(); await A.send(one); await sleep(15); full(room); const all = `${words} w4.`.trim(); A.write(all); await sleep(15); await C.show('bo'); await tick(); await C.show('ada'); await sleep(15); await A.send(two); await sleep(15); await A.show('bo'); await tick(); await A.show('ada'); await sleep(40);
    await next((t, n) => { assert.deepEqual(box(t), [all, ['f']], `room ${room}, ${n}`); assert.match(t.says() ?? '', LINE[two], `room ${room}, ${n}`); }); }
});
test('the same, and C wrote on, or something else: nothing of it is lost. What C went on from may stand twice, as no id tells that the one is of the other', async () => {
  for (const how of ['500', 'refuse']) for (const [wrote, want] of [['w1. w4. of C', ['w1. w4. of C']], ['of C', ['w1. w4.', 'of C']]]) for (const room of ['no row', 200]) { reset(); const A = await open(); A.write('w1.', [FILE()]); await sleep(40); const C = await open(); await A.send(how); await sleep(15); full(room); A.write('w1. w4.'); await sleep(15); await C.show('bo'); await tick(); await C.show('ada'); await sleep(15); await A.send('500'); await sleep(15); C.write(wrote); await sleep(40);
    await next((t, n) => { for (const x of want) assert.ok(t.m.box.text.split(x).length >= 2, `room ${room}, ${n}: ${t.m.box.text}`); assert.ok(t.m.box.text.split('w1.').length <= 3, `${n}: ${t.m.box.text}`); assert.deepEqual(ids(t), ['f'], n); assert.match(t.says() ?? '', DOUBT, n); }); }
});
test('the same words beside a file of the same name that was picked anew are another message: both stay', async () => {
  reset(); const A = await open(); A.write('w1.', [FILE()]); await sleep(40); await A.send('500'); await sleep(20); const C = await open(); C.write('', []); await sleep(20); C.write('w1.', [FILE('mine')]); await sleep(40); await next((t, n) => { assert.equal(t.m.box.text.split('w1.').length, 3, `${n}: ${t.m.box.text}`); assert.deepEqual(ids(t).sort(), ['f', 'mine'], n); });
});
test('C is emptied, and something new is written there with room for it: the file does not come beside that with nothing said', async () => {
  const { A, C } = await failed('w1.', '500', 'no row'); C.write('w1. more'); await sleep(20); close(A); await sleep(5); C.write('', []); await sleep(40); W.quota = () => false; C.write('new'); await sleep(40);
  await next((t, n) => { assert.equal(t.m.box.text, 'new', n); if (ids(t).length) assert.match(t.says() ?? '', TOOK, n); });
});
test('the same words with no file, written twice, are two messages: both stay', async () => {
  reset(); const A = await open(); A.write('w1.'); await sleep(20); await A.send('500'); await sleep(20); const C = await open(); C.write('', []); await sleep(20); C.write('w1.'); await sleep(40); await next((t, n) => assert.equal(t.m.box.text.split('w1.').length, 3, `${n}: ${t.m.box.text}`));
});

// What one of two drafts has more than the other may have been taken out there: with no id that ties them they are one only if words and files are the same (`holdsAll`).
const OTHERS = /Some of this was written in another tab\./, MODES = { locks: false, 'no locks': true, 'locks refused': 'refused' };
for (const [mode, nolocks] of Object.entries(MODES)) test(`with room enough, ${mode}: a draft with a file is made shorter in another tab: the shorter one is there after a load, with its line`, async () => {
  for (const [long, short] of [['Check the invoice and the total', 'Check the invoice'], ['Pay it today\nor tell Per that he is fired', 'Pay it today']]) for (const how of [null, 'refuse', '500']) { reset(); W.nolocks = nolocks; const A = await open(); A.write(long, [FILE()]); await sleep(40); if (how) { await A.send(how); await sleep(20); } const C = await open(); C.write(short); await sleep(40);
    await next((t, n) => { const why = `${how}, ${n}: ${t.m.box.text}`; assert.ok(`\n${t.m.box.text}\n`.includes(`\n${short}\n`), why); assert.ok(t.m.box.text.endsWith(short), why); assert.match(t.says() ?? '', OTHERS, why); assert.deepEqual(ids(t), ['f'], why); }); }
});
test('with room enough: "the red one" in A stays beside "not the red one" that was written in C after the file was put back (Undo)', async () => {
  reset(); const A = await open(); A.write('the red one', [FILE()]); await sleep(40); await A.send('refuse'); await sleep(20); const C = await open(), was = C.m.box.files; C.write('', []); await sleep(40); C.write('', was); await sleep(20); C.write('not the red one'); await sleep(40);
  await next((t, n) => { const all = t.m.box.text.split('\n'); assert.ok(all.includes('the red one') && all.includes('not the red one'), `${n}: ${t.m.box.text}`); });
});
for (const end of ['lost', '500', 'silent']) for (const again of [true, false]) test(`C adds a file to the draft and is closed, A sends it, ${end}, and is ${again ? 'loaded again' : 'closed'}: that it may have been sent is said still`, async () => {
  for (const room of [200, 400, 700, 1e6]) for (const visit of [true, false]) { reset(); let A = await open(); A.write('w1 w2', [FILE()]); await sleep(40); const C = await open(), why = `room ${room}, visit ${visit}`; full(room); C.write('w1 w2', [...C.m.box.files, FILE('g')]); await sleep(40); if (visit) { await C.show('bo'); await tick(); await C.show('ada'); await sleep(30); } close(C); await sleep(30);
    await Promise.race([A.send(end), sleep(200)]); await sleep(40); if (again) { const { ses } = A; close(A); A = await writer('ada', false, ses); await tick(); await sleep(40); assert.match(A.says() ?? '', DOUBT, `${why}, loaded again`); }
    await next((t, n) => { assert.match(t.says() ?? '', DOUBT, `${why}, ${n}`); assert.ok(t.m.box.text.includes('w1 w2') && ids(t).includes('f'), `${why}, ${n}`); }); }
});

// The line of a file that came back is said as long as it stands in the box, however the words beside it change (`cameHere`). What marks it is one small key in the store.
const marks = () => Object.keys(W.disk).filter((k) => k.startsWith('barkbot.let.*'));
/** A tab where that file has come back alone, with its line, and there is room again. */
const back = async (...more) => { const { A, C } = await failed('w1.', '500', 'no row', [FILE(), ...more]); C.write('w1. more'); await sleep(20); close(A); await sleep(5); C.write('', []); await sleep(40); close(C); W.quota = () => false; const D = await open(); assert.match(D.says() ?? '', TOOK); assert.deepEqual(ids(D).sort(), ['f', ...more.map((f) => f.id)]); return D; };
test('the line goes as that file is taken out from beside new words, and is not there after more words or a load. Undo brings both back, and they are there after a load', async () => {
  for (const wait of [0, 40]) { let D = await back(); const was = D.m.box.files; D.write('new'); await sleep(20); assert.match(D.says() ?? '', TOOK, 'beside new words'); D.write('new', []); await sleep(wait); assert.equal(D.says(), undefined, 'taken out');
    D.write('new', was); await sleep(20); assert.match(D.says() ?? '', TOOK, 'put back'); D.write('new words'); await sleep(20); close(D); D = await open(); assert.deepEqual(box(D), ['new words', ['f']]); assert.match(D.says() ?? '', TOOK, 'loaded');
    D.write('new words', []); await sleep(wait); D.write('new words here'); await sleep(40); assert.equal(D.says(), undefined, 'written on'); await next((t, n) => { assert.deepEqual(box(t), ['new words here', []], n); assert.equal(t.says(), undefined, n); }); assert.deepEqual(marks(), []); }
});
test('of two that came back one is taken out: the line stays, and goes with the last. A file put there by hand has no line', async () => {
  const D = await back(FILE('g')); D.write('new', D.m.box.files.filter((f) => f.id === 'g')); await sleep(40); assert.match(D.says() ?? '', TOOK); assert.equal(marks().length, 1); D.write('new', [...D.m.box.files, FILE('h')]); await sleep(20); D.write('new', D.m.box.files.filter((f) => f.id === 'h')); await sleep(40); assert.equal(D.says(), undefined); assert.deepEqual(marks(), []); await next((t, n) => { assert.deepEqual(box(t), ['new', ['h']], n); assert.equal(t.says(), undefined, n); });
});
test('it is sent, and refused: the line is there with the reason. Sent and taken, or taken out in a page that is closed at once, nothing marks it any more', async () => {
  for (const at of ['sent', 'closed']) { const D = await back(); D.write('new'); await sleep(20); await D.send('refuse'); await sleep(30); assert.match(D.says() ?? '', /not sent/); assert.match(D.says() ?? '', TOOK); if (at === 'sent') await D.send('ok'); else D.write('new', []), await tick(4), close(D); await sleep(40); await next((t, n) => { assert.deepEqual(ids(t), [], `${at}, ${n}`); assert.equal(TOOK.test(t.says() ?? ''), false, `${at}, ${n}`); }); assert.deepEqual(marks(), [], at); }
});
for (const [mode, nolocks] of Object.entries(MODES)) test(`two tabs open at the same moment, ${mode}, with two files that came back: each says so, and so does the next one`, async () => {
  const { A, C } = await failed('w1.', '500', 'no row', [FILE(), FILE('g')]); C.write('w1. more'); await sleep(20); close(A); await sleep(5); C.write('', []); await sleep(40); close(C); W.quota = () => false; W.nolocks = nolocks;
  const two = await Promise.all([open(), open()]); await sleep(40); for (const t of two) if (ids(t).length) assert.match(t.says() ?? '', TOOK); assert.ok(two.some((t) => ids(t).length === 2)); await next((t, n) => { assert.deepEqual(ids(t).sort(), ['f', 'g'], n); assert.match(t.says() ?? '', TOOK, n); }); assert.equal(marks().length, 2);
});
test('one of two tabs that show it takes it out: the other has it still, with the line, also after a load', async () => {
  const D = await back(), E = await open(); D.write('of D', D.m.box.files); await sleep(20); const F = await open(); assert.deepEqual(ids(F), ['f']); F.write('of F'); await sleep(30); D.write('of D', []); await sleep(40); assert.equal(D.says(), undefined); assert.match(F.says() ?? '', TOOK); close(E);
  await next((t, n) => { assert.deepEqual(ids(t), ['f'], n); assert.match(t.says() ?? '', TOOK, n); });
});
test('with room enough: the same words with one file less, written in C after the box was emptied there, do not go into those that have both files', async () => {
  reset(); const A = await open(); A.write('yes', [FILE(), FILE('g')]); await sleep(40); await A.send('refuse'); await sleep(20); const C = await open(), was = C.m.box.files; C.write('', []); await sleep(40); C.write('', was.slice(0, 1)); await sleep(20); C.write('yes'); await sleep(40);
  await next((t, n) => { assert.equal(t.m.box.text, 'yes\nyes', n); assert.match(t.says() ?? '', OTHERS, n); assert.deepEqual(ids(t).sort(), ['f', 'g'], n); });
});
test('the page is told to draw the line over the box again as such a file leaves it and is put back', async () => {
  const D = await back(), was = D.m.box.files; let told = 0; D.o.listen(() => told++); assert.equal(D.o.partHere('ada'), true); D.write('new', []); await tick(1); assert.ok(told, 'taken out'); assert.equal(D.o.partHere('ada'), false); await sleep(40); told = 0; D.write('new', was); await tick(1); assert.ok(told, 'put back'); assert.equal(D.o.partHere('ada'), true);
});
test('a mark whose file is nowhere any more goes as the bot is opened: not while a message has the file, nor while the store cannot be read', async () => {
  const D = await back(); D.write('new'); await sleep(20); await D.send('refuse'); await sleep(30); const E = await open(); await sleep(20); assert.equal(marks().length, 1, 'a message has it'); close(E); close(D); await sleep(10);
  W.dbs = {}; W.idbMode = (_what, _t, name) => (name === 'barkbot-waiting' ? 'fail' : 'ok'); W.disk = { 'barkbot.let.*ada.f': '1' }; close(await open()); await sleep(20); assert.equal(marks().length, 1, 'the store cannot be read'); W.idbMode = () => 'ok'; const F = await open(); await sleep(30); assert.deepEqual(marks(), []); assert.equal(F.says(), undefined);
});
test('with room enough and a slow store: C is emptied in the only open tab and put back (Undo) at once: the store has the file, and the tile says Draft', async () => {
  for (const words of ['w1.', '']) for (const more of [[], [FILE('g')]]) for (const wait of [0, 1, 2, 3, 5, 8]) { const { A, C } = await failed(words, '500', 1e6), why = `"${words}", ${more.length} more, after ${wait}`; W.idbMode = (what) => ({ late: what === 'readwrite' ? 60 : 5 }); C.write(`${words} more`.trim(), [...C.m.box.files, ...more]); await sleep(75); close(A); await sleep(5); const was = { ...C.m.box }; C.write('', []); if (wait) await sleep(wait); C.write(was.text, was.files); await sleep(300); const want = ['f', ...more.map((f) => f.id)];
    assert.deepEqual(inStore().sort(), want, why); assert.equal(W.disk['barkbot.waiting.ada'], '1', why); W.idbMode = () => 'ok'; await next((t, n) => { assert.ok(t.m.box.text.includes(was.text), `${why}, ${n}`); assert.deepEqual(ids(t).sort(), want, `${why}, ${n}`); }); }
});
