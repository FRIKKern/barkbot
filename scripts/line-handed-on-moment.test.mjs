// The browser has no room for a message's own row, so its words stand in this page's row and in the draft all tabs share till it is taken. Here the answer comes in the very
// moment its bot is being opened again, held there each time and not left to how fast the machine is (line-handed-on-way.test.mjs goes through the moments as they fall).
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, server, close, tick } from './lib/tabs.mjs';
import { MAY, NOROOM, NOT, count, later, onItsWay, open as opened, quiet, shut, works, write } from './lib/line-handed-on.mjs';

const alive = setInterval(() => {}, 1000); after(() => clearInterval(alive));
const LOCK = 'barkbot.draft.ada', MAYBE = 'This message was on its way when you left and had no answer yet, so it may have been sent: look in the conversation before sending it again.';
/** Nobody reads what is kept for Ada till this is called: the reading waits for its turn, as it does behind another tab. */
const holdBack = () => { const q = W.locks.get(LOCK) ?? [], gate = {}; assert.equal(q.length, 0, 'control: nobody reads it now'); W.locks.set(LOCK, q); q.push({ tab: gate, run: () => {} }); return () => W.free(LOCK, gate); };
const waits = () => assert.equal(W.locks.get(LOCK).length, 2, 'control: the bot is being opened');
const lines = (t) => ({ maybe: MAYBE, beside: t.conv.besideOthers });

/** Each opens the bot in tab 1, and the answer comes at its own moment in that. */
const MOMENTS = {
  'before what is kept is read': async (A, answer) => { const go = holdBack(), p = A.show('ada'); await tick(); waits(); await answer('ok'); go(); await p; assert.equal(A.m.box.text, ''); },
  'before it is read, and the bot is left again first': async (A, answer) => { const go = holdBack(), p = A.show('ada'); await tick(); waits(); await A.show('bo'); await answer('ok'); go(); await p; },
  'before it is read, and the tab is closed then': async (A, answer) => { const go = holdBack(); void A.show('ada'); await tick(); waits(); await answer('ok'); close(A); go(); },
  'after it is read, before the box has it': async (A, answer) => { const found = await A.d.load('ada', 's-ada', undefined, lines(A), () => true); assert.equal(found, null, 'control: nothing is found'); await answer('ok'); A.d.placed('ada', lines(A)); A.d.drawn('ada'); },
};
for (const [moment, open] of Object.entries(MOMENTS)) for (const how of Object.keys(NOROOM)) for (const typed of ['typed in B', '']) test(`the storage ${how}; it is taken ${moment}; ${typed ? 'a second tab writes' : 'nobody writes more'}: it is not in the next tab`, async () => {
  const { A, B, answer } = await onItsWay(how); await A.show('bo'); await quiet();
  assert.ok(Object.entries(W.disk).some(([k, v]) => k.startsWith('barkbot.own.ada.') && v.includes('see this')), 'control: its words are in the page\'s own row');
  await open(A, answer); await quiet(); assert.equal(server.ran.length, 1, 'control: it was sent, once');
  if (typed) await write(B, typed);
  works(); await shut(A, B); await later(typed, []);
});

test('it is taken as its bot is being opened, and another tab has written in the draft all tabs share: those words stay', async () => {
  for (const how of Object.keys(NOROOM)) {
    const { A, B, answer } = await onItsWay(how); await A.show('bo'); await write(B, 'typed in B'); const go = holdBack(), p = A.show('ada'); await tick(); waits();
    await answer('ok'); assert.equal(B.m.box.text, 'typed in B'); go(); await p; await quiet(); works(); await shut(A, B); await later('typed in B', []);
  }
});
test('it is taken as its bot is being opened, and its person writes on there before that is done: what they wrote stays, alone', async () => {
  for (const how of Object.keys(NOROOM)) {
    const { A, B, answer } = await onItsWay(how); await A.show('bo'); await quiet(); const go = holdBack(), p = A.show('ada'); await tick(); waits();
    A.write('and this'); await answer('ok'); go(); await p; await quiet(); assert.equal(A.m.box.text, 'and this'); works(); await shut(A, B); await later('and this', []);
  }
});

// The two above end with the box written again, or with a row of tab B's own, and either hides a wrong step. Here nothing comes after it.
const rowsOf = (words) => Object.entries(W.disk).filter(([k, v]) => k.startsWith('barkbot.own.ada.') && v.includes(words)).length;
test('its person writes there as the bot is being opened, it is taken, and the tab is closed before the bot is open: what they wrote stays, alone', async () => {
  for (const how of Object.keys(NOROOM)) {
    const { A, B, answer } = await onItsWay(how); await A.show('bo'); await quiet(); const go = holdBack(); void A.show('ada'); await tick(); waits();
    A.write('and this'); await answer('ok'); close(A); go(); await quiet(); works(); await shut(B); await later('and this', []);
  }
});
test('another tab has no room for a row of its own and writes in the draft all tabs share, and then it is taken as its bot is being opened: those words stay there', async () => {
  for (const how of Object.keys(NOROOM)) {
    const { A, B, answer } = await onItsWay(how); await A.show('bo'); W.quota = (k, v, t) => k.startsWith('barkbot.out.') || (t === B && k.startsWith('barkbot.own.'));
    await write(B, 'typed in B'); assert.deepEqual([rowsOf('typed in B'), W.disk[LOCK]], [0, 'typed in B'], 'control: they stand in the shared draft only');
    const go = holdBack(), p = A.show('ada'); await tick(); waits(); await answer('ok'); assert.equal(W.disk[LOCK], 'typed in B', 'they stay as it is taken'); go(); await p; await quiet();
    works(); await shut(A, B); const t = await opened(); await quiet(); assert.equal(t.m.box.text, 'typed in B', 'and are in the next tab'); await shut(t);
  }
});

