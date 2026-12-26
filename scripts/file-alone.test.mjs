// A file with no words, whose tab went before the store of files had it (app/src/chat/draft-kept.ts `load`): the file is gone, and the next tab
// says so, once, and no more when it has been added again. A file that is kept, that is still in an open tab, or that its person took out or sent, is
// never said to be lost, and what Barkpark took is never said to be in doubt. On lib/tabs.mjs's `writer`: the real modules. The same in the real
// box: own-words-box.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { W, server, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const LOST = 'Not kept, so add again: note.txt.', OTHER = 'Some of this was written in another tab.';
const FILE = (name = 'note.txt') => ({ id: name, name, size: '3B', data: 'bm8=' });
const open = async (bot) => { const t = await writer(bot); await tick(); return t; };
const shut = async (...tabs) => { for (const t of tabs) close(t); await tick(); };
const sees = (t, words, files, line, why) => assert.deepEqual([t.m.box.text, t.m.box.files.map((f) => f.name), t.says()], [words, files, line], why);
const stored = async (name = 'note.txt') => { const is = () => W.dbs['barkbot-waiting']?.all.get('ada')?.files.some((f) => f.name === name); for (let i = 0; i < 1000 && !is(); i++) await sleep(5); assert.ok(is(), `${name} never came to the store`); };
/** Writes this and is closed in the same moment: the words are kept, the file is not. */
const cut = async (words = '', files = [FILE()], t) => { const A = t ?? await open(); A.write(words, files); await shut(A); };
const refuses = (what) => { W.idbMode = (mode) => (mode === what ? 'fail' : 'ok'); };

