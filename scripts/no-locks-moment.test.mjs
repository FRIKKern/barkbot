// Two tabs in a browser without locks (plain http from another machine), or that refuses them. What may have gone from one is said in the other, also when it was emptied
// there first and the one that sent it is killed. And words written on under a picture in the same moment as another tab takes and sends the older ones are kept: a load
// gives them. The real page, viewer, box and stores, with no browser (lib/viewer-page.mjs).
import assert from 'node:assert/strict';
import {after, beforeEach, test} from 'node:test';
import {W, reset, server, tick} from './lib/tabs.mjs';
import {full, roomy} from './lib/kept-orders.mjs';
import {person} from './lib/viewer-page.mjs';

const real = Date.now, alive = setInterval(() => {}, 1000);
let off = 0;
Date.now = () => real() + off;
after(() => clearInterval(alive));
beforeEach(() => { reset(); off = 0; });
const Q = 'what is this drawn on', MORE = `${Q}, and by whom`, D = 'to the bot', MIN = 70_000, HOUR = 3600_000, MAY = /may have been sent/;
const LOCKS = {'with locks': false, 'without locks': true, 'with locks refused': 'refused'}, NONE = ['without locks', 'with locks refused'];
const words = (me) => me.box.text.split('\n').filter(Boolean).sort();
const holds = (me, all, why) => assert.deepEqual(words(me), [...all].sort(), why);
const start = async (locks, ses) => { W.nolocks = LOCKS[locks]; const me = await person({ses}); await me.rest(); return me; };
const again = async (me, killed) => { const next = await me.again(killed); await next.rest(10); return next; };
const settled = async (...all) => { for (const me of all) await me.rest(15); };
const back = async (me) => { await me.open('bo'); await me.open('ada'); };
/** An answer that is given when the test says so, or never. */
const waits = () => { let go; const it = new Promise((ok) => { go = ok; }); server.next = [() => it]; return go; };

// ── Emptied in tab 2, and then sent from tab 1 ──
/** Tab 1 has a draft and is quiet; tab 2 shows it, and its person empties it there. */
const emptied = async (locks) => { const A = await start(locks); await A.type(Q); off += MIN; const B = await start(locks); holds(B, [Q]); await B.type(''); await B.rest(20); return {A, B}; };
for (const locks of NONE) {
  for (const draft of [false, true]) test(`tab 1 is killed as it sends: tab 2 says that it may have been sent${draft ? ', beside what is written there' : ''}; ${locks}`, async () => {
    const {A, B} = await emptied(locks); if (draft) await B.type(D);
    waits(); await A.enter(false); await settled(A, B); assert.equal(server.asked.length, 1, 'it is on its way'); A.gone(true); off += MIN;
    await back(B); holds(B, draft ? [D, Q] : [Q]); assert.match(B.box.line ?? '', MAY);
    await back(B); holds(B, draft ? [D, Q] : [Q], 'once'); assert.match(B.box.line ?? '', MAY); assert.equal(server.asked.length, 1, 'nothing is sent by itself');
    const C = await again(B); holds(C, draft ? [D, Q] : [Q], 'loaded'); assert.match(C.box.line ?? '', MAY); await C.type(''); await C.rest(20); await back(C); holds(C, [], 'emptied'); C.gone();
  });
  test(`the same, and it had gone: sent again from tab 2 it runs once; ${locks}`, async () => {
    const {A, B} = await emptied(locks); server.next = ['lost']; server.ms = 20; await A.enter(false); await A.rest(5); await tick(); await new Promise((r) => setTimeout(r, 40)); server.ms = 0; A.gone(true); off += MIN;
    await back(B); if (words(B).length) { assert.match(B.box.line ?? '', MAY); await B.enter(); await settled(B); } assert.equal(server.ran.length, 1); B.gone();
  });
  test(`three tabs: the one that emptied it says so too, and the third; ${locks}`, async () => {
    const {A, B} = await emptied(locks); waits(); await A.enter(false); await settled(A, B); A.gone(true); off += MIN; await back(B); holds(B, [Q]); assert.match(B.box.line ?? '', MAY); const C = await start(locks); holds(C, [Q]); B.gone(); C.gone();
  });
  test(`it is on its way still, and tab 1 is open: tab 2 has nothing, and nothing once it is taken; ${locks}`, async () => {
    const {A, B} = await emptied(locks), go = waits(); await A.enter(false); await settled(A, B); off += 30_000; await back(B); holds(B, []); go('ok'); await settled(A, B); off += MIN; await back(B); holds(B, []); A.gone(true); await back(B); holds(B, []); assert.equal(server.ran.length, 1); B.gone();
  });
  test(`taken, and then tab 1 is killed: nothing comes; ${locks}`, async () => { const {A, B} = await emptied(locks); await A.enter(); await settled(A, B); A.gone(true); off += MIN; await back(B); holds(B, []); const C = await again(B); holds(C, []); C.gone(); });
  test(`no answer, it stands in tab 1's box, and tab 1 is killed: tab 2 says so, as before; ${locks}`, async () => {
    const {A, B} = await emptied(locks); server.next = ['lost']; await A.enter(); await settled(A, B); assert.match(A.box.line ?? '', MAY); A.gone(true); off += MIN; await back(B); holds(B, [Q]); assert.match(B.box.line ?? '', MAY); B.gone();
  });
  test(`never sent, and tab 1 is killed: it does not come back before a day has gone, as before; ${locks}`, async () => {
    const {A, B} = await emptied(locks); A.gone(true); for (const h of [0, 1, 10]) { off += MIN + h * HOUR; await back(B); holds(B, []); } off += 25 * HOUR; await back(B); holds(B, [Q]); B.gone();
  });
}
test('with locks: tab 2 says so at once, as before', async () => {
  const A = await start('with locks'); await A.type(Q); const B = await start('with locks'); holds(B, [Q]); await B.type(''); await B.rest(20); waits(); await A.enter(false); await settled(A, B); A.gone(true); await back(B); holds(B, [Q]); assert.match(B.box.line ?? '', MAY); B.gone();
});

