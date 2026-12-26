// A file follows its words (app/src/chat/draft-kept.ts `load`, `letGo`, `leaveIt`, own-draft.ts `once`): joining, sending or emptying a draft never leaves the words
// without the file or the file without the words, and what its person took out stays out.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, server, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const { baseOf, once } = await import('../app/src/chat/own-draft.ts'); // once lib/tabs.mjs can read it
const alive = setInterval(() => {}, 1000); after(() => clearInterval(alive));
const FILE = (id = 'f', name = 'note.txt') => ({ id, name, size: '3B', data: 'bm8=' }), DOUBT = /may have been sent/, LONG = 'these words are more than thirty letters long.';
const open = async (ses) => { const t = await writer('ada', false, ses); await tick(); return t; };
const ids = (t) => t.m.box.files.map((f) => f.id);
const is = (t, words, files, line, why) => { assert.deepEqual([t.m.box.text, ids(t)], [words, files], why); if (line) assert.match(t.says() ?? '', line, why); else if (line === null) assert.doesNotMatch(t.says() ?? '', DOUBT, why); assert.doesNotMatch(t.says() ?? '', /Not kept/, why); };
const until = async (so, what) => { for (let i = 0; i < 2000 && !so(); i++) await sleep(2); assert.ok(so(), what); };
const noWrite = (which = () => true) => { W.idbMode = (what, t, name) => (what === 'readwrite' && name === 'barkbot-waiting' && which(t) ? 'fail' : 'ok'); };
const works = () => { W.idbMode = () => 'ok'; W.quota = () => false; };
const slow = () => { W.idbMode = (what) => ({ late: what === 'readwrite' ? 30 : 5 }); };
const store = () => W.dbs['barkbot-waiting']?.all ?? new Map();
const inStore = (id, key = 'ada') => until(() => store().get(key)?.files.some((f) => f.id === id), 'in the store');
const shut = async (...all) => { for (const t of all) if (t?.open) close(t); await tick(); };
const again = async (t) => { await t.show('bo'); await sleep(10); await t.show('ada'); await sleep(40); };
const LINE = { 500: DOUBT, refuse: /not sent/ };
/** Closed, and opened twice more: what a person has then, each time. */
const next = async (all, words, files, line, why) => { await shut(...all); works(); for (let i = 0; i < 2; i++) { const t = await open(); await sleep(20); is(t, words, files, line, `${why}, next ${i}`); await shut(t); } };
const locks = (how) => { reset(); W.nolocks = how; };
const LOCKS = { 'with locks': false, 'without locks': true, 'locks refused': 'refused' };
/** Every page that is gone was so long ago. */
const old = () => { for (const [k, v] of Object.entries(W.disk)) if (/^barkbot\.(own|out)\./.test(k)) { const o = JSON.parse(v); if (o.beat) o.beat -= 2 * 864e5; o.at -= 2 * 864e5; W.disk[k] = JSON.stringify(o); } };

