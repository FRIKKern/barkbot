// Words are written on with in one tab, and what they began from is sent from another (app/src/chat/own-draft.ts `sayPart`, outbox.ts `copies`, `sentToo`): the box that holds them says
// that some of it was sent already, for as long as it holds them. The note that says so takes no room from any words.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, server, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const alive = setInterval(() => {}, 1000), real = Date.now; let off = 0; Date.now = () => real() + off; after(() => { clearInterval(alive); Date.now = real; });
const PART = 'Some of this was sent already. Look in the conversation before sending it.', LATER = 'A later version of this was sent. Look in the conversation before sending it.';
const LOCKS = { 'with locks': false, 'without locks': true, 'locks refused': 'refused' }, KEY = 'barkbot.part.ada';
const S = 'can you', L = 'can you come to the meeting on Friday', on = (w, x = 'at noon') => `${w} ${x}`;
const FILE = (id = 'f', name = 'note.txt') => ({ id, name, size: '3B', data: 'bm8=' });
const open = async (ses) => { const t = await writer('ada', false, ses); await tick(); await sleep(5); return t; };
const shut = async (...all) => { for (const t of all) if (t.open) close(t); await tick(); };
const put = async (t, text, files) => { t.write(text, files); await sleep(12); };
const send = async (t, end = 'ok') => { await t.send(end); await sleep(20); };
const is = (t, text, line, why) => assert.deepEqual([t.m.box.text, t.says()], [text, line], why);
const fresh = async (lock = false) => { reset(); off = 0; W.nolocks = lock; return open(); };
/** What A holds, and the tabs beside it, as B is about to send. `sent`: what B sends. */
const ORDERS = {
  'A wrote it, B shows it': async (copy) => { const A = await open(); await put(A, S); const B = await open(copy && new Map(A.ses)); is(B, S); await put(A, on(S)); return { A, B, holds: on(S), sent: S }; },
  'B wrote it, A shows it': async (copy) => { const B = await open(); await put(B, S); const A = await open(copy && new Map(B.ses)); is(A, S); await put(A, on(S)); return { A, B, holds: on(S), sent: S }; },
  'A wrote it, both write on': async (copy) => { const A = await open(); await put(A, L); const B = await open(copy && new Map(A.ses)); await put(B, on(L, 'or not')); await put(A, on(L)); return { A, B, holds: on(L), sent: on(L, 'or not') }; },
  'B wrote it, both write on': async (copy) => { const B = await open(); await put(B, L); const A = await open(copy && new Map(B.ses)); await put(A, on(L)); await put(B, on(L, 'or not')); return { A, B, holds: on(L), sent: on(L, 'or not') }; },
  'a third wrote it, and is emptied': async (copy) => { const C = await open(); await put(C, L); const A = await open(copy && new Map(C.ses)); const B = await open(); is(B, L); await put(A, on(L)); await put(B, `${L}?`); await put(B, L); await put(C, ''); return { A, B, C, holds: on(L), sent: L }; },
};
const start = async (order, lock, copy) => { reset(); off = 0; W.nolocks = lock; const o = await ORDERS[order](copy); is(o.A, o.holds, undefined, 'nothing is sent yet'); return o; };

