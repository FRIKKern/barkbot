// A browser with little room or none, and one bot open in several tabs. A tab with no room for a row of its own has its words in the draft that all tabs share, and nowhere else. The orders
// of events that are known for that place (app/src/chat/draft-kept.ts `write`, `older`, `notOurs`, `stands`), each read back in a fresh tab. The rule: what a person has not emptied is in
// the next tab, or its own tab says at once that it can't be kept. By hand, on lib/tabs.mjs: the real modules, a box for each tab.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, server, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const alive = setInterval(() => {}, 1000), real = Date.now; let off = 0; Date.now = () => real() + off;
after(() => { clearInterval(alive); Date.now = real; });
const SHARED = 'barkbot.draft.ada', NAME = 'barkbot.draftid.ada', OWN = 'barkbot.own.', OUT = 'barkbot.out.', MAY = /may have been sent/, MINUTE = 61_000;
// Ids as long in each run, as in shared-draft-full.test.mjs.
let made = 0; crypto.randomUUID = () => { const n = ++made; return `${(0x4000 + (n * 37) % 0xb000).toString(16)}${(n % 0x10000).toString(16).padStart(4, '0')}-0000-4000-a000-${n.toString(16).padStart(12, '0')}`; };
const quiet = async () => { await sleep(10); await tick(); };
const open = async (ses) => { const t = await writer('ada', false, ses); await quiet(); return t; };
const write = async (t, words, files) => { t.write(words, files); await quiet(); };
const shut = async (...tabs) => { for (const t of tabs) { close(t); await tick(); } };
/** Whether the line stands over this tab's box that the browser can't keep what is in it. */
const says = async (t) => (await import(new URL(`../app/src/chat/own-draft.ts?page=${t.n}`, import.meta.url).href)).notKept('ada');
const used = (o) => Object.keys(o).reduce((n, k) => n + k.length + o[k].length, 0);
/** The browser takes so many letters more than it has now, from all tabs together. */
const room = (left) => { const max = used(W.disk) + left; W.quota = (k, v, t) => used(t.ls) - (Object.hasOwn(t.ls, k) ? k.length + t.ls[k].length : 0) + k.length + v.length > max; };
const roomy = () => { W.quota = () => false; };
/** No tab has room for a row of its own, or only `of` has none; the draft all tabs share takes what is written. */
const noRows = (of) => { W.quota = (k, _v, t) => k.startsWith(OWN) && (!of || t === of); };
/** Nor for a message on its way. */
const noMessages = () => { W.quota = (k) => k.startsWith(OWN) || k.startsWith(OUT); };
const rows = () => Object.keys(W.disk).filter((k) => k.startsWith(OWN) || k.startsWith(OUT)), rowOf = (t) => `${OWN}ada.${t.o.thisPage()}`, name = () => JSON.parse(W.disk[NAME] ?? 'null');
const lines = (t) => t.m.box.text.split('\n').sort();
const box = (t, words, why) => assert.equal(t.m.box.text, words, why);
const two = async (nolocks = false) => { off = 0; reset(); W.nolocks = nolocks; const A = await open(), B = await open(); noRows(); return { A, B }; };
/** A is closed with its words in the shared draft only, and was told nothing. Without locks that is known after a minute. */
const left = async (words, nolocks) => { const { A, B } = await two(nolocks); await write(A, words); assert.deepEqual([W.disk[SHARED], rows(), await says(A)], [words, [], false], 'control: only there'); await shut(A); if (nolocks) off += MINUTE; return { A, B }; };
/** What is written in this tab finds no place: its box has it, it is said, and the older words stand where they stood. */
const refused = async (t, words, older) => { box(t, words); assert.deepEqual([await says(t), W.disk[SHARED]], [true, older], 'said at once, and the older words stay'); };
/** Waits till a message was asked for once, however busy the machine is. */
const asked = async () => { for (const end = real() + 30_000; !server.asked.length; await sleep(5)) assert.ok(real() < end, 'control: asked'); await quiet(); assert.equal(server.asked.length, 1, 'control: asked once'); };
const LOCKS = [[false, 'locks'], [true, 'no locks'], ['refused', 'locks refused']], NONE = LOCKS.slice(1);
/** A browser tells a tab nothing of a write that changes nothing. */
const dull = (t) => { const { fire } = t; t.fire = (kind, e) => { if (!(kind === 'storage' && e.key === SHARED && e.newValue === t.m.box.text)) fire(kind, e); }; };

// ---- The floor: what main keeps, or says. Green on main, and to stay so. ----

