// A box is emptied in one tab, and another tab that is still open has just the same in its own row (app/src/chat/own-draft.ts `settle`, outbox.ts `copies`): that stays, words and
// files, and is there when its tab is loaded again. Sent instead, or with that tab closed, it goes as before. Put back in the first tab (Undo), it is still the same draft.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, server, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const alive = setInterval(() => {}, 1000), real = Date.now; let off = 0; Date.now = () => real() + off; after(() => { clearInterval(alive); Date.now = real; });
const FILE = (id = 'f', name = 'note.txt') => ({ id, name, size: '3B', data: 'bm8=' }), WAIT = 'barkbot-waiting', SENT = 'This was sent from another tab. Look in the conversation before sending it again.';
const open = async (ses) => { const t = await writer('ada', false, ses); await tick(); await sleep(5); return t; };
const shut = async (...all) => { for (const t of all) if (t.open) close(t); await tick(); };
const kept = () => W.dbs[WAIT]?.all.get('ada')?.files.map((f) => f.id) ?? [];
const until = async (so, what) => { for (let i = 0; i < 1000 && !so(); i++) await sleep(2); assert.ok(so(), what); };
const STORES = { works: () => 'ok', 'is slow': (what) => ({ late: what === 'readwrite' ? 25 : 3 }), refuses: (what, _t, name) => (what === 'readwrite' && name === WAIT ? 'fail' : 'ok') };
const LOCKS = { 'with locks': false, 'without locks': true, 'locks refused': 'refused' };
const WHAT = { words: ['can you', []], 'words with a file': ['see this', [FILE()]], 'a file alone': ['', [FILE()]] };
const is = (t, [words, files], why, line) => { assert.deepEqual([t.m.box.text, t.m.box.files.map((f) => f.id), t.says()], [words, files.map((f) => f.id), line], why); };
const NONE = ['', []];
/** A holds `what`, and B reads it, a tab of its own or a copy of A. */
const two = async (what, { lock = false, store = 'works', copy = false } = {}) => {
  reset(); off = 0; W.nolocks = lock; const A = await open(); A.write(...what); if (what[1].length) await until(() => kept().includes('f'), 'in the store'); await sleep(5);
  const B = await open(copy ? new Map(A.ses) : undefined); is(B, what, 'B shows it'); W.idbMode = STORES[store]; return { A, B };
};
const empty = async (t) => { t.write('', []); await sleep(40); };
/** Every tab is closed, and one is opened, and once more. */
const last = async (tabs, what, why) => { await shut(...tabs); W.idbMode = STORES.works; W.quota = () => false; for (const n of ['next', 'the one after']) { const t = await open(); is(t, what, `${why}: ${n}`); await shut(t); } };
const lone = () => Object.keys(W.disk).filter((k) => /^barkbot\.(own|old|let)\./.test(k));
/** How A goes, and comes again. */
const GOES = { loaded: (A) => close(A), killed: (A) => { close(A, true); off += 61_000; }, 'quiet for over a minute, and loaded': (A) => { off += 70_000; close(A); } };

