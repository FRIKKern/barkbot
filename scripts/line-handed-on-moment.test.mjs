// The browser has no room for a message's own row, so its words stand in this page's row and in the draft all tabs share till it is taken. Here the answer comes in the very
// moment its bot is being opened again, held there each time and not left to how fast the machine is (line-handed-on-way.test.mjs goes through the moments as they fall).
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, server, close, tick } from './lib/tabs.mjs';
import { NOROOM, later, onItsWay, quiet, shut, works, write } from './lib/line-handed-on.mjs';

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
