// A message with a file got no answer and stands in its tab's box again, in doubt. The file is that message's, also when the draft all tabs share is another tab's
// since, or is emptied (app/src/chat/draft-kept.ts `stored`): no tab shows it with nothing said, and it is lost in none.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, server, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const alive = setInterval(() => {}, 1000); after(() => clearInterval(alive));
const FILE = (id = 'f', name = 'note.txt') => ({ id, name, size: '3B', data: 'bm8=' }), DOUBT = /may have been sent/;
const open = async (ses) => { const t = await writer('ada', false, ses); await tick(); return t; };
const ids = (t) => t.m.box.files.map((f) => f.id);
const is = (t, words, files, line, why) => { assert.deepEqual([t.m.box.text, ids(t)], [words, files], why); if (line) assert.match(t.says() ?? '', line, why); else assert.equal(t.says(), undefined, why); };
const until = async (so, what) => { for (let i = 0; i < 2000 && !so(); i++) await sleep(2); assert.ok(so(), what); };
const refuses = () => { W.idbMode = (what, _t, name) => (what === 'readwrite' && name === 'barkbot-waiting' ? 'fail' : 'ok'); };
const STORES = {
  works: () => {},
  'is slow': () => { W.idbMode = (what) => ({ late: what === 'readwrite' ? 30 : 5 }); },
  refuses,
  'refuses, with no room for the row of the first tab': (A) => { refuses(); W.quota = (k, _v, t) => t === A && k.startsWith('barkbot.own.'); },
  'refuses, and no word in the browser may grow': () => { refuses(); W.quota = (k, v) => k in W.disk && v.length > W.disk[k].length + 400; },
};
const works = () => { W.idbMode = () => 'ok'; W.quota = () => false; };
const inStore = (id) => until(() => W.dbs['barkbot-waiting']?.all.get('ada')?.files.some((f) => f.id === id), 'in the store');
/** Sent from tab A with a file, till `answer(how)`. */
const onItsWay = async (store, words = 'see this') => {
  reset(); const A = await open(); A.write(words, [FILE()]); await inStore('f'); await sleep(10); STORES[store](A);
  let answer; const asked = new Promise((ok) => { answer = ok; }); server.next = [() => asked];
  const sent = A.send(); await until(() => server.asked.length, 'asked'); return { A, answer: async (how) => { answer(how); await sent; await sleep(50); await tick(); } };
};
/** What tab B does with the box it has. */
const B_DOES = {
  'sends something else': async (B) => { B.write('typed in B', []); await B.send('ok'); },
  'sends something of its own with a file': async (B) => { B.write('typed in B', [FILE('own', 'own.txt')]); await sleep(5); await B.send('ok'); },
  'is emptied': async (B) => { B.write('typed in B'); await sleep(5); B.write('', []); },
};
/** Every tab is closed, and the store works again: the message is there, whole, once, with its line. */
const nextHas = async (all, words, why) => { for (const t of all) close(t); works(); await tick(); is(await open(), words, ['f'], DOUBT, why); };