for (const [how, lose] of Object.entries({
  'the tab is closed before it is stored': () => cut(),
  'the store refuses to write it': async () => { refuses('readwrite'); const A = await open(); A.write('', [FILE()]); await sleep(20); await shut(A); W.idbMode = () => 'ok'; },
})) {
  test(`a file alone, ${how}: the next tab says so, and none after it`, async () => {
    reset(); await lose(); const B = await open(); sees(B, '', [], LOST); await shut(B);
    sees(await open(), '', [], undefined, 'loaded again');
  });
  test(`a file alone, ${how}: the line is not said again after another bot, nor to a tab opened beside it`, async () => {
    reset(); await lose(); const B = await open(); sees(B, '', [], LOST); sees(await open(), '', [], undefined, 'beside it');
    await B.show('bo'); await B.show('ada'); sees(B, '', [], undefined, 'after another bot');
  });
}
test('a file alone that is stored comes back, with no line, each time', async () => {
  reset(); const A = await open(); A.write('', [FILE()]); await stored(); await shut(A);
  for (let i = 0; i < 2; i++) { const B = await open(); sees(B, '', ['note.txt'], undefined); await shut(B); }
});
test('its tab is open and the store has not got it yet: no other tab says that it is lost; closed like that, the next one does', async () => {
  reset(); refuses('readwrite'); const A = await open(); A.write('', [FILE()]); await sleep(20);
  const B = await open(); sees(B, '', [], undefined); await B.show('bo'); await B.show('ada'); sees(B, '', [], undefined); sees(A, '', ['note.txt'], undefined);
  W.idbMode = () => 'ok'; await shut(A); sees(await open(), '', [], LOST);
});
test('its tab is open while the store is slow, and then has it: the other tab never says a word of it', async () => {
  reset(); const A = await open(); A.write('', [FILE()]); const B = await open(); assert.equal(B.says(), undefined);
  await stored(); await shut(A, B); sees(await open(), '', ['note.txt'], undefined);
});
test('taken out by its person, or sent, and the tab closed at once: no line', async () => {
  for (const kept of [true, false]) for (const end of ['out', 'sent']) {
    reset(); const A = await open(); A.write('', [FILE()]); if (kept) await stored();
    if (end === 'out') A.write('', []); else { await A.send('ok'); await sleep(20); }
    await shut(A); assert.equal((await open()).says(), undefined, `${end}, ${kept ? 'stored' : 'not stored'} before`);
  }
});
test('taken out or sent in another tab that showed it: the first tab closed, no line', async () => {
  for (const end of ['out', 'sent']) {
    reset(); const A = await open(); A.write('', [FILE()]); await stored(); const B = await open(); sees(B, '', ['note.txt'], undefined);
    if (end === 'out') B.write('', []); else await B.send('ok');
    await sleep(20); await shut(A, B); assert.equal((await open()).says(), undefined, end);
  }
});
test('words with a file: as before, the words come back and the line says which file did not', async () => {
  reset(); await cut('see this'); const B = await open(); sees(B, 'see this', [], LOST); await shut(B); sees(await open(), 'see this', [], LOST);
  reset(); const A = await open(); A.write('see this', [FILE()]); await stored(); await shut(A); sees(await open(), 'see this', ['note.txt'], undefined);
});
test('two files, one of them stored: it comes back, and only the other is said', async () => {
  reset(); const A = await open(); A.write('', [FILE('one.txt')]); await stored('one.txt'); await cut('', [FILE('one.txt'), FILE()], A);
  sees(await open(), '', ['one.txt'], LOST);
});
test('the store refuses to be read: nothing is said, as it may well have the file', async () => {
  reset(); const A = await open(); A.write('', [FILE()]); await stored(); await shut(A); refuses('readonly'); const B = await open(); sees(B, '', [], undefined);
  await shut(B); W.idbMode = () => 'ok'; sees(await open(), '', ['note.txt'], undefined, 'and it is there when it can be read');
});
test('a box in use: the line comes beside its words, which stay; and once', async () => {
  reset(); const A = await open(); A.write('mine', []); await sleep(3); const B = await open('bo'); await B.show('ada'); await cut('', [FILE()], B);
  await A.show('bo'); await A.show('ada'); sees(A, 'mine', [], LOST);
  A.write('mine!'); await sleep(3); await shut(A); const C = await open(); sees(C, 'mine!', [], LOST, 'it is of these words now'); C.write('', []); await sleep(3); await shut(C); sees(await open(), '', [], undefined);
});
test('words of another closed tab: both are there', async () => {
  reset(); const A = await open(), B = await open(); A.write('of the first', []); await sleep(3); await cut('', [FILE()], B); await shut(A);
  const C = await open(); assert.equal(C.m.box.text, 'of the first'); assert.ok(C.says()?.includes(LOST), String(C.says())); await shut(C);
  const D = await open(); assert.equal(D.m.box.text, 'of the first'); assert.equal(D.says()?.split(LOST).length, 2, 'said once');
});
test('beside a tab that is open with words of its own: they stay there, and are shown again once the line was said', async () => {
  reset(); const A = await open(); await cut(); A.write('of an open tab', []); await sleep(3);
  const C = await open(); assert.ok(C.says()?.includes(LOST), String(C.says())); await shut(C); sees(A, 'of an open tab', [], undefined); sees(await open(), 'of an open tab', [], undefined);
});
test('the bot is left before the line was drawn: it comes the next time', async () => {
  reset(); await cut(); const B = await open('bo'); await B.show('ada', false); await B.show('bo'); await B.show('ada'); sees(B, '', [], LOST); await shut(B); sees(await open(), '', [], undefined);
});
test('a browser with no locks: a tab that is only quiet is not said to have lost its file; one that said it goes is, once', async (t) => {
  reset(); W.nolocks = true; const now = Date.now, late = (ms) => { Date.now = () => now() + ms; }; t.after(() => { Date.now = now; W.nolocks = false; });
  refuses('readwrite'); const A = await open(); A.write('', [FILE()]); await sleep(20); W.idbMode = () => 'ok'; close(A, true); await tick();
  late(120_000); sees(await open(), '', [], undefined, 'quiet');
  Date.now = now; reset(); W.nolocks = true; await cut(); const B = await open(); sees(B, '', [], LOST); await shut(B); sees(await open(), '', [], undefined);
});

