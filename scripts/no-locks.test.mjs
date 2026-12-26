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

// ── The other tab sends them first ──
const stands = (me, text, why) => assert.equal(me.viewer?.text, text, why);
/** Under the picture nothing stands as unsent, the picture is open still, and it does not come back. */
const left = async (A, ran = 1) => {
  stands(A, '', 'nothing stands under the picture'); assert.equal(A.viewer.line, null); await A.send(); await A.rest(15); assert.equal(server.ran.length, ran, 'nothing more is sent');
  const A2 = await again(A); holds(A2, [], 'loaded'); assert.deepEqual(A2.box.pictures, []); A2.gone(); off += 25 * HOUR; const E = await person(); await E.rest(10); holds(E, [], 'a day later'); E.gone();
};
/** They stay under the picture, and are there when the tab is loaded again. */
const stay = async (A, text) => { stands(A, text); const A2 = await again(A); assert.ok(words(A2).includes(text), 'loaded'); assert.deepEqual(A2.box.pictures.length, 1); A2.gone(); };
/** An answer that is given when the test says so. */
const waits = () => { let go; const it = new Promise((ok) => { go = ok; }); server.next = [() => it]; return go; };
/** The tab is left and kept as it was, hears of nothing meanwhile, and is shown again. */
const away = async (me, f) => { me.t.fire('pagehide', {persisted: true}); W.lag.add(me.t); await f(); W.lag.delete(me.t); me.t.inbox = []; for (const k of Object.keys(me.t.ls)) delete me.t.ls[k]; Object.assign(me.t.ls, W.disk); me.t.fire('pageshow', {persisted: true}); await me.rest(15); };
for (const locks of NONE) {
  test(`sent from the other tab and taken: they leave the box under the picture, which stays open; ${locks}`, async () => { const {A, B} = await taken(locks); await B.enter(); await settled(A, B); B.gone(); await left(A); });
  test(`the same, and other words are written there then: they are sent, as ever; ${locks}`, async () => {
    const {A, B} = await taken(locks); await B.enter(); await settled(A, B); await A.ask(MORE); await A.send(); await settled(A, B); assert.deepEqual(server.ran.map((x) => x.content), [Q, MORE]); holds(A, []); holds(B, []); A.gone(); B.gone();
  });
  test(`the same, with a draft in the first tab's own box: that stays; ${locks}`, async () => {
    const A = await start(locks); await A.look(['north']); await A.ask(Q); off += MIN; const B = await start(locks); await A.type(D); await B.enter(); await settled(A, B); stands(A, ''); holds(A, [D]); A.gone(); B.gone();
  });
  test(`refused in the other tab: they stay; then taken: they go; ${locks}`, async () => {
    const {A, B} = await taken(locks); server.next = ['refuse']; await B.enter(); await settled(A, B); stands(A, Q, 'refused'); await B.enter(); await settled(A, B); B.gone(); await left(A);
  });
  test(`refused in the other tab, and it is closed: they stay; ${locks}`, async () => { const {A, B} = await taken(locks); server.next = ['refuse']; await B.enter(); await settled(A, B); B.gone(); stands(A, Q); const A2 = await again(A); await A2.open('bo'); off += MIN; await A2.open('ada'); holds(A2, [Q]); assert.equal(A2.box.pictures.length, 1); A2.gone(); });
  test(`no answer in the other tab: they stay; found out later: they go; ${locks}`, async () => {
    const {A, B} = await taken(locks); server.next = ['lost']; await B.enter(); await settled(A, B); stands(A, Q, 'not known'); await B.enter(); await settled(A, B); assert.equal(server.ran.length, 1); B.gone(); await left(A);
  });
  for (const how of ['ok', 'refuse', 'lost']) test(`the answer comes late (${how}); ${locks}`, async () => {
    const {A, B} = await taken(locks), go = waits(); await B.enter(false); await settled(A, B); stands(A, Q, 'on its way'); off += MIN; go(how); await settled(A, B); B.gone(); if (how === 'ok') await left(A); else stands(A, Q), A.gone();
  });
  test(`three tabs: they leave the first and the third; ${locks}`, async () => {
    const {A, B} = await taken(locks); off += MIN; const C = await start(locks); await B.enter(); await settled(A, B, C); holds(C, []); B.gone(); C.gone(); await left(A);
  });
  test(`the other tab is a copy of the first: they go; ${locks}`, async () => {
    const A = await start(locks); await A.look(['north']); await A.ask(Q); off += MIN; const B = await start(locks, new Map(A.t.ses)); holds(B, [Q]); await B.enter(); await settled(A, B); B.gone(); await left(A);
  });
  test(`the first tab is hidden as they go; ${locks}`, async () => { const {A, B} = await taken(locks); A.t.doc.hidden = true; await B.enter(); await settled(A, B); A.t.doc.hidden = false; await A.rest(15); B.gone(); await left(A); });
  test(`the first tab was left as they went, and is shown again; ${locks}`, async () => { const {A, B} = await taken(locks); await away(A, async () => { await B.enter(); await B.rest(15); }); B.gone(); await left(A); });
  test(`the first tab was left, and they were refused: they stand there still; ${locks}`, async () => { const {A, B} = await taken(locks); await away(A, async () => { server.next = ['refuse']; await B.enter(); await B.rest(15); }); stands(A, Q); A.gone(); B.gone(); });
  for (const killed of [false, true]) test(`the first tab is ${killed ? 'killed' : 'loaded'} before they go: nothing is left in it; ${locks}`, async () => {
    const {A, B} = await taken(locks), A2 = await again(A, killed); await B.enter(); await settled(A2, B); holds(A2, []); B.gone(); const A3 = await again(A2); holds(A3, []); A3.gone(); assert.equal(server.ran.length, 1);
  });
  test(`written on under the picture: that stays; ${locks}`, async () => { const {A, B} = await taken(locks); await A.ask(MORE); await B.enter(); await settled(A, B); B.gone(); await stay(A, MORE); });
  test(`written on and back to just the same: its own by then, they stay; ${locks}`, async () => { const {A, B} = await taken(locks); await A.ask(MORE); await A.ask(Q); await B.enter(); await settled(A, B); B.gone(); await stay(A, Q); });
  test(`emptied, and the same written anew: they stay; ${locks}`, async () => { const {A, B} = await taken(locks); await A.ask(''); await A.ask(Q); await B.enter(); await settled(A, B); B.gone(); await stay(A, Q); });
  test(`written on, and the box has not told of it yet: that stays; ${locks}`, async () => {
    const {A, B} = await taken(locks), its = A.t.root.out.find((x) => x.props?.className === 'prompt' && x.in.includes('Viewer')).node; its.innerText = MORE; await B.enter(); await settled(A, B); assert.equal(its.innerText, MORE); A.gone(); B.gone();
  });
  test(`the same words, now about the next picture: they stay; ${locks}`, async () => {
    const A = await start(locks); await A.look(['north', 'south']); await A.ask(Q); off += MIN; const B = await start(locks); await A.step(1); if (A.viewer.text !== Q) await A.ask(Q); await B.enter(); await settled(A, B); stands(A, Q); A.gone(); B.gone();
  });
  test(`written on in the other tab, and sent: they stay; ${locks}`, async () => { const {A, B} = await taken(locks); await B.type(MORE); await B.enter(); await settled(A, B); assert.equal(server.ran.length, 1); stands(A, Q); A.gone(); B.gone(); });
  test(`the same words typed in both tabs: they stay; ${locks}`, async () => {
    const A = await start(locks), B = await start(locks); await A.look(['north']); await A.ask(Q); await B.look(['north']); await B.ask(Q); await B.send(); await settled(A, B); stands(A, Q); A.gone(); B.gone();
  });
  test(`written on under the picture before this tab has heard that the other has them: that stays; ${locks}`, async () => {
    const A = await start(locks); await A.look(['north']); await A.ask(Q); off += MIN; W.lag.add(A.t); const B = await start(locks); holds(B, [Q]); await A.ask(MORE); W.lag.delete(A.t); await B.enter(); W.deliver(A.t); await settled(A, B); assert.deepEqual(server.ran.map((x) => x.content), [Q]); stands(A, MORE); await A.send(); await settled(A, B); assert.deepEqual(server.ran.map((x) => x.content), [Q, MORE]); A.gone(); B.gone();
  });
  test(`sent from the other tab with a picture more than the open one: they stay; ${locks}`, async () => {
    const A = await start(locks); await A.look(['north', 'south']); await A.ask(Q); server.next = ['refuse']; await A.send(); await A.step(1); if (A.viewer.text !== Q) await A.ask(Q); server.next = ['refuse']; await A.send(); await A.ask(MORE);
    off += MIN; const B = await start(locks); holds(B, [MORE]); assert.equal(B.box.pictures.length, 2); await B.enter(); await settled(A, B); assert.equal(server.ran.length, 1); stands(A, MORE); A.gone(); B.gone();
  });
  test(`refused here first, and then sent from the other tab: they go; ${locks}`, async () => {
    const {A, B} = await taken(locks); server.next = ['refuse']; await A.send(); await settled(A, B); assert.match(A.viewer.line ?? A.box.line ?? 'was not sent', REFUSED); stands(A, Q); await B.enter(); await settled(A, B); B.gone(); await left(A);
  });
  test(`refused here, and only then does the other tab get them, and sends them: they go; ${locks}`, async () => {
    const A = await start(locks); await A.look(['north']); await A.ask(Q); server.next = ['refuse']; await A.send(); off += MIN; const B = await start(locks); holds(B, [Q]); await B.enter(); await settled(A, B); assert.equal(server.ran.length, 1); B.gone(); await left(A);
  });
  test(`on its way from both; the other's is taken, and this one is refused: they do not come back; ${locks}`, async () => {
    const {A, B} = await taken(locks), go = waits(); await A.send(false); await A.rest(15); await B.enter(); await settled(A, B); go('refuse'); await settled(A, B); assert.equal(server.ran.length, 1); B.gone(); await left(A);
  });
}

