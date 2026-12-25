// In a browser that is nearly full, a message sent from one tab does not go on standing in another as if it was not sent, to be sent twice (app/src/chat/own-draft.ts `tellSent`).
// A copy of its words has the last room while it is on its way, so the notes that tell the other tab are refused, and are written once that copy is gone. `room`: the letters the browser takes yet.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, close, reset, server, sleep, tick, writer } from './lib/tabs.mjs';
import { person } from './lib/viewer-page.mjs';
import { LONG, full, roomy } from './lib/kept-orders.mjs';

const alive = setInterval(() => {}, 1000), now = Date.now; let off = 0; Date.now = () => now() + off; after(() => { clearInterval(alive); Date.now = now; });
const MIN = 70_000, SHORT = 'the keys to the door', Q = 'what is this drawn on', SAID = /This was sent from another tab\. Look in the conversation/;
const rest = async (...all) => { for (const t of all) await t.rest(10); };
const pictures = async (me, f) => { [...me.t.root.all.values()].find((c) => c.name === 'Composer' && !(c.up?.id ?? '').includes('Viewer')).slots[3].set(f); await me.rest(8); };
const start = (locks = false) => { roomy(); reset(); off = 0; W.nolocks = locks; };
/** The words stand in A, as a person has them there: by themselves, under a picture, or beside a file that came back by itself in a browser that had no room to say whose it was. */
const BOXES = {
  'words': async (words) => { const A = await person(); await A.type(words); return A; },
  'words under a picture': async (words) => { const A = await person(); await A.look(['north']); await A.ask(words); await A.shut(); return A; },
  'words beside a file that came back': async (words) => {
    let A = await person(); await A.look(['north']); await A.ask(Q); await A.shut(); server.next = ['lost']; await A.enter(); await rest(A); const C = await person(); await rest(C);
    W.quota = (k) => k.startsWith('barkbot.own.'); await C.type(`${Q}, and by whom`); await rest(C); A.gone(); await sleep(5); await C.type(''); await pictures(C, () => []); await rest(C, C, C); C.gone(); roomy(); off += MIN;
    A = await person(); await rest(A, A); assert.equal(A.box.pictures.length, 1, 'the file came back'); await A.type(words); return A;
  },
};
/** A has the words, B is opened and has them too, the browser is nearly full, and they are sent from B. */
const sent = async (box, words, room) => { const A = await BOXES[box](words); await rest(A); off += MIN; const B = await person(); await rest(A, B); assert.equal(B.box.text, words, 'B has them too'); const before = server.ran.length; full(room); await B.enter(); await rest(A, B, A); assert.equal(server.ran.length, before + 1, 'they went'); return { A, B }; };
/** They are not in A any more, or it says that they went; and the next tab has nothing of them. */
const went = async ({ A, B }, killed, why) => {
  if (A.box.text || A.box.pictures.length) assert.match(A.box.line ?? '', SAID, `${why}: they stand in A as unsent`);
  for (const t of [A, B]) t.gone(killed); await sleep(10); roomy(); off += MIN; const N = await person(); await rest(N); assert.deepEqual([N.box.text, N.box.pictures, N.box.line], ['', [], null], `${why}: the next tab`); N.gone();
};

test('words beside a file that came back, 400 letters left, sent from the other tab: they leave the first', async () => { start(); const both = await sent('words beside a file that came back', SHORT, 400); assert.equal(both.A.box.text, ''); await went(both, true, 'room 400'); });
for (const box of Object.keys(BOXES)) for (const [name, words] of [['few', SHORT], ['many', `${LONG} ${LONG}`]]) for (const at of [0, 300]) test(`${box}, ${name}, ${at} to ${at + 280} letters left: sent from one tab they stand as unsent in no other`, async () => {
  for (let room = at; room < at + 300; room += 20) { start(); await went(await sent(box, words, room), room % 40 === 0, `room ${room}`); }
});
for (const mode of [true, 'refused']) test(`the same with ${mode === true ? 'no locks' : 'locks refused'}`, async () => { for (const box of Object.keys(BOXES)) for (const room of [0, 60, 130, 200, 260, 400, 480]) { start(mode); await went(await sent(box, SHORT, room), true, `${box}, room ${room}`); } });

const FILE = { id: 'f', name: 'f.txt', size: '3B', data: 'bm8=' }, open = async () => { const t = await writer('ada'); await tick(); await sleep(10); return t; };
test('words and a file from the computer: the same, at all sizes', async () => {
  for (let room = 0; room <= 600; room += 20) {
    start(); const A = await open(); A.write(SHORT, [FILE]); await sleep(15); const B = await open(); assert.deepEqual([B.m.box.text, B.m.box.files.length], [SHORT, 1]); full(room); await B.send('ok'); await sleep(20);
    if (A.m.box.text || A.m.box.files.length) assert.match(A.says() ?? '', SAID, `room ${room}`);
    close(A, true); close(B, true); await sleep(10); roomy(); const N = await open(); await sleep(10); assert.equal(N.m.box.text, '', `room ${room}: the next tab`);
    if (N.m.box.files.length) assert.match(N.says() ?? '', /A file you took out or sent may have come back\./, `room ${room}: the file in the next tab`); close(N);
  }
});

