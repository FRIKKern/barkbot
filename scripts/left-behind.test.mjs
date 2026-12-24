// A draft or an unsent message that a closed tab left shows on its bot's tile at once, in the tabs that are open (app/src/chat/left-behind.ts): no page is
// loaded again. On lib/tabs.mjs's `writer`: the real modules, a module of its own for each tab.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {W, writer, sleep, tick, reset, close} from './lib/tabs.mjs';

document.removeEventListener ??= () => {};
const root = new URL('../app/src/chat/', import.meta.url).href;
const open = async (bot) => { const t = await writer(bot); await tick(); return t; };
const write = async (t, words, files) => { t.write(words, files); await sleep(3); };
/** The rail of this tab, with `bot` open: which tiles say Draft. */
const rail = async (t, bot) => {
  const [{hasWords}, {watchLeft}] = await Promise.all(['drafts', 'left-behind'].map((f) => import(`${root}${f}.ts?page=${t.n}`)));
  let end = watchLeft(bot); await tick();
  t.pick = async (next) => { end(); end = watchLeft(next); await tick(); };
  t.stop = () => end();
  return () => ['ada', 'bo', 'cy'].filter(hasWords);
};
/** What stands in A's box for ada is in no place that all tabs share: C wrote after it, and emptied its own. */
const alone = async (more = async () => {}) => {
  reset(); const A = await open(), C = await open(); await write(A, 'of the first tab'); await rail(A, 'ada'); await write(C, 'mine'); await write(C, '', []); await more(A);
  const B = await open('bo'), says = await rail(B, 'bo');
  assert.deepEqual(says(), [], 'A has it in its box');
  return {A, B, C, says};
};
const soon = async (says, want, ms = 200) => { for (let i = 0; i < ms / 10 && String(says()) !== String(want); i++) await sleep(10); assert.deepEqual(says(), want); };

test('a tab is closed: the tile of the bot it had a draft for says Draft at once, and no more once that was opened and sent', async () => {
  const {A, B, says} = await alone(); close(A); await soon(says, ['ada']);
  await B.show('ada'); await B.pick('ada'); assert.equal(B.m.box.text, 'of the first tab');
  await B.send('ok'); await sleep(20); await B.show('bo'); await B.pick('bo'); await sleep(300); assert.deepEqual(says(), []); B.stop();
});
test('a message that was not sent, in a box that was closed: the same', async () => {
  const {A, B, says} = await alone(async (t) => { await t.send('refuse'); await sleep(20); const X = await open('ada'); await write(X, 'x'); await write(X, '', []); close(X); });
  close(A); await soon(says, ['ada']); B.stop();
});
test('its lock is let go of a moment after the tab said that it goes: looked for once more', async () => {
  const {A, B, says} = await alone(), name = [...W.pages].find(([, t]) => t === A)[0];
  close(A); W.pages.set(name, A); await sleep(50); assert.deepEqual(says(), []);
  W.pages.delete(name); await soon(says, ['ada'], 1000); B.stop();
});
test('a tab that crashed says nothing: the tile says Draft as this one comes to the front', async () => {
  const {A, B, says} = await alone(); await sleep(3100); close(A, true); await sleep(50); assert.deepEqual(says(), []);
  B.fire('focus', {}); await soon(says, ['ada']); B.stop();
});
test('taken into another tab\'s box and sent there: the mark goes here as well', async () => {
  const {A, B, C, says} = await alone(); close(A); await soon(says, ['ada']); await sleep(3100); // no look of its own is still to come
  await C.show('bo'); await C.show('ada'); await sleep(5); assert.equal(C.m.box.text, 'of the first tab'); await C.send('ok'); await soon(says, [], 1000); B.stop();
});
test('left for the bot that is open here: nothing while its box is in view, and the tile says so as another is picked', async () => {
  const {A, B, says} = await alone(); await B.show('ada'); await B.pick('ada'); assert.equal(B.m.box.text, '');
  close(A); await sleep(300); assert.deepEqual(says(), []); await B.show('bo'); await B.pick('bo'); await soon(says, ['ada']); B.stop();
});
test('a browser with no locks: a tab that says it goes has gone', async () => {
  try { reset(); W.nolocks = true; const A = await open(), C = await open(); await rail(A, 'ada'); await write(A, 'of the first tab'); await write(C, 'mine'); await write(C, '', []);
    const B = await open('bo'), says = await rail(B, 'bo'); close(A); await soon(says, ['ada'], 1000); B.stop(); } finally { reset(); }
});
test('nothing of it stays in the browser, and a full store keeps no tab from closing', async () => {
  const {A, B} = await alone(); W.quota = () => true; close(A); W.quota = () => false; assert.ok(!('barkbot.left' in W.disk));
  const two = await alone(); close(two.A); await tick(); assert.ok(!('barkbot.left' in W.disk)); B.stop(); two.B.stop();
});
test('the page looks for as long as it is up, anew for each bot that is picked, and its rail reads the same', () => {
  const read = (f) => readFileSync(new URL(`../app/src/${f}`, import.meta.url), 'utf8');
  assert.match(read('routes/index.tsx'), /useEffect\(\(\) => watchLeft\(botId\), \[botId\]\)/);
  assert.match(read('chat/drafts.ts'), /useSyncExternalStore\(listen, \(\) => hasWords\(botId\)/);
});
