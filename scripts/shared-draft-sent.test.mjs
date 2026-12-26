// A browser with little room left, one bot open in two tabs, and B writes after A and then sends. B's words stand in the draft that all tabs share, under B's own full name, and there is no room for
// the note that they went: so the name has to say that they may have been sent, and only then (app/src/chat/draft-kept.ts `whenNoRow`, `keepId`). By hand, on lib/tabs.mjs: the real modules, a box for each tab.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, server, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const alive = setInterval(() => {}, 1000); after(() => clearInterval(alive));
const A_HAS = 'w1. w3. w10.', B_HAS = 'w1. w4. w7. w9.', MAY = /may have been sent/, DRAFT = 'barkbot.draft.ada', NAME = 'barkbot.draftid.ada';
// Ids as long in each run, as in shared-draft-full.test.mjs.
let made = 0; crypto.randomUUID = () => { const n = ++made; return `${(0x4000 + (n * 37) % 0xb000).toString(16)}${(n % 0x10000).toString(16).padStart(4, '0')}-0000-4000-a000-${n.toString(16).padStart(12, '0')}`; };
const quiet = async () => { await sleep(10); await tick(); };
/** Waits till it has happened, however busy the machine is, and then for what follows on it. */
const until = async (is, what) => { for (const end = Date.now() + 30_000; !is(); await sleep(5)) assert.ok(Date.now() < end, `control: ${what}`); await quiet(); };
const asked = async () => { await until(() => server.asked.length > 0, 'asked'); assert.equal(server.asked.length, 1, 'control: asked once'); };
const open = async () => { const t = await writer('ada'); await quiet(); return t; };
const shut = async (...tabs) => { for (const t of tabs) { close(t); await tick(); } };
const used = (o) => Object.keys(o).reduce((n, k) => n + k.length + o[k].length, 0);
/** The browser takes so many letters more than it has now, from all tabs together. */
const room = (left) => { const max = used(W.disk) + left; W.quota = (k, v, t) => used(t.ls) - (Object.hasOwn(t.ls, k) ? k.length + t.ls[k].length : 0) + k.length + v.length > max; };
const kept = (kind) => Object.keys(W.disk).filter((k) => k.startsWith(`barkbot.${kind}.`)), name = () => JSON.parse(W.disk[NAME] ?? 'null');
/** A writes, the browser has room for `left` letters more, B opens, A writes on, and B does after it. */
const both = async (left) => { reset(); const A = await open(); A.write('w1.'); await quiet(); room(left); const B = await open(); assert.equal(B.m.box.text, 'w1.', 'control: shown'); A.write(A_HAS); await quiet(); B.write(B_HAS); await quiet(); return { A, B }; };
/** The same, and B's words stand in the shared draft only, under B's own full name. */
const tight = async (left) => {
  const { A, B } = await both(left), page = B.o.thisPage(), n = name(), id = B.m.box.id;
  assert.deepEqual([W.disk[DRAFT], kept('own'), kept('out')], [B_HAS, [`barkbot.own.ada.${A.o.thisPage()}`], []], 'control: only there'); assert.deepEqual([n.id, n.page, typeof n.at, n.may], [id, page, 'number', undefined], 'control: its own full name');
  return { A, B, id };
};
const noNote = () => assert.deepEqual([kept('went'), kept('out')], [[], []], 'control: no room for the note, or for the message');
const times = (t, words) => t.m.box.text.split('\n').filter((x) => x === words).length;
const once = (t, why) => assert.deepEqual([times(t, A_HAS), times(t, B_HAS), t.m.box.text.split('\n').length], [1, 1, 2], `${why}: ${JSON.stringify(t.m.box.text)}`);
const hangs = () => { server.next = [() => new Promise(() => {})]; };

