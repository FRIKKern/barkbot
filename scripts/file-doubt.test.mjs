// A file with no words that was sent, and whose tab went before the store of files had it and before any answer was heard (app/src/chat/outbox.ts `left`): whether it went is not
// known, and it is not here to be sent again. The next tab says just that, once, with its name. It says it of the file and not of «this message», as the line stands over what is
// written next as well: no words typed there are ever said to have been sent. On lib/tabs.mjs's `writer`: the real modules.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { W, server, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const DOUBT = (names = 'note.txt') => `May have been sent, so look in the conversation before you add again: ${names}.`, LOST = (names) => `Not kept, so add again: ${names}.`;
const FILE = (name = 'note.txt', id = name) => ({ id, name, size: '3B', data: 'bm8=' });
const open = async (bot) => { const t = await writer(bot); await tick(); return t; };
const sees = (t, words, files, line, why) => assert.deepEqual([t.m.box.text, t.m.box.files.map((f) => f.name), t.says()], [words, files, line], why);
/** How the store of files takes what it is asked to write. */
const stores = (files) => { W.idbMode = (what, _tab, name) => (what === 'readwrite' && name !== 'barkbot-tries' && files) || 'ok'; };
/** Closed in this moment: what a store was asked and has not done is not done. After it the stores work again. */
const gone = async (...tabs) => { for (const t of tabs) close(t); stores(null); for (const d of Object.values(W.dbs)) d.tail = d.write = Promise.resolve(); await tick(); };
const until = async (is, what) => { for (let i = 0; i < 1000 && !is(); i++) await sleep(5); assert.ok(is(), what); };
/** A file is added with no words, and sent; its tab is closed before the store has it: as it is noted that it goes, or (`asked`) once Barkpark was asked and has it, but nobody heard. */
const vanishes = async (files = [FILE()], asked = false, t, words = '') => {
  const A = t ?? await open(); stores('stuck'); server.ms = asked ? 0 : 5; if (asked) server.next = [() => { setImmediate(() => close(A)); return 'silent'; }];
  if (!asked) W.quota = (k, v, tab) => { if (tab === A && k.startsWith('barkbot.out.') && v.includes('"how":"out"')) queueMicrotask(() => close(A)); return false; };
  A.write(words, files); void A.send(); await until(() => !A.open, 'it never came so far'); await sleep(10); W.quota = () => false; await gone(A);
};

