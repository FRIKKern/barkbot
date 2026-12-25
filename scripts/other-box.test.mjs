// What stands in one tab's box is not dropped on a guess that another tab has it (app/src/chat/outbox.ts `changed`), a message that waits for its bot to
// be opened is told of a later one (`copies`), and words typed right after Enter stand once, also when the browser's storage is nearly full
// (draft-kept.ts `write`).
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, server, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const alive = setInterval(() => {}, 1000), real = Date.now; after(() => clearInterval(alive));
const FILE = (id = 'f', name = 'note.txt') => ({ id, name, size: '3B', data: 'bm8=' });
const NO = 'This message was not sent (runtime unavailable).', NOT = `${NO} Send it again when the computer is reachable.`, MAY = 'This message had no answer from Barkpark, so it may have been sent.';
const LATER = 'A later version of this was sent. Look in the conversation before sending it.', SENT = 'This was sent from another tab. Look in the conversation before sending it again.';
const LOCKS = { 'with locks': false, 'without locks': true, 'with locks refused': 'refused' }, STORES = ['works', 'slow', 'refuses'];
const fresh = (nolocks) => { Date.now = real; reset(); W.nolocks = nolocks; }, late = (ms) => { Date.now = () => real() + ms; };
const open = async (ses, bot = 'ada') => { const t = await writer(bot, false, ses); await tick(); return t; };
const sees = (t, words, files, line, why) => assert.deepEqual([t.m.box.text, t.m.box.files.map((f) => f.id), t.says()], [words, files, line], why);
const wait = 'barkbot-waiting', until = async (is, what) => { for (let i = 0; i < 2000 && !is(); i++) await sleep(2); assert.ok(is(), what); };
const store = (how) => { W.idbMode = (mode, _t, name) => (mode !== 'readwrite' || name !== wait || how === 'works' ? 'ok' : how === 'slow' ? { late: 60 } : 'fail'); };
const settled = (how) => sleep(how === 'slow' ? 140 : 15);
const row = () => Object.keys(W.disk).some((k) => k.startsWith('barkbot.out.ada.'));

/** Tab A's message with a file was refused, and stands in its box; the store of files has it. Then the store is as said. */
const refused = async (nolocks, how = 'works', words = 'see this') => {
  fresh(nolocks); const A = await open(); A.write(words, [FILE()]); await until(() => W.dbs[wait]?.all.get('ada')?.files.length, 'in the store'); await sleep(5); await A.send('refuse'); await sleep(15);
  sees(A, words, ['f'], NOT); store(how); return A;
};
const type = async (t, words, files, how) => { t.write(words, files); await settled(how); };

