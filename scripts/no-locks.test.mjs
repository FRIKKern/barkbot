// A browser without locks (plain http from another machine), or that refuses them: nothing untrue is said of another tab, and words that were sent from under
// a picture do not stand in another tab as unsent. The real page, viewer, box and stores, with no browser (lib/viewer-page.mjs). With locks it is as before.
import assert from 'node:assert/strict';
import {after, beforeEach, test} from 'node:test';
import {W, reset, server, sleep} from './lib/tabs.mjs';
import {person} from './lib/viewer-page.mjs';

const real = Date.now, alive = setInterval(() => {}, 1000);
let off = 0;
Date.now = () => real() + off;
after(() => clearInterval(alive));
beforeEach(() => { reset(); off = 0; });
const Q = 'what is this drawn on', MORE = `${Q}, and by whom`, D = 'to the bot', MIN = 70_000, HOUR = 3600_000;
const OTHER = /Some of this was written in another tab/, SENT = /^This was sent from another tab\./, LATER = /^A later version of this was sent\./, REFUSED = /was not sent/, MAY = /may have been sent/;
const LOCKS = {'with locks': false, 'without locks': true, 'with locks refused': 'refused'}, NONE = ['without locks', 'with locks refused'];
const words = (me) => me.box.text.split('\n').filter(Boolean).sort();
const holds = (me, all, why) => assert.deepEqual(words(me), [...all].sort(), why);
const start = async (locks, ses) => { W.nolocks = LOCKS[locks]; const me = await person({ses}); await me.rest(); return me; };
const again = async (me, killed) => { const next = await me.again(killed); await next.rest(10); return next; };
const settled = async (...all) => { for (const me of all) await me.rest(15); };

// ── One tab's own words are not another tab's ──
for (const locks of Object.keys(LOCKS)) {
  for (const killed of [false, true]) for (const how of ['not sent', 'refused']) for (const late of [0, MIN]) test(`words under a picture (${how}) beside a draft, one tab, ${killed ? 'killed' : 'loaded'}${late ? ', over a minute on' : ''}: nothing of another tab; ${locks}`, async () => {
    const A = await start(locks); await A.type(D); await A.look(['north']); await A.ask(Q);
    if (how === 'refused') { server.next = ['refuse']; await A.send(); }
    off += late; let B = await again(A, killed);
    // Killed, it said nothing as it went: for a minute it may be open still, as before.
    if (killed && !late && LOCKS[locks]) off += MIN, B = await again(B), off += MIN, await B.open('bo'), await B.open('ada');
    holds(B, [D, Q]); assert.doesNotMatch(B.box.line ?? '', OTHER); if (how === 'refused') assert.match(B.box.line ?? '', REFUSED); B.gone();
  });
  test(`the same, left and shown again before it is loaded; ${locks}`, async () => {
    const A = await start(locks); await A.type(D); await A.look(['north']); await A.ask(Q);
    A.t.fire('pagehide', {persisted: true}); await sleep(5); A.t.fire('pageshow', {persisted: true}); await sleep(5);
    const B = await again(A); holds(B, [D, Q]); assert.doesNotMatch(B.box.line ?? '', OTHER); B.gone();
  });
  test(`words truly from another tab still say so: a draft of one tab and words under a picture of another; ${locks}`, async () => {
    const A = await start(locks); await A.type(D); const B = await start(locks); await B.type(''); await B.look(['north']); await B.ask(Q);
    A.gone(); B.gone(); const C = await start(locks); holds(C, [D, Q]); assert.match(C.box.line ?? '', OTHER); C.gone();
  });
}