for (const left of [48, 102]) test(`room for ${left} letters more, no answer: the next tab has the words of both and says that they may have been sent, and so does the one after it`, async () => {
  const { A, B } = await tight(left); await B.send('drop'); await quiet(); assert.equal(B.m.box.text, B_HAS); assert.match(B.says(), MAY); noNote(); await shut(A, B);
  for (const n of ['the next', 'the second']) { const t = await open(); once(t, n); assert.match(t.says() ?? '', MAY, n); await shut(t); }
});
test('B is closed with its message on its way: the next tab says that it may have been sent, and has it by its own id, so sent again it runs once', async () => {
  const { A, B, id } = await tight(102); hangs(); void B.send('ok'); await asked(); noNote(); await shut(B);
  const C = await open(); assert.equal(C.m.box.text, B_HAS); assert.match(C.says() ?? '', MAY); assert.equal(C.m.box.id, id); await shut(C, A); const D = await open(); once(D, 'the one after'); assert.match(D.says() ?? '', MAY);
});
test('B writes on before the answer, and is closed: the next tab has all of it, and says that it may have been sent', async () => {
  const { A, B } = await tight(102); hangs(); void B.send('ok'); await asked(); B.write('w20.'); await quiet(); noNote(); await shut(B, A);
  const C = await open(); assert.deepEqual([A_HAS, B_HAS, 'w20.'].map((x) => times(C, x)), [1, 1, 1], C.m.box.text); assert.match(C.says() ?? '', MAY);
});
// Here nothing may be said: it surely did not go, or it was taken.
test('B\'s message waits for its turn, and B is closed before it went: the next tab has the words of both, and no word that they may have been sent', async () => {
  const { A, B, id } = await tight(102); const turn = [{ tab: A, run() {} }]; W.locks.set(`barkbot.message.${id}`, turn); void B.send('ok'); await until(() => turn.length > 1, 'it waits behind A'); assert.equal(B.m.box.text, '', 'control: it left the box'); assert.equal(server.asked.length, 0, 'control: never asked'); await shut(B, A);
  const C = await open(); once(C, 'the next'); assert.doesNotMatch(C.says() ?? '', MAY);
});
test('B\'s message is refused: the same', async () => {
  const { A, B } = await tight(102); await B.send('refuse'); await quiet(); assert.equal(server.asked.length, 1); assert.match(B.says(), /was not sent/); assert.doesNotMatch(B.says(), MAY); await shut(A, B);
  const C = await open(); once(C, 'the next'); assert.doesNotMatch(C.says() ?? '', MAY);
});
// The box writes the name anew as the words come back to it. Here B is closed before that (`m.alive` is asked once the refusal is heard), so what the name says is what `whenNoRow`
// made of it: `may` as it went, and no more once it was refused.
test('B\'s message is refused, and B is closed before its box has the words again: the name says no more that they may have been sent, and nor does the next tab', async () => {
  const { A, B, id } = await tight(102); let armed = false, onWay = null, shutAt = null;
  Object.defineProperty(B.m, 'alive', { configurable: true, get: () => { if (armed && !shutAt) shutAt = name(), close(B); return true; }, set() {} });
  server.next = [async () => { await quiet(); onWay = name(); noNote(); armed = true; return 'refuse'; }]; void B.send('ok'); await until(() => shutAt, 'closed as it heard');
  assert.deepEqual([onWay.id, onWay.may], [id, 1], 'control: on its way it may have been sent'); assert.deepEqual([shutAt.id, shutAt.may], [id, undefined], 'taken away as it was refused'); assert.deepEqual([W.disk[DRAFT], name().may], [B_HAS, undefined]);
  await shut(A); const C = await open(); once(C, 'the next'); assert.doesNotMatch(C.says() ?? '', MAY);
});
test('B\'s message is taken: its words are in no later tab, and A\'s are, with no word that they may have been sent', async () => {
  const { A, B } = await tight(102); await B.send('ok'); await quiet(); assert.equal(server.ran.length, 1); await shut(A, B); const C = await open(); assert.equal(C.m.box.text, A_HAS); assert.doesNotMatch(C.says() ?? '', MAY);
});
test('room enough, no answer: it was right before too', async () => {
  const { A, B } = await both(100_000); await B.send('drop'); await quiet(); assert.match(B.says(), MAY); await shut(A, B); const C = await open(); once(C, 'the next'); assert.match(C.says() ?? '', MAY);
});
// The name that stands there has no page, and is one letter shorter than the shortest of B's: a hash has 10 letters or 11. That name is put there by hand.
test('no name of B\'s is as short as the one of A\'s that stands there: that one goes, and the next tab has the words of both', async () => {
  reset(); const A = await open(); A.write(A_HAS); await quiet(); const B = await open(); assert.equal(B.m.box.text, A_HAS, 'control: shown');
  const words = Array.from({ length: 40 }, (_, i) => `w${i + 20}.`).find((x) => B.notes.hashOf(`${x}[]`).length === 11); assert.ok(words, 'control: a hash of 11 letters');
  A.ls.setItem(NAME, JSON.stringify({ id: A.m.box.id, of: 'x'.repeat(10) })); await quiet(); room(20); B.write(words); await quiet();
  assert.deepEqual([W.disk[DRAFT], kept('own')], [words, [`barkbot.own.ada.${A.o.thisPage()}`]], 'control: only there'); await shut(A, B);
  const C = await open(); assert.deepEqual([times(C, A_HAS), times(C, words)], [1, 1], C.m.box.text);
});