for (const [locks, nolocks] of Object.entries(LOCKS)) for (const how of STORES) {
  test(`a message in tab A's box, shown in tab B too: A is loaded again while other words are written in B, and has its words and file still; ${locks}, a store that ${how}`, async () => {
    const A = await refused(nolocks, how), B = await open(); sees(B, 'see this', ['f'], NOT);
    close(A); await tick(); await type(B, 'other words', [], how); const A2 = await open(A.ses); await settled(how);
    // Without locks a tab that says that it goes is seen to have gone.
    assert.equal(A2.m.box.text, 'see this'); assert.deepEqual(A2.m.box.files.map((f) => f.id), ['f']); assert.ok(A2.says()?.startsWith(NO)); assert.equal(B.m.box.text, 'other words');
    close(A2); close(B); store('works'); await tick(); const A3 = await open(A2.ses); assert.equal(A3.m.box.text, 'see this'); assert.deepEqual(A3.m.box.files.map((f) => f.id), ['f']); assert.equal(server.ran.length, 0);
  });
}
for (const nolocks of [true, 'refused']) for (const how of STORES) for (const [what, words, files] of [['replaced', 'other words', []], ['written on', 'see this please', [FILE()]]]) {
  test(`tab A was quiet, and B has its message now; in A it is ${what}, and B is killed: B has its words and file still; ${nolocks === true ? 'without locks' : 'with locks refused'}, a store that ${how}`, async () => {
    const A = await refused(nolocks, how); late(120_000); const B = await open(); sees(B, 'see this', ['f'], NOT); await settled(how); await type(A, words, files, how); assert.ok(row(), 'it stays'); sees(B, 'see this', ['f'], NOT);
    close(B, true); await tick(); store('works'); late(240_000); const B2 = await open(B.ses); assert.ok(B2.m.box.text.includes('see this')); assert.deepEqual(B2.m.box.files.map((f) => f.id), ['f']); assert.equal(server.ran.length, 0);
  });
}
for (const [locks, nolocks] of Object.entries(LOCKS)) {
  test(`three tabs, and the message of the one that is loaded again: neither of the others lets go of it, asleep or not; ${locks}`, async () => {
    const A = await refused(nolocks), B = await open(), C = await open(new Map(A.ses)); sees(C, 'see this', ['f'], NOT); W.lag.add(C);
    close(A); await tick(); await type(B, 'in B', []); await type(C, 'in C', []); assert.ok(row()); W.lag.clear(); W.deliver(C);
    const A2 = await open(A.ses); assert.equal(A2.m.box.text, 'see this'); assert.deepEqual(A2.m.box.files.map((f) => f.id), ['f']);
  });
  test(`the other tab is open, and its message is written on here, and sent: it stays there, and is told; ${locks}`, async () => {
    const A = await refused(nolocks), B = await open(); await type(B, 'see this please', B.m.box.files); assert.ok(row(), 'it is that tab\'s'); sees(A, 'see this', ['f'], NOT);
    await B.send('ok'); await sleep(15); sees(A, 'see this', ['f'], `${NO} ${LATER}`); close(A); await tick(); const A2 = await open(A.ses); assert.equal(A2.m.box.text, 'see this'); assert.ok(A2.says()?.includes(LATER));
  });
  test(`the other tab was closed, and its message is written on here: it stands once, and is sent once; ${locks}`, async () => {
    const A = await refused(nolocks), B = await open(); close(A); await tick(); await type(B, 'see this please', B.m.box.files); assert.ok(!row(), 'all of it stands here');
    await B.show('bo'); await B.show('ada'); assert.equal(B.m.box.text, 'see this please'); await B.send('ok'); await sleep(10); close(B); await tick(); sees(await open(), '', [], undefined); assert.deepEqual(server.ran.map((x) => x.content), ['see this please']);
  });
  test(`the other tab was closed, and its file is taken out here, or its words: what is not here stays, and comes to the next tab; ${locks}`, async () => {
    for (const [words, files] of [['see this please', []], ['other words', [FILE()]]]) {
      const A = await refused(nolocks), B = await open(); close(A); await tick(); await type(B, words, files); assert.ok(row(), 'it stays');
      close(B); await tick(); const C = await open(); assert.ok(C.m.box.text.includes('see this') && C.m.box.text.includes(words)); assert.deepEqual(C.m.box.files.map((f) => f.id), ['f']); assert.ok(C.says()?.startsWith(NO));
    }
  });
  test(`a tab's own message, corrected in its own box: it goes, also after the page was put away and shown again; ${locks}`, async () => {
    for (const away of [false, true]) {
      const A = await refused(nolocks); if (away) { A.fire('pagehide', {}); A.fire('pageshow', { persisted: true }); }
      await type(A, 'other words', []); assert.ok(!row(), 'let go of'); close(A); await tick(); const B = await open(); assert.equal(B.m.box.text, 'other words'); assert.deepEqual(B.m.box.files, []);
    }
  });
}

/** `files` in A's box beside 'see this', refused; B wrote on from it; then A sent it once more and went to another bot: it was refused, or had no answer, and waits. */
const waits = async (nolocks, how, files, end, later) => {
  fresh(nolocks); const A = await open(); A.write('see this', files); await sleep(10); await A.send('refuse'); await sleep(10); store(how);
  const B = await open(); assert.equal(B.m.box.text, 'see this'); await type(B, 'x', B.m.box.files, how); await type(B, later, B.m.box.files, how);
  let go; server.next = [() => new Promise((r) => (go = r))]; const p = A.send(); await until(() => go, 'on its way'); await A.show('bo'); go(end); await p; await settled(how); return { A, B };
};
for (const [locks, nolocks] of Object.entries(LOCKS)) for (const how of STORES) test(`a message that waits for its bot to be opened, and a later version of it, or just it, is sent from another tab: its line says so; ${locks}, a store that ${how}`, async () => {
  for (const files of how === 'slow' ? [[FILE()]] : [[], [FILE()]]) for (const [end, own] of [['refuse', NO], ['lost', MAY]]) for (const [later, line] of [['see this please', LATER], ['see this', SENT]]) {
    const { A, B } = await waits(nolocks, how, files, end, later), had = files.map((f) => f.id), ran = server.ran.length; await B.send('ok'); await settled(how); assert.equal(server.ran.length, ran + 1);
    await A.show('ada'); await settled(how); sees(A, 'see this', had, `${own} ${line}`, `${end}, ${later}`); assert.equal(server.ran.length, ran + 1, 'nothing goes by itself');
    A.write('see this now'); await settled(how); assert.ok(!(A.says() ?? '').includes(line), 'written on, it is another');
  }
});
for (const [locks, nolocks] of Object.entries(LOCKS)) {
  test(`a message that waits, and the other tab's is refused, has no answer, or is emptied: nothing is said of sending, and it stays; ${locks}`, async () => {
    for (const then of ['refuse', 'lost', 'emptied']) {
      const { A, B } = await waits(nolocks, 'works', [FILE()], 'refuse', 'see this please'); then === 'emptied' ? B.write('', []) : await B.send(then); await sleep(15);
      await A.show('ada'); sees(A, 'see this', ['f'], NOT, then);
    }
  });
  test(`a message that waits was written from what another tab has, and is just that again: as that is sent, its line says so; ${locks}`, async () => {
    fresh(nolocks); const A = await open(); A.write('see this'); await sleep(5); const B = await open(); B.write('see this please'); await sleep(5); B.write('see this'); await sleep(5);
    let go; server.next = [() => new Promise((r) => (go = r))]; const p = B.send(); await until(() => go, 'on its way'); await B.show('bo'); go('refuse'); await p; await sleep(5); await A.send('ok'); await sleep(10);
    await B.show('ada'); sees(B, 'see this', [], `${NO} ${SENT}`);
  });
}

