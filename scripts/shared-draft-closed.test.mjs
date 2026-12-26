// A browser with little room left, and one bot open in two or three tabs. B's words have no place but the draft that all tabs share, and B is closed: no other tab may write its own words over
// them and say nothing (app/src/chat/draft-kept.ts `onlyThere`, `write`). By hand, on lib/tabs.mjs: the real modules, a box for each tab.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, server, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const alive = setInterval(() => {}, 1000); after(() => clearInterval(alive));
const A_HAS = 'w1. w3. w10.', B_HAS = 'w1. w4. w7. w9.', C_HAS = 'w5. w6.', MAY = /may have been sent/, DRAFT = 'barkbot.draft.ada', NAME = 'barkbot.draftid.ada', OWN = 'barkbot.own.';
// Ids as long in each run, as in shared-draft-full.test.mjs.
let made = 0; crypto.randomUUID = () => { const n = ++made; return `${(0x4000 + (n * 37) % 0xb000).toString(16)}${(n % 0x10000).toString(16).padStart(4, '0')}-0000-4000-a000-${n.toString(16).padStart(12, '0')}`; };
const quiet = async () => { await sleep(10); await tick(); };
/** Waits till it has happened, however busy the machine is, and then for what follows on it. */
const until = async (is, what) => { for (const end = Date.now() + 30_000; !is(); await sleep(5)) assert.ok(Date.now() < end, `control: ${what}`); await quiet(); };
const open = async () => { const t = await writer('ada'); await quiet(); return t; };
const write = async (t, words) => { t.write(words); await quiet(); };
const shut = async (...tabs) => { for (const t of tabs) { close(t); await tick(); } };
/** Whether the line stands over this tab's box that the browser can't keep what is in it. */
const says = async (t) => (await import(new URL(`../app/src/chat/own-draft.ts?page=${t.n}`, import.meta.url).href)).notKept('ada');
const used = (o) => Object.keys(o).reduce((n, k) => n + k.length + o[k].length, 0);
/** The browser takes so many letters more than it has now, from all tabs together. */
const room = (left) => { const max = used(W.disk) + left; W.quota = (k, v, t) => used(t.ls) - (Object.hasOwn(t.ls, k) ? k.length + t.ls[k].length : 0) + k.length + v.length > max; };
const rows = () => Object.keys(W.disk).filter((k) => k.startsWith(OWN) || k.startsWith('barkbot.out.')), rowOf = (t) => `${OWN}ada.${t.o.thisPage()}`, name = () => JSON.parse(W.disk[NAME] ?? 'null');
const onlyShared = (A, words = B_HAS) => assert.deepEqual([W.disk[DRAFT], rows()], [words, [rowOf(A)]], 'control: they stand in the shared draft only, and A has a row');
/** A writes, the browser has room for `left` letters more, B opens and writes on. */
const both = async (left) => { reset(); const A = await open(); await write(A, 'w1.'); room(left); const B = await open(); assert.equal(B.m.box.text, 'w1.', 'control: shown'); await write(B, B_HAS); return { A, B }; };
/** The same, B is closed, and A writes on. */
const wroteOn = async (left) => { const { A, B } = await both(left); onlyShared(A); assert.equal(await says(B), false, 'control: B said nothing'); await shut(B); await write(A, A_HAS); return A; };
const has = (t, all, why) => assert.deepEqual(t.m.box.text.split('\n').sort(), [...all].sort(), why);