const NOTES = (k) => /^barkbot\.(went|old|out)\./.test(k); // the browser takes all but what tells other tabs
test('told late, nothing that was written on in the other tab since goes', async () => {
  for (const box of ['words', 'words under a picture']) {
    start(); const A = await BOXES[box](SHORT); await rest(A); off += MIN; const B = await person(); await rest(A, B); W.quota = NOTES; await B.enter(); await rest(A, B); const more = `${SHORT}, and the lamp`, its = A.box.pictures;
    assert.equal(A.box.text, SHORT, 'not told yet'); await A.type(more); await rest(A); roomy(); await B.type('hello'); await rest(B, A); assert.deepEqual([A.box.text, A.box.pictures], [more, its]);
    for (const t of [A, B]) t.gone(); await sleep(10); off += MIN; const N = await person(); await rest(N); assert.ok(N.box.text.includes('and the lamp') && N.box.text.includes('hello'), N.box.text); assert.equal(N.box.pictures.length, its.length);
  }
});
test('told late, as its person writes the next thing: the first tab lets go of the words, and the next words stay', async () => {
  start(); const A = await BOXES['words under a picture'](SHORT); await rest(A); const B = await person(); await rest(A, B); W.quota = NOTES; await B.enter(); await rest(A, B); assert.equal(A.box.text, SHORT, 'not told yet');
  roomy(); await B.type('hello'); await rest(B, A); assert.deepEqual([A.box.text, A.box.pictures, B.box.text], ['', [], 'hello']); for (const t of [A, B]) t.gone(true); await sleep(10); off += MIN; const N = await person(); await rest(N); assert.deepEqual([N.box.text, N.box.pictures], ['hello', []]);
});
test('told late, a picture that the other tab has beside words it had no room for stays', async () => {
  start(); const A = await BOXES['words under a picture'](SHORT); await rest(A); off += MIN; const B = await person(); await rest(A, B); W.quota = NOTES; await B.enter(); await rest(A, B); assert.equal(A.box.text, SHORT, 'not told yet');
  const none = (k) => /^barkbot\.(own|out|draft)/.test(k); W.quota = (k) => none(k) || NOTES(k); await A.type(`${SHORT}, and the lamp`); await rest(A); assert.match(A.box.line, /can't keep what you write/); W.quota = none; await B.type('hello'); await rest(B, A); assert.deepEqual([A.box.text, A.box.pictures.length], [`${SHORT}, and the lamp`, 1]);
  for (const t of [A, B]) t.gone(); await sleep(10); roomy(); off += MIN; const N = await person(); await rest(N); assert.equal(N.box.pictures.length, 1);
});
test('told late, with room only for the word that it was taken: the words and the picture leave the other tab, and neither comes back', async () => {
  start(); const A = await BOXES['words under a picture'](SHORT); await rest(A); off += MIN; const B = await person(); await rest(A, B); W.quota = NOTES; await B.enter(); await rest(A, B); assert.equal(A.box.text, SHORT, 'not told yet');
  W.quota = (k) => /^barkbot\.(old|out)\./.test(k); await B.type('hello'); await rest(B, A); assert.deepEqual([A.box.text, A.box.pictures], ['', []]); for (const t of [A, B]) t.gone(true); await sleep(10); roomy(); off += MIN; const N = await person(); await rest(N); assert.deepEqual([N.box.text, N.box.pictures], ['hello', []]);
});
test('told late, that a later version was sent: the words it was written on from say so', async () => {
  start(); const A = await BOXES.words(SHORT); await rest(A); off += MIN; const B = await person(); await rest(A, B); await B.type(`${SHORT}, and the lamp`); await rest(A, B); W.quota = (k) => /^barkbot\.(old|part)\./.test(k); await B.enter(); await rest(A, B); assert.equal(A.box.text, SHORT); assert.equal(A.box.line, null, 'not told yet');
  roomy(); await B.type('hello'); await rest(B); await B.type(''); await rest(B, A); for (const t of [B, A]) t.gone(); await sleep(10); off += MIN; const N = await person(); await rest(N); assert.equal(N.box.text, SHORT); assert.match(N.box.line ?? '', /A later version of this was sent\. Look in the conversation/);
});
test('told late, a picture that stands in the box again stays', async () => {
  start(); const A = await BOXES['words under a picture'](SHORT); await rest(A); off += MIN; const B = await person(); await rest(A, B); W.quota = NOTES; await B.enter(); await rest(A, B); await A.type(`${SHORT}, and the lamp`); await rest(A);
  await B.open('bo'); await B.open('ada'); await rest(B); assert.equal(B.box.pictures.length, 1, 'B shows what A wrote on'); await B.type(`${SHORT}, and the lamp, please`); await rest(B, A);
  await A.type(''); await pictures(A, () => []); await rest(A, B); A.gone(); roomy(); await B.type(`${SHORT}, and the lamp, please do`); await rest(B, B); B.gone(true); await sleep(10); off += MIN;
  const N = await person(); await rest(N); assert.deepEqual([N.box.text, N.box.pictures.length], [`${SHORT}, and the lamp, please do`, 1]);
});
