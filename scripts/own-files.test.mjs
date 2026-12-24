// A file a person took out of the box, or sent, stays gone, and one they kept is there, whatever the browser's store of files has answered when the
// tab is closed (app/src/chat/own-draft.ts letNote, draft-kept.ts write, outbox.ts letGoing). The words go at once, a file only when the store
// has let go of it. On lib/tabs.mjs's `writer`: the real modules, a box for each tab.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { W, server, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const FILE = (name) => ({ id: name, name, size: '3B', data: 'bm8=' }), ONE = FILE('one.txt'), TWO = FILE('two.txt');
const open = async (bot) => { const t = await writer(bot); await tick(); return t; };
const until = async (what, is) => { for (let i = 0; i < 2000 && !is(); i++) await sleep(5); assert.ok(is(), what); };
const kept = () => W.dbs['barkbot-waiting']?.all.get('ada')?.files.map((f) => f.name) ?? [];
const has = (...names) => until(`the store has just ${names}`, () => String(kept()) === String(names));
/** Every tab has heard all the others wrote, and the store has done all it was asked. */
const quiet = async () => { for (let calm = 0; calm < 3;) { const was = Object.values(W.dbs).map((d) => d.tail); await Promise.all(was); await tick(); await sleep(1); calm = W.tabs.every((t) => !t.open || !t.inbox.length) && Object.values(W.dbs).every((d, i) => d.tail === was[i]) ? calm + 1 : 0; } };
const notes = () => Object.keys(W.disk).filter((k) => k.startsWith('barkbot.let.'));
const box = (t) => [t.m.box.text, t.m.box.files.map((f) => f.name)];
/** The store of files, for writes: never answers, or refuses. Tabs that are opened after it was let go find what it had. */
const HOW = { quick: null, 'never answers': 'stuck', 'refuses every write': 'fail' };
const store = (how) => { W.idbMode = (what, _tab, name) => (how && what === 'readwrite' && name === 'barkbot-waiting' ? how : 'ok'); };
/** All tabs are closed, in this moment, and what they asked of the store and had no answer to is not done. */
const shut = (...tabs) => { for (const t of tabs) close(t); store(null); for (const d of Object.values(W.dbs)) d.tail = d.write = Promise.resolve(); };
const start = async (text, ...files) => { reset(); const A = await open(); A.write(text, files); await has(...files.map((f) => f.name)); return A; };
const later = async () => { const t = await open(), its = box(t); close(t); await tick(); const u = await open(); assert.deepEqual(box(u), its, 'opened once more'); close(u); return its; };