for (const left of [48, 102, 150]) test(`room for ${left} letters more, B is closed and A writes on: nothing is said, and the next tab has the words of both, and so has the one after it`, async () => {
  const A = await wroteOn(left); onlyShared(A); await write(A, `${A_HAS} w2.`); assert.equal(await says(A), false); await shut(A);
  for (const n of ['the next', 'the second']) { const t = await open(); has(t, [`${A_HAS} w2.`, B_HAS], n); assert.doesNotMatch(t.says() ?? '', MAY, n); await shut(t); }
});
for (const how of ['emptied', 'sent']) test(`A writes on, and is then ${how}: B's words are in the next tab, and A's are not`, async () => {
  const A = await wroteOn(102); if (how === 'sent') await A.send('ok'), assert.equal(server.ran.length, 1); else A.write('');
  await quiet(); assert.equal(W.disk[DRAFT], B_HAS); await shut(A); const C = await open(); has(C, [B_HAS]); assert.doesNotMatch(C.says() ?? '', MAY);
});
test('A has no room for a row of its own: B\'s words stay, A says that its own are not kept, and says it no more once there is room; then the next tab has both', async () => {
  const { A, B } = await both(102); onlyShared(A); await shut(B); const full = W.quota; W.quota = (k, v, t) => k === rowOf(A) || full(k, v, t);
  await write(A, A_HAS); assert.deepEqual([W.disk[DRAFT], rows()], [B_HAS, []], 'control: A has no row'); assert.equal(A.m.box.text, A_HAS); assert.equal(await says(A), true);
  W.quota = () => false; await write(A, `${A_HAS} w2.`); assert.equal(await says(A), false); await shut(A); has(await open(), [`${A_HAS} w2.`, B_HAS]);
});
test('neither has room for a row, and both are open: the last that writes has the place, and the other says that its words are not kept, as before', async () => {
  reset(); W.quota = (k) => k.startsWith(OWN); const A = await open(), B = await open(); await write(B, B_HAS); assert.deepEqual([await says(A), await says(B)], [false, false]);
  await write(A, A_HAS); assert.equal(W.disk[DRAFT], A_HAS); assert.deepEqual([await says(A), await says(B)], [false, true]);
  await write(B, `${B_HAS} w2.`); assert.equal(W.disk[DRAFT], `${B_HAS} w2.`); assert.deepEqual([await says(A), await says(B)], [true, false]);
});
// B's own new words are no copy of A's, though they hold the same letters: B may empty its box. A has no room for a row, and both tabs were opened empty.
const LIKE = [['without its blank line', 'rose\n\nbud', 'rose\nbud'], ['without its indentation', 'rose\n  bud', 'rose\nbud'], ['and a line of B\'s own', 'rose bud', 'rose bud\nand a lamp']];
const alike = async (theirs, row) => { reset(); let B; W.quota = (k, _v, t) => k.startsWith(OWN) && !(row && t === B); const A = await open(); B = await open(); await write(A, theirs); assert.deepEqual([W.disk[DRAFT], rows(), B.m.box.text], [theirs, [], ''], 'control: A\'s words stand in the shared draft only, and B shows nothing'); return { A, B }; };
for (const [how, theirs, own] of LIKE) for (const row of [false, true]) test(`A is closed, and B, with ${row ? 'a' : 'no'} row, writes A's words ${how}: A's stay as they were, also as B is emptied, and B says ${row ? 'nothing' : 'that its own are not kept'}`, async () => {
  for (const end of ['closed', 'emptied']) {
    const { A, B } = await alike(theirs, row); await shut(A); await write(B, own);
    assert.equal(W.disk[DRAFT], theirs); assert.equal(await says(B), !row); if (end === 'emptied') { await write(B, ''); assert.equal(W.disk[DRAFT], theirs, end); assert.equal(await says(B), false); }
    await shut(B); W.quota = () => false; const C = await open();
    if (row && end === 'closed') assert.ok(C.m.box.text.includes(theirs) && C.m.box.text.includes(own), JSON.stringify(C.m.box.text)); else assert.equal(C.m.box.text, theirs, end);
  }
});
for (const [how, theirs, own] of LIKE) test(`A is open, and B, with no row either, writes A's words ${how}: B has the place, and A says at once that its words are not kept`, async () => {
  const { A, B } = await alike(theirs, false); await write(B, own); assert.equal(W.disk[DRAFT], own); assert.deepEqual([await says(A), await says(B)], [true, false]);
});
test('B writes the very same words as A, and neither has room for a row: A keeps the place, B says that its words are not kept, and what one of them empties is never the other\'s without a word', async () => {
  let { A, B } = await alike('rose', false); await write(B, 'rose'); assert.deepEqual([W.disk[DRAFT], name().page, await says(A), await says(B)], ['rose', A.o.thisPage(), false, true]);
  await shut(B); await write(A, ''); assert.equal(W.disk[DRAFT], undefined);
  ({ A, B } = await alike('rose', false)); await write(B, 'rose'); await shut(A); await write(B, ''); assert.equal(W.disk[DRAFT], 'rose'); await shut(B); assert.equal((await open()).m.box.text, 'rose');
});
test('three tabs: B is closed, C has no room for a row and writes, and then A does: C says that its words are not kept, and the next tab has those of A and B', async () => {
  reset(); const A = await open(); await write(A, 'w1.'); room(102); const B = await open(), C = await open(); await write(B, B_HAS); onlyShared(A); await shut(B);
  await write(C, C_HAS); onlyShared(A); assert.equal(await says(C), true); await write(A, A_HAS); onlyShared(A); assert.deepEqual([await says(A), await says(C)], [false, true]);
  await shut(C, A); has(await open(), [A_HAS, B_HAS]);
});
test('three tabs in turn: C opens after B, has its words, writes on in them and is closed, and then A writes: the next tab has the words of all, each once', async () => {
  const { A, B } = await both(102); await shut(B); const C = await open(); assert.equal(C.m.box.text, B_HAS); await write(C, `${B_HAS} w12.`); onlyShared(A, `${B_HAS} w12.`); assert.equal(await says(C), false); await shut(C);
  await write(A, A_HAS); assert.equal(await says(A), false); await shut(A); has(await open(), [A_HAS, `${B_HAS} w12.`]);
});
test('there was no room for B\'s name either, and its words stand under A\'s: A writes on, and the next tab has the words of both', async () => {
  reset(); const A = await open(); await write(A, 'w1.'); const B = await open(); W.quota = (k, _v, t) => t === B && (k === NAME || k.startsWith(OWN)); await write(B, B_HAS); onlyShared(A); assert.equal(name().page, A.o.thisPage(), 'control: A\'s name');
  await shut(B); await write(A, A_HAS); assert.equal(await says(A), false); await shut(A); has(await open(), [A_HAS, B_HAS]);
});
test('room enough: each has a row of its own, and the last that writes has the shared draft, as before', async () => {
  const { A, B } = await both(100_000); assert.equal(rows().length, 2); await shut(B); await write(A, A_HAS); assert.equal(W.disk[DRAFT], A_HAS); assert.equal(name().page, A.o.thisPage()); assert.equal(await says(A), false); await shut(A); has(await open(), [A_HAS, B_HAS]);
});
// A's words go over B's no more, so B's own name stands there as B sends.
test('A writes after B, B sends and is closed on the way: the next tab says that it may have been sent, and has the message by its own id', async () => {
  const { A, B } = await both(102), { id } = B.m.box; await write(A, A_HAS); onlyShared(A); server.next = [() => new Promise(() => {})]; void B.send('ok'); await until(() => server.asked.length > 0, 'asked'); assert.equal(server.asked.length, 1, 'control: asked once'); await shut(B);
  const C = await open(); assert.equal(C.m.box.text, B_HAS); assert.match(C.says() ?? '', MAY); assert.equal(C.m.box.id, id);
});
// The page looks whether its conversation is still there (`m.alive`) once it has heard the refusal, and before its box has the words again: there it is closed.
for (const killed of [false, true]) test(`A writes after B, B's message is refused, and B is ${killed ? 'gone with no word' : 'closed'} just as it hears that: A writes on, and the next tab has the words of both, with no word that they may have been sent`, async () => {
  const { A, B } = await both(102); await write(A, A_HAS); onlyShared(A); let armed = false, shutAt = null;
  Object.defineProperty(B.m, 'alive', { configurable: true, get: () => { if (armed && !shutAt) shutAt = { name: name() }, close(B, killed); return true; }, set() {} });
  server.next = [async () => { await quiet(); armed = true; return 'refuse'; }]; void B.send('ok'); await until(() => shutAt, 'closed as it heard');
  assert.deepEqual([server.asked.length, server.ran.length, B.open], [1, 0, false], 'control: asked, and not taken'); onlyShared(A);
  await write(A, `${A_HAS} w2.`); onlyShared(A); assert.equal(await says(A), false); await shut(A);
  for (const n of ['the next', 'the second']) { const t = await open(); has(t, [`${A_HAS} w2.`, B_HAS], n); assert.doesNotMatch(t.says() ?? '', MAY, n); await shut(t); }
});
// A browser without locks can't tell that a tab is open, so one with no row counts as closed: its words are not written over, and the other says so of its own.
for (const how of [true, 'refused']) test(`${how === true ? 'no locks' : 'locks refused'}, neither has room for a row, and both are open: B's words stay, also as B writes on, and A says that its own are not kept till there is room; then the next tab has both`, async () => {
  reset(); W.nolocks = how; W.quota = (k) => k.startsWith(OWN); const A = await open(), B = await open(); await write(B, B_HAS); assert.deepEqual([W.disk[DRAFT], rows(), await says(A), await says(B)], [B_HAS, [], false, false], 'control: they stand in the shared draft only');
  await write(A, A_HAS); assert.deepEqual([W.disk[DRAFT], A.m.box.text, B.m.box.text], [B_HAS, A_HAS, B_HAS]); assert.deepEqual([await says(A), await says(B)], [true, false]);
  await write(B, `${B_HAS} w2.`); assert.equal(W.disk[DRAFT], `${B_HAS} w2.`); assert.deepEqual([await says(A), await says(B)], [true, false]);
  W.quota = () => false; await write(A, `${A_HAS} w3.`); assert.equal(W.disk[DRAFT], `${B_HAS} w2.`); assert.deepEqual([await says(A), await says(B)], [false, false]);
  await shut(A, B); has(await open(), [`${A_HAS} w3.`, `${B_HAS} w2.`]);
});
test('there was room for B\'s name only without its time, B sends and hears no answer: the next tab says that it may have been sent', async () => {
  reset(); const A = await open(), all = Array.from({ length: 40 }, (_, i) => `w${i + 20}.`), of = (n) => all.find((x) => A.notes.hashOf(`${x}[]`).length === n), a = of(10), b = of(11); assert.ok(a && b, 'control: a hash of 10 letters, and one of 11');
  await write(A, a); room(0); const B = await open(); await write(B, b); assert.deepEqual([name().id, name().page, name().at], [B.m.box.id, B.o.thisPage(), undefined], 'control: its name, with no time');
  await write(A, `${a} w3.`); onlyShared(A, b); await B.send('drop'); await quiet(); assert.match(B.says(), MAY); await shut(A, B);
  const C = await open(); has(C, [`${a} w3.`, b]); assert.match(C.says() ?? '', MAY);
});
