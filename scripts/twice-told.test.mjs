// The same words twice in a box, as one of them is a message that came back from another tab: its line asks for it to be sent again, and then the bot would get them twice. So the
// line says as well that some of it was written in another tab (app/src/chat/draft-kept.ts `load`, own-draft.ts `inBoth`). It never says that anything was lost, or sent.
// On lib/tabs.mjs's `writer`: the real modules, a box for each tab.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, server, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const alive = setInterval(() => {}, 1000); after(() => clearInterval(alive));
const CLOSED = 'This message was not sent: the page was closed before it went. Send it again.', REFUSED = 'This message was not sent (runtime unavailable). Send it again when the computer is reachable.';
const OTHER = 'Some of this was written in another tab.';
const open = async (bot = 'ada', ses) => { const t = await writer(bot, false, ses); await tick(); return t; };
const quiet = async () => { await sleep(10); await tick(); };
const write = async (t, words) => { t.write(words); await quiet(); };
const shut = async (...tabs) => { for (const t of tabs) { close(t); await tick(); } };
const away = async (t) => { await t.show('bo'); await t.show('ada'); await quiet(); };
const times = (t, word) => t.m.box.text.split(word).length - 1;
/** Enter, and the tab is closed in the same moment: the server is never asked. */
const sentAndGone = async (t) => { const n = server.asked.length; void t.send(); close(t); await quiet(); assert.equal(server.asked.length, n, 'control: never asked'); };

test('a tab only shows the words, sends them and is closed at once; the first tab had written on: they stand twice there, and the line says why', async () => {
  reset(); const A = await open(); await write(A, 'w1.'); const B = await open(); assert.equal(B.m.box.text, 'w1.', 'control: shown');
  await write(A, 'w2. w1.'); await sentAndGone(B); await away(A);
  assert.equal(times(A, 'w1.'), 2, `control: ${A.m.box.text}`); assert.equal(A.says(), `${CLOSED} ${OTHER}`);
  await shut(A); const C = await open(); assert.equal(times(C, 'w1.'), 2); assert.equal(C.says(), `${CLOSED} ${OTHER}`, 'and in the next tab');
});
test('both wrote on from the same words, and one sends and is closed at once: the same', async () => {
  reset(); const A = await open(); await write(A, 'w1.'); const B = await open(); await write(B, 'w1. w3.'); await write(A, 'w1. w2.'); await sentAndGone(B); await away(A);
  assert.equal(times(A, 'w1.'), 2, `control: ${A.m.box.text}`); assert.equal(A.says(), `${CLOSED} ${OTHER}`);
});
test('the bot is left before that was drawn: it is said the next time', async () => {
  reset(); const A = await open(); await write(A, 'w1.'); const B = await open(); await write(A, 'w2. w1.'); await sentAndGone(B);
  await A.show('bo'); for (let i = 0; i < 2; i++) { await A.show('ada', false); await A.show('bo'); } await A.show('ada'); await quiet();
  assert.equal(times(A, 'w1.'), 2, `control: ${A.m.box.text}`); assert.equal(A.says(), `${CLOSED} ${OTHER}`);
});
test('both wrote on, both were refused, and both are closed: the next tab says it', async () => {
  reset(); const A = await open(); await write(A, 'w1.'); const B = await open(); await write(B, 'w1. w2.'); await write(A, 'w1. w3.'); await A.send('refuse'); await B.send('refuse'); await quiet(); await shut(A, B);
  const C = await open(); assert.equal(times(C, 'w1.'), 2, `control: ${C.m.box.text}`); assert.equal(C.says(), `${REFUSED} ${OTHER}`);
});
test('one is told that the model was not confirmed, another wrote on from it and was refused, and both are closed: each reason, and that', async () => {
  reset(); const A = await open(); await write(A, 'w1.'); const B = await open(); await A.send('kept'); await write(B, 'w1. w3.'); await B.send('refuse'); await quiet(); await shut(A, B);
  const C = await open(); assert.equal(times(C, 'w1.'), 2, `control: ${C.m.box.text}`); assert.equal(C.says(), `The model was not confirmed. ${REFUSED} ${OTHER}`);
});
test('it may have been sent: it says that, once to look, and where it is from', async () => {
  reset(); const A = await open(); await write(A, 'w1.'); const B = await open(); await write(B, 'w1. w3.'); await write(A, 'w1. w2.'); await B.send('500'); await shut(B); await away(A);
  assert.equal(times(A, 'w1.'), 2, `control: ${A.m.box.text}`); assert.match(A.says(), /may have been sent\./); assert.ok(A.says().includes(OTHER), A.says()); assert.equal(A.says().match(/ook in the conversation/g).length, 1); assert.doesNotMatch(A.says(), /end it again/);
});
test('its person writes in the box: it is said no more', async () => {
  reset(); const A = await open(); await write(A, 'w1.'); const B = await open(); await write(A, 'w2. w1.'); await sentAndGone(B); await away(A); await write(A, 'w2. w1. w4.'); assert.doesNotMatch(A.says() ?? '', /another tab/);
});
test('no words stand twice: the line is as it was', async () => {
  reset(); const A = await open(); await write(A, 'mine'); const B = await open(); await write(B, 'w5.'); await sentAndGone(B); await away(A);
  assert.deepEqual(A.m.box.text.split('\n').sort(), ['mine', 'w5.']); assert.equal(A.says(), CLOSED);
});
test('one tab wrote it twice itself, and nothing is of another: that is never said, also after a load', async () => {
  reset(); server.ms = 20; let A = await open(); await write(A, 'w1.'); const p = A.send('refuse'); await sleep(5); A.write('w1. w3.'); await tick(); await A.show('bo'); await p; await A.show('ada'); await quiet();
  assert.equal(times(A, 'w1.'), 2, `control: ${A.m.box.text}`); assert.equal(A.says(), REFUSED);
  reset(); A = await open(); await write(A, 'w1.'); server.next = [() => new Promise(() => {})]; void A.send(); await sleep(20); await write(A, 'w1. w3.'); await shut(A); const N = await open('ada', A.ses); await quiet();
  assert.equal(times(N, 'w1.'), 2, `control: ${N.m.box.text}`); assert.doesNotMatch(N.says() ?? '', /another tab/); assert.equal(W.tabs.filter((t) => t.open).length, 1);
});