for (const [name, what] of Object.entries(WHAT)) for (const [how, lock] of Object.entries(LOCKS)) {
  for (const store of what[1].length ? Object.keys(STORES) : ['works']) for (const copy of [false, true]) test(`${name}, ${how}, the store ${store}${copy ? ', B a copy of A' : ''}: emptied in B, A open: A has it still when it is loaded again, and no line`, async () => {
    for (const [goes, go] of Object.entries(GOES)) {
      const { A, B } = await two(what, { lock, store, copy }); if (goes.startsWith('quiet')) off += 70_000;
      await empty(B); is(A, what, `${goes}: A's screen`); go(A); await tick(); W.idbMode = STORES.works;
      const again = await open(A.ses); is(again, what, goes); is(B, NONE, goes); await shut(B); await last([again], what, goes);
    }
  });
  test(`${name}, ${how}: A is closed later: it comes in the next tab, once, and emptied there it stays away`, async () => {
    const { A, B } = await two(what, { lock }); await empty(B); await B.show('bo'); await B.show('ada'); await sleep(5); is(B, NONE, 'B stays empty while A is open'); await shut(A, B);
    const C = await open(); is(C, what, 'the next'); await empty(C); await last([C], NONE, 'emptied there'); assert.deepEqual(lone(), []); if (what[1].length) await until(() => !kept().length, 'the store lets go');
  });
  test(`${name}, ${how}: A is closed first, and then B is emptied: it goes, and so does its file`, async () => {
    const { A, B } = await two(what, { lock }); await shut(A); await empty(B); if (what[1].length) await until(() => !kept().length, 'the store lets go'); await last([B], NONE, 'closed');
  });
  test(`${name}, ${how}: one tab only: emptied, also as it is killed right after, it stays away`, async () => {
    reset(); off = 0; W.nolocks = lock; const A = await open(); A.write(...what);
    if (what[1].length) await until(() => kept().includes('f'), 'in the store');
    await shut(A); const again = await open(A.ses); is(again, what, 'loaded'); await empty(again); close(again, true); off += 61_000; await last([], NONE, 'killed');
  });
  test(`${name}, ${how}: three tabs: emptied in B and then in C, A has it; emptied in A too, none has`, async () => {
    const { A, B } = await two(what, { lock }), C = await open(); is(C, what, 'C'); await empty(B); await empty(C); await shut(A); const again = await open(A.ses); is(again, what, 'A'); await empty(again); await last([again, B, C], NONE, 'emptied in all');
  });
  test(`${name}, ${how}: sent from B and taken: A's copy goes, and A says so`, async () => {
    const { A, B } = await two(what, { lock }); B.write(`${what[0]} x`); await sleep(5); B.write(...what); await sleep(20); await B.send('ok'); await sleep(40); is(A, what, 'A', SENT); assert.equal(server.ran.length, 1); await last([A, B], NONE, 'sent');
  });
}
test('Undo in B after it was emptied: the words are the same draft again: they stand once in the next tab, and sent from there A\'s copy goes', async () => {
  for (const lock of Object.values(LOCKS)) for (const back of [false, true]) for (const then of ['closed', 'written on', 'sent', 'emptied again', 'A loaded']) {
    const { A, B } = await two(WHAT.words, { lock }), why = `${lock}, ${back}, ${then}`; if (back) { B.write('can you!'); await sleep(5); B.write('can you'); await sleep(5); }
    await empty(B); B.write('x'); await sleep(5); await empty(B); B.write('can you'); await sleep(5);
    if (then === 'written on') { B.write('can you call'); await sleep(5); await last([A, B], ['can you call', []], why); }
    else if (then === 'sent') { await B.send('ok'); await sleep(20); is(A, WHAT.words, why, SENT); await last([A, B], NONE, why); }
    else if (then === 'emptied again') { await empty(B); await last([A, B], WHAT.words, why); }
    else if (then === 'A loaded') { await shut(A); const again = await open(A.ses); is(again, WHAT.words, why); await last([again, B], WHAT.words, why); }
    else await last([A, B], WHAT.words, why);
  }
});
test('the draft began in B, A wrote on and back, B is emptied and put back: once', async () => {
  reset(); off = 0; const B = await open(); B.write('can you'); await sleep(5); const A = await open(); A.write('can you!'); await sleep(5); A.write('can you'); await sleep(5); await empty(B); B.write('can you'); await sleep(5); await last([A, B], WHAT.words, 'closed');
});
test('other words after the emptying: both stand, whole, and nothing is taken for a version of the other', async () => {
  const { A, B } = await two(WHAT.words); await empty(B); B.write('new'); await sleep(5); await B.send('ok'); await sleep(20); is(A, WHAT.words, 'A'); B.write('more'); await sleep(5); await shut(A, B); const C = await open(); is(C, ['can you\nmore', []], 'closed', 'Some of this was written in another tab.');
});
test('A is closed, B is emptied with its file and put back at once with a file of its own: that is kept', async () => {
  for (const store of ['works', 'is slow']) { const { A, B } = await two(WHAT['words with a file'], { store }); await shut(A); B.write('', []); B.write('see this', [FILE()]); await sleep(80); assert.deepEqual(kept(), ['f']); await last([B], WHAT['words with a file'], store); }
});
test('the file of a closed tab stands in a third tab too, with other words: B is emptied, and the third has it still', async () => {
  const { A, B } = await two(WHAT['words with a file']), C = await open(); C.write('mine'); await sleep(20); await shut(A); await empty(B); assert.deepEqual(kept(), ['f']); await shut(C); const again = await open(C.ses); is(again, ['mine', [FILE()]], 'C');
});
test('storage nearly full: what A has kept in its row stays there when B is emptied', async () => {
  for (const what of [WHAT.words, WHAT['words with a file']]) for (const free of [0, 40, 150, 400]) {
    const { A, B } = await two(what), used = () => Object.entries(W.disk).reduce((n, [k, v]) => n + k.length + v.length, 0), max = used() + free; W.quota = (k, v) => used() - (k.length + W.disk[k]?.length || 0) + k.length + String(v).length > max;
    await empty(B); W.quota = () => false; await shut(A); const again = await open(A.ses); is(again, what, `${free}`); await shut(again, B);
  }
});
test('as today: a tab that only shows what was written in B, and had no letter of its own, has no row: emptied in B, it is empty when it is loaded again', async () => {
  for (const what of Object.values(WHAT)) { reset(); off = 0; const B = await open(); B.write(...what); await sleep(20); const A = await open(); is(A, what, 'shown'); await empty(B); is(A, what, 'on the screen'); await shut(A); is(await open(A.ses), NONE, 'loaded'); }
});
test('but one letter typed there, or a file added, and put back to just the same: it is that tab\'s own, and stays', async () => {
  for (const lock of Object.values(LOCKS)) for (const what of Object.values(WHAT)) for (const by of ['a letter', 'a file']) {
    reset(); off = 0; W.nolocks = lock; const B = await open(); B.write(...what); await sleep(20); const A = await open(), { files } = A.m.box;
    if (by === 'a letter') A.write(`${what[0]}x`); else A.write(what[0], [...files, FILE('g', 'more.txt')]); await sleep(20); A.write(what[0], files); await sleep(20); await empty(B);
    await shut(A); const again = await open(A.ses); is(again, what, `${lock}, ${by}`); await last([again, B], what, `${lock}, ${by}`);
  }
});
test('Undo in B once A has sent it: it is no version of that any more', async () => {
  const { A, B } = await two(WHAT.words); await empty(B); await A.send('ok'); await sleep(20); B.write('can you'); await sleep(5); assert.ok(B.o.bases.get('ada').every((b) => !b.h)); await last([A, B], WHAT.words, 'closed');
});