for (const store of Object.keys(STORES)) for (const [what, does] of Object.entries(B_DOES)) {
  test(`the store ${store}; B ${what}: a new tab does not show the file with nothing said, and A has it with its line`, async () => {
    for (const when of ['before', 'after']) {
      const { A, answer } = await onItsWay(store); let B; if (when === 'before') B = await open(); await answer('500'); B ??= await open(); await does(B); await sleep(50);
      const C = await open(); is(A, 'see this', ['f'], DOUBT, when); is(C, '', [], undefined, when);
      C.write('typed in C'); await sleep(50); is(await open(), 'typed in C', [], undefined, when); await C.send('ok'); await sleep(50); is(A, 'see this', ['f'], DOUBT, when);
      await nextHas([A, B, C], 'see this', when);
    }
  });
  test(`the store ${store}; B ${what}, and is loaded again: the same`, async () => {
    const { A, answer } = await onItsWay(store); await answer('lost'); const B = await open(); await does(B); await sleep(50); close(B); await tick();
    const again = await open(B.ses); is(again, '', []); is(A, 'see this', ['f'], DOUBT); await nextHas([A, again], 'see this');
  });
}
for (const [what, does] of Object.entries(B_DOES)) for (const store of ['works', 'refuses']) {
  test(`the store ${store}; B ${what}; A is closed or loaded again: the message comes with its line, in one box`, async () => {
    for (const how of ['closed', 'killed', 'again']) {
      const { A, answer } = await onItsWay(store); await answer('silent'); const B = await open(); await does(B); await sleep(50); close(A, how === 'killed'); await tick();
      const C = await open(how === 'again' ? A.ses : undefined); is(C, 'see this', ['f'], DOUBT, how); is(await open(), 'see this', ['f'], DOUBT, `${how}, and one more`);
    }
  });
  test(`the store ${store}; B ${what}; a file alone, and words typed beside it in A`, async () => {
    for (const typed of ['', 'typed since']) { const { A, answer } = await onItsWay(store, ''); await answer('500'); if (typed) A.write(typed); const B = await open(); await does(B); await sleep(50); is(await open(), '', []); is(A, typed, ['f'], DOUBT); }
  });
  test(`the store ${store}; B ${what}; the message was refused: it says so in A, and is not in a new tab without its words`, async () => {
    const { A, answer } = await onItsWay(store); await answer('refuse'); const B = await open(); await does(B); await sleep(50); const C = await open(); is(C, '', []); is(A, 'see this', ['f'], /not sent/); assert.doesNotMatch(A.says(), DOUBT);
    close(A); await tick(); const D = await open(); assert.deepEqual([D.m.box.text, ids(D)], ['see this', ['f']]); assert.doesNotMatch(D.says(), DOUBT);
  });
  test(`the store ${store}; B ${what}; sent once more from A and taken: the file is in no tab`, async () => {
    const { A, answer } = await onItsWay(store); await answer('500'); const B = await open(); await does(B); await sleep(50); const C = await open(); await A.send('ok'); await sleep(60); for (const t of [A, C, await open()]) is(t, '', []); close(A); close(B); close(C); works(); await tick();
  });
  test(`the store ${store}; B ${what}; the page of A is drawn anew: the file is still there, with its line`, async () => {
    const { A, answer } = await onItsWay(store); await answer('500'); const B = await open(); await does(B); await sleep(50); A.m.alive = false; A.m = undefined; for (const b of Object.keys(A.drafts)) delete A.drafts[b]; await A.show('ada'); await sleep(10);
    is(A, '', ['f'], DOUBT); await nextHas([A, B], 'see this');
  });
}
test('B is closed instead: a new tab has what B had, and the line', async () => {
  for (const typed of ['', 'typed in B']) { const { A, answer } = await onItsWay('refuses'), B = await open(); if (typed) B.write(typed); await answer('500'); close(B); await tick(); const C = await open(); assert.deepEqual(ids(C), ['f']); assert.match(C.says() ?? '', DOUBT); is(A, 'see this', ['f'], DOUBT); }
});
test('while the message is on its way and B is emptied, a new tab does not show its file with nothing said', async () => {
  for (const store of Object.keys(STORES)) { const { A, answer } = await onItsWay(store), B = await open(); await B_DOES['is emptied'](B); await sleep(50); is(await open(), '', [], undefined, store); await answer('500'); is(A, 'see this', ['f'], DOUBT, store); }
});
test('a file its person adds in a new tab, also the same one again, gets no line, and stays', async () => {
  const { A, answer } = await onItsWay('refuses'); await answer('500'); const B = await open(); await B_DOES['is emptied'](B); await sleep(50); works(); const C = await open(); C.write('mine', [FILE('own')]); await inStore('own'); await sleep(20);
  is(C, 'mine', ['own']); close(C); await tick(); is(await open(C.ses), 'mine', ['own']); is(A, 'see this', ['f'], DOUBT);
});
test('a file that never was sent stands in a new tab with no line, beside a message that got no answer', async () => {
  const { A, answer } = await onItsWay('refuses'); await answer('500'); works(); const B = await open(); B.write('', []); B.write('mine', [FILE('own')]); await inStore('own'); await sleep(20);
  is(await open(), 'mine', ['own']); close(B); await tick(); is(await open(), 'mine', ['own']); is(A, 'see this', ['f'], DOUBT);
});
// Where nobody is sure to bring the file, it is shown with the line, never hidden.
const row = (t) => Object.keys(W.disk).find((k) => k.startsWith('barkbot.out.ada.'));
for (const store of ['works', 'refuses']) {
  test(`the store ${store}; the message's row has no page in it, as an older BarkBot wrote it: words, file and line come, once`, async () => {
    const { A, answer } = await onItsWay(store); await answer('500'); const B = await open(); await B_DOES['is emptied'](B); await sleep(50); const k = row(), { page, bases, ...old } = JSON.parse(W.disk[k]); close(A, true); await tick(); W.disk[k] = JSON.stringify(old); assert.ok(page);
    const C = await open(); is(C, 'see this', ['f'], DOUBT); await nextHas([B, C], 'see this');
  });
  for (const locks of [true, 'refused']) test(`the store ${store}; ${locks === true ? 'no locks' : 'locks refused'}: A is open, or was killed a moment ago, and nobody can know which: the file is shown with its line`, async () => {
    for (const killed of [false, true]) {
      reset(); W.nolocks = locks; const A = await open(); A.write('see this', [FILE()]); await inStore('f'); await sleep(10); STORES[store](A); await A.send('500'); await sleep(50);
      const B = await open(); await B_DOES['is emptied'](B); await sleep(50); if (killed) { close(A, true); await tick(); } const C = await open(); is(C, '', ['f'], DOUBT, `killed: ${killed}`); for (const t of [A, B, C]) if (t.open) close(t); if (killed) { const k = row(), o = JSON.parse(W.disk[k]); W.disk[k] = JSON.stringify({ ...o, at: o.at - 61e3, ...(o.beat && { beat: o.beat - 61e3 }) }); } await nextHas([], 'see this', `killed: ${killed}`);
    }
  });
}
for (const how of ['refuses to be read', 'is slow']) test(`A is loaded again and the store ${how}, so its box could not get the file: it stands in one of the tabs, with the line`, async () => {
  const { A, answer } = await onItsWay('refuses'); await answer('500'); const B = await open(); await B_DOES['is emptied'](B); await sleep(50); close(A); await tick();
  W.idbMode = how === 'is slow' ? (what) => ({ late: what === 'readwrite' ? 60 : 20 }) : (_w, _t, name) => (name === 'barkbot-waiting' ? 'fail' : 'ok');
  const again = await open(A.ses); await sleep(100); refuses(); await B_DOES['is emptied'](B); await sleep(50); const C = await open(), all = [again, C].filter((t) => ids(t).includes('f'));
  assert.ok(all.length, 'in one of them'); for (const t of all) assert.match(t.says() ?? '', DOUBT);
});
test('surely taken, and its row stands till its own tab is done with it: no file and no line', async () => {
  for (const store of ['works', 'refuses']) {
    const { A, answer } = await onItsWay(store); await answer('500'); const B = await open(); await B_DOES['is emptied'](B); await sleep(50); const k = row(), was = W.disk[k], id = JSON.parse(was).id; await A.send('ok'); await sleep(50); W.disk[k] = was; assert.ok(JSON.parse(W.disk[`barkbot.went.${id}`]).ok);
    is(await open(), '', [], undefined, store);
  }
});
test('A and B are both loaded again, B first: nobody can know that A comes back, so the file is in B with its line, and the message whole in A', async () => {
  const { A, answer } = await onItsWay('refuses'); await answer('500'); const B = await open(); await B_DOES['is emptied'](B); await sleep(50); for (const t of [A, B]) close(t); await tick();
  const second = await open(B.ses); is(second, '', ['f'], DOUBT); is(await open(A.ses), 'see this', ['f'], DOUBT);
});
test('no locks, on its way from A with no room for its draft, and B is emptied: the file is shown with its line', async () => {
  reset(); W.nolocks = true; const A = await open(); A.write('see this', [FILE()]); await inStore('f'); await sleep(10); STORES['refuses, with no room for the row of the first tab'](A); let answer; server.next = [() => new Promise((ok) => { answer = ok; })]; const sent = A.send(); await until(() => answer, 'asked');
  const B = await open(); await B_DOES['is emptied'](B); await sleep(50); is(await open(), '', ['f'], DOUBT); answer('ok'); await sent;
});
test('no locks, so the file is shown in a new tab too: the message is sent once more and taken, and file and line leave; what was typed or added there stays', async () => {
  for (const typed of ['', 'typed in C']) for (const add of [false, true]) for (const shut of [false, true]) {
    reset(); W.nolocks = true; const A = await open(); A.write('see this', [FILE()]); await inStore('f'); await sleep(10); refuses(); await A.send('500'); await sleep(50); const B = await open(); await B_DOES['is emptied'](B); await sleep(50);
    const C = await open(); is(C, '', ['f'], DOUBT); if (typed || add) C.write(typed, [...C.m.box.files, ...(add ? [FILE('own')] : [])]); await sleep(10); if (typed || add) is(C, typed, add ? ['f', 'own'] : ['f'], DOUBT); if (shut) { close(C); await tick(); }
    await A.send('ok'); await sleep(60); const D = shut ? await open(C.ses) : C; is(D, typed, add && !shut ? ['own'] : [], add && shut ? /Not kept, so add again: note\.txt/ : undefined, `${typed} ${add} ${shut}`); if (add && shut) assert.doesNotMatch(D.says(), DOUBT);
  }
});
test('no locks, and words of another message that got no answer come to the same box: the file leaves with its message, the words keep their doubt', async () => {
  reset(); W.nolocks = true; const A = await open(); A.write('see this', [FILE()]); await inStore('f'); await sleep(10); refuses(); await A.send('500'); await sleep(50); const B = await open(); B.write('', []); B.write('another one', []); await B.send('500'); await sleep(50); close(B); await tick();
  W.disk['barkbot.draft.ada'] = ''; delete W.disk['barkbot.draftid.ada']; const C = await open(); is(C, 'another one', ['f'], DOUBT); await A.send('ok'); await sleep(60); is(C, 'another one', [], DOUBT);
});
test('the row of an earlier BarkBot, that has its doubt in the line only: the file is shown with it', async () => {
  reset(); W.nolocks = true; const A = await open(); A.write('see this', [FILE()]); await inStore('f'); await sleep(10); refuses(); await A.send('500'); await sleep(50); const B = await open(); await B_DOES['is emptied'](B); await sleep(50);
  const k = row(), { sends, went, look, how, by, ...old } = JSON.parse(W.disk[k]); assert.ok(sends); W.disk[k] = JSON.stringify(old); is(await open(), '', ['f'], DOUBT);
});
test('taken in the very moment a new page reads the box: no file, no line', async () => {
  for (const how of ['500', 'refuse']) for (let at = 1; at < 7; at++) {
    reset(); W.nolocks = 'refused'; const A = await open(); A.write('see this', [FILE()]); await inStore('f'); await sleep(10); refuses(); await A.send(how); await sleep(50); const B = await open(); await B_DOES['is emptied'](B); await sleep(50); const C = await open(B.ses); C.write('', []); await sleep(30); await C.show('bo'); await sleep(20);
    const id = JSON.parse(W.disk[row()]).id, key = `barkbot.went.${id}`; let n = 0; C.nav.locks.query = async () => { if (++n === at) { const v = JSON.stringify({ ...(W.disk[key] ? JSON.parse(W.disk[key]) : { s: 's-ada', at: Date.now(), h: '' }), ok: 1 }); W.disk[key] = v; C.ls[key] = v; } return { held: [] }; };
    await C.show('ada'); if (n >= at) is(C, '', [], undefined, `${how}, asked ${at}`); else break;
  }
});
/** A file in the store that no list names, as one a tab had no room to say it has. */
const nobodys = (id) => { const all = W.dbs['barkbot-waiting'].all; all.set('ada', { pictures: [], files: [...(all.get('ada')?.files ?? []).filter((f) => f.id !== id), FILE(id)] }); };
test('a file that no message names gets no line of another\'s message, and stays', async () => {
  const { A, answer } = await onItsWay('refuses'); await answer('500'); const B = await open(); await B_DOES['is emptied'](B); await sleep(50); nobodys('own'); is(await open(), '', ['own']); is(A, 'see this', ['f'], DOUBT);
});
test('a file that only a message of the picture viewer names is not that message\'s: it stays in the box', async () => {
  reset(); const A = await open(); W.dbs['barkbot-waiting'] ??= { all: new Map(), tail: Promise.resolve(), write: Promise.resolve() }; const out = A.o.enter('ada', { id: A.o.newId(), text: 'about it', pictures: [], files: [FILE()] }, 0, true); await sleep(30); A.o.box(out, 'It was not sent.', true); nobodys('f'); is(await open(), '', ['f']);
});
test('words with a doubt of their own beside the file, in the draft all tabs share: they are shown as before, with file and line', async () => {
  const { A, answer } = await onItsWay('refuses'); await answer('500'); const B = await open(); await B_DOES['is emptied'](B); await sleep(50); W.disk['barkbot.draft.ada'] = 'written elsewhere'; W.disk['barkbot.draftid.ada'] = JSON.stringify({ id: 'x', of: 'y', page: 'z', line: 'It may have been sent.' });
  is(await open(), 'written elsewhere', ['f'], DOUBT); is(A, 'see this', ['f'], DOUBT);
});
test('another tab has just written the id of its draft, and not yet its words: that id is let alone', async () => {
  const { answer } = await onItsWay('refuses'); await answer('500'); const B = await open(); await B_DOES['is emptied'](B); await sleep(50); const was = JSON.stringify({ id: 'x', of: 'y', page: 'z' }); W.disk['barkbot.draftid.ada'] = was; is(await open(), '', []); await sleep(30); assert.equal(W.disk['barkbot.draftid.ada'], was);
});
// A file that a new tab did not show is not lost by that: its own tab let go of it with no word, and something is written in the new one.
/** All tabs are closed and the browser works again: the file is in the next one, once, with its line if it may have gone; and in the one after that. */
const comesBack = async (all, line, why) => { for (const t of all) if (t.open) close(t); works(); await tick(); for (let i = 0; i < 2; i++) { const t = await open(); assert.deepEqual(ids(t), ['f'], why); if (line) assert.match(t.says() ?? '', DOUBT, why); else assert.doesNotMatch(t.says() ?? '', DOUBT, why); assert.doesNotMatch(t.says() ?? '', /Not kept/, why); close(t); await tick(); } };
const C_DOES = { 'does nothing': async () => {}, types: async (C) => { C.write('typed in C'); }, 'types and sends': async (C) => { C.write('typed in C'); await sleep(20); await C.send('ok'); }, 'types and is emptied': async (C) => { C.write('typed in C'); await sleep(20); C.write('', []); } };
/** The message is back in A, C is open and does not show its file. */
const hiddenInC = async (how, words, unread) => {
  const { A, answer } = await onItsWay('works', words); await answer(how); const B = await open(); await B_DOES['is emptied'](B); await sleep(40); let its = A;
  if (unread) { close(A); await tick(); W.idbMode = (_w, _t, name) => (name === 'barkbot-waiting' ? 'fail' : 'ok'); its = await open(A.ses); await sleep(20); works(); B.write('x', []); await sleep(5); B.write('', []); await sleep(30); }
  close(B); await tick(); const C = await open(); return { A: its, C };
};
const size = () => Object.entries(W.disk).reduce((n, [k, v]) => n + k.length + v.length, 0);
const roomFor = (n) => { const cap = size() + n; W.quota = (k, v) => size() - (k in W.disk ? k.length + W.disk[k].length : 0) + k.length + String(v).length > cap; };
for (const [what, does] of Object.entries(C_DOES)) for (const how of ['500', 'refuse']) {
  test(`a file alone (${how}); A was loaded again and could not read it, A types, C ${what}: the message keeps the file, and it is in the next tab once they are closed`, async () => {
    for (const stay of [false, true]) { const { A, C } = await hiddenInC(how, '', true); assert.deepEqual(ids(C), []); A.write('more'); await sleep(30); await does(C); await sleep(40);
      if (stay) { const D = await open(); assert.ok(!ids(D).includes('f')); assert.ok(JSON.parse(W.disk[row()]).items.some((i) => i.id === 'f')); close(D); await tick(); } await comesBack([A, C], how === '500', `${stay}`); }
  });
  test(`little room (${how}): A changes its words, C ${what}, A is closed or loaded again: the file is in the next tab`, async () => {
    for (const room of [50, 200, 500]) for (const again of [false, true]) { const { A, C } = await hiddenInC(how, 'see this'); is(C, '', []); roomFor(room); A.write('see this and'); await sleep(25); await does(C); await sleep(30);
      close(A); await tick(); W.quota = () => false; if (again) { const A2 = await open(A.ses); assert.deepEqual(ids(A2), ['f'], `${room}`); await comesBack([A2, C], how === '500', `${room} again`); } else await comesBack([C], how === '500', `${room}`); }
  });
}
// It was hidden in C, then A was closed and C had it in its box: what is done with it there is its person's own word.
test('A is closed, C is shown again and has the file, and there it is taken out or the box is emptied: it comes back in no box, and is not sent with the next message', async () => {
  for (const how of ['500', 'refuse']) for (const does of ['taken out', 'emptied']) {
    const { A, C } = await hiddenInC(how, 'see this'), why = `${how}, ${does}`; C.write('typed in C'); await sleep(30); close(A); await tick(); await C.show('bo'); await sleep(10); await C.show('ada'); await sleep(40); assert.deepEqual(ids(C), ['f'], why);
    if (does === 'emptied') C.write('', []); else C.write(C.m.box.text, []); await sleep(40); C.write('something new'); await sleep(40); assert.ok(!W.disk['barkbot.own.ada.gone'], why);
    await C.show('bo'); await sleep(10); await C.show('ada'); await sleep(40); assert.deepEqual(ids(C), [], why); assert.equal(C.m.box.text, 'something new', why); close(C); await tick(); const D = await open(); assert.deepEqual(ids(D), [], why); assert.equal(D.m.box.text, 'something new', why);
  }
});
test('A takes the file out, or sends it on and it is taken, and C types: it is in no later tab, and nothing asks for it', async () => {
  for (const how of ['out', 'sent', 'changed and sent']) { const { A, C } = await hiddenInC('500', 'see this'); if (how === 'out') A.write('see this', []); else { if (how !== 'sent') A.write('see this and'); await sleep(20); await A.send('ok'); } await sleep(40); C.write('typed in C'); await sleep(30); close(A); close(C); await tick(); is(await open(), how === 'out' ? 'see this\ntyped in C' : 'typed in C', [], how === 'out' ? DOUBT : undefined, how); }
});
test('left for the next box, and then its message is taken after all: it is not there', async () => {
  const { A, C } = await hiddenInC('500', '', true), id = JSON.parse(W.disk[row()]).id; A.write('more'); await sleep(30); C.write('typed in C'); await sleep(30); C.notes.took(id); await tick(); close(A); close(C); await tick(); const D = await open(); assert.deepEqual(ids(D), []); 
});
test('A takes the file out, and there is no room to note it: nothing asks for it, in a tab opened after', async () => {
  const { A, C } = await hiddenInC('refuse', 'see this'); W.quota = (k) => k.startsWith('barkbot.let.'); A.write('', []); await sleep(40); C.write('typed in C'); await sleep(2100); W.quota = () => false; close(A); close(C); await tick(); is(await open(), 'typed in C', []);
});
test('two files of two messages, let go of one after the other, and no room at first: both are in the next tab, with the line', async () => {
  const { A, answer } = await onItsWay('works'); await answer('500'); const B = await open(); B.write('', []); B.write('two', [FILE('g', 'g.txt')]); await inStore('g'); await sleep(10); await B.send('500'); await sleep(40); const X = await open(); await B_DOES['is emptied'](X); await sleep(40); close(X); await tick();
  const C = await open(); is(C, '', []); const [one, two] = Object.keys(W.disk).filter((k) => k.startsWith('barkbot.out.ada.')); assert.ok(two); const letGo = (k) => { for (const t of [A, B, C]) delete t.ls[k]; delete W.disk[k]; };
  W.quota = (k) => k.endsWith('.gone'); letGo(one); C.write('c'); await sleep(30); W.quota = () => false; C.write('cc'); await sleep(30); letGo(two); C.write('ccc'); await sleep(30); for (const t of [A, B, C]) close(t); await tick();
  const D = await open(); assert.equal(D.m.box.text, 'ccc'); assert.deepEqual(ids(D).sort(), ['f', 'g']); assert.match(D.says() ?? '', DOUBT); assert.doesNotMatch(D.says(), /Not kept/);
});
test('A took the file out and was closed before the store had let go of it: what is written in C does not bring it back', async () => {
  const { A, C } = await hiddenInC('500', 'see this'), k = row(); for (const o of [W.disk, C.ls]) { delete o[k]; o['barkbot.let.ada.f'] = '1'; } close(A, true); W.idbMode = (_w, _t, name) => (name === 'barkbot-waiting' ? 'fail' : 'ok'); C.write('typed in C'); await sleep(30); close(C); works(); await tick(); is(await open(), 'typed in C', []);
});
