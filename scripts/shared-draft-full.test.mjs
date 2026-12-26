// A browser with little room left, and one bot open in two tabs. B's words have no place but the draft that all tabs share, and A's draft is named there, as A wrote last: B says nothing,
// as its words are in the storage, so the next tab has to have them (app/src/chat/draft-kept.ts `keepId`, `write`). By hand, on lib/tabs.mjs: the real modules, a box for each tab.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, server, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const alive = setInterval(() => {}, 1000); after(() => clearInterval(alive));
const A_HAS = 'w1. w3. w10.', B_HAS = 'w1. w4. w7. w9.', MAY = /may have been sent/;
// Ids as long in each run: a row also says the first four letters of its page's as a number, here always of five digits.
let made = 0; crypto.randomUUID = () => { const n = ++made; return `${(0x4000 + (n * 37) % 0xb000).toString(16)}${(n % 0x10000).toString(16).padStart(4, '0')}-0000-4000-a000-${n.toString(16).padStart(12, '0')}`; };
const quiet = async () => { await sleep(10); await tick(); };
const open = async () => { const t = await writer('ada'); await quiet(); return t; };
const shut = async (...tabs) => { for (const t of tabs) { close(t); await tick(); } };
/** Whether the line stands over this tab's box that the browser can't keep what is in it. */
const says = async (t) => (await import(new URL(`../app/src/chat/own-draft.ts?page=${t.n}`, import.meta.url).href)).notKept('ada');
const used = (o) => Object.keys(o).reduce((n, k) => n + k.length + o[k].length, 0);
/** The browser takes so many letters more than it has now, from all tabs together. */
const room = (left) => { const max = used(W.disk) + left; W.quota = (k, v, t) => used(t.ls) - (Object.hasOwn(t.ls, k) ? k.length + t.ls[k].length : 0) + k.length + v.length > max; };
/** A writes, the browser has room for `left` letters more, B opens and writes on, and then A does. */
const both = async (left) => { reset(); const A = await open(); A.write('w1.'); await quiet(); room(left); const B = await open(); assert.equal(B.m.box.text, 'w1.', 'control: shown'); B.write(B_HAS); await quiet(); A.write(A_HAS); await quiet(); return { A, B }; };
const onlyShared = (B, why) => assert.deepEqual([W.disk['barkbot.draft.ada'], Object.keys(W.disk).filter((k) => k.startsWith('barkbot.out.') || k === `barkbot.own.ada.${B.o.thisPage()}`)], [B_HAS, []], `control, ${why}: B's words stand in the shared draft only`);
const times = (t, words) => t.m.box.text.split('\n').filter((x) => x === words).length;
const once = (t, why) => assert.deepEqual([times(t, A_HAS), times(t, B_HAS), t.m.box.text.split('\n').length], [1, 1, 2], `${why}: ${JSON.stringify(t.m.box.text)}`);

for (const left of [0, 48, 102, 150, 198]) test(`room for ${left} letters more, B sends and hears no answer: what a tab does not say is not kept, the next tab has`, async () => {
  const { A, B } = await both(left); await B.send('drop'); await quiet(); assert.equal(B.m.box.text, B_HAS); assert.match(B.says(), MAY);
  const kept = [await says(A), await says(B)].map((x) => !x); await shut(A, B); const C = await open();
  for (const [i, words] of [A_HAS, B_HAS].entries()) if (kept[i]) assert.ok(C.m.box.text.includes(words), `${words} is gone and nothing was said, box ${JSON.stringify(C.m.box.text)}`);
});
for (const left of [102, 150]) test(`room for ${left}, no answer: the next tab has the words of both and says that they may have been sent, and so does each tab after it, with nothing twice`, async () => {
  const { A, B } = await both(left); await B.send('drop'); await quiet(); onlyShared(B, left); await shut(A, B);
  for (const n of ['the next', 'the second', 'the third']) { const t = await open(); once(t, n); assert.match(t.says() ?? '', MAY, n); assert.equal(await says(t), false, n); await shut(t); }
});
test('B is closed with its message on its way: the next tab has the words of both, and says that they may have been sent', async () => {
  const { A, B } = await both(102); server.next = [() => new Promise(() => {})]; void B.send('ok'); await sleep(40); assert.equal(server.asked.length, 1, 'control: asked'); onlyShared(B, 'on its way'); await shut(B, A);
  const C = await open(); once(C, 'the next'); assert.match(C.says() ?? '', MAY);
});
test('A stays open: the next tab has B\'s words, A has its own, and when all are closed the one after has both', async () => {
  const { A, B } = await both(102); await B.send('drop'); await quiet(); onlyShared(B, 'A open'); await shut(B); const C = await open();
  assert.equal(C.m.box.text, B_HAS); assert.match(C.says() ?? '', MAY); assert.equal(A.m.box.text, A_HAS); assert.equal(await says(A), false); await shut(C, A); once(await open(), 'the one after');
});
test('B\'s message is taken: its words are in no later tab, and A\'s are, with no word that they may have been sent', async () => {
  for (const left of [102, 414]) { const { A, B } = await both(left); await B.send('ok'); await quiet(); assert.equal(server.ran.length, 1); await shut(A, B); const C = await open(); assert.equal(C.m.box.text, A_HAS, `room ${left}`); assert.doesNotMatch(C.says() ?? '', MAY); }
});
// On the other side of the limit it was right before too.
for (const left of [240, 330, 414]) {
  test(`room for ${left}, no answer: nothing is said of the browser, and the next tab has the words of both`, async () => {
    const { A, B } = await both(left); await B.send('drop'); await quiet(); assert.deepEqual([await says(A), await says(B)], [false, false]); await shut(A, B); const C = await open(); once(C, 'the next'); assert.match(C.says() ?? '', MAY);
  });
  test(`room for ${left}, and B only writes on: nothing is said, and the next tab has the words of both`, async () => {
    const { A, B } = await both(left); B.write(`${B_HAS} w11.`); await quiet(); assert.deepEqual([await says(A), await says(B)], [false, false]); await shut(A, B);
    const C = await open(); assert.ok([A_HAS, `${B_HAS} w11.`].every((x) => times(C, x) === 1), C.m.box.text); assert.doesNotMatch(C.says() ?? '', MAY);
  });
}
test('room enough: each tab has a row of its own, and nothing is said of the browser at any time', async () => {
  const { A, B } = await both(100_000), all = async () => assert.deepEqual([await says(A), await says(B)], [false, false]);
  await all(); await B.send('drop'); await all(); await quiet(); await all(); await shut(A, B); once(await open(), 'the next');
});