// 1. The store took the file with the message, and nothing after that. What is written on from it in another tab lists the file and has not got it.
/** A's message with its file is back in A, and only the message has the file. */
const onlyInMessage = async (words, how) => { const A = await open(); A.write(words, [FILE()]); await inStore('f'); await sleep(10); let answer; server.next = [() => new Promise((ok) => { answer = ok; })]; const sent = A.send(); await until(() => answer, 'asked'); await sleep(10); noWrite(); answer(how); await sent; await sleep(30); assert.ok(!store().get('ada'), 'only the message has it'); return A; };
for (const words of ['w4.', LONG]) for (const how of ['500', 'refuse']) for (const sends of ['once', 'twice']) for (const [name, lock] of Object.entries(LOCKS)) {
  test(`${words.length} letters, ${how}, sent ${sends}, ${name}: the store has the file with the message only, and another tab wrote on: the file comes once, no word is lost, and nothing asks for the file`, async () => {
    for (const first of ['A', 'B']) { locks(lock); const A = await onlyInMessage(words, how), B = await open(); is(B, words, ['f'], LINE[how]); B.write(`${words} w5.`); await sleep(20); if (sends === 'twice') { await A.send(how); await sleep(30); }
      await shut(...(first === 'A' ? [A, B] : [B, A])); works(); const C = await open(); await sleep(40); const text = C.m.box.text; assert.ok(words === LONG ? [`${LONG} w5.`, `${LONG}\nw5.`].includes(text) : ['w4.\nw4. w5.', 'w4. w5.\nw4.'].includes(text), text); is(C, text, ['f'], LINE[how], first); assert.ok(store().get('ada')?.files.some((f) => f.id === 'f'), 'kept'); await next([C], text, ['f'], LINE[how], first); }
  });
}
test('the same, and the store still takes nothing: the file is with its words in the next tab, and in the one after', async () => {
  reset(); const A = await onlyInMessage('w4.', '500'), B = await open(); B.write('w4. w5.'); await sleep(20); await A.send('500'); await sleep(30); await shut(A, B); const C = await open(); await sleep(40); is(C, 'w4. w5.\nw4.', ['f'], DOUBT); await shut(C); const D = await open(); assert.ok(D.m.box.text.includes('w4. w5.')); assert.deepEqual(ids(D), ['f']);
});
test('the same, and the message is taken after all, or its words were changed: no file is made of nothing', async () => {
  reset(); let A = await onlyInMessage('w4.', '500'), B = await open(); B.write('w4. w5.'); await sleep(20); A.send('ok'); await sleep(40); await shut(A, B); works(); let C = await open(); assert.equal(C.m.box.text, 'w4. w5.'); assert.deepEqual(ids(C), []);
  reset(); A = await onlyInMessage('w4.', '500'), B = await open(); B.write('other words'); await sleep(20); await A.send('500'); await sleep(30); await shut(A, B); works(); C = await open(); assert.deepEqual(ids(C), ['f']); for (const w of ['w4.', 'other words']) assert.ok(C.m.box.text.includes(w)); assert.doesNotMatch(C.says(), /Not kept/);
});
test('a file that a third draft lists too, and one more that nobody has: the first is there once, only the second is asked for', async () => {
  reset(); const A = await onlyInMessage('w4.', '500'), B = await open(); B.write('w4. w5.', [...B.m.box.files, FILE('g', 'gone.txt')]); await sleep(20); const D = await open(); D.write('w4. and d', D.m.box.files); await sleep(20); await shut(A, B, D); works(); const C = await open(); await sleep(30); assert.deepEqual(ids(C), ['f']); assert.match(C.says(), /Not kept, so add again: gone\.txt/); assert.doesNotMatch(C.says(), /note\.txt/);
});