const again = (id, name = 'note.txt') => ({ ...FILE(name), id }), names = (t) => t.m.box.files.map((f) => f.name);
const inStore = async (id) => { const is = () => W.dbs['barkbot-waiting']?.all.get('ada')?.files.some((f) => f.id === id); for (let i = 0; i < 1000 && !is(); i++) await sleep(5); assert.ok(is(), `${id} never came to the store`); };
for (const words of ['', 'see this']) {
  test(`lost, and added again as the line asks${words && ', beside words'}: the line goes at once, and is not back when the page is loaded again, twice`, async () => {
    reset(); await cut(words); const B = await open(); sees(B, words, [], LOST);
    B.write(words, [again('b')]); sees(B, words, ['note.txt'], undefined, 'added'); await inStore('b'); await shut(B);
    for (const n of ['loaded again', 'and again']) { const C = await open(); sees(C, words, ['note.txt'], undefined, n); await shut(C); }
  });
  test(`lost, added again and lost once more${words && ', beside words'}: the line names it once`, async () => {
    reset(); await cut(words); const B = await open(); await cut(words, [again('b')], B); const C = await open(); sees(C, words, [], LOST);
    await cut(words, [again('c'), again('d', 'other.txt')], C); sees(await open(), words, [], 'Not kept, so add again: note.txt, other.txt.');
  });
}
test('another file is added, not the one the line asks for: it asks still; and lost as well, both are named in one line', async () => {
  reset(); await cut(); const B = await open(); B.write('', [again('b', 'other.txt')]); sees(B, '', ['other.txt'], LOST);
  await shut(B); sees(await open(), '', [], 'Not kept, so add again: note.txt, other.txt.');
});
test('two files of one name are lost: each one added takes its name out once', async () => {
  reset(); await cut('', [again('a', 'image.png'), again('b', 'image.png')]); const B = await open(); sees(B, '', [], 'Not kept, so add again: image.png, image.png.');
  B.write('', [again('c', 'image.png')]); sees(B, '', ['image.png'], 'Not kept, so add again: image.png.');
  await inStore('c'); await cut('', [...B.m.box.files, again('d', 'image.png')], B); const C = await open(); sees(C, '', ['image.png'], 'Not kept, so add again: image.png.', 'the second is lost once more');
  C.write('', [...C.m.box.files, again('e', 'image.png')]); sees(C, '', ['image.png', 'image.png'], undefined);
});
test('one of two of one name is lost: the one that is there does not answer for it', async () => {
  reset(); const A = await open(); A.write('', [again('a', 'image.png')]); await inStore('a'); await cut('', [again('a', 'image.png'), again('b', 'image.png')], A);
  sees(await open(), '', ['image.png'], 'Not kept, so add again: image.png.');
});
test('a line with a file that was not kept, and one of its names added: what else it says stays, and part of a name is no name', async () => {
  reset(); const { o } = await open(), L = (names) => `Not kept, so add again: ${names}.`, MAY = 'It may have been sent.', LOOK = 'Look in the conversation before sending it again.';
  for (const [line, name, then] of [
    [L('a.txt, b.txt, c.txt'), 'b.txt', L('a.txt, c.txt')], [L('a.txt, b.txt'), 'a.txt', L('b.txt')], [L('a.txt, b.txt'), 'b.txt', L('a.txt')],
    [L('my a.txt'), 'a.txt', L('my a.txt')], [L('a.txt'), 'a', L('a.txt')], [L('a, b.txt'), 'a, b.txt', undefined], [L('a b.txt'), 'a  b.txt', undefined],
    [`${MAY} ${L('a.txt')} ${OTHER} ${LOOK}`, 'a.txt', `${MAY} ${OTHER} ${LOOK}`], [`${L('a.txt, b')} ${OTHER}`, 'b', `${L('a.txt')} ${OTHER}`],
    [MAY, 'a.txt', MAY], [undefined, 'a.txt', undefined],
  ]) assert.equal(o.addedAgain(line, name), then, `${line} + ${name}`);
});