// ── Words another tab took from under a picture, and that then went ──
/** Tab A has words under a picture and is quiet for over a minute; tab B opens the bot and has them. */
const taken = async (locks, before = async () => {}) => {
  const A = await start(locks); await A.look(['north']); await before(A); await A.ask(Q); off += MIN; const B = await start(locks); holds(B, [Q], 'the other tab has them'); return {A, B};
};
const nothing = async (B, ran = 1) => {
  holds(B, [], 'nothing stands as unsent'); assert.equal(B.box.line, null); assert.deepEqual(B.box.pictures, []);
  await B.open('bo'); await B.open('ada'); holds(B, [], 'to another bot and back'); const C = await again(B); holds(C, [], 'loaded'); C.gone(); off += 25 * HOUR; const E = await person(); await E.rest(10); holds(E, [], 'a day later'); E.gone(); assert.equal(server.ran.length, ran);
};
for (const locks of NONE) {
  test(`sent and taken: they leave the other tab, as from the bot's own box; ${locks}`, async () => { const {A, B} = await taken(locks); await A.send(); await settled(A, B); A.gone(); await nothing(B); });
  test(`the bot's own box does the same today; ${locks}`, async () => {
    const A = await start(locks); await A.type(Q); off += MIN; const B = await start(locks); holds(B, [Q]); await A.enter(); await settled(A, B); A.gone(); await nothing(B);
  });
  test(`refused first, and then taken: they stay in both till then; ${locks}`, async () => {
    const {A, B} = await taken(locks); server.next = ['refuse']; await A.send(); await settled(A, B); holds(B, [Q], 'refused, they stay'); assert.equal(A.viewer.text, Q); await A.send(); await settled(A, B); A.gone(); await nothing(B);
  });
  test(`refused, emptied by hand, written anew and sent: what the other tab has stays; ${locks}`, async () => {
    const {A, B} = await taken(locks); server.next = ['refuse']; await A.send(); await A.ask(''); await A.ask(Q); await A.send(); await settled(A, B); assert.equal(server.ran.length, 1); holds(B, [Q]); A.gone(); B.gone();
  });
  test(`refused, written on, quiet again, and sent: the longer words leave the other tab; ${locks}`, async () => {
    const A = await start(locks); await A.look(['north']); await A.ask(Q); server.next = ['refuse']; await A.send(); await A.ask(MORE); off += MIN; const B = await start(locks); holds(B, [MORE]); await A.send(); await settled(A, B); A.gone(); await nothing(B);
  });
  test(`no answer: they stay, and the box says that they may have gone; ${locks}`, async () => {
    const {A, B} = await taken(locks); server.next = ['lost']; await A.send(); await settled(A, B); holds(B, [Q]); assert.match(A.viewer.line ?? '', MAY); A.gone(true); const C = await again(B); assert.ok(words(C).includes(Q)); C.gone();
  });
  test(`the viewer is closed, and they are sent from the bot's box; ${locks}`, async () => { const {A, B} = await taken(locks); await A.shut(); holds(A, [Q]); await A.enter(); await settled(A, B); A.gone(); await nothing(B); });
  test(`the same words about the same picture, typed by the person in the other tab: its own, they stay; ${locks}`, async () => {
    const A = await start(locks), B = await start(locks); await A.look(['north']); await A.ask(Q); await B.look(['north']); await B.ask(Q); await B.shut(); holds(B, [Q]);
    await A.send(); await settled(A, B); holds(B, [Q]); assert.equal(B.box.pictures.length, 1); A.gone(); const C = await again(B); holds(C, [Q]); assert.equal(C.box.pictures.length, 1); C.gone();
  });
  test(`the other tab has them from the first, and its person writes on and back to just the same: its own by then, they stay; ${locks}`, async () => {
    const {A, B} = await taken(locks); await B.type(`${Q} today`); await B.type(Q); await A.send(); await settled(A, B); holds(B, [Q]); assert.equal(B.box.pictures.length, 1); A.gone(); const C = await again(B); holds(C, [Q]); C.gone();
  });
  test(`written on in the other tab: that stays, with its picture; ${locks}`, async () => {
    const {A, B} = await taken(locks); await B.type(`${Q} today`); await A.send(); await settled(A, B); holds(B, [`${Q} today`]); assert.equal(B.box.pictures.length, 1); A.gone(); const C = await again(B); holds(C, [`${Q} today`]); assert.equal(C.box.pictures.length, 1); C.gone();
  });
  test(`written on under the picture and sent: the other tab keeps the older words, as from the bot's own box; ${locks}`, async () => {
    const {A, B} = await taken(locks); await A.ask(MORE); await A.send(); await settled(A, B); holds(B, [Q]); assert.equal(B.box.pictures.length, 1); A.gone(); const C = await again(B); holds(C, [Q]); C.gone();
  });
  test(`the same words about another picture are sent: the other tab keeps its own; ${locks}`, async () => {
    const A = await start(locks); await A.look(['north', 'south']); await A.ask(Q); off += MIN; const B = await start(locks); await A.step(1); if (A.viewer.text !== Q) await A.ask(Q); await A.send(); await settled(A, B); assert.equal(server.ran.length, 1); holds(B, [Q]); assert.deepEqual(B.box.pictures, ['north.png north']); A.gone(); B.gone();
  });
  test(`emptied under the picture, written anew and sent: what the other tab has stays; ${locks}`, async () => {
    const {A, B} = await taken(locks); await A.ask(''); await A.ask(Q); await A.send(); await settled(A, B); holds(B, [Q]); A.gone(); B.gone();
  });
  for (const third of [false, true]) for (const where of ['on another bot', 'loaded on another bot', 'here']) test(`the other tab is ${where}${third ? ', and a third has the bot open' : ''}: they leave it, and do not come back; ${locks}`, async () => {
    let {A, B} = await taken(locks); const C = third && await start(locks);
    if (where !== 'here') await B.open('bo');
    if (where.startsWith('loaded')) B = await again(B);
    await A.send(); await settled(A, B, ...(C ? [C] : [])); if (C) holds(C, [], 'the third'); A.gone(); if (C) C.gone();
    if (where !== 'here') await B.open('ada');
    await nothing(B);
  });
  test(`the other tab was killed as they went: loaded again it has none of them; ${locks}`, async () => { const {A, B} = await taken(locks); B.gone(true); await A.send(); await A.rest(20); A.gone(); const C = await person({ses: B.t.ses}); await C.rest(10); await nothing(C); });
  test(`quiet for less than a minute: no other tab has them, and they are sent once; ${locks}`, async () => {
    const A = await start(locks); await A.look(['north']); await A.ask(Q); off += 20_000; const B = await start(locks); holds(B, []); await A.send(); await settled(A, B); A.gone(); await nothing(B);
  });
  test(`a tab made from the first, with the same session: they leave it; ${locks}`, async () => {
    const A = await start(locks); await A.look(['north']); await A.ask(Q); off += MIN; const B = await start(locks, new Map(A.t.ses)); await A.send(); await settled(A, B); A.gone(); await nothing(B);
  });
}
test('with locks: no other tab has them, and nothing more is written of them as they go', async () => {
  const A = await start('with locks'); await A.look(['north']); await A.ask(Q); off += MIN; const B = await start('with locks'); holds(B, []); await A.send(); await settled(A, B);
  assert.equal(Object.keys(W.disk).filter((k) => k.startsWith('barkbot.went.')).length, 1, 'only the note of the message'); A.gone(); await nothing(B);
});