// 2. The box is sent, emptied or written in while its bot is being opened.
const MODES = { works, slow, refuses: () => noWrite() };
/** "w4." of a closed tab got no answer; B wrote on from it, is at another bot, and comes back; `n` moments later its person `does` something. */
const whileRead = async (words, how, mode, n, does) => {
  reset(); const A = await open(); A.write(words, [FILE()]); await sleep(10); const B = await open(); B.write(`${words} w5.`); await sleep(10); await A.send(how); await sleep(10); await B.show('bo'); await shut(A); MODES[mode]();
  let read = false; const p = B.show('ada').then(() => { read = true; }); for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); const early = !read; await does(B); await p; await sleep(mode === 'slow' ? 150 : 40); return { B, early };
};
for (const words of ['w4.', LONG]) for (const how of ['500', 'refuse']) for (const mode of Object.keys(MODES)) {
  test(`${words.length} letters, ${how}, the store ${mode}: the box is emptied while it is read: the message comes with its file, there or the next time, or neither does`, async () => {
    let whole = 0; const L = LINE[how]; for (const n of [0, 2, 4, 6, 9]) { const { B } = await whileRead(words, how, mode, n, (t) => t.write('', [])), now = B.m.box.text; if (now) is(B, words, ['f'], L, `${n}`); else assert.deepEqual(ids(B), [], `${n}`);
      await shut(B); works(); const C = await open(); await sleep(20); if (now) assert.equal(C.m.box.text, words, `${n}`); whole += !!C.m.box.text; if (C.m.box.text) { is(C, words, ['f'], L, `${n} next`); await next([C], words, ['f'], L, `${n}`); } else { assert.deepEqual(ids(C), [], `${n} next`); await next([C], '', [], null, `${n}`); } }
    assert.ok(whole, 'it came back in some');
  });
  test(`${words.length} letters, ${how}, the store ${mode}: the box is sent while it is read, and taken: the message comes with its file, or not at all`, async () => {
    for (const n of [0, 2, 4, 6, 9]) { const { B } = await whileRead(words, how, mode, n, (t) => void t.send('ok')); if (B.m.box.text) is(B, words, ['f'], undefined, `${n}`); await shut(B); works(); const C = await open(); await sleep(20); assert.equal(server.ran.filter((r) => r.content === `${words} w5.`).length, 1); if (C.m.box.text) is(C, words, ['f'], undefined, `${n} next`); else assert.deepEqual(ids(C), [], `${n} next`); }
  });
}
test('emptied while it is read, and something new is typed at once: the new words stay, and the message has its file', async () => {
  for (let n = 0; n < 6; n++) { const { B } = await whileRead('w4.', '500', 'works', n, (t) => { t.write('', []); t.write('new'); }); assert.ok(B.m.box.text.includes('new'), `${n}`); assert.equal(B.m.box.text.includes('w4.'), ids(B).includes('f'), `${n}`); await sleep(30); await shut(B); const C = await open(); assert.equal(C.m.box.text.includes('w4.'), ids(C).includes('f'), `${n} next`); assert.ok(C.m.box.text.includes('new')); }
});
test('emptied while it is read, and another open tab has a draft: the box stays empty, and what is typed next is its own', async () => {
  for (let n = 0; n < 6; n++) { reset(); const A = await open(); A.write('of A', [FILE()]); await sleep(10); const B = await writer('bo'); await B.show('ada'); B.write('of B', []); await sleep(10); A.write('of A too'); await sleep(10); await B.show('bo'); const p = B.show('ada'); for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); B.write('', []); await p; await sleep(20); is(B, '', [], undefined, `${n}`); assert.equal(B.o.seen.get('ada'), undefined, 'an empty box shows no draft of another tab'); is(A, 'of A too', ['f']); B.write('next'); await sleep(20); await shut(B); const C = await open(B.ses); is(C, 'next', [], undefined, `${n}`); await shut(A, C); const D = await open(); assert.ok(D.m.box.text.includes('of A too') && D.m.box.text.includes('next')); assert.deepEqual(ids(D), ['f']); }
});
test('the box is empty as nothing is drawn in it yet: it gets both words and file', async () => {
  for (const lock of Object.values(LOCKS)) for (const how of ['500', 'refuse']) for (const mode of ['works', 'slow']) { locks(lock); const A = await open(); A.write('w4.', [FILE()]); await inStore('f'); await sleep(10); await A.send(how); await sleep(20); const B = await open(); await shut(A); if (lock) old(); MODES[mode](); const C = await writer('bo'); void C.show('ada', false); await sleep(1); await C.show('ada'); await sleep(80); is(C, 'w4.', ['f'], LINE[how], `${lock} ${how} ${mode}`); await shut(B); }
});