// [what is done, what is in the box next time]
const OUT = {
  'the box is emptied': [(A) => A.write('', []), ['', []]],
  'the file is taken out, the words stay': [(A) => A.write('see this', []), ['see this', []]],
  'one of two is taken out': [(A) => A.write('see this', [TWO]), ['see this', ['two.txt']], [ONE, TWO]],
  'only a file, taken out': [(A) => A.write('', []), ['', []], [ONE], ''],
  'taken out and put back': [(A) => { A.write('see this', []); A.write('see this', [ONE]); }, ['see this', ['one.txt']]],
  'taken out, put back and taken out': [(A) => { A.write('', []); A.write('', [ONE]); A.write('', []); }, ['', []]],
};
for (const [what, [go, then, files = [ONE], words = 'see this']] of Object.entries(OUT)) for (const [how, mode] of Object.entries(HOW)) for (const tabs of [1, 2]) {
  test(`${what}, and ${tabs === 2 ? 'both tabs are' : 'the tab is'} closed at once; the store ${how}`, async () => {
    const A = await start(words, ...files), all = [A];
    if (tabs === 2) all.push(await open()); // it only shows it
    store(mode); go(A); shut(...all);
    assert.deepEqual(await later(), then);
  });
}
test('closed only when the store has let go of it: the same, and no note is left', async () => {
  for (const [go, then, files = [ONE], words = 'see this'] of Object.values(OUT)) {
    const A = await start(words, ...files); go(A);
    await has(...then[1]); await until('no note', () => !notes().length); shut(A);
    assert.deepEqual(await later(), then);
  }
});
test('the next page lets go of what the store still has, and of the note', async () => {
  const A = await start('', ONE); A.write('', []); shut(A);
  assert.deepEqual([kept(), notes().length], [['one.txt'], 1]);
  const b = await open(); assert.deepEqual(box(b), ['', []]);
  await has(); await until('no note', () => !notes().length);
});
test('and does so also where it has words of its own', async () => {
  const A = await start('see this', ONE); A.write('see this', []); shut(A);
  const b = await open(); b.write('see this, please'); await has(); await until('no note', () => !notes().length);
  assert.deepEqual(box(b), ['see this, please', []]);
});
test('taken out, put back, and closed when the store has answered: it is there', async () => {
  const A = await start('see this', ONE);
  A.write('see this', []); await tick(1); A.write('see this', [ONE]);
  await quiet(); shut(A);
  assert.deepEqual(await later(), ['see this', ['one.txt']]);
});
test('taken out, put back and taken out while the store is slow: an answer to the first is none to the last', async () => {
  const A = await start('', ONE); let n = 0;
  W.idbMode = (what, _tab, name) => (what !== 'readwrite' || name !== 'barkbot-waiting' ? 'ok' : ++n === 3 ? 'stuck' : 'ok');
  A.write('', []); await tick(1); A.write('', [ONE]); await tick(1); A.write('', []);
  await until('the last is asked for', () => n === 3); await has('one.txt'); await tick(); shut(A);
  assert.deepEqual(await later(), ['', []]);
});
test('another tab has it in a box of its own: it stays there, though it is taken out or sent here', async () => {
  for (const go of [(A) => A.write('', []), async (A) => { void A.send('ok'); await taken(); }]) for (const mode of [null, 'stuck']) {
    const A = await start('see this', ONE), B = await open(); B.write('my own words'); await quiet();
    store(mode); await go(A); await tick(); shut(A, B);
    assert.deepEqual((await later())[1], ['one.txt']);
  }
});