// ── Refused, loaded, and sent again ──
const written = (f) => { const all = []; W.quota = (k, v) => { all.push(String(v)); return f?.(k, String(v)) ?? false; }; return all; };
for (const locks of NONE) {
  const loaded = async (killed, first = ['refuse']) => { const {A, B} = await taken(locks); server.next = first; await A.send(); await settled(A, B); const A2 = await again(A, killed); holds(A2, [Q]); return {A: A2, B}; };
  test(`refused, killed, loaded, and taken: they leave the other tab; ${locks}`, async () => { const {A, B} = await loaded(true); await A.enter(); await settled(A, B); assert.equal(server.ran.length, 1); holds(A, []); holds(B, []); A.gone(); B.gone(); });
  test(`refused, loaded, and taken: they leave the other tab; ${locks}`, async () => { const {A, B} = await loaded(false); holds(B, [Q]); await A.enter(); await settled(A, B); holds(A, []); A.gone(); await nothing(B); });
  test(`the viewer is closed, refused from the bot's box, loaded, and taken: the same; ${locks}`, async () => {
    const {A, B} = await taken(locks); await A.shut(); server.next = ['refuse']; await A.enter(); await settled(A, B); holds(A, [Q]); const A2 = await again(A); await A2.enter(); await settled(A2, B); holds(A2, []); A2.gone(); await nothing(B);
  });
  test(`refused, loaded, refused, loaded, and taken: the same; ${locks}`, async () => {
    let {A, B} = await loaded(false); server.next = ['refuse']; await A.enter(); await settled(A, B); holds(B, [Q]); A = await again(A); await A.enter(); await settled(A, B); A.gone(); await nothing(B);
  });
  test(`no answer, loaded, and found out: the same; ${locks}`, async () => { const {A, B} = await loaded(false, ['lost']); holds(B, [Q]); await A.enter(); await settled(A, B); assert.equal(server.ran.length, 1); A.gone(); await nothing(B); });
  test(`no answer, loaded, and it stands in the conversation: the same; ${locks}`, async () => {
    const {A, B} = await loaded(false, ['lost']); A.t.convo = {...A.t.convo, bubbles: [{key: 'x', role: 'user', text: Q, seq: 5, at: new Date(Date.now()).toISOString(), images: ['north']}]}; A.t.root.soon(); await settled(A, B); holds(A, [], 'it went'); A.gone(); await nothing(B);
  });
  test(`three tabs: the same; ${locks}`, async () => { const {A, B} = await taken(locks); off += MIN; const C = await start(locks); holds(C, [Q]); server.next = ['refuse']; await A.send(); await settled(A, B, C); const A2 = await again(A); await A2.enter(); await settled(A2, B, C); A2.gone(); holds(C, []); C.gone(); await nothing(B); });
  test(`the other tab is at another bot: the same; ${locks}`, async () => { const {A, B} = await loaded(false); await B.open('bo'); await A.enter(); await settled(A, B); A.gone(); await B.open('ada'); await nothing(B); });
  test(`refused, loaded, and refused again: they stay in both; ${locks}`, async () => { const {A, B} = await loaded(false); server.next = ['refuse']; await A.enter(); await settled(A, B); holds(A, [Q]); holds(B, [Q]); A.gone(); B.gone(); });
  test(`written on in the other tab: that stays; ${locks}`, async () => { const {A, B} = await loaded(false); await B.type(MORE); await A.enter(); await settled(A, B); holds(B, [MORE]); A.gone(); B.gone(); });
  for (const back of [false, true]) test(`loaded, and written on${back ? ' and back' : ''} before it is sent: the other tab keeps what it has; ${locks}`, async () => {
    const {A, B} = await loaded(false); await A.type(MORE); if (back) await A.type(Q); await A.enter(); await settled(A, B); holds(B, [Q]); assert.equal(B.box.pictures.length, 1); A.gone(); B.gone();
  });
  test(`a row of an earlier BarkBot, which does not say it: read as before; ${locks}`, async () => {
    const {A, B} = await taken(locks); server.next = ['refuse']; await A.send(); await settled(A, B); A.gone();
    for (const [k, v] of Object.entries(W.disk)) if (k.startsWith('barkbot.out.') && v.includes('"kept"')) { const {kept, ...o} = JSON.parse(v); assert.equal(kept.length, 1); W.disk[k] = JSON.stringify(o); }
    const A2 = await person({ses: A.t.ses}); await A2.rest(10); holds(A2, [Q]); await A2.enter(); await settled(A2, B); assert.equal(server.ran.length, 1); holds(A2, []); holds(B, [Q]); A2.gone(); B.gone();
  });
  test(`the store is nearly full: the row does not say it, and no word is lost; ${locks}`, async () => {
    const {A, B} = await taken(locks), all = written((_, v) => v.length > 2300); server.next = ['refuse']; await A.send(); await settled(A, B); assert.ok(all.some((v) => v.length > 2300), 'it was asked'); assert.ok(!all.some((v) => v.includes('"kept"')));
    const A2 = await again(A); holds(A2, [Q]); await A2.enter(); await settled(A2, B); assert.equal(server.ran.length, 1); A2.gone(); B.gone();
  });
  test(`what it costs: one id in the row of a message sent from under a picture, and none elsewhere; ${locks}`, async () => {
    const all = written(), A = await start(locks); await A.type(D); server.next = ['refuse']; await A.enter(); assert.ok(!all.some((v) => v.includes('"kept"')), 'its own box'); await A.look(['north']); await A.ask(Q); server.next = ['refuse']; await A.send();
    const its = all.filter((v) => v.includes('"kept"')).map((v) => JSON.parse(v)); assert.ok(its.length); for (const o of its) assert.equal(`,"kept":${JSON.stringify(o.kept)}`.length, 48); A.gone();
  });
}
test('with locks: the box under a picture is not asked to let go, whatever the notes say', async () => {
  const A = await start('with locks'); await A.look(['north']); await A.ask(Q); const B = await start('with locks'), id = JSON.parse(Object.entries(W.disk).find(([k]) => k.startsWith('barkbot.out.ada.'))[1]).id; B.t.notes.note(id, 's-ada', Q, ['north']); B.t.notes.took(id); await settled(A, B); stands(A, Q); A.gone(); B.gone();
});
test('with locks: nothing of it is written, refused, loaded and taken', async () => {
  const all = written(); let A = await start('with locks'); await A.look(['north']); await A.ask(Q); off += MIN; const B = await start('with locks'); holds(B, []); server.next = ['refuse']; await A.send(); await settled(A, B); stands(A, Q);
  A = await again(A); holds(A, [Q]); await A.enter(); await settled(A, B); assert.ok(!all.some((v) => v.includes('"kept"'))); assert.equal(Object.keys(W.disk).filter((k) => k.startsWith('barkbot.went.')).length, 1); A.gone(); await nothing(B);
});