// ── Written on under the picture as tab 2 takes the words ──
/** Tab 1 was quiet for over a minute, and hears late: tab 2 opens the bot and has the words, and tab 1 writes on before it knows. */
const moment = async (locks, draft) => {
  const A = await start(locks); await A.look(['north']); if (draft) await A.type(draft); await A.ask(Q); off += MIN; W.lag.add(A.t); const B = await start(locks); assert.ok(words(B).includes(Q)); await A.ask(MORE); assert.equal(A.viewer.text, MORE); return {A, B};
};
const hears = (A) => { W.lag.delete(A.t); W.deliver(A.t); };
const has = (me, text, n = 1) => { assert.equal(words(me).filter((x) => x === text).length, n, `${text}: ${JSON.stringify(words(me))}`); };
for (const locks of NONE) {
  for (const killed of [false, true]) for (const heard of [true, false]) test(`tab 2 sends the older words, and tab 1 is ${killed ? 'killed' : 'loaded'}${heard ? '' : ' before it hears'}: its words are there, with their picture; ${locks}`, async () => {
    const {A, B} = await moment(locks); await B.enter(); if (heard) hears(A), await settled(A, B); assert.equal(A.viewer.text, MORE); B.gone();
    let C = await again(A, killed); if (killed && !words(C).length) off += MIN, C = await again(C), off += MIN, await back(C); // it said nothing as it went
    holds(C, [MORE]); assert.deepEqual(C.box.pictures, ['north.png north']); assert.deepEqual(server.ran.map((x) => x.content), [Q]);
    await C.enter(); await C.rest(15); assert.deepEqual(server.ran.map((x) => x.content), [Q, MORE]); holds(C, []); C.gone(); off += 25 * HOUR; const E = await person(); await E.rest(10); holds(E, [], 'a day later'); E.gone();
  });
  test(`tab 1 goes to another bot instead: they come into its own box; ${locks}`, async () => { const {A, B} = await moment(locks); await B.enter(); hears(A); await settled(A, B); B.gone(); await A.shut(); has(A, MORE); await back(A); holds(A, [MORE]); A.gone(); });
  test(`with a draft in tab 1's own box: both are there; ${locks}`, async () => { const {A, B} = await moment(locks, D); await B.enter(); hears(A); await settled(A, B); B.gone(); const C = await again(A); has(C, MORE); has(C, D); C.gone(); });
  test(`tab 2 is refused: tab 1 has what it wrote, and tab 2 what it has, with its picture, also loaded; ${locks}`, async () => {
    const {A, B} = await moment(locks); server.next = ['refuse']; await B.enter(); hears(A); await settled(A, B); holds(B, [Q]); const B2 = await again(B); has(B2, Q); assert.equal(B2.box.pictures.length, 1); const C = await again(A); has(C, MORE); C.gone(); B2.gone();
  });
  test(`tab 2 sends nothing, and is loaded: it has its words and their picture still; ${locks}`, async () => {
    const {A, B} = await moment(locks); hears(A); await settled(A, B); const B2 = await again(B); has(B2, Q); assert.equal(B2.box.pictures.length, 1); assert.equal(A.viewer.text, MORE); B2.gone(); A.gone();
  });
  test(`tab 1 sends what it wrote, with all of the older words: they do not stand in tab 2 as unsent, as before; ${locks}`, async () => { const {A, B} = await moment(locks); hears(A); await A.send(); await settled(A, B); assert.deepEqual(server.ran.map((x) => x.content), [MORE]); holds(B, []); A.gone(); const C = await again(B); holds(C, []); C.gone(); });
  test(`tab 1 writes something else and sends it: what tab 2 has stays; ${locks}`, async () => { const {A, B} = await moment(locks); await A.ask(D); hears(A); await A.send(); await settled(A, B); assert.deepEqual(server.ran.map((x) => x.content), [D]); holds(B, [Q]); A.gone(); const C = await again(B); holds(C, [Q]); C.gone(); });
  test(`tab 1 empties what it wrote: it does not come back; ${locks}`, async () => { const {A, B} = await moment(locks); await B.enter(); hears(A); await A.ask(''); await settled(A, B); B.gone(); const C = await again(A); holds(C, []); C.gone(); off += 25 * HOUR; const E = await person(); await E.rest(10); holds(E, []); E.gone(); });
  test(`no other tab is there: after a pause the words stand once; ${locks}`, async () => {
    const A = await start(locks); await A.look(['north']); let text = Q; await A.ask(text); for (const pause of [MIN, 1000, 55_000, 61_000, HOUR]) { off += pause; text += ' more'; await A.ask(text); } const C = await again(A); holds(C, [text]); assert.equal(C.box.pictures.length, 1); assert.equal(Object.keys(W.disk).filter((k) => k.startsWith('barkbot.out.')).length, 1); C.gone();
  });
  test(`tab 1 writes on just before the minute is over, and tab 2 takes the words just after, before it hears: they are there; ${locks}`, async () => {
    const A = await start(locks), B = await start(locks); await B.open('bo'); await A.look(['north']); await A.ask(Q); off += 55_000; W.lag.add(B.t); await A.ask(MORE); off += 8000; await B.open('ada'); holds(B, [Q]); hears(B); await settled(A, B); await B.enter(); await settled(A, B); B.gone(); const C = await again(A); holds(C, [MORE]); C.gone();
  });
  test(`a full storage, and words are taken out after a pause: what stands there is what a load gives; ${locks}`, async () => {
    const A = await start(locks); await A.look(['north']); await A.ask(MORE); off += MIN; full(0); await A.ask(Q); roomy(); const C = await again(A); holds(C, [Q]); assert.equal(C.box.pictures.length, 1); C.gone();
  });
  test(`tab 1 writes on in any moment while tab 2 is opening: its words are there; ${locks}`, async () => {
    for (let n = 0; n < 40; n++) {
      reset(); off += 48 * HOUR; const A = await start(locks); await A.look(['north']); await A.ask(Q); off += MIN;
      const opens = person({settle: false}); while (W.tabs.at(-1) === A.t || !W.tabs.at(-1).o) await tick(1);
      await tick(n); await A.ask(MORE, true); const B = await opens; await settled(B); B.gone(true); const C = await again(A); has(C, MORE); C.gone();
    }
  });
}
for (const locks of Object.keys(LOCKS)) test(`a letter more is one write to the same row, after a look for room; ${locks}`, async () => {
  const A = await start(locks); await A.look(['north']); await A.ask(Q); const all = [], row = () => Object.keys(W.disk).filter((k) => k.startsWith('barkbot.out.')), was = row(); W.quota = (k) => { all.push(k); return false; };
  for (let i = 1; i <= 5; i++) { off += locks === 'with locks' ? HOUR : 40_000; await A.ask(`${Q}${'!'.repeat(i)}`); }
  assert.deepEqual(all, Array(5).fill(['barkbot.room', was[0]]).flat()); assert.deepEqual(row(), was); A.gone();
});