// ── Emptied in one tab, open and quiet in another ──
for (const locks of NONE) {
  test(`emptied in tab 2, tab 1 open and quiet: it does not come back to tab 2, nor into new words there; tab 1 has it; ${locks}`, async () => {
    const A = await start(locks); await A.type(Q); off += MIN; const B = await start(locks); holds(B, [Q]); await B.type(''); await B.rest(20); off += MIN;
    for (let i = 0; i < 3; i++) { await B.open('bo'); await B.open('ada'); holds(B, [], `time ${i + 1}`); off += MIN; }
    await B.type(D); await B.rest(); await B.open('bo'); await B.open('ada'); holds(B, [D], 'new words'); holds(A, [Q]); await B.type(''); B.gone(); const A2 = await again(A); holds(A2, [Q], 'tab 1, loaded'); A2.gone();
  });
  test(`the same, and tab 1 is closed: it comes in tab 2, once; ${locks}`, async () => {
    const A = await start(locks); await A.type(Q); off += MIN; const B = await start(locks); await B.type(''); await B.rest(20); await B.open('bo'); A.gone(); await B.open('ada'); holds(B, [Q]); await B.type(''); await B.rest(20); await B.open('bo'); await B.open('ada'); holds(B, []); B.gone();
  });
  test(`the same, and tab 1 is written on: what is new there comes as before; ${locks}`, async () => {
    const A = await start(locks); await A.type(Q); off += MIN; const B = await start(locks); await B.type(''); await B.rest(20); await B.open('bo'); await A.type(MORE); await A.rest(); off += MIN; await B.open('ada'); holds(B, [MORE]); A.gone(); B.gone();
  });
  test(`the same, and tab 1 was killed: a day later it comes; ${locks}`, async () => {
    const A = await start(locks); await A.type(Q); off += MIN; const B = await start(locks); await B.type(''); await B.rest(20); A.gone(true); await B.open('bo'); off += 25 * HOUR; await B.open('ada'); holds(B, [Q]); B.gone();
  });
}