for (const order of Object.keys(ORDERS)) for (const [how, lock] of Object.entries(LOCKS)) for (const copy of [false, true]) {
  const of = `${order}${copy ? ', a copy' : ''}, ${how}`;
  test(`${of}: sent from B and taken: A says that some of it was sent, also shown again, loaded, killed and quiet, and in the next tab`, async () => {
    for (const goes of ['loaded', 'killed', 'quiet', 'closed']) {
      const { A, B, C, holds, sent } = await start(order, lock, copy); await send(B); assert.equal(server.ran.at(-1).content, sent); is(A, holds, PART, goes); is(B, '', undefined, 'B');
      await A.show('bo'); assert.equal(A.says(), undefined, 'another bot'); await A.show('ada'); await sleep(5); is(A, holds, PART, 'shown again');
      if (goes === 'quiet') off += 70_000; close(A, goes === 'killed'); if (goes === 'killed') off += 61_000; if (goes === 'closed') await shut(B, ...(C ? [C] : [])); await tick();
      const again = await open(goes === 'closed' ? undefined : A.ses); is(again, holds, PART, `${goes}: again`); await put(again, `${holds}!`); is(again, `${holds}!`, PART, `${goes}: written on`);
      await shut(again, B, ...(C ? [C] : [])); const next = await open(); is(next, `${holds}!`, PART, `${goes}: the next`); await send(next); is(next, '', undefined, 'sent'); await put(next, 'new'); is(next, 'new', undefined, 'what is new'); assert.equal(server.ran.length, 2, 'nothing went by itself');
    }
  });
  test(`${of}: refused, or no answer: nothing is said; found to be taken later, it is`, async () => {
    for (const end of ['refuse', 'lost', '500']) { const { A, B, holds } = await start(order, lock, copy); await send(B, end); is(A, holds, undefined, end); if (end === 'lost') { await send(B); is(A, holds, PART, 'sent again'); } }
  });
}
test('the line goes when those words are taken out, and stays while they stand', async () => {
  for (const lock of Object.values(LOCKS)) for (const order of ['B wrote it, A shows it', 'A wrote it, B shows it']) {
    const { A, B } = await start(order, lock); await send(B); await put(A, `so, ${S}, at noon`); is(A, `so, ${S}, at noon`, PART, 'words before it'); await put(A, 'can youth'); is(A, 'can youth', undefined, 'part of a word'); await put(A, 'toucan you'); is(A, 'toucan you', undefined, 'part of a word before it');
    await put(A, 'at noon'); is(A, 'at noon', undefined); await put(A, ''); is(A, '', undefined); await put(A, S); is(A, S, undefined, 'a new draft, that reads the same');
  }
});
test('the page is told as the open box holds it no more, or again', async () => {
  const { A, B } = await start('B wrote it, A shows it'), heard = []; await send(B); A.o.listen(() => heard.push(A.o.partHere('ada'))); await put(A, 'at noon'); assert.equal(heard.at(-1), false); await put(A, on(S)); assert.equal(heard.at(-1), true);
});
test('a tab that only shows what A wrote on says so too', async () => {
  const { A, B } = await start('B wrote it, A shows it'), C = await open(); is(C, on(S), undefined); await send(B); is(C, on(S), PART); is(A, on(S), PART);
});
test('a message of A that was refused says so too, after why it did not go', async () => {
  const { A, B } = await start('B wrote it, A shows it'); await send(A, 'refuse'); await send(B); assert.match(A.says(), /^This message was not sent \(runtime unavailable\)\. Some of this was sent already\. Look in the conversation before sending it\.$/); await shut(A, B); const next = await open(); assert.equal(next.m.box.text, on(S)); assert.ok(next.says().endsWith(PART), next.says());
});
test('a file that went with the message: A, with the same file and other words, says so; without it, or with one it added itself, nothing', async () => {
  for (const lock of Object.values(LOCKS)) for (const [name, files, line] of [['the same', [FILE()], PART], ['none', [], undefined], ['one of its own of that name', [FILE('g')], undefined]]) {
    const B = await fresh(lock); await put(B, '', [FILE()]); await sleep(20); const A = await open(); assert.equal(A.m.box.files.length, 1); await put(A, 'look', files); await put(B, 'here is the note', [FILE()]); await send(B); await sleep(20);
    is(A, 'look', line, name); assert.equal(A.m.box.files.length, files.length); await shut(A, B); const next = await open(); is(next, 'look', line, `${name}: next`); assert.equal(next.m.box.files.length, files.length);
  }
});
test('words that were never read from the other tab, a few that both began from, and words of A\'s that B took out: nothing is said', async () => {
  for (const lock of Object.values(LOCKS)) {
    let A = await fresh(lock), B = await open(); await put(A, on(L)); await put(B, L); await send(B); is(A, on(L), undefined, 'written twice');
    A = await fresh(lock); await put(A, S); B = await open(); await put(B, on(S, 'or not')); await put(A, on(S)); await send(B); is(A, on(S), undefined, 'a few');
    A = await fresh(lock); await put(A, L); B = await open(); await put(B, 'no, thanks'); await put(A, on(L)); await send(B); is(A, on(L), undefined, 'taken out');
  }
});
test('told as before: an older version, that is a later one; and emptied, nothing', async () => {
  let A = await fresh(); await put(A, L); let B = await open(); await put(B, on(L)); await send(B); is(A, L, LATER); await A.show('bo'); await A.show('ada'); await sleep(5); is(A, L, LATER, 'shown again'); await put(A, `${L}, ok`); is(A, `${L}, ok`, undefined, 'that line goes as A writes on');
  A = await fresh(); await put(A, L); B = await open(); await put(B, `${L}?`); await put(B, L); await send(B); assert.match(A.says(), /^This was sent from another tab\./); await put(A, on(L)); is(A, on(L), undefined, 'and so does the one of just this');
  A = await fresh(); await put(A, L); B = await open(); await put(B, on(L)); await send(B); await shut(A, B); const late = await open(); is(late, L, LATER, 'and in the next tab');
  A = await fresh(); await put(A, L); B = await open(); const D = await open(); await put(D, on(L)); await put(B, on(L, 'or not')); await send(B); is(D, on(L), PART); is(A, L, LATER); await shut(A); const again = await open(A.ses); is(again, L, LATER, 'beside one that has some of it, also loaded again');
  const o = await start('B wrote it, A shows it'); await put(o.B, ''); is(o.A, on(S), undefined);
});
test('without locks, and quiet for over a minute: A\'s words stay its own after another tab has shown them with the line', async () => {
  const { A, B } = await start('B wrote it, A shows it', true); await send(B); off += 70_000; const C = await open(); is(C, on(S), PART); await put(C, ''); await A.show('bo'); await A.show('ada'); await sleep(5); is(A, on(S), PART);
});
test('joined with what another closed tab left: the words stand there with the line', async () => {
  for (const lock of Object.values(LOCKS)) for (const order of ['B wrote it, A shows it', 'A wrote it, B shows it']) {
    const { A, B } = await start(order, lock); await send(B); const C = await open(); await put(C, ''); await put(C, 'other'); await shut(A, B, C);
    const D = await open(); assert.equal(D.m.box.text, `${on(S)}\nother`); assert.equal(D.says(), `Some of this was written in another tab. ${PART}`, `${order}, ${lock}`); await put(D, 'other'); is(D, 'other', undefined);
  }
});
test('after a day the note is gone', async () => {
  const { A, B } = await start('B wrote it, A shows it'); await send(B); assert.ok(W.disk[KEY]); assert.ok(!W.disk[KEY].includes(S), 'never the words'); off += 25 * 3600e3; assert.equal(A.o.partHere('ada'), false); A.prune(); assert.equal(W.disk[KEY], undefined);
});
const size = () => Object.entries(W.disk).reduce((n, [k, v]) => n + k.length + v.length, 0);
/** As a browser: a write is refused if all of it would be more than `max` letters. */
const full = (max) => { W.quota = (k, v) => size() - (k in W.disk ? k.length + W.disk[k].length : 0) + k.length + String(v).length > max(); };
test('no room for the note: nothing is said, and all else is as it was', async () => {
  const { A, B } = await start('B wrote it, A shows it'); W.quota = (k) => k.startsWith('barkbot.part.'); await send(B); is(A, on(S), undefined); assert.equal(W.disk[KEY], undefined); await shut(A, B); is(await open(), on(S), undefined);
});
test('nearly full: words, a new bot\'s form and what Up knows are kept at just the same room with the note there as without it', async () => {
  const WRITES = {
    'words typed on': async (A) => { const t = on(S, 'x'.repeat(300)); await put(A, t); return Object.entries(W.disk).filter(([k]) => /^barkbot\.(own|draft)\./.test(k)).map(([k, v]) => [k.split('.')[1], v.includes('x'.repeat(300))]).sort().join(); },
    'words of a third tab': async (A, C) => { await put(C, 'y'.repeat(300)); return Object.values(W.disk).filter((v) => v.includes('y'.repeat(300))).length; },
    'a message with no answer': async (A, C) => { await put(C, 'z'.repeat(150)); await send(C, 'lost'); return Object.values(W.disk).filter((v) => v.includes('z'.repeat(150))).length; },
    'what Up knows': async (A) => { A.past.addSent('ada', 'u'.repeat(300)); return Object.values(W.disk).filter((v) => v.includes('u'.repeat(300))).length; },
    'the shared draft': async (A) => { const d = await import(`../app/src/chat/drafts.ts?page=${A.n}`); return d.keepWords('cy', 'w'.repeat(300)); },
  };
  let gave = 0, stayed = 0;
  for (const [name, write] of Object.entries(WRITES)) for (const room of [0, 150, 250, 310, 330, 420, 520, 700, 1000]) {
    const got = [];
    for (const note of [true, false]) {
      const { A, B } = await start('B wrote it, A shows it'), C = await open('x'); await C.show('ada', false); await send(B); assert.ok(W.disk[KEY]); const its = KEY.length + W.disk[KEY].length;
      if (!note) { for (const t of W.tabs) delete t.ls?.[KEY]; delete W.disk[KEY]; }
      const max = size() + room + (note ? 0 : its); full(() => max); got.push(await write(A, C)); if (note) W.disk[KEY] ? stayed++ : gave++; W.quota = () => false;
    }
    assert.deepEqual(got[0], got[1], `${name}, ${room} letters of room`);
  }
  assert.ok(gave > 5, `it gave way ${gave} times`);
});