for (const [no, how] of LOCKS) test(`O1 (${how}) B writes two lines, A writes the first of them, A is closed, B is emptied and closed: the next tab has A's`, async () => {
  const { A, B } = await two(no); await write(B, 'rose\nbud'); await write(A, 'rose'); assert.deepEqual([await says(A), await says(B)], [false, true]); assert.deepEqual(rows(), [], 'control: no rows');
  await shut(A); await write(B, ''); await shut(B); box(await open(), 'rose');
});
test('O2 both are open, B writes, A writes, B is emptied: the next tab has A\'s', async () => {
  const { A, B } = await two(); await write(B, 'rose'); await write(A, 'bud'); assert.equal(await says(B), true); await write(B, ''); assert.equal(await says(A), false); await shut(A, B); box(await open(), 'bud');
});
test('O3 both are open, A writes, B writes, B is emptied: A says all the time that its words are not kept', async () => {
  const { A, B } = await two(); await write(A, 'bud'); await write(B, 'rose'); assert.deepEqual([await says(A), await says(B)], [true, false]); await write(B, ''); assert.equal(await says(A), true); box(A, 'bud'); await shut(B, A);
});
for (const [words, how] of [['rose oak', 'written on'], ['', 'emptied']]) test(`O4 A is closed, B opens with its words, and they are ${how}: that is what the next tab has`, async () => {
  const { A, B: other } = await two(); await write(A, 'rose'); await shut(A, other); const B = await open(); box(B, 'rose'); assert.equal(await says(B), false); await write(B, words); assert.equal(await says(B), false); await shut(B); box(await open(), words);
});
test('O5 A stays open, B opens with its words and writes on in them: A says that its own are not kept, and the next tab has B\'s', async () => {
  const { A, B: other } = await two(); await write(A, 'rose'); await shut(other); const B = await open(); box(B, 'rose'); await write(B, 'rose oak'); assert.deepEqual([await says(A), await says(B)], [true, false]); await shut(A, B); box(await open(), 'rose oak');
});
test('O6 both write in the same moment: the one that lost the place says so once it hears, and the other says nothing', async () => {
  const { A, B } = await two(); W.lag.add(A), W.lag.add(B); await write(A, 'rose'); await write(B, 'oak'); W.lag.clear(); W.deliver(A), W.deliver(B); await quiet();
  assert.deepEqual([await says(A), await says(B)], [true, false]); await shut(A, B); box(await open(), 'oak');
});
test('O8 no room for a letter more, and a space within a line is what could not be kept: it is said, and the older words stay', async () => {
  const { A } = await two(); await write(A, 'rose\nbud'); W.quota = (k, v) => k.startsWith(OWN) || (k === SHARED && v.length > 8); await write(A, 'rose\nbu d'); await refused(A, 'rose\nbu d', 'rose\nbud'); await shut(A); box(await open(), 'rose\nbud');
});
// A message on its way has no box to say anything over: it has the place, as before.
test('O22 A is closed, B sends with no room for the message, and is closed before an answer: the next tab has it, and says that it may have been sent', async () => {
  const { B } = await left('rose'); noMessages(); await write(B, 'oak'); server.next = [() => new Promise(() => {})]; void B.send('ok'); await asked(); await shut(B); const C = await open(); box(C, 'oak'); assert.match(C.says() ?? '', MAY);
});
// The same of a box that is not in sight: nobody would read the line there.
test('O23 A is closed, B sends with no room for the message, writes on, goes to another bot, and the message is taken: the next tab has what B wrote on', async () => {
  const { B } = await left('rose'); noMessages(); await write(B, 'oak'); let go; server.next = [() => new Promise((ok) => { go = () => ok('ok'); })]; const sent = B.send('ok'); await asked(); await write(B, 'leaf'); await B.show('bo'); await quiet();
  go(); await sent; await quiet(); assert.equal(server.ran.length, 1); await shut(B); box(await open(), 'leaf');
});
test('O24 A is closed, B writes and has a file, with no row to list it: the next tab has B\'s words and its file, and the file never stands with A\'s words', async () => {
  const { B } = await left('rose'); await write(B, 'oak', [{ id: 'leaf', name: 'leaf.txt', size: '3 B', data: 'YWJj' }]); await sleep(20); assert.equal(await says(B), false); await shut(B); const C = await open(); box(C, 'oak'); assert.deepEqual(C.m.box.files.map((x) => x.name), ['leaf.txt']);
});
test('O27 A is closed, B writes and is closed in the same moment, before it can know that A is: B\'s words are not lost', async () => {
  const { B } = await left('rose'); B.write('oak'); close(B); await quiet(); box(await open(), 'oak');
});

