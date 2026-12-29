// The third of three files (line-handed-on.test.mjs says what is asked): what a page still has on its way stays in its own row while its bot is opened again, and a
// file stands once.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, server, sleep, tick, reset, close } from './lib/tabs.mjs';
import { LONG, MAY, NOROOM, NOT, ONE, STORES, away, later, onItsWay, open, quiet, shut, works, write } from './lib/line-handed-on.mjs';

const alive = setInterval(() => {}, 1000); after(() => clearInterval(alive));

// The message's words stay in this page's own row while its bot is opened again.
for (const how of Object.keys(NOROOM)) for (const files of [[], [ONE]]) for (const words of ['see this', LONG]) for (const locks of [undefined, true, 'refused']) test(`the storage ${how}; ${words === LONG ? 'long' : 'short'} words ${files.length ? 'and a file' : 'alone'}; ${locks ? (locks === true ? 'no locks' : 'locks refused') : 'locks'}: left and shown again, and a second tab writes: the words are in the next tab if it had no answer, and not if it was taken`, async () => {
  const real = Date.now;
  try { for (const end of ['closed', 'killed', 'ok', '500', 'refuse']) for (const typed of [true, false]) for (const times of [1, 2]) {
    Date.now = real; const { A, B, answer } = await onItsWay(how, { files, words, locks }), shut = !['ok', '500', 'refuse'].includes(end); for (let i = 0; i < times; i++) await away(A); assert.equal(A.m.box.text, '', 'as before: it is on its way'); if (typed) await write(B, 'typed in B');
    if (!shut) { await answer(end); assert.equal(A.m.box.text, end === 'ok' ? '' : words); } works(); close(A, end === 'killed'); close(B, end === 'killed'); if (locks) Date.now = () => real() + 120_000;
    const t = await open(); await quiet(); const at = `${end}, ${typed}, ${times}`; const n = t.m.box.text.split(words).length - 1, both = locks && end === 'closed'; // without locks its page gives the message a row as it goes, if there is room again: both stay
    assert.ok(both ? n === 1 || n === 2 : n === (end === 'ok' ? 0 : 1), `${at}: ${n}`); if (typed) assert.ok(t.m.box.text.includes('typed in B'), at); if (end !== 'ok') assert.match(t.says() ?? '', end === 'refuse' ? NOT : MAY, at); else assert.equal(t.says(), undefined, at);
  } } finally { Date.now = real; }
});
test('it is taken in any moment while its bot is being opened: it does not come back in the next tab', async () => {
  for (const how of Object.keys(NOROOM)) for (let n = 0; n < 40; n += 2) {
    const { A, B, answer } = await onItsWay(how); await A.show('bo'); const p = A.show('ada'); for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); await answer('ok'); await p; await quiet(); await write(B, 'typed in B'); assert.equal(A.m.box.text, '', `${n}`); works(); await shut(A, B); await later('typed in B', []);
  }
});

test('taken while Ada waits for its draft lock: only the words typed in B survive', async () => {
  const { A, B, answer } = await onItsWay('nor does the store of files take it');
  await A.show('bo');
  const gate = Promise.withResolvers(), held = B.o.alone('draft.ada', () => gate.promise);
  const opening = A.show('ada');
  try {
    assert.equal(W.locks.get('barkbot.draft.ada')?.length, 2, 'Ada is waiting to read');
    assert.deepEqual(A.o.unkept('ada').map((m) => [m.words, m.files]), [[false, false]], 'neither part has its own place');
    assert.equal(W.disk['barkbot.draft.ada'], 'see this', 'the shared draft carries the message');
    await answer('ok');
    assert.deepEqual(server.ran.map((x) => x.content), ['see this']);
  } finally {
    gate.resolve(); await held; await opening;
  }
  await quiet(); await write(B, 'typed in B'); assert.equal(A.m.box.text, '');
  works(); await shut(A, B); await later('typed in B', []);
});