/** Where its person is as there is room again and the answer comes. */
const WHERE = {
  'its bot is open': (A, then) => then(),
  'another bot is open': async (A, then) => { await A.show('bo'); await then(); },
  'its bot is being opened': async (A, then) => { await A.show('bo'); await quiet(); const go = holdBack(), p = A.show('ada'); await tick(); waits(); await then(); go(); await p; },
};
for (const [where, be] of Object.entries(WHERE)) test(`there is room again between Enter and the answer, ${where}: it is taken, and is not in the next tab`, async () => {
  for (const how of Object.keys(NOROOM)) {
    const { A, B, answer } = await onItsWay(how); assert.deepEqual([count('out'), rowsOf('see this')], [0, 1], 'control: its words are in the page\'s own row, and it has none');
    await be(A, async () => { works(); await answer('ok'); }); await quiet(); assert.equal(server.ran.length, 1, 'control: it was sent, once'); await shut(A, B); await later('', []);
  }
});
test('there is room again between Enter and the answer, and it is refused: its words are in the box, and in the next tab, once', async () => {
  for (const how of Object.keys(NOROOM)) {
    const { A, B, answer } = await onItsWay(how, { files: [] }); works(); await answer('refuse'); assert.equal(A.m.box.text, 'see this'); assert.match(A.says() ?? '', NOT);
    await shut(A, B); const t = await opened(); await quiet(); assert.equal(t.m.box.text, 'see this'); assert.match(t.says() ?? '', NOT); await shut(t);
  }
});

// The page holds a second message while the first is on its way, so the second is sent by hand here.
for (const closed of [true, false]) test(`two are on their way with no room, the second is refused into the box as the bot is being opened, with no room for a row, and the first is taken${closed ? '; the tab is closed then: the second\'s words are in the next tab' : ': the second\'s words stay, alone'}`, async () => {
  for (const how of Object.keys(NOROOM)) {
    const { A, B, answer } = await onItsWay(how, { files: [] }), two = { id: A.o.newId(), text: 'and this too', pictures: [], files: [] }, out = A.o.enter('ada', two, 0); await A.d.hold('ada', { ...A.o.EMPTY }, lines(A)); await quiet();
    assert.ok(W.disk[LOCK].includes('see this') && W.disk[LOCK].includes('and this too'), 'control: both stand in the shared draft');
    await A.show('bo'); await quiet(); const go = holdBack(), p = A.show('ada'); await tick(); waits(); W.quota = (k) => k.startsWith('barkbot.out.') || k.startsWith('barkbot.own.');
    const line = 'This message was not sent (made up). Send it again.'; A.o.box(out, line); A.m.box = { ...two, line }; void A.d.hold('ada', { ...A.m.box }, lines(A)); assert.equal(rowsOf('and this too'), 0, 'control: no row has it');
    await answer('ok'); assert.ok(W.disk[LOCK]?.includes('and this too'), 'the second\'s words stay as the first is taken');
    if (closed) close(A); go(); if (!closed) await p; await quiet(); works(); await shut(...(closed ? [B] : [A, B]));
    const t = await opened(); await quiet(); const { text } = t.m.box; assert.ok(text.includes('and this too'), text); if (closed && text.includes('see this')) assert.match(t.says() ?? '', MAY, 'the first stands there too, and it is said that it may have been sent'); if (!closed) assert.equal(text, 'and this too'); await shut(t);
  }
});

test('what a closed tab had written is found beside it, and the bot is left before that is in the box; then it is taken: only what the closed tab had is in the next tab', async () => {
  for (const how of Object.keys(NOROOM)) {
    const { A, B, answer } = await onItsWay(how); await A.show('bo'); await write(B, 'typed in B'); await shut(B);
    const found = await A.d.load('ada', 's-ada', undefined, lines(A), () => true); await quiet(); assert.equal(found?.text, 'typed in B', 'control: it is found');
    assert.ok(Object.entries(W.disk).some(([k, v]) => k.startsWith('barkbot.own.ada.') && v.includes('see this') && v.includes('typed in B')), 'control: one row has both');
    await answer('ok'); works(); await shut(A); await later('typed in B', []);
  }
});