// With no room for its name, A's draft is named by the tab that opens it next. It is A's to empty all the same.
test('O29 A writes on with no room for the name of that, B opens with its words and is closed, and A is emptied: they do not come back', async () => {
  const { A, B: other } = await two(); await write(A, 'rose'); const its = name().id; W.quota = (k, _v, t) => k.startsWith(OWN) || (k === NAME && t === A); await write(A, 'rose oak'); assert.deepEqual([W.disk[SHARED], name().id], ['rose oak', its], 'control: by its older name');
  await shut(other); const B = await open(); box(B, 'rose oak'); assert.equal(name().page, B.o.thisPage(), 'control: B named them'); await shut(B); assert.equal(await says(A), false); await write(A, ''); assert.equal(W.disk[SHARED], undefined); await shut(A); box(await open(), '');
});
test('O30 A is open, B opens with its words and writes nothing, and A writes on: nothing is said in either', async () => {
  const { A, B: other } = await two(); await write(A, 'rose'); await shut(other); const B = await open(); box(B, 'rose'); await write(A, 'rose oak'); assert.deepEqual([await says(A), await says(B)], [false, false]); await shut(A, B); box(await open(), 'rose oak');
});

// ---- What main loses in silence, or keeps the other way round. Red on main. ----

for (const no of [true, 'refused']) test(`O7 (${no === true ? 'no locks' : 'locks refused'}) A was quiet for a minute and may be closed, and B writes: A's words stay and nothing is said there, and B is told at once`, async () => {
  const { A, B } = await two(no); await write(A, 'rose'); off += MINUTE; await write(B, 'oak'); await refused(B, 'oak', 'rose'); assert.equal(await says(A), false); await shut(A, B); box(await open(), 'rose');
});
for (const [no, how] of LOCKS) for (const end of ['stays', 'is emptied']) test(`O9 (${how}) A is closed, B was open and writes, no room for a row, and B ${end}: B is told at once, and A's words are in the next tab`, async () => {
  const { B } = await left('rose', no); await write(B, 'oak'); await refused(B, 'oak', 'rose'); if (end !== 'stays') await write(B, ''), assert.equal(await says(B), false); await shut(B); box(await open(), 'rose');
});
test('O10 A is closed, B has room for a row of its own and writes: the next tab has the words of both, each once, and nothing is said', async () => {
  const { A, B } = await left('rose'); noRows(A); await write(B, 'oak'); assert.ok(W.disk[rowOf(B)], 'control: B has a row'); assert.equal(await says(B), false); await shut(B); assert.deepEqual(lines(await open()), ['oak', 'rose']);
});
for (const [no, how] of NONE) test(`O10 (${how}) the same, and there is no room for a letter more as B goes: its row stays, and the next tab has the words of both`, async () => {
  const { A, B } = await left('rose', no); W.quota = (k, v, t) => k.startsWith(OWN) && (t === A || v.includes('"bases"')); await write(B, 'oak'); assert.equal(W.disk[SHARED], 'rose'); assert.equal(await says(B), false); room(0); await shut(B); assert.match(W.disk[rowOf(B)] ?? '', /"oak"/, 'its row stays'); roomy(); assert.deepEqual(lines(await open()), ['oak', 'rose']);
});
test('O11 room for 102 letters more, B has the shared draft only and is closed, A writes on: the next tab has the words of both', async () => {
  off = 0; reset(); const A = await open(); await write(A, 'w1.'); room(102); const B = await open(); await write(B, 'w1. w4. w7. w9.'); assert.deepEqual([W.disk[SHARED], rows(), await says(B)], ['w1. w4. w7. w9.', [rowOf(A)], false], 'control: only A has a row');
  await shut(B); await write(A, 'w1. w3. w10.'); assert.equal(await says(A), false); await shut(A); assert.deepEqual(lines(await open()), ['w1. w3. w10.', 'w1. w4. w7. w9.']);
});
for (const [a, b] of [['rose\n\nbud', 'rose\nbud'], ['rose bud', 'rose bud\nand a lamp']]) test(`O12 A leaves ${JSON.stringify(a)} and is closed, B writes ${JSON.stringify(b)}: B is told, and the next tab has A's, just as it was`, async () => {
  const { B } = await left(a); await write(B, b); await refused(B, b, a); await write(B, ''); await shut(B); box(await open(), a);
});
test('O13 B writes "rose", A writes "bud", B is emptied, A changes to "rose" and is closed, B writes: B is told, and the next tab has A\'s "rose"', async () => {
  const { A, B } = await two(); await write(B, 'rose'); await write(A, 'bud'); await write(B, ''); await write(A, 'rose'); assert.equal(await says(A), false, 'control'); await shut(A); await write(B, 'oak'); await refused(B, 'oak', 'rose'); await write(B, ''); await shut(B); box(await open(), 'rose');
});
test('O14 A is closed, there is room again, B writes the same words in a row of its own, C writes, and both are emptied: the next tab has A\'s', async () => {
  off = 0; reset(); const A = await open(), B = await open(), C = await open(); noRows(); await write(A, 'rose'); await shut(A); roomy(); await write(B, 'rose'); assert.ok(W.disk[rowOf(B)], 'control: a row'); await write(C, 'oak'); assert.deepEqual([await says(B), await says(C)], [false, false]);
  await write(B, ''); await write(C, ''); assert.deepEqual(rows(), []); await shut(B, C); box(await open(), 'rose');
});
/** Both write the same words. The place is the last one's, by its id, and the other says that its own are not kept. */
const same = async () => { const { A, B } = await two(); dull(A), dull(B); await write(A, 'rose'); await write(B, 'rose'); assert.equal(name().id, B.m.box.id); assert.deepEqual([await says(A), await says(B)], [true, false]); return { A, B }; };
test('O15a both write the same words, B is closed, A is emptied: the next tab has B\'s', async () => { const { A, B } = await same(); await shut(B); await write(A, ''); await shut(A); box(await open(), 'rose'); });
test('O15b both write the same words, A is closed, B is emptied: A was told, and nothing comes back', async () => { const { A, B } = await same(); await shut(A); await write(B, ''); await shut(B); box(await open(), ''); });
test('O15c A is closed, B writes the same words and is emptied: B is told, and the next tab has A\'s', async () => {
  const { B } = await left('rose'), its = name().id; await write(B, 'rose'); await refused(B, 'rose', 'rose'); assert.equal(name().id, its); await write(B, ''); await shut(B); box(await open(), 'rose');
});
for (const words of ['', 'bud']) test(`O16 A writes "rose", B writes it and a line more over it: A is told, B is not, and once A is closed and B becomes ${JSON.stringify(words)}, that is what the next tab has`, async () => {
  const { A, B } = await two(); await write(A, 'rose'); await write(B, 'rose\nbud'); assert.deepEqual([await says(A), await says(B)], [true, false]); await shut(A); await write(B, words); await shut(B); box(await open(), words);
});
for (const [words, what] of [['rose\n bud', 'a space before a line'], ['rose\n\nbud', 'a blank line']]) test(`O17 no room for a letter more, and ${what} is all that could not be kept: it is said, and the older words stay`, async () => {
  const { A } = await two(); await write(A, 'rose\nbud'); W.quota = (k, v) => k.startsWith(OWN) || (k === SHARED && v.length > 8); await write(A, words); await refused(A, words, 'rose\nbud'); await shut(A); box(await open(), 'rose\nbud');
});
test('O18 A is closed, B writes and sends, with no room for the message either, and it is taken: the next tab has A\'s words, and not what was sent', async () => {
  const { B } = await left('rose'); noMessages(); await write(B, 'oak'); await refused(B, 'oak', 'rose'); await B.send('ok'); await quiet(); assert.deepEqual(server.ran.map((x) => x.content), ['oak']); box(B, ''); await shut(B); box(await open(), 'rose');
});
test('O18 the same, and the message is refused: it is in B\'s box again, B is told, and the next tab has A\'s words', async () => {
  const { B } = await left('rose'); noMessages(); await write(B, 'oak'); await B.send('refuse'); await quiet(); await refused(B, 'oak', 'rose'); await shut(B); box(await open(), 'rose');
});
test('O21 A is loaded again, and B writes before it is back: A has its own words, and B is told', async () => {
  const { A, B } = await left('rose'); await write(B, 'oak'); await refused(B, 'oak', 'rose'); box(await open(A.ses), 'rose');
});
test('O25 A is closed, B opens with its words and stays open, C writes: C\'s are kept, and B says that its own are not', async () => {
  const { B: C } = await left('rose'), B = await open(); box(B, 'rose'); await write(C, 'oak'); assert.deepEqual([await says(B), await says(C)], [true, false]); await shut(B, C); box(await open(), 'oak');
});
test('O26 A is closed, B is told and writes on: it is said at each letter, and no more once there is room; then the next tab has both', async () => {
  const { B } = await left('rose'); for (const words of ['o', 'oa', 'oak']) await write(B, words), await refused(B, words, 'rose'); roomy(); await write(B, 'oak leaf'); assert.deepEqual([await says(B), W.disk[SHARED]], [false, 'rose']); await shut(B); assert.deepEqual(lines(await open()), ['oak leaf', 'rose']);
});
test('O28 A is closed, B is told, C opens with A\'s words and empties them, and B writes on: it has the place now, and A\'s words do not come back', async () => {
  const { B } = await left('rose'); await write(B, 'oak'); const C = await open(); box(C, 'rose'); await write(C, ''); await write(B, 'oak leaf'); assert.deepEqual([await says(B), W.disk[SHARED]], [false, 'oak leaf']); await shut(B, C); box(await open(), 'oak leaf');
});