// 3. The open box has the message, and a closed tab wrote on from it.
const wroteOn = async (first, on, { how, files = [FILE()], onFiles } = {}) => { const A = await open(); A.write(first, files); await sleep(15); if (how) { await A.send(how); await sleep(20); } const B = await open(); B.write(on, onFiles ?? B.m.box.files); await sleep(25); await shut(B); return A; };
for (const [name, lock] of Object.entries(LOCKS)) for (const how of ['500', 'refuse', undefined]) test(`${name}, ${how ?? 'never sent'}: tab 1 has "w4." and a closed tab wrote on from it: shown again, the words stand once, with the file once`, async () => {
  locks(lock); const A = await wroteOn('w4.', 'w4. w5.', { how }); if (lock) old(); await again(A); is(A, 'w4.\nw5.', ['f'], how ? LINE[how] : null); await again(A); is(A, 'w4.\nw5.', ['f']); await shut(A); if (lock) old(); await next([], 'w4.\nw5.', ['f'], how ? LINE[how] : null, name);
});
for (const [what, first, on, o] of [
  ['its words were changed there', 'w4.', 'x4. w5.', {}], ['something was written before them', 'w4.', 'aaa w4. w5.', {}], ['they go on in the same word', 'ok', 'okay ok', {}], ['its file was taken out there', 'w4.', 'w4. w5.', { onFiles: [] }],
]) test(`the same, but ${what}: both stay, whole`, async () => { reset(); const A = await wroteOn(first, on, { how: '500', ...o }); await again(A); is(A, `${first}\n${on}`, ['f'], DOUBT); });
test('a short word its person typed anew, in the box or in the other tab, is never cut', async () => {
  reset(); let A = await open(); A.write('ok'); await sleep(10); const B = await open(); B.write('', []); await sleep(10); B.write('ok then'); await sleep(20); await shut(B); await again(A); is(A, 'ok\nok then', []);
  reset(); A = await wroteOn('ok', 'ok then', { how: '500', files: [] }); A.write('', []); A.write('ok'); await sleep(20); await again(A); is(A, 'ok then\nok', []);
  reset(); A = await wroteOn('ok', 'ok then', { how: '500', files: [] }); A.write('ok!'); await sleep(20); await again(A); is(A, 'ok then\nok!', []);
});