// Sent with a file and taken, and the tab is closed before it is done with the message: what the store had not moved stands in the tab's own row too.
const SLOW = { quick: null, 'never answers': 'stuck', refuses: 'fail', 'is late': { late: 200 } };
const store = (how) => { W.idbMode = (what, _tab, name) => (how && what === 'readwrite' && name === 'barkbot-waiting' ? how : 'ok'); };
/** Closed in this moment; what the store was asked and has not answered is not done. */
const gone = (...tabs) => { for (const t of tabs) close(t); store(null); for (const d of Object.values(W.dbs)) d.tail = d.write = Promise.resolve(); };
const took = async () => { const is = () => Object.entries(W.disk).some(([k, v]) => k.startsWith('barkbot.went.') && v.includes('"ok":1')); for (let i = 0; i < 1e6 && !is(); i++) await new Promise(setImmediate); assert.ok(is(), 'never taken'); };
/** The file was in the store (`before`) or not as it was sent. `then`: what the tab does once it was taken. */
const sent = async (words, before, mode, then) => {
  reset(); const A = await open(); if (!before) store(mode); A.write(words, [FILE()]); if (before) { await stored(); await sleep(20); store(mode); }
  void A.send('ok'); await took(); then?.(A); return A;
};
for (const [how, mode] of Object.entries(SLOW)) for (const words of ['', 'see this']) for (const before of [true, false]) {
  const which = `${words ? 'words and a file' : 'a file alone'}, ${before ? '' : 'not '}stored before; the store ${how}`;
  test(`sent and taken, closed in that moment: nothing is said, and nothing of the words typed next. ${which}`, async () => {
    gone(await sent(words, before, mode)); const B = await open(); sees(B, '', [], undefined);
    B.write('quite new words'); await tick(); sees(B, 'quite new words', [], undefined); await shut(B); sees(await open(), 'quite new words', [], undefined);
  });
  test(`the same, and the bot is left before anything is drawn: nothing is said the next time either. ${which}`, async () => {
    gone(await sent(words, before, mode)); const B = await open('bo');
    const first = B.show('ada'); await tick(1); await B.show('bo'); await first; await B.show('ada', false); await B.show('bo'); await B.show('ada'); sees(B, '', [], undefined); await shut(B); sees(await open(), '', [], undefined);
  });
}
for (const [how, mode] of Object.entries(SLOW)) {
  test(`sent and taken, and new words typed before the tab is closed: they are back, with no doubt about them; the store ${how}`, async () => {
    gone(await sent('see this', true, mode, (A) => A.write('and this', []))); const B = await open(); sees(B, 'and this', [], undefined); await shut(B); sees(await open(), 'and this', [], undefined);
    gone(await sent('see this', true, mode, (A) => A.write('and this', []))); const C = await open('bo'), first = C.show('ada'); await tick(1); await C.show('bo'); await first; await C.show('ada'); sees(C, 'and this', [], undefined, 'the bot was left before that was drawn');
  });
  test(`sent and taken, and another file is put in the box and lost: only that one is named, and nothing is in doubt; the store ${how}`, async () => {
    for (const words of ['', 'and this']) { gone(await sent('', true, mode, (A) => A.write(words, [FILE('other.txt')]))); const B = await open(), got = names(B); assert.deepEqual([B.m.box.text, B.says()], [words, got.length ? undefined : 'Not kept, so add again: other.txt.']); if (mode) assert.deepEqual(got, []); }
  });
  if (mode !== 'stuck') test(`sent and taken, and its tab still open: another tab shows nothing of it; the store ${how}`, async () => {
    const A = await sent('see this', true, mode), B = await open(); sees(B, '', [], undefined); gone(A, B); sees(await open(), '', [], undefined);
  });
}
test('killed at any moment after Enter: a file that stands in the box is not named, nor any file twice; one that is not there is named', async () => {
  for (const more of [false, true]) for (const before of [true, false]) for (let ticks = 0; ticks < 40; ticks++) {
    reset(); server.ms = 2000; const A = await open(); A.write('', [FILE()]); if (before) await stored(); void A.send('ok'); await tick(ticks); if (more) A.write('', [FILE('other.txt')]); close(A, true); await sleep(0);
    const B = await open(), line = B.says() ?? '', said = line.split('add again: ')[1]?.match(/\w+\.txt/g) ?? [], why = `${ticks} ${more} ${before}: ${names(B)} [${line}]`;
    assert.ok(!said.some((n) => names(B).includes(n)), why); assert.equal(new Set(said).size, said.length, why); for (const n of ['note.txt', ...(more ? ['other.txt'] : [])]) assert.ok(names(B).includes(n) || said.includes(n), why);
  }
});
for (const [how, end, line] of [['refused', 'refuse', 'This message was not sent (runtime unavailable). Send it again when the computer is reachable.'], ['closed before it went', null, 'This message was not sent: the page was closed before it went. Send it again.']]) test(`a file alone that the store refused is sent, ${how}, and its tab is closed: the next tab says that and names it, once, also if the bot was left before that was drawn`, async () => {
  for (const left of [false, true]) {
    reset(); store('fail'); const A = await open(); A.write('', [FILE()]); await tick(); if (end) await A.send(end); else { server.slow = 1000; void A.send('ok'); await tick(); } gone(A);
    const B = await open('bo'); if (left) { await B.show('ada', false); await B.show('bo'); } await B.show('ada');
    assert.deepEqual([B.m.box.text, names(B)], ['', []]); const says = B.says() ?? ''; assert.equal(says, `${line} ${LOST}`);
    await B.show('bo'); await B.show('ada'); sees(B, '', [], undefined, 'after another bot'); assert.equal(W.disk['barkbot.waiting.ada'], undefined, 'its tile'); await shut(B); sees(await open(), '', [], undefined, 'loaded again');
  }
});
for (const nolocks of [false, true]) test(`a file alone that the store refused is sent and refused while its person is at another bot, and its tab is open: another tab says nothing of it, and it is there when they come back${nolocks ? ' (no locks)' : ''}`, async (t) => {
  reset(); W.nolocks = nolocks; t.after(() => { W.nolocks = false; }); refuses('readwrite'); const A = await open(); A.write('', [FILE()]); await sleep(5);
  server.ms = 30; void A.send('refuse'); await A.show('bo'); await sleep(80); const B = await open(); await sleep(20); sees(B, '', [], undefined);
  await A.show('ada'); await sleep(20); sees(A, '', ['note.txt'], 'This message was not sent (runtime unavailable). Send it again when the computer is reachable.');
});
test('a file alone that the store refused is sent with no answer, and its tab is closed: it may have been sent, so it is said of the file, not that it is lost, and no doubt stands over the words typed next', async () => {
  reset(); store('fail'); const A = await open(); A.write('', [FILE()]); await tick(); await A.send('500'); assert.match(A.says(), /may have been sent/); gone(A);
  const B = await open(), its = 'May have been sent, so look in the conversation before you add again: note.txt.'; sees(B, '', [], its); B.write('quite new words'); await tick(); sees(B, 'quite new words', [], its); assert.ok(!B.o.mayHaveGone(its)); B.write('', []); await tick(); B.write('more'); sees(B, 'more', [], undefined);
});
test('words that may have gone stand in the box while a file sent after them is on its way and taken: their doubt is not taken away with it', async () => {
  reset(); const C = await open(); C.write('of another tab'); await tick(); await C.send('500'); assert.match(C.says(), /may have been sent/); await tick();
  const A = await open('bo'); await A.show('ada'); A.write('', [FILE()]); await stored(); await sleep(20); store('fail'); server.ms = 60; void A.send('ok'); await tick(4); close(C); await tick();
  await A.show('bo'); await A.show('ada'); assert.equal(A.m.box.text, 'of another tab'); assert.match(A.says() ?? '', /may have been sent/); await took(); gone(A);
  const B = await open(); assert.equal(B.m.box.text, 'of another tab'); assert.deepEqual(names(B), []); assert.match(B.says() ?? '', /may have been sent/);
});
test('the box waits for one read of the store, not for two after each other', async () => {
  reset(); await cut(); let reads = 0; W.idbMode = (what, _tab, name) => { if (what === 'readonly' && name === 'barkbot-waiting') reads++; return 'ok'; };
  const B = await open(); sees(B, '', [], LOST); const first = reads; reset(); const A = await open(); A.write('', [FILE()]); await stored(); await shut(A); reads = 0;
  W.idbMode = (what, _tab, name) => { if (what === 'readonly' && name === 'barkbot-waiting') reads++; return 'ok'; }; sees(await open(), '', ['note.txt'], undefined); assert.equal(first, reads);
});