const used = (t) => Object.keys(t.ls).reduce((n, k) => n + k.length + t.ls[k].length, 0);
const room = (t, more) => { const max = used(t) + more; W.quota = (k, v, x) => used(x) - (Object.hasOwn(x.ls, k) ? k.length + x.ls[k].length : 0) + k.length + v.length > max; };
const times = (t, words) => t.m.box.text.split('\n').filter((x) => x === words).length;
for (const [locks, nolocks] of Object.entries(LOCKS)) for (const how of STORES) {
  test(`the storage is nearly full as Enter is pressed, and words are typed right after: loaded again they stand once, and so does the message, ${locks}, a store that ${how}`, async () => {
    for (const other of [false, true]) for (const more of [230, 260, 280, 300, 420, 600]) {
      fresh(nolocks); const B = other && (await open(new Map(), 'bo')), A = await open(); A.write('see this', [FILE()]); await until(() => W.dbs[wait]?.all.get('ada')?.files.length, 'in the store'); await sleep(5);
      store(how); room(A, more); let go; server.next = [() => new Promise((r) => (go = r))]; void A.send(); await tick(3); A.write('and this', []); await settled(how); await until(() => go, 'the server was asked');
      close(A); if (B) close(B); await tick(); W.quota = () => false; store('works'); const A2 = await open(A.ses); assert.deepEqual([times(A2, 'see this'), times(A2, 'and this'), A2.m.box.files.length], [1, 1, 1], `room for ${more}`); assert.ok(A2.says()?.includes('may have been sent'));
      if (B) { const B2 = await open(B.ses); await B2.show('ada'); assert.ok(times(B2, 'and this') <= 1); }
      go?.('drop');
    }
  });
  test(`the same, the message is taken, and there is room again: what is typed stands once, and is written on; ${locks}, a store that ${how}`, async () => {
    for (const more of [0, 120, 230, 260, 300]) {
      fresh(nolocks); const A = await open(); A.write('see this', [FILE()]); await until(() => W.dbs[wait]?.all.get('ada')?.files.length, 'in the store'); await sleep(5);
      store(how); room(A, more); const p = A.send('ok'); await tick(3); A.write('and this', []); await p; await settled(how); assert.equal(A.m.box.text, 'and this');
      W.quota = () => false; A.write('and this too', []); await settled(how); close(A); store('works'); await tick(); const N = await open(A.ses); assert.equal(N.m.box.text, 'and this too', `room for ${more}`); assert.equal(server.ran.length, 1);
    }
  });
}
for (const [locks, nolocks] of Object.entries(LOCKS)) test(`nearly full, and another tab writes just the same words: what it has written stays, with its id; ${locks}`, async () => {
  for (const more of [260, 300, 380, 600, 900]) {
    fresh(nolocks); const A = await open(); A.write('see this', [FILE()]); await until(() => W.dbs[wait]?.all.get('ada')?.files.length, 'in the store'); await sleep(5); const B = await open(new Map(), 'bo'); await B.show('ada'); await sleep(5); store('slow');
    room(A, more); const max = W.quota; W.quota = (k, v, t) => t === A && max(k, v, t); let go; server.next = [() => new Promise((r) => (go = r))]; void A.send(); await tick(3); A.write('and this', []); await tick(); B.write('and this', []); await sleep(150);
    assert.deepEqual([JSON.parse(W.disk['barkbot.draftid.ada'] ?? 'null')?.page, W.disk['barkbot.draft.ada']], [B.o.thisPage(), 'and this'], `room for ${more}`);
    close(A); close(B); go?.('drop');
  }
});