test('a file alone is added and sent, and the tab closed before a slow store had it; Barkpark was never asked: the next tab says that it may have been sent, and none after it', async () => {
  reset(); await vanishes(); assert.equal(server.asked.length, 0);
  const B = await open(); sees(B, '', [], DOUBT()); await gone(B); sees(await open(), '', [], undefined, 'loaded again'); assert.equal(server.asked.length, 0, 'nothing is sent by itself');
});
test('the same, and Barkpark had it, which nobody heard: the same line, as that is not known here', async () => {
  reset(); await vanishes([FILE()], true); assert.equal(server.asked.length, 1); sees(await open(), '', [], DOUBT());
});
test('the store refuses it, no answer comes, and the tab is closed: the same', async () => {
  reset(); stores('fail'); const A = await open(); A.write('', [FILE()]); await tick(); await A.send('500'); assert.match(A.says(), /it may have been sent/); await gone(A); sees(await open(), '', [], DOUBT());
});
test('the line is not said again after another bot, nor to a tab opened beside it, and its tile says no more that something waits', async () => {
  reset(); await vanishes(); const B = await open(); sees(B, '', [], DOUBT()); sees(await open(), '', [], undefined, 'beside it');
  await B.show('bo'); await B.show('ada'); sees(B, '', [], undefined, 'after another bot'); assert.deepEqual(await B.o.waitingFor(), []);
});
test('the bot is left before the line was drawn: it comes the next time, the same', async () => {
  reset(); await vanishes(); const B = await open('bo'); for (let i = 0; i < 2; i++) { await B.show('ada', false); await B.show('bo'); } await B.show('ada'); sees(B, '', [], DOUBT()); await gone(B); sees(await open(), '', [], undefined);
});
test('known to be sent, refused, or taken out by its person: no such line', async () => {
  reset(); stores('stuck'); let A = await open(); A.write('', [FILE()]); await A.send('ok'); await gone(A); sees(await open(), '', [], undefined, 'sent');
  reset(); stores('fail'); A = await open(); A.write('', [FILE()]); await tick(); await A.send('refuse'); await gone(A); assert.equal((await open()).says(), `This message was not sent (runtime unavailable). Send it again when the computer is reachable. ${LOST('note.txt')}`, 'refused');
  for (const mode of ['fail', 'stuck']) { reset(); stores(mode); A = await open(); A.write('', [FILE()]); await tick(); await A.send('500'); A.write('', []); await sleep(5); await gone(A); sees(await open(), '', [], undefined, `taken out, ${mode}`); }
});
test('its tab is open, or the store can not be read: nothing is said, as the file may well be there', async () => {
  reset(); stores('fail'); const A = await open(); A.write('', [FILE()]); await tick(); await A.send('500'); const B = await open(); sees(B, '', [], undefined); sees(A, '', ['note.txt'], A.says()); await gone(B, A);
  W.idbMode = (what) => (what === 'readonly' ? 'fail' : 'ok'); const C = await open(); sees(C, '', [], undefined, 'not read'); await gone(C); sees(await open(), '', [], DOUBT(), 'read');
});
test('new words are typed under the line: it is of the file still, and nothing says of the words that they may have been sent', async () => {
  reset(); await vanishes(); const B = await open(); B.write('quite new words'); await tick(); sees(B, 'quite new words', [], DOUBT()); await gone(B);
  const C = await open(); sees(C, 'quite new words', [], DOUBT()); await C.send('refuse'); assert.doesNotMatch(C.says(), /it may have been sent/); assert.equal(C.o.find(C.m.box.id)?.out.doubt, undefined);
  C.write('', []); await tick(); C.write('other words'); sees(C, 'other words', [], undefined, 'emptied, it is said no more');
});
test('it is added again: its name goes out of the line at once, and nothing is back when the page is loaded again', async () => {
  reset(); await vanishes([FILE(), FILE('two.txt')]); const B = await open(); sees(B, '', [], DOUBT('note.txt, two.txt')); B.write('', [FILE('note.txt', 'b')]); sees(B, '', ['note.txt'], DOUBT('two.txt'));
  B.write('', [...B.m.box.files, FILE('two.txt', 'c')]); sees(B, '', ['note.txt', 'two.txt'], undefined);
  await until(() => W.dbs['barkbot-waiting']?.all.get('ada')?.files.length === 2, 'never stored'); await gone(B); sees(await open(), '', ['note.txt', 'two.txt'], undefined);
});
test('beside one that surely was not sent: each is asked for as it is, in one line, and each goes out of it alone', async () => {
  reset(); const Z = await open(); await vanishes(); stores('stuck'); Z.write('', [FILE('lost.txt')]); await tick(); await gone(Z);
  const B = await open(); sees(B, '', [], `${DOUBT()} ${LOST('lost.txt')}`); B.write('', [FILE('lost.txt', 'b')]); sees(B, '', ['lost.txt'], DOUBT());
});
test('a box in use: the line comes beside its words, which stay, with their id', async () => {
  reset(); const A = await open(); A.write('mine', []); await sleep(3); const B = await open('bo'); await B.show('ada'); B.write('', []); await vanishes([FILE()], false, B); const { id } = A.m.box;
  await A.show('bo'); await A.show('ada'); sees(A, 'mine', [], DOUBT()); assert.equal(A.m.box.id, id);
});
test('words beside the file: they come back, with the line there was', async () => {
  reset(); await vanishes([FILE()], false, undefined, 'see this');
  const B = await open(); sees(B, 'see this', [], `This message was on its way when you left and had no answer yet, so it may have been sent. ${LOST('note.txt')} Look in the conversation before sending it again.`);
});
test('two files, and the store had one of them: that one comes back, with the line there was, as it is a message still', async () => {
  reset(); const A = await open(); A.write('', [FILE('one.txt')]); await until(() => W.dbs['barkbot-waiting']?.all.get('ada')?.files.length, 'never stored'); await sleep(20); await vanishes([FILE('one.txt'), FILE('two.txt')], false, A);
  sees(await open(), '', ['one.txt'], `This message was on its way when you left and had no answer yet, so it may have been sent. ${LOST('two.txt')} Look in the conversation before sending it again.`);
});
test('of its tries only the line it had is left, as another BarkBot may have kept it: it is the same line each time the bot is opened till it is drawn', async () => {
  reset(); await vanishes(); const k = Object.keys(W.disk).find((x) => x.startsWith('barkbot.out.')), { id, key, botId, text, items, since, at, page } = JSON.parse(W.disk[k]);
  W.disk[k] = JSON.stringify({ id, key, botId, text, items, since, at, page, state: 'going', line: 'This message had no answer from Barkpark, so it may have been sent: look in the conversation before sending it again.' }); for (const x of Object.keys(W.disk)) if (x.startsWith('barkbot.went.')) delete W.disk[x]; W.dbs = {};
  const B = await open('bo'); for (let i = 0; i < 2; i++) { await B.show('ada', false); await B.show('bo'); } await B.show('ada'); sees(B, '', [], DOUBT());
});
test('the line among others: where it stands, and what is left of it as a file is added', async () => {
  reset(); const { o } = await open(), MAY = 'This had no answer, so it may have been sent: look in the conversation before sending it again.', THERE = 'Left in its own conversation: p.png.', NOT = 'This message was not sent. Send it again.';
  assert.equal(o.asOne([LOST('a.txt'), DOUBT('b.txt'), NOT, THERE]), `${NOT} ${THERE} ${DOUBT('b.txt')} ${LOST('a.txt')}`); assert.equal(o.asOne([DOUBT('b.txt'), MAY]), `This had no answer, so it may have been sent. ${DOUBT('b.txt')} Look in the conversation before sending it again.`);
  assert.equal(o.asOne([DOUBT('a.txt'), DOUBT('a.txt'), DOUBT('b.txt')]), DOUBT('a.txt, b.txt')); assert.equal(o.mayHaveGone(DOUBT('a.txt')), false); assert.equal(o.notKept(DOUBT('a.txt'), ['b.txt']), `${DOUBT('a.txt')} ${LOST('b.txt')}`);
  for (const [line, name, then] of [[DOUBT('a.txt, b.txt'), 'a.txt', DOUBT('b.txt')], [DOUBT('a.txt'), 'a', DOUBT('a.txt')], [`${THERE} ${DOUBT('a.txt')} ${LOST('b.txt')}`, 'a.txt', `${THERE} ${LOST('b.txt')}`], [`${THERE} ${DOUBT('a.txt')}`, 'p.png', DOUBT('a.txt')], [`${DOUBT('a.txt')} ${o.OTHER_TABS}`, 'a.txt', o.OTHER_TABS]]) assert.equal(o.addedAgain(line, name), then, `${line} + ${name}`);
});