// 4 and 5. A file that stands in another tab's box is that tab's, also if this one's box had it once.
/** C had A's message in its box, and it left as A sent it again. */
const hadIt = async (how, lock = false, first = '500') => { locks(lock); const A = await open(); A.write('see this', [FILE()]); await inStore('f'); await sleep(10); await A.send(first); await sleep(25); const C = await open(); is(C, 'see this', ['f']); await A.send(how); await sleep(40); is(C, '', []); return { A, C }; };
/** A changes its words, and there is no room for its row. */
const noRoom = async (A) => { W.quota = (k, _v, t) => t === A && k.startsWith('barkbot.own.'); A.write('see this and'); await sleep(30); };
const NEXT = { types: async (C) => { C.write('c'); }, 'types with a file of its own': async (C) => { C.write('c', [FILE('own', 'own.txt')]); }, 'types and sends': async (C) => { C.write('c'); await sleep(20); await C.send('ok'); }, 'types and is emptied': async (C) => { C.write('c'); await sleep(10); C.write('', []); } };
for (const [what, does] of Object.entries(NEXT)) for (const mode of ['works', 'slow']) test(`C had the file, A sent it again and has no room for what is written since; C ${what}, the store ${mode}: the file is in the store, and in the next tab with its line`, async () => {
  for (const [name, lock] of Object.entries(LOCKS)) { const { A, C } = await hadIt('500', lock); MODES[mode](); await noRoom(A); await does(C); await sleep(mode === 'slow' ? 200 : 40); is(A, 'see this and', ['f'], DOUBT); assert.ok(store().get('ada')?.files.some((f) => f.id === 'f'), name); await shut(A, C); works(); const D = await open(); await sleep(20); assert.ok(ids(D).includes('f'), name); assert.equal(ids(D).length, what.includes('own') ? 2 : 1); assert.match(D.says() ?? '', DOUBT, name); }
});
test('the same, and the message was surely refused both times: the file is in the next tab, and no line says that it may have been sent', async () => {
  const { A, C } = await hadIt('refuse', false, 'refuse'); await noRoom(A); C.write('c'); await sleep(40); await shut(A, C); works(); const D = await open(); assert.deepEqual(ids(D), ['f']); assert.doesNotMatch(D.says() ?? '', DOUBT);
});
test('the same, refused first and no answer the second time: the line says so', async () => {
  const { A, C } = await hadIt('500', false, 'refuse'); await noRoom(A); C.write('c'); await sleep(40); await shut(A, C); works(); const D = await open(); assert.deepEqual(ids(D), ['f']); assert.match(D.says() ?? '', DOUBT);
});
test('C was emptied by its person while A has the file, then A has no room, and C types: A has it still, and so has the store; the next tab, with both closed, has A\'s words with the file and its line, and what C typed', async () => {
  for (const lock of Object.values(LOCKS)) { locks(lock); const A = await open(); A.write('see this', [FILE()]); await inStore('f'); await sleep(10); await A.send('500'); await sleep(25); const C = await open(); C.write('', []); await sleep(30); await noRoom(A); C.write('c'); await sleep(40); is(A, 'see this and', ['f'], DOUBT); assert.ok(store().get('ada')?.files.some((f) => f.id === 'f')); await shut(A, C); works(); const D = await open(); assert.deepEqual(D.m.box.text.split('\n').sort(), ['c', 'see this and']); assert.deepEqual(ids(D), ['f']); assert.match(D.says() ?? '', DOUBT); }
});
for (const drawn of [true, false]) for (let at = 1; at < 6; at++) test(`C had the file${drawn ? '' : ', and was left before it was drawn'}, it is hidden as C is shown again, another tab writes just then (${at}), and A has no room: nothing deletes it`, async () => {
  reset(); const A = await open(); A.write('see this', [FILE()]); await inStore('f'); await sleep(10); await A.send('500'); await sleep(30); const C = await writer('bo'), B = await open(); await C.show('ada', drawn); if (drawn) C.write('', []); await sleep(30); B.write('b', []); await sleep(15); B.write('', []); await sleep(30); await C.show('bo'); await sleep(10); const X = await open(); X.write('from X', []); await sleep(20); B.write('q'); await sleep(5); B.write('', []); await sleep(20); await shut(X);
  let n = 0; const q = C.nav.locks.query; C.nav.locks.query = async () => { if (++n === at) { B.write('B wrote'); await sleep(1); } return q(); }; await C.show('ada'); C.nav.locks.query = q; await sleep(30); await noRoom(A); C.write(`${C.m.box.text} c`, [...C.m.box.files, FILE('own', 'own.txt')]); await sleep(30); C.write('', []); await sleep(30); is(A, 'see this and', ['f'], DOUBT); assert.ok(store().get('ada')?.files.some((f) => f.id === 'f'), `${at}`);
});
test('the same, and A lets go of the file in the moment C reads: C, that had it and hides it, deletes it not', async () => {
  for (const at of [2, 3, 4]) for (const k of [1, 2, 3]) {
    reset(); const A = await open(); A.write('see this', [FILE()]); await inStore('f'); await sleep(10); await A.send('500'); await sleep(30); const C = await writer('bo'), B = await open(); await C.show('ada', false); await sleep(20); B.write('b', []); await sleep(10); B.write('', []); await sleep(20); await C.show('bo'); await sleep(10); const X = await open(); X.write('from X', []); await sleep(15); B.write('q'); await sleep(5); B.write('', []); await sleep(15); await shut(X);
    let n = 0; const q = C.nav.locks.query; C.nav.locks.query = async () => { if (++n === at) { B.write('B wrote'); await sleep(1); } else if (n === at + k) await noRoom(A); return q(); };
    await C.show('ada'); C.nav.locks.query = q; await sleep(40); if (n < at + k) continue; C.write(`${C.m.box.text} c`, [...C.m.box.files, FILE('own', 'own.txt')]); await sleep(30); is(A, A.m.box.text, ['f'], DOUBT); assert.ok(store().get('ada')?.files.some((f) => f.id === 'f'), `${at} ${k}`);
  }
});
// What its person took out, emptied or sent stays away.
const DONE = { 'takes the file out': async (A) => { A.write('see this', []); }, 'empties the box': async (A) => { A.write('', []); }, 'changes the words, and sends': async (A) => { A.write('see this and'); await sleep(20); await A.send('ok'); }, sends: async (A) => { await A.send('ok'); } };
for (const [what, does] of Object.entries(DONE)) for (const [name, lock] of Object.entries(LOCKS)) test(`${name}: C had the file, and A ${what}: it comes back in no tab, not after another bot, and not once A is closed`, async () => {
  for (const mode of ['works', 'slow']) for (const types of [true, false]) { const { A, C } = await hadIt('500', lock); MODES[mode](); await does(A); await sleep(mode === 'slow' ? 250 : 50); if (types) { C.write('c'); await sleep(40); } await again(C); assert.ok(!ids(C).includes('f')); await again(A); assert.ok(!ids(A).includes('f')); await shut(A); if (lock) old(); await again(C); assert.ok(!ids(C).includes('f')); assert.doesNotMatch(C.says() ?? '', /Not kept/); await shut(C); if (lock) old(); for (let i = 0; i < 2; i++) { const D = await open(); assert.deepEqual(ids(D), []); assert.doesNotMatch(D.says() ?? '', /Not kept/); await shut(D); } }
});
test('a tab with the same session as A: what A has is not taken from it, and what it took out stays out', async () => {
  for (const out of [false, true]) { const { A, C } = await hadIt('500'); const copy = await open(new Map(A.ses)); assert.ok(!ids(copy).includes('f') || copy.says()); if (out) A.write('see this', []); else await noRoom(A); await sleep(20); C.write('c'); copy.write('copy', []); await sleep(40); await shut(A, C, copy); works(); const D = await open(); assert.equal(ids(D).includes('f'), !out); }
});
test('A adds the same file anew: it is a new one, and gets no line', async () => {
  const { A, C } = await hadIt('ok'); A.write('anew', [FILE('f2')]); await inStore('f2'); await sleep(10); C.write('c'); await sleep(30); await shut(A); const D = await open(); is(D, 'anew', ['f2'], null); await shut(D, C);
});
test('the storage is full for every word: A still has the file, and the store does', async () => {
  const { A, C } = await hadIt('500'); W.quota = (k, v) => !(k in W.disk) || v.length > W.disk[k].length; A.write('see this and'); await sleep(30); C.write('c'); await sleep(40); is(A, 'see this and', ['f'], DOUBT); assert.ok(store().get('ada')?.files.some((f) => f.id === 'f'));
});
test('short words are cut only beside the box they stand in: not beside a message that comes to it too, nor by an id alone', () => {
  const m = { id: 'm', text: 'w4.', items: [], has: [], draft: false }, y = { id: 'y', text: 'w4. w5.', items: [], has: [], draft: true, bases: [baseOf('m', 'w4.')] }, said = (...all) => once(all).map((b) => b.text);
  assert.deepEqual(said({ ...m, l: null }, y), ['w4.', 'w5.']); assert.deepEqual(said({ ...m, l: {} }, y), ['w4.', 'w4. w5.']); assert.deepEqual(said({ ...m, l: null }, { ...y, bases: [baseOf('other', 'w4.')] }), ['w4.', 'w4. w5.']); assert.deepEqual(said({ ...m, l: null, text: 'w4' }, y), ['w4', 'w4. w5.']);
});
// The box is sent while its bot is being read, and its tab is closed before the answer: the older message waits, and has its file in the next tab.
for (const how of ['500', 'refuse']) for (const [name, lock] of Object.entries(LOCKS)) test(`${name}: "w4. w5." is sent in the moment its bot is opened (A's "w4.": ${how}), and its tab is closed before the answer: the file is in the next tab, once`, async () => {
  for (const turns of [0, 4]) for (const ms of [2, 60]) {
    locks(lock); const A = await open(); A.write('w4.', [FILE()]); await inStore('f'); await sleep(10); const B = await open(); B.write('w4. w5.'); await sleep(10); await A.send(how); await sleep(10); await B.show('bo'); await shut(A);
    server.ms = 1000; void B.show('ada'); for (let i = 0; i < turns; i++) await new Promise((r) => setImmediate(r));
    void B.send('ok'); await sleep(ms); close(B); server.ms = 0; await sleep(15);
    const D = await open(); await until(() => ids(D).includes('f'), `the file is back, turns ${turns}, ${ms} ms`); await sleep(20);
    assert.deepEqual(ids(D), ['f']); assert.match(D.m.box.text, /w4\. w5\./); assert.doesNotMatch(D.says() ?? '', /Not kept/); await shut(D);
  }
});