/** Closed in the moment Barkpark's yes is written, before anything else is done. */
const taken = async () => { const is = () => Object.entries(W.disk).some(([k, v]) => k.startsWith('barkbot.went.') && v.includes('"ok":1')); for (let i = 0; i < 1e6 && !is(); i++) await new Promise(setImmediate); assert.ok(is(), 'taken'); };
for (const [how, mode] of Object.entries(HOW)) for (const tabs of [1, 2]) {
  const start2 = async () => { const A = await start('see this', ONE), all = [A]; if (tabs === 2) all.push(await open()); store(mode); return [A, all]; };
  const which = `${tabs === 2 ? ', a second tab shows it' : ''}; the store ${how}`;
  test(`sent and taken, and closed in that moment${which}: it is in no box`, async () => {
    const [A, all] = await start2(); void A.send('ok'); await taken(); shut(...all);
    assert.deepEqual(await later(), ['', []]);
  });
  test(`sent and taken, and closed after${which}: it is in no box`, async () => {
    const [A, all] = await start2(); await A.send('ok'); shut(...all);
    assert.deepEqual(await later(), ['', []]);
  });
  test(`sent and refused, and closed${which}: it is there, once`, async () => {
    const [A, all] = await start2(); await A.send('refuse'); shut(...all);
    assert.deepEqual(await later(), ['see this', ['one.txt']]);
  });
  test(`sent, and closed before it went${which}: it is there, once`, async () => {
    const [A, all] = await start2(); server.slow = 1000; void A.send('ok'); shut(...all);
    assert.deepEqual(await later(), ['see this', ['one.txt']]);
  });
  test(`refused, then the box is emptied, and closed at once${which}: it is in no box`, async () => {
    const [A, all] = await start2(); await A.send('refuse'); await tick(); A.write('', []); shut(...all);
    assert.deepEqual(await later(), ['', []]);
  });
}
test('just what was sent stands in another tab too, written there: its file goes with it, also when both are closed at once', async () => {
  const A = await start('see this', ONE), B = await open();
  B.write('see this now'); await quiet(); B.write('see this'); await quiet();
  store('stuck'); await B.send('ok'); shut(A, B);
  assert.deepEqual(await later(), ['', []]);
});
test('a file that waits with no list of its own (a full storage) is not taken away by a note', async () => {
  const A = await start('', ONE); A.write('', []); shut(A);
  W.dbs['barkbot-waiting'].all.set('ada', { pictures: [], files: [{ ...ONE, loose: true }] });
  assert.deepEqual(box(await open()), ['', ['one.txt']]);
});
test('taken out of one tab while it is on its way from another, and that one closed at once: once it is taken, it is in no box', async () => {
  const A = await start('see this', ONE), B = await open(); B.write('my own words'); await quiet();
  server.ms = 60; const p = A.send('ok'); await until('on its way', () => server.asked.length);
  B.write('my own words', []); shut(B); await p; shut(A);
  const c = await open(); assert.deepEqual(box(c), ['my own words', []]);
  c.write('', []); await quiet(); shut(c); // and not when those words are gone too
  assert.deepEqual([await later(), kept()], [['', []], []]);
});
test('no note is left: sent, or just what was sent stands in another tab', async () => {
  const A = await start('see this', ONE); await A.send('ok'); await quiet(); assert.deepEqual([kept(), notes()], [[], []]);
  const B = await start('see this', ONE), C = await open();
  C.write('see this now'); await quiet(); C.write('see this'); await quiet();
  await C.send('ok'); await quiet(); assert.deepEqual([kept(), notes()], [[], []]); shut(B, C);
});
test('no note of a file that stands in the box of another tab, or goes with a message', async () => {
  const A = await start('see this', ONE), B = await open(); B.write('my own words'); await quiet();
  store('stuck'); A.write('see this', []); await tick(); assert.deepEqual(notes(), []); shut(A, B);
  const C = await start('see this', ONE); store('stuck'); server.slow = 1000; void C.send('ok'); await sleep(5); await tick(); assert.deepEqual([C.m.box.text, notes()], ['', []]); shut(C);
});
test('sent from one tab, taken out of another, which is closed at once, and only then the store answers the first: the note stands', async () => {
  const A = await start('see this', ONE), B = await open(); B.write('my own words'); await quiet();
  W.idbMode = (what, tab, name) => (what === 'readwrite' && name === 'barkbot-waiting' && tab === A ? { late: 150 } : 'ok');
  await A.send('ok'); B.write('', []); close(B); await quiet(); shut(A);
  assert.deepEqual(await later(), ['', []]);
});
test('sent, refused and written on with before the store has answered the first time: the file is there', async () => {
  reset(); const A = await open(); let n = 0;
  W.idbMode = (what, _tab, name) => (what === 'readwrite' && name === 'barkbot-waiting' && !n++ ? { late: 100 } : 'ok');
  A.write('see this', [ONE]); await tick(); await A.send('refuse'); A.write('see this now'); await quiet(); shut(A);
  assert.deepEqual(await later(), ['see this now', ['one.txt']]);
});
test('words written while the store takes its time with the file: it is asked once', async () => {
  reset(); const A = await open(); let n = 0;
  W.idbMode = (what, _tab, name) => (what === 'readwrite' && name === 'barkbot-waiting' ? (n++, { late: 100 }) : 'ok');
  for (const words of ['s', 'se', 'see', 'see this']) { A.write(words, [ONE]); await tick(); }
  assert.equal(n, 1); await quiet(); shut(A); assert.deepEqual(await later(), ['see this', ['one.txt']]);
});
test('found and not drawn yet, and something else is written: nobody took the file out, so there is no note', async () => {
  const A = await start('see this', ONE); shut(A);
  const b = await open('bo'); await b.show('ada', false); b.write('typed before it was drawn'); assert.deepEqual(notes(), []); shut(b);
});
/** Room for just so many letters more than stand there now. */
const full = (more) => { const used = () => Object.entries(W.disk).reduce((n, [k, v]) => n + k.length + v.length, 0), max = used() + more; W.quota = (k, v) => used() - (k in W.disk ? k.length + W.disk[k].length : 0) + k.length + v.length > max; };
const lists = () => Object.entries(W.disk).flatMap(([k, v]) => (k.startsWith('barkbot.own.') ? [JSON.parse(v).text] : []));
test('the storage is full, and the last room is taken by the note of a file that left its box: the words written next are kept, and the note goes', async () => {
  const A = await start('see this', ONE), B = await open(); B.write('words of another tab, some of which are deleted later', []); await quiet();
  store('stuck'); A.write('see this', []); await tick(); assert.equal(notes().length, 1);
  full(5); let words = 'see this';
  // A letter more each time. First the row gives up what other tabs are told of it (own-draft.ts lessIfFull). Then there is room only where the note stands.
  for (let i = 0; i < 300 && notes().length && lists().includes(words); i++) { words += 'x'; A.write(words); await tick(); }
  // The draft that all tabs share is the other tab's from here, so only A's own row has A's words.
  B.write('words of another tab'); await tick(); shut(A, B); W.quota = () => false;
  const [text] = await later(); assert.ok(text.includes(words), `${words.length} letters, and in the box: ${text}`);
  assert.deepEqual(notes(), []);
});
test('the storage is full: with a note or with none, a message that was refused is kept in the same way and comes back with the same words and line, however little room there was', async () => {
  const newId = crypto.randomUUID; let n = 0;
  const comes = async (room, note) => {
    n = 0; const A = await start('see this', ONE); store('stuck'); A.write('see this', []); await tick(); full(room); // the same room for both
    if (!note) A.ls.removeItem(notes()[0]);
    await A.send('refuse'); await tick(); const row = Object.entries(W.disk).filter(([k]) => k.startsWith('barkbot.out.')).map(([, v]) => JSON.parse(v)).map((o) => [o.state, o.line]);
    shut(A); W.quota = () => false; const t = await open(), its = [t.m.box.text, t.m.box.line, row]; close(t); return its;
  };
  crypto.randomUUID = () => `${(++n * 2654435761 % 2 ** 32).toString(16).padStart(8, '0')}-0000-4000-a000-000000000000`; // as long in each run
  try { for (let room = 0; room < 400; room += 8) assert.deepEqual([room, ...(await comes(room, true))], [room, ...(await comes(room, false))]); } finally { crypto.randomUUID = newId; }
});
/** For A's writes to the store of files, in turn: what each of them gets. The last goes on. */
const turnsOf = (A, ...all) => { let n = 0; W.idbMode = (what, tab, name) => (what === 'readwrite' && name === 'barkbot-waiting' && tab === A ? all[Math.min(n++, all.length - 1)] : 'ok'); };
test('sent and taken before the store has moved its file: noted, and the note goes when it has', async () => {
  const A = await start('see this', ONE); turnsOf(A, { late: 100 }, 'stuck');
  await A.send('ok'); await tick(); assert.equal(notes().length, 1);
  await sleep(150); await tick(); assert.deepEqual(notes(), []); shut(A); assert.deepEqual(await later(), ['', []]);
});
test('the same with a file that stood in another tab too, and was taken out there since: its note stays when the message has its own', async () => {
  const A = await start('see this', ONE), B = await open(); B.write('my own words'); await quiet(); turnsOf(A, { late: 100 }, 'stuck');
  await A.send('ok'); B.write('', []); close(B); await sleep(150); await tick(); shut(A); // the file is in the store for both
  assert.deepEqual(await later(), ['', []]);
});
test('just what stands here is sent from the other tab while the store has not answered this one, and then this is written on: the file is kept again', async () => {
  const B = await start('see this', ONE), A = await open(); W.idbMode = (what, _tab, name) => (what === 'readwrite' && name === 'barkbot-waiting' ? { late: 60 } : 'ok');
  A.write('see this now'); A.write('see this'); await tick(); await B.send('ok'); await tick(); A.write('see this too');
  await quiet(); shut(A, B); assert.deepEqual((await later())[1], ['one.txt']);
});
test('a note, from two tabs in the same moment, of a file that a message on its way still needs: an empty page that is opened does not let go of it', async () => {
  const A = await start('see this', ONE); server.slow = 1000; void A.send('ok'); await sleep(5); await quiet();
  W.disk['barkbot.let.ada.one.txt'] = '1'; W.dbs['barkbot-waiting'].all.set('ada', { pictures: [], files: [ONE] }); // as if the store had not moved it yet
  const B = await open(); assert.deepEqual(box(B), ['', []]); await quiet(); assert.deepEqual(kept(), ['one.txt']); shut(A, B);
});
test('the storage has no room for the message, and it is closed before the store has moved its file: there is no note, and it is there', async () => {
  const A = await start('see this', ONE); W.quota = (k) => k.startsWith('barkbot.out.'); store('stuck'); server.slow = 1000; void A.send('ok'); await sleep(5); await tick();
  assert.deepEqual([A.m.box.text, notes()], ['', []]); shut(A); W.quota = () => false;
  assert.deepEqual(await later(), ['see this', ['one.txt']]);
});
test('a message that was refused stands in one tab with its file, and that is taken out in another: no note, and it is there with the message', async () => {
  const A = await start('see this', ONE); await A.send('refuse'); await quiet(); const B = await open(); assert.deepEqual(box(B), ['see this', ['one.txt']]);
  B.write('see this now', []); await tick(); assert.deepEqual(notes(), []); await quiet(); shut(A, B);
  assert.deepEqual((await later())[1], ['one.txt']);
});
// While the store takes its time with the file of a message, the box it left is empty and there is writing for the bot, in another tab or in this one. Those
// words have an id by then, and the write that waited leaves it alone (draft-kept.ts write, `stood`). Without it they would come back as a second draft.
const WRITTEN = {
  'that shows it and writes on': [(B) => { B.write('see this now'); B.write('see this'); }, 'see this too', ['one.txt']],
  'that only shows it, and writes when it has gone': [() => {}, 'see this too', []],
  'that has words of its own, and then writes just what this tab wrote last': [(B) => B.write('my own', []), 'see this', []],
  'that has words of its own, and writes no more': [(B) => B.write('my own', []), 'my own', []],
};
for (const [what, [before, words, files]] of Object.entries(WRITTEN)) for (const all of [false, true]) test(`sent with a file and taken, beside a tab ${what}; the store is slow for ${all ? 'both' : 'the first'}: its words are there once`, async () => {
  const A = await start('see this', ONE), B = await open();
  W.idbMode = (does, tab, name) => (does === 'readwrite' && name === 'barkbot-waiting' && (all || tab === A) ? { late: 60 } : 'ok');
  before(B); await tick(); const sent = A.send('ok'); await sleep(5); await tick(); if (B.m.box.text !== words) B.write(words); await sent; await quiet(); shut(A, B);
  assert.deepEqual(await later(), [words, files]);
});
test('the same, but refused: what was sent is there with its file, and beside it, once, what the other tab wrote', async () => {
  const A = await start('see this', ONE), B = await open(); W.idbMode = (does, _tab, name) => (does === 'readwrite' && name === 'barkbot-waiting' ? { late: 60 } : 'ok');
  const sent = A.send('refuse'); await sleep(5); await tick(); B.write('of the other tab'); await sent; await quiet(); shut(A, B);
  const [text, files] = await later(); assert.deepEqual([text.split('\n').sort(), files], [['of the other tab', 'see this'], ['one.txt']]);
});
for (const two of [false, true]) test(`sent with a file and taken, and then its own box is written in before the store has moved the file${two ? ', and another tab too' : ''}: all is there once`, async () => {
  const A = await start('see this', ONE), all = [A]; if (two) all.push(await open());
  W.idbMode = (does, _tab, name) => (does === 'readwrite' && name === 'barkbot-waiting' ? { late: 60 } : 'ok');
  await A.send('ok'); if (two) all[1].write('of the other tab'); await tick(); A.write('and this', []); await quiet(); shut(...all);
  assert.deepEqual(await later(), [two ? 'of the other tab\nand this' : 'and this', []]);
});