const row = (tab) => JSON.parse(W.disk['barkbot.own.ada.' + tab.o.thisPage()] ?? 'null');
const shared = () => JSON.parse(W.disk['barkbot.draftid.ada'] ?? 'null');
const pending = (A) => {
  assert.deepEqual(server.asked.map((x) => x.by.id), [A.o.unkept('ada')[0]?.out.id]);
  assert.deepEqual(server.ran, []);
  assert.deepEqual(A.o.unkept('ada').map((m) => [m.words, m.held.text]), [[false, 'see this']]);
  assert.equal(row(A)?.text, 'see this', 'A still has the temporary copy');
  assert.notEqual(row(A).id, server.asked[0].by.id);
};
async function showingB(how, words) {
  const { A, B, answer } = await onItsWay(how);
  await write(B, words); await A.show('bo');
  const gate = Promise.withResolvers(), held = B.o.alone('draft.ada', () => gate.promise);
  const opening = A.show('ada');
  try {
    assert.equal(W.locks.get('barkbot.draft.ada')?.length, 2);
    pending(A);
    assert.equal(A.m.box.text, '');
    assert.equal(W.disk['barkbot.draft.ada'], words);
    assert.equal(shared()?.id, B.m.box.id);
    assert.equal(row(B)?.id, B.m.box.id);
    assert.notEqual(row(A).id, B.m.box.id);
    await answer('ok');
  } finally {
    gate.resolve(); await held; await opening;
  }
  assert.deepEqual(server.ran.map((x) => x.content), ['see this']);
  assert.deepEqual([A.m.box.id, A.m.box.text, A.o.seen.get('ada')?.id], [B.m.box.id, words, B.m.box.id]);
  assert.equal(shared()?.id, B.m.box.id);
  assert.equal(row(B)?.id, B.m.box.id);
  works(); await shut(A, B); await later(words, []);
}
test('taken while Ada opens on B’s draft: A’s copy does not come back', async () => {
  await showingB('nor does the store of files take it', 'typed in B');
  await showingB("has no room for the message's own row", 'typed in B');
});
test('taken while Ada opens on B’s draft: even the very same words stay under B’s id', async () => {
  await showingB('nor does the store of files take it', 'see this');
});

async function leftAda(how) {
  const { A, B, answer } = await onItsWay(how);
  await A.show('bo');
  const gate = Promise.withResolvers(), held = B.o.alone('draft.ada', () => gate.promise);
  const opening = A.show('ada'), ada = A.m;
  try {
    assert.equal(W.locks.get('barkbot.draft.ada')?.length, 2);
    await A.show('bo');
  } finally {
    gate.resolve(); await held; await opening;
  }
  assert.deepEqual([ada.alive, A.m.bot], [false, 'bo'], 'the opening ended without placing Ada');
  pending(A);
  assert.equal(W.disk['barkbot.draft.ada'], 'see this');
  assert.equal(shared()?.id, row(A).id);
  await answer('ok');
  assert.deepEqual(server.ran.map((x) => x.content), ['see this']);
  works(); await shut(A, B); await later('', []);
}
test('taken after Ada was left before it opened: the next tab is empty', async () => {
  await leftAda('nor does the store of files take it');
  await leftAda("has no room for the message's own row");
});

// A file once. The tab goes when the store has the file that was picked again, and if it has not in 500 looks the test is red: before that it is not kept, and the next tab says so (many-tabs.test.mjs, `unsaid`).
const stored = (id) => [...(W.dbs['barkbot-waiting']?.all ?? [])].some(([key, x]) => key === 'ada' && x?.files?.some((f) => f.id === id));
for (const store of Object.keys(STORES)) test(`the store ${store} as tab 1 sends, and it writes on in tab 3's draft with the same file: the file stands once`, async () => {
  for (const end of ['closed', 'killed', 'ok']) for (const more of store === 'refuses' ? [[]] : [[], [{ ...ONE, id: 'again' }]]) { // one it refuses is nowhere
    reset(); const one = await open(); await write(one, 'w4.', [ONE]); const three = await open(); await write(three, 'w4. w5.'); W.idbMode = (what, t, name) => (what === 'readwrite' && t.n === one.n && name === 'barkbot-waiting' ? (store === 'refuses' ? 'fail' : store === 'works' ? 'ok' : { late: 100 }) : 'ok');
    let answer; server.next = [() => new Promise((ok) => { answer = ok; })]; const p = one.send(); await sleep(10); await one.show('bo'); await one.show('ada'); assert.equal(one.m.box.text, 'w4. w5.', 'control: it shows tab 3\'s'); one.write('w4. w5. w6.', [...one.m.box.files, ...more]); await sleep(10);
    for (const f of more) { for (let i = 0; i < 500 && !stored(f.id); i++) await sleep(2); assert.ok(stored(f.id), `control: ${f.id} is in the store as the tab goes`); }
    if (end === 'ok') { for (let i = 0; i < 500 && !answer; i++) await sleep(2); answer(end); await p; await quiet(); } close(one, end === 'killed'); close(three, end === 'killed'); await tick(); works(); await quiet();
    const t = await open(); await quiet(); const has = t.m.box.files.map((f) => f.id); assert.ok(t.m.box.text.includes('w4. w5. w6.'), end); assert.equal(has.length, new Set(has).size, `${end}: ${has}`); if (end !== 'ok') assert.ok(has.includes('one.txt'), end); for (const f of more) assert.ok(has.includes(f.id), end);
  }
});
