// One tab: a message with a file is on its way, its person opens another bot and comes back (app/src/chat/draft-kept.ts `stored`, `rest`). What that message has is
// the message's, not the box's, also when the store has not moved its file: taken, nothing of it stands there; not taken, it comes back once, with its line.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, server, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const alive = setInterval(() => {}, 1000); after(() => clearInterval(alive));
const FILE = (id = 'f', name = 'note.txt') => ({ id, name, size: '3B', data: 'bm8=' }), DOUBT = /may have been sent/;
const open = async (bot, ses) => { const t = await writer(bot, false, ses); await tick(); return t; };
const ids = (t) => t.m.box.files.map((f) => f.id);
const sees = (t, words, files, why) => assert.deepEqual([t.m.box.text, ids(t), t.says()], [words, files, undefined], why);
const doubts = (t, words, files, why) => { assert.deepEqual([t.m.box.text, ids(t)], [words, files], why); assert.match(t.says() ?? '', DOUBT, why); };
const until = async (is, what) => { for (let i = 0; i < 2000 && !is(); i++) await sleep(2); assert.ok(is(), what); };
const STORES = {
  works: () => {},
  'is slow': () => { W.idbMode = (what) => ({ late: what === 'readwrite' ? 30 : 5 }); },
  refuses: () => { W.idbMode = (what, _t, name) => (what === 'readwrite' && name === 'barkbot-waiting' ? 'fail' : 'ok'); },
  'is full, and the browser\'s other one too': () => { STORES.refuses(); W.quota = (k, v) => !(k in W.disk) || v.length > W.disk[k].length; },
  'refuses, and there is no room for the message\'s own row': () => { STORES.refuses(); W.quota = (k) => k.startsWith('barkbot.out.'); },
};
/** On its way from tab A with a file, till `answer(how)`. `before`: what else happens first. */
const onItsWay = async (store, words = 'see this', before = async () => {}) => {
  reset(); const A = await open(); A.write(words, [FILE()]); await until(() => W.dbs['barkbot-waiting']?.all.get('ada')?.files.some((f) => f.id === 'f'), 'in the store'); await sleep(10); await before(A); STORES[store]();
  let answer; const asked = new Promise((ok) => { answer = ok; }); server.next = [() => asked];
  const sent = A.send(); await until(() => server.asked.length, 'asked'); return { A, answer: async (how) => { answer(how); await sent; await sleep(50); await tick(); } };
};
const away = async (t) => { await t.show('bo'); await t.show('ada'); await sleep(5); };
const works = () => { W.idbMode = () => 'ok'; W.quota = () => false; W.late = null; };
/** The page is drawn anew without being loaded again: what it knew of its boxes is gone, what the modules know is not. */
const anew = async (t) => { t.m.alive = false; t.m = undefined; for (const b of Object.keys(t.drafts)) delete t.drafts[b]; await t.show('ada'); await sleep(5); };
const nextTab = async (...all) => { await sleep(40); for (const t of all) close(t); works(); await tick(); return open(); };

for (const store of Object.keys(STORES)) {
  for (const typed of ['', 'typed since']) {
    test(`the store ${store}; ${typed ? 'words typed since' : 'nothing typed'}: taken after the return, the file and the line are not in the box; the words are, also on the next return`, async () => {
      const { A, answer } = await onItsWay(store); await away(A); sees(A, '', [], 'as it is on its way'); if (typed) A.write(typed);
      await answer('ok'); sees(A, typed, []); await away(A); sees(A, typed, []); assert.equal(server.ran.length, 1);
    });
    test(`the store ${store}; ${typed ? 'words typed since' : 'nothing typed'}: taken before the return, the same`, async () => {
      const { A, answer } = await onItsWay(store); if (typed) A.write(typed); await A.show('bo'); await answer('ok'); await A.show('ada'); sees(A, typed, []); await away(A); sees(A, typed, []);
    });
    for (const how of ['refuse', '500', 'lost', 'silent']) test(`the store ${store}; ${typed ? 'words typed since' : 'nothing typed'}: not taken (${how}), it comes back once, whole, with its line`, async () => {
      for (const when of ['after', 'before']) {
        const { A, answer } = await onItsWay(store); await A.show('bo'); if (when === 'before') await answer(how); await A.show('ada'); if (typed && when === 'after') A.write(typed); if (when === 'after') await answer(how);
        const words = typed && when === 'after' ? `see this\n${typed}` : 'see this', line = how === 'refuse' ? /not sent/ : DOUBT;
        assert.deepEqual([A.m.box.text, ids(A)], [words, ['f']], when); assert.match(A.says() ?? '', line, when); await away(A); assert.deepEqual([A.m.box.text, ids(A)], [words, ['f']], when); assert.match(A.says() ?? '', line, when);
      }
    });
  }
  test(`the store ${store}: a file its person adds since, also the same one, stays`, async () => {
    const { A, answer } = await onItsWay(store); await away(A); A.write('with it', [...A.m.box.files, FILE('own')]); await answer('ok'); sees(A, 'with it', ['own']); await away(A); sees(A, 'with it', ['own']);
  });
}
test('a file with no words, the same: taken it is not there, refused it is there once', async () => {
  for (const how of ['ok', '500']) { const { A, answer } = await onItsWay('refuses', ''); await away(A); sees(A, '', []); await answer(how); if (how === 'ok') sees(A, '', []); else doubts(A, '', ['f']); }
});
test('gone to and fro many times, and taken while the box is being read', async () => {
  const { A, answer } = await onItsWay('refuses'); for (let i = 0; i < 4; i++) await away(A); sees(A, '', []); await A.show('bo'); const back = A.show('ada'), done = answer('ok'); await back; await done; sees(A, '', []); await away(A); sees(A, '', []);
});
test('words typed before leaving, and typed on after: only they stand there', async () => {
  const { A, answer } = await onItsWay('refuses'); A.write('and next', []); await away(A); sees(A, 'and next', []); A.write('and next one'); await answer('ok'); sees(A, 'and next one', []); sees(await nextTab(A), 'and next one', []);
});
test('closed with no answer while its box shows nothing: the next tab has the message, with its line, and the file', async () => {
  for (const store of ['works', 'refuses']) for (const killed of [false, true]) { const { A } = await onItsWay(store); await away(A); sees(A, '', []); close(A, killed); works(); await tick(); doubts(await open(), 'see this', ['f'], store); }
});
test('loaded again before the answer: that page heard none, so the message is there with its line', async () => {
  for (const store of ['works', 'refuses']) { const { A, answer } = await onItsWay(store); await away(A); close(A); await answer('ok'); const B = await open('ada', A.ses); doubts(B, 'see this', ['f'], store); await away(B); doubts(B, 'see this', ['f'], store); }
});
test('loaded again after the answer: nothing of it is there, the words typed since are', async () => {
  for (const typed of ['', 'typed since']) { const { A, answer } = await onItsWay('refuses'); await away(A); if (typed) A.write(typed); await answer('ok'); close(A); await tick(); const B = await open('ada', A.ses); sees(B, typed, []); await away(B); sees(B, typed, []); }
});
for (const store of ['works', 'is slow', 'refuses']) for (const how of ['ok', '500']) test(`a second tab beside it, the store ${store}, ${how === 'ok' ? 'taken' : 'no answer'}: the first tab shows the other's words, never its own file as theirs`, async () => {
  const { A, answer } = await onItsWay(store), B = await open(); B.write('typed in B'); await sleep(10); await away(A);
  assert.deepEqual([A.m.box.text, ids(A), A.says()], ['typed in B', [], undefined]); if (store === 'refuses') doubts(B, 'typed in B', ['f']);
  await answer(how); if (how === 'ok') { sees(A, 'typed in B', []); sees(B, 'typed in B', []); await away(A); sees(A, 'typed in B', []); sees(await nextTab(A, B), 'typed in B', []); } else { doubts(A, 'see this\ntyped in B', ['f']); if (store === 'refuses') doubts(B, 'typed in B', ['f']); }
});
test('a second tab that only shows the file, taken and refused; and one closed before the answer', async () => {
  for (const shut of [false, true]) for (const how of ['ok', 'refuse']) {
    const { A, answer } = await onItsWay('refuses'), B = await open(); doubts(B, '', ['f']); if (shut) { B.write('typed in B'); await sleep(10); close(B); await tick(); }
    await away(A); sees(A, shut ? 'typed in B' : '', []); await answer(how); if (how === 'ok') { sees(A, shut ? 'typed in B' : '', []); if (!shut) sees(B, '', []); } else { assert.deepEqual(ids(A), ['f']); assert.match(A.m.box.text, /^see this/); }
  }
});
test('two of its messages on their way, each with a file: the one that was not taken comes back alone', async () => {
  const { A, answer } = await onItsWay('refuses'), h = { id: A.o.newId(), text: 'another', pictures: [], files: [FILE('g', 'other.txt')] }, out = A.o.enter('ada', h, 0); await tick(); await away(A); sees(A, '', []);
  await answer('ok'); await away(A); sees(A, '', []); A.o.back(out, 'It was not sent.'); A.d.returned('ada'); await away(A); assert.deepEqual([A.m.box.text, ids(A)], ['another', ['g']]);
});
test('two of its messages on their way beside another tab\'s words: once one is taken, those words are still only that tab\'s, and stand once in the next', async () => {
  const { A, answer } = await onItsWay('refuses'), out = A.o.enter('ada', { id: A.o.newId(), text: 'another', pictures: [], files: [FILE('g', 'other.txt')] }, 0); await tick(); A.d.again('ada', { maybe: 'It may have been sent.', beside: (x) => x });
  const B = await open(); B.write('typed in B', []); await sleep(10); await away(A); sees(A, 'typed in B', []); await answer('ok'); sees(A, 'typed in B', []); assert.equal(W.disk['barkbot.draft.ada'], 'typed in B', 'the draft all tabs share is that tab\'s still');
  const own = JSON.parse(W.disk[Object.keys(W.disk).find((k) => k.startsWith('barkbot.own.') && k.endsWith(A.o.thisPage()))]); assert.deepEqual([own.text, own.items.map((i) => i.id), own.with], ['', ['g'], [[out.id, ['g']]]]);
  const C = await nextTab(A, B); assert.deepEqual([C.m.box.text.split('typed in B').length, C.m.box.text.split('another').length], [2, 2]); assert.match(C.says(), /Not kept, so add again: other\.txt/, 'the store never had that one');
});
test('another tab\'s words, only shown here as the message is taken: sent from there, this box says so', async () => {
  const { A, answer } = await onItsWay('refuses'), B = await open(); B.write('typed in B', []); await sleep(10); await away(A); await answer('ok'); B.write('typed in B, and more'); await B.send('ok'); await sleep(10); assert.equal(A.m.box.text, 'typed in B'); assert.match(A.says() ?? '', /A later version of this was sent/);
});
test('words that another tab wrote over the draft all tabs share, and not its id: they are not taken for the message\'s, and stay', async () => {
  for (const [store, line] of [['refuses', undefined], ['refuses, and there is no room for the message\'s own row', DOUBT]]) {
    const { A } = await onItsWay(store), { keepWords } = await import(`../app/src/chat/drafts.ts?page=${A.n}`); await A.show('bo'); keepWords('ada', 'written elsewhere'); await A.show('ada');
    assert.deepEqual([A.m.box.text, ids(A)], ['written elsewhere', []]); if (line) assert.match(A.says() ?? '', line); else assert.equal(A.says(), undefined);
  }
});
test('the page is drawn anew: the words typed since are there, with no doubt of a file that is not', async () => {
  const { A, answer } = await onItsWay('refuses'); A.write('and next', []); await sleep(5); await anew(A); sees(A, 'and next', []); await answer('ok'); sees(A, 'and next', []); await anew(A); sees(A, 'and next', []);
});
test('the same, with no room for the message\'s own row: its words stand there with those typed since, and with their doubt; none is lost', async () => {
  const { A } = await onItsWay('refuses, and there is no room for the message\'s own row'); A.write('and next', []); await sleep(5); await anew(A); doubts(A, 'see this\nand next', []);
});
test('taken out with no room to note it, and put back: it is there when the page is drawn anew', async () => {
  reset(); const A = await open(), f = FILE(); A.write('with it', [f]); await until(() => W.dbs['barkbot-waiting']?.all.get('ada')?.files.length, 'in the store'); W.quota = (k) => k.startsWith('barkbot.let.'); A.write('with it', []); await sleep(20); A.write('with it', [f]); await sleep(20); await anew(A); sees(A, 'with it', ['f']);
});
test('a file that was never sent gets no line that it may have been, in this tab or the next', async () => {
  const { A, answer } = await onItsWay('works'); await away(A); A.write('mine', [FILE('own')]); await sleep(20); await anew(A); sees(A, 'mine', ['own']); await answer('refuse'); assert.doesNotMatch(A.says(), DOUBT); const B = await nextTab(A); assert.deepEqual(ids(B).sort(), ['f', 'own']); assert.doesNotMatch(B.says() ?? '', DOUBT);
});
for (const mine of [[], [FILE('own')]]) test(`words typed${mine.length ? ', and a file added,' : ''} while the store is still busy with the message, the page drawn anew, and the store then refuses: the words stand there, and in the next tab`, async () => {
  reset(); const A = await open(); A.write('see this', [FILE()]); await sleep(8); let writes = 0; W.idbMode = (what, _t, name) => (what === 'readwrite' && name === 'barkbot-waiting' ? (writes++ ? 'fail' : { late: 80 }) : 'ok');
  void A.kept.keepWaiting('bo', [], [FILE('x')], new Set()); await sleep(1); let answer; server.next = [() => new Promise((ok) => { answer = ok; })];
  const sent = A.send(); await sleep(3); A.write('my next words', mine); await sleep(5); await anew(A); await until(() => answer, 'asked'); answer('ok'); await sent; await sleep(20);
  // The file added was never in a store: no page could have it.
  assert.equal(A.m.box.text, 'my next words'); assert.equal((await nextTab(A)).m.box.text, 'my next words');
});
