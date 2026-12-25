// Words and files that may have been sent keep the line that says so, also when they were written on with in one tab after the other (app/src/chat/draft-kept.ts
// `handed`): the draft that is left out, as a later one has all of it, gives its line to that one. And what a page still has on its way stays in its own row while
// its bot is opened again (`rowStays`), each file once (`each`). On lib/tabs.mjs's `writer`: the real modules, a box for each tab.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, server, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const alive = setInterval(() => {}, 1000); after(() => clearInterval(alive));
const FILE = (name) => ({ id: name, name, size: '3B', data: 'bm8=' }), ONE = FILE('one.txt'), TWO = FILE('two.txt');
const MAY = /may have been sent/, NOT = /This message was not sent/, OTHER = /Some of this was written in another tab/, never = () => new Promise(() => {});
const open = async (ses) => { const t = await writer('ada', false, ses); await tick(); return t; };
const quiet = async () => { for (let calm = 0; calm < 3;) { const was = Object.values(W.dbs).map((d) => d.tail); await Promise.all(was); await tick(); await sleep(1); calm = W.tabs.every((t) => !t.open || !t.inbox.length) && Object.values(W.dbs).every((d, i) => d.tail === was[i]) ? calm + 1 : 0; } };
const write = async (t, words, files) => { t.write(words, files); await quiet(); };
const shut = async (...tabs) => { for (const t of tabs) { close(t); await tick(); } };
const away = async (t) => { await t.show('bo'); await t.show('ada'); await quiet(); };
const names = (t) => t.m.box.files.map((f) => f.name);
const count = (kind) => Object.keys(W.disk).filter((k) => k.startsWith(`barkbot.${kind}.`)).length;
const used = (o) => Object.keys(o).reduce((n, k) => n + k.length + o[k].length, 0);
const room = (free) => { const max = used(W.disk) + free; W.quota = (k, v, t) => used(t.ls) - (Object.hasOwn(t.ls, k) ? k.length + t.ls[k].length : 0) + k.length + v.length > max; };
const works = () => { W.idbMode = () => 'ok'; W.quota = () => false; };
const STORES = { works: () => {}, 'is slow': () => { W.idbMode = (what) => (what === 'readwrite' ? { late: 40 } : 'ok'); }, refuses: () => { W.idbMode = (what) => (what === 'readwrite' ? 'fail' : 'ok'); } };
const is = (t, words, files, line, why) => { assert.deepEqual([t.m.box.text, names(t)], [words, files.map((f) => f.name)], why); if (line) assert.match(t.says() ?? '', line, why); else assert.equal(t.says(), undefined, why); };
/** The next tab, and the one after it. */
const later = async (words, files, line) => { for (const when of ['the next tab', 'and the next']) { const t = await open(); await quiet(); is(t, words, files, line, when); await shut(t); } };

const SHORT = 'w4.', LONG = 'a longer letter to Ada about the summer house.';
/** Tab 1 has `words`, tab 3 wrote on, tab 5 wrote on from there (and tab 7 from that). Tab 1 sends, which ends as `end`, and is closed. Tab 3 is shown again and has the line, and is closed.
 *  `copy`: tab 5 is a copy of tab 3, with its session. `shows`: tab 5 only shows tab 3's draft till then. `store`: from the send on. */
const chain = async ({ words = SHORT, files = [], end = 'lost', store = 'works', copy, shows, seven: more, kill, on = `${words} w5. w6.`, onFiles = files } = {}) => {
  const one = await open(); await write(one, words, files); const three = await open(); await write(three, `${words} w5.`);
  const five = await open(copy ? new Map(three.ses) : undefined); await quiet(); if (!shows) await write(five, on, onFiles); const seven = more && await open(); if (seven) await write(seven, `${on} w7.`);
  STORES[store](); if (end === 'never') void one.send(never), await sleep(20); else await one.send(end); await quiet(); close(one, kill); await tick();
  await away(three); is(three, `${words} w5.`, files, end === 'refuse' ? NOT : MAY, 'control: tab 3 has the line'); if (!kill) assert.equal(count('out'), 0, 'control: the message is let go of');
  close(three, kill); await tick(); if (shows) await write(five, on, onFiles); return { one, three, five, seven };
};

for (const end of ['lost', '500', 'never', 'refuse']) for (const words of [SHORT, LONG]) for (const files of [[], [ONE]]) for (const store of Object.keys(STORES)) for (const where of ['a new tab', 'tab 5 shown again'])
  test(`${end}; ${words === SHORT ? 'short' : 'long'} words ${files.length ? 'and a file' : 'alone'}; the store ${store}; ${where}: once, with the line`, async () => {
    for (const how of [{}, { copy: true }, { shows: true }, { seven: true }]) {
      if (how.shows && where !== 'a new tab') continue; // it has the line from tab 3 then, or not: asked below
      reset(); const { five, seven } = await chain({ end, words, files, store, ...how }), line = end === 'refuse' ? NOT : MAY, last = seven ?? five, its = `${words} w5. w6.${seven ? ' w7.' : ''}`;
      if (where !== 'a new tab') { if (seven) await shut(five); await away(last); await away(last); is(last, its, files, line, 'shown again'); await shut(last); } else await shut(five, ...(seven ? [seven] : []));
      works(); await quiet(); await later(its, files, line); assert.equal(count('own'), 1);
    }
  });

test('tab 5 only showed what tab 3 has, and wrote on after: shown again it has the line', async () => {
  for (const files of [[], [ONE]]) { reset(); const { five } = await chain({ files, shows: true }); await away(five); await away(five); is(five, 'w4. w5. w6.', files, MAY); await shut(five); await later('w4. w5. w6.', files, MAY); }
});
test('a tab that only shows tab 5\'s draft is told of it: the line is there the next time, whichever of the two is closed first, and with the storage\'s keys in either order', async () => {
  for (const first of [0, 1]) for (const order of [1, -1]) {
    reset(); const one = await open(); await write(one, 'w4.'); const three = await open(); await write(three, 'w4. w5.'); const five = await open(); await write(five, 'w4. w5. w6.'); const shows = await open(); assert.equal(shows.m.box.text, 'w4. w5. w6.');
    await one.send('500'); await quiet(); await shut(one); await away(three); await shut(three); await away(shows); is(shows, 'w4. w5. w6.', [], MAY); await shut(...(first ? [shows, five] : [five, shows]));
    W.disk = Object.fromEntries(Object.entries(W.disk).sort(([a], [b]) => (a < b ? -1 : 1) * order)); await later('w4. w5. w6.', [], MAY);
  }
});
test('it stands once with its line, and sent or emptied there nothing comes back', async () => {
  for (const same of [true, false]) for (const then of ['sent', 'emptied']) for (const files of [[], [ONE]]) {
    reset(); const { five } = await chain({ files }); let t = five; if (same) await away(five); else await shut(five), t = await open(); await quiet(); is(t, 'w4. w5. w6.', files, MAY); const asked = server.asked.length;
    if (then === 'sent') { await t.send('ok'); await quiet(); assert.equal(server.asked.length, asked + 1); assert.match(server.asked.at(-1).by.line, MAY); } else await write(t, '', []);
    await away(t); is(t, '', []); await shut(t); await later('', []); assert.equal(count('own') + count('out'), 0);
  }
});
test('nothing is sent by itself', async () => { reset(); const { five } = await chain(), n = server.asked.length; await away(five); await shut(five); await later('w4. w5. w6.', [], MAY); assert.equal(server.asked.length, n); });
test('another tab\'s words come to the box in the same moment: all stand, with the line, and once the next time', async () => {
  for (const same of [true, false]) {
    reset(); const other = await open(); await write(other, 'w8.'); const one = await open(); await write(one, 'w4.'); const three = await open(); await write(three, 'w4. w5.'); const five = await open(); await write(five, 'w4. w5. w6.');
    await one.send('500'); await quiet(); await shut(one); await away(three); await shut(three, other); let t = five; if (same) await away(five); else await shut(five), t = await open(); await quiet();
    const its = t.m.box.text; assert.deepEqual(its.split('\n').sort(), ['w4. w5. w6.', 'w8.']); assert.match(t.says(), MAY); await shut(t); await later(its, [], MAY); assert.equal(count('own'), 1);
  }
});
test('what stands in tab 5 was sent too, and refused: the line is there, also the next time, and it goes once', async () => {
  for (const same of [true, false]) for (const files of [[], [ONE]]) {
    reset(); const { five } = await chain({ files }); await five.send('refuse'); await quiet(); is(five, 'w4. w5. w6.', files, NOT); const { id } = five.m.box; let t = five; if (same) await away(five); else await shut(five), t = await open(); await quiet();
    is(t, 'w4. w5. w6.', files, MAY); assert.match(t.says(), NOT); assert.equal(t.m.box.id, id, 'its own id'); await shut(t); await later('w4. w5. w6.', files, MAY);
    const u = await open(), n = server.ran.length; await u.send('ok'); await quiet(); assert.equal(server.ran.length, n + 1); await shut(u); await later('', []);
  }
});

// Locks.
for (const locks of [true, 'refused']) for (const kill of [false, true]) test(`${locks === true ? 'no locks' : 'locks refused'}, the tabs ${kill ? 'killed' : 'closed'}: the line is there each time, the storage's keys in either order`, async () => {
  const real = Date.now;
  try { for (const files of [[], [ONE]]) for (const order of [1, -1]) {
    reset(); W.nolocks = locks; const one = await open(); await write(one, 'w4.', files); const three = await open(); await write(three, 'w4. w5.'); const five = await open(); await write(five, 'w4. w5. w6.'); await one.send('500'); await quiet(); close(one);
    await away(three); is(three, 'w4. w5.', files, MAY, 'control'); close(three, kill); close(five, kill);
    for (let j = 2; j < 6; j++) { Date.now = () => real() + j * 120_000; W.disk = Object.fromEntries(Object.entries(W.disk).sort(([a], [b]) => (a < b ? -1 : 1) * order)); const t = await open(); await quiet(); is(t, 'w4. w5. w6.', files, MAY, `opened ${j}`); close(t, kill); }
    Date.now = real;
  } } finally { Date.now = real; }
});

// Room in the storage.
test('the storage has little room as the bot is opened, or shown again, and then room: no word, file or line goes', async () => {
  for (const same of [true, false]) for (const files of [[], [ONE]]) for (let free = 0; free <= 400; free += 50) {
    reset(); const { five } = await chain({ files }); if (!same) await shut(five); room(free); const t = same ? five : await open(); if (same) await away(five); await quiet(); is(t, 'w4. w5. w6.', files, MAY, `room ${free}`); await shut(t);
    works(); const u = await open(); await quiet(); assert.ok(u.m.box.text.includes('w4. w5. w6.')); assert.deepEqual(names(u), files.map((f) => f.name)); assert.match(u.says() ?? '', MAY, `room ${free}, ${same}`); await shut(u);
  }
});
test('no room to say the line in tab 5\'s own row: tab 3\'s row waits, and says it the next time', async () => {
  reset(); const { five } = await chain(); await five.show('bo'); W.quota = (k, v) => k.startsWith('barkbot.own.') && MAY.test(v); await five.show('ada'); await sleep(5); works(); await shut(five);
  const t = await open(); await quiet(); assert.ok(t.m.box.text.includes('w4. w5. w6.')); assert.match(t.says(), MAY);
});
test('the bot is left before the line is drawn, or the page is killed then: it is there the next time', async () => {
  for (const kill of [true, false]) { reset(); const { five } = await chain(); await five.show('bo'); await five.show('ada', false); if (kill) close(five, true); else { await five.show('bo'); await away(five); is(five, 'w4. w5. w6.', [], MAY); await shut(five); } await later('w4. w5. w6.', [], MAY); }
});
test('the page is killed at each write of the storage: no word, file or line goes', async () => {
  let cut = 0;
  for (const files of [[], [ONE]]) for (const same of [true, false]) for (const before of [true, false]) for (let n = 0; ; n++) {
    reset(); const { five } = await chain({ files }); if (same) await five.show('bo'); else await shut(five); await quiet(); let i = 0, dead = false; const die = (t) => { dead = true; close(t, true); };
    W.quota = (k, v, t) => { if (!dead && i++ === n) { if (before) return die(t), true; queueMicrotask(() => die(t)); } return false; };
    void (same ? five.show('ada') : writer('ada')).catch(() => {}); await sleep(20); works(); for (const t of W.tabs) if (t.open) close(t, true); for (const d of Object.values(W.dbs)) d.tail = d.write = Promise.resolve();
    const t = await open(); await quiet(); const at = `${same}, ${before}, ${n}: ${t.m.box.text}`; assert.ok(t.m.box.text.includes('w4. w5. w6.'), at); assert.deepEqual(names(t), files.map((f) => f.name), at); assert.match(t.says() ?? '', MAY, at); await shut(t); if (!dead) break; cut++;
  }
  assert.ok(cut > 10, `cut ${cut}`);
});

// A line only where it is true.
test('other words: tab 5 changed a word, or took the file out: both stay, each with what is so', async () => {
  for (const [more, files] of [[{ on: 'w3. w5. w6.' }, []], [{ files: [ONE], onFiles: [] }, [ONE]]]) for (const same of [true, false]) {
    reset(); const { five } = await chain(more); let t = five; if (same) await away(five); else await shut(five), t = await open(); await quiet(); assert.deepEqual(t.m.box.text.split('\n').sort(), [more.on ?? 'w4. w5. w6.', 'w4. w5.'].sort()); assert.deepEqual(names(t), files.map((f) => f.name)); assert.match(t.says(), MAY); await shut(t);
  }
});
test('a draft of its own, not read from tab 3, with the same words in it, gets no line of it while tab 3 is open', async () => {
  reset(); const one = await open(), five = await open(); await write(five, 'w4. w5. w6.'); await write(one, 'w4.'); const three = await open(); await write(three, 'w4. w5.'); await one.send('500'); await quiet(); await shut(one); await away(three); await away(five); assert.equal(five.says(), undefined); assert.equal(five.m.box.text, 'w4. w5. w6.');
});
test('nothing was sent: no line, once', async () => {
  for (const same of [true, false]) { reset(); const one = await open(); await write(one, 'w4.', [ONE]); const three = await open(); await write(three, 'w4. w5.'); const five = await open(); await write(five, 'w4. w5. w6.'); await shut(one, three); if (same) await away(five), is(five, 'w4. w5. w6.', [ONE]); await shut(five); await later('w4. w5. w6.', [ONE]); }
});
test('the message was taken from a copy of its tab, after tab 3 had the line: tab 5 is not told that it may have been sent, nor that it was not', async () => {
  for (const end of ['500', 'refuse']) for (const same of [true, false]) {
    reset(); const one = await open(); await write(one, 'w4.'); const three = await open(); await write(three, 'w4. w5.'); const five = await open(); await write(five, 'w4. w5. w6.'); await one.send(end); await quiet(); const { id } = one.m.box, copy = await open(new Map(one.ses)); await quiet(); assert.deepEqual([copy.m.box.id, copy.m.box.text], [id, 'w4.'], 'control: it has the same message');
    await shut(one); await away(three); is(three, 'w4. w5.', [], end === '500' ? MAY : NOT); for (let i = 0; i < 3 && !copy.notes.taken(id); i++) await copy.send('ok'), await quiet(); assert.equal(copy.notes.taken(id), true, 'control: it is that message'); await shut(copy, three);
    if (same) await away(five), assert.doesNotMatch(five.says() ?? '', /may have been sent|was not sent/); await shut(five); const t = await open(); await quiet(); assert.equal(t.m.box.text, 'w4. w5. w6.'); assert.doesNotMatch(t.says() ?? '', /may have been sent|was not sent/);
  }
});
test('words that were taken stand in it too, and what was written on from them was sent with no answer: the line is handed on', async () => {
  for (const same of [true, false]) {
    reset(); const first = await open(); await write(first, 'w4.'); const one = await open(); await write(one, 'w4. w5.'); const three = await open(); await write(three, 'w4. w5. w6.'); const five = await open(); await write(five, 'w4. w5. w6. w7.');
    await first.send('ok'); await quiet(); await one.send('500'); await quiet(); await shut(first, one); await away(three); is(three, 'w4. w5. w6.', [], MAY, 'control'); await shut(three); let t = five; if (same) await away(five); else await shut(five), t = await open(); await quiet(); is(t, 'w4. w5. w6. w7.', [], MAY);
  }
});
test('tab 3\'s file was lost, and tab 5 has it: the line does not ask for it; the doubt stands', async () => {
  for (const same of [true, false]) {
    reset(); const { three, five } = await chain({ files: [ONE] }); const d = W.dbs['barkbot-waiting'].all; d.set(`out:${five.m.box.id}`, { pictures: [], files: [ONE] }); for (const [k, v] of d) if (k !== `out:${five.m.box.id}`) d.set(k, { ...v, files: v.files.filter((f) => f.name !== 'one.txt') });
    assert.ok(!three.open); let t = five; if (same) await away(five); else await shut(five), t = await open(); await quiet(); is(t, 'w4. w5. w6.', [ONE], MAY); assert.doesNotMatch(t.says(), /add again/);
  }
});
test('a file added in tab 5 by hand, also the same one again, is asked for by no line, and stays', async () => {
  for (const same of [true, false]) for (const more of [TWO, { ...ONE, id: 'again' }]) {
    reset(); const { five } = await chain({ files: [ONE], onFiles: [ONE, more] }); let t = five; if (same) await away(five); else await shut(five), t = await open(); await quiet(); is(t, 'w4. w5. w6.', [ONE, more], MAY); assert.doesNotMatch(t.says(), /add again/); await shut(t); await later('w4. w5. w6.', [ONE, more], MAY);
  }
});
test('the line does not say that some was written in another tab, as all of it stands in this one\'s words', async () => {
  reset(); const { five } = await chain(); await shut(five); const t = await open(); await quiet(); is(t, 'w4. w5. w6.', [], MAY); assert.doesNotMatch(t.says(), OTHER);
});
test('tab 3 was filled with the words of two closed tabs, and its line says so; tab 5 wrote on: over its words it is not said that some was written in another tab', async () => {
  reset(); const other = await open(), one = await open(); await write(other, 'w1.'); await write(one, 'w4.'); await one.send('500'); await quiet(); await shut(one, other); const three = await open(); await quiet(); assert.match(three.says(), OTHER, 'control'); const its = three.m.box.text;
  const five = await open(); await write(five, `${its} w6.`); await shut(three, five); const t = await open(); await quiet(); is(t, `${its} w6.`, [], MAY); assert.doesNotMatch(t.says(), OTHER);
});
test('words are taken out of tab 5\'s box while tab 3\'s draft is read: that one waits, with its line, and nothing is lost', async () => {
  for (const drawn of [true, false]) { reset(); const { five } = await chain(); await five.show('bo'); const p = five.show('ada', drawn); five.write('only w6.'); await p; await quiet(); await shut(five); const t = await open(); await quiet(); assert.deepEqual(t.m.box.text.split('\n').sort(), ['only w6.', 'w4. w5.']); assert.match(t.says(), MAY); }
});
test('the same, and another tab\'s draft comes to the box in the same moment: no words are lost', async () => {
  reset(); const other = await open(); const { five } = await (async () => { const one = await writer('ada'); await write(other, 'w8.'); await write(one, 'w4.'); const three = await open(); await write(three, 'w4. w5.'); const five = await open(); await write(five, 'w4. w5. w6.'); await one.send('500'); await quiet(); await shut(one); await away(three); await shut(three, other); return { five }; })();
  await five.show('bo'); const p = five.show('ada'); five.write('only w6.'); await p; await quiet(); await shut(five); const t = await open(); await quiet(); for (const x of ['only w6.', 'w8.', 'w4. w5.']) assert.ok(t.m.box.text.includes(x), `${x}: ${t.m.box.text}`); assert.match(t.says(), MAY);
});
test('the line is of a file that is on its way from a tab that is open: taken, the file and the line leave the box that has it all', async () => {
  const until = async (ok) => { for (let i = 0; i < 1500 && !ok(); i++) await sleep(2); assert.ok(ok()); };
  for (const same of [true, false]) {
    reset(); const x = await open(); x.write('', [ONE]); await until(() => W.dbs['barkbot-waiting']?.all.get('ada')?.files.length); await quiet(); STORES.refuses(); let answer; server.next = [() => new Promise((ok) => { answer = ok; })]; const gone = x.send(); await until(() => answer); x.write('w2.', []); await sleep(10);
    const p = await open(); assert.deepEqual(names(p), ['one.txt']); p.write('w2. on'); await sleep(10); const q = await open(); q.write('w2. on and on'); await sleep(10); await shut(p); let t = q; if (same) await q.show('bo'), await q.show('ada'); else await shut(q), t = await open(); await sleep(10);
    is(t, 'w2. on and on', [ONE], MAY); answer('ok'); await gone; await sleep(20); is(t, 'w2. on and on', []);
  }
});

test('tab 3\'s line is of a message of its own as well as of such a file: that one taken, the file leaves tab 5, and the doubt stays', async () => {
  const until = async (ok) => { for (let i = 0; i < 1500 && !ok(); i++) await sleep(2); assert.ok(ok()); };
  for (const same of [true, false]) {
    reset(); const x = await open(); x.write('', [ONE]); await until(() => W.dbs['barkbot-waiting']?.all.get('ada')?.files.length); await quiet(); STORES.refuses(); let answer; server.next = [() => new Promise((ok) => { answer = ok; })]; const gone = x.send(); await until(() => answer); x.write('w2.', []); await sleep(10);
    const p = await open(), d = await open(); p.write('w2. on'); await sleep(10); const q = await open(); assert.equal(q.m.box.text, 'w2. on', 'control'); q.write('w2. on and on'); await sleep(10); await d.send('500'); await sleep(10); await shut(d); await p.show('bo'); await p.show('ada'); await sleep(10); assert.deepEqual([p.m.box.text, names(p)], ['w2. on', ['one.txt']], 'control'); await shut(p);
    let t = q; if (same) await q.show('bo'), await q.show('ada'); else await shut(q), t = await open(); await sleep(10);
    answer('ok'); await gone; await sleep(20); assert.deepEqual([t.m.box.text, names(t)], ['w2. on and on', []]); assert.match(t.says() ?? '', MAY);
  }
});
test('no locks; tab 3 was closed, and tab 5 killed: its older row stays, and the line is there each time', async () => {
  const real = Date.now;
  try { for (let i = 0; i < 12; i++) for (const order of [1, -1]) {
    reset(); W.nolocks = true; const { five } = await chain({ end: '500', files: i % 2 ? [ONE] : [] }); close(five, true);
    for (let j = 1; j < 5; j++) { Date.now = () => real() + j * 120_000; W.disk = Object.fromEntries(Object.entries(W.disk).sort(([a], [b]) => (a < b ? -1 : 1) * order)); const t = await open(); await quiet(); is(t, 'w4. w5. w6.', i % 2 ? [ONE] : [], MAY, `opened ${j}`); close(t, true); }
    Date.now = real;
  } } finally { Date.now = real; }
});

// The message's words stay in this page's own row while its bot is opened again.
const NOROOM = { 'has no room for the message\'s own row': () => { W.quota = (k) => k.startsWith('barkbot.out.'); }, 'nor does the store of files take it': () => { W.quota = (k) => k.startsWith('barkbot.out.'); STORES.refuses(); } };
const onItsWay = async (how, { files = [ONE], words = 'see this', locks } = {}) => {
  reset(); W.nolocks = locks; const A = await open(); await write(A, words, files); const B = await open(); await write(B, '', []); NOROOM[how](); let answer; server.next = [() => new Promise((ok) => { answer = ok; })]; const p = A.send(); for (let i = 0; i < 500 && !answer; i++) await sleep(2); await quiet();
  return { A, B, answer: async (x) => { answer(x); await p; await sleep(20); await quiet(); } };
};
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

for (const how of Object.keys(NOROOM)) test(`the storage ${how}; another draft comes to the box, or stands there, as the bot is shown again: no word of the message, of that or of what was typed is gone the next time`, async () => {
  for (const said of [true, false]) for (const typed of ['', 'typed in A']) for (const other of ['closed', 'open', 'held']) for (const end of ['closed', 'ok']) for (const then of [false, true]) {
    if ((other === 'held' && !typed) || (other === 'open' && !said)) continue; // emptied in C, the words are taken out of A's row too: as before
    const { A, B, answer } = await onItsWay(how, { files: [] }); if (typed && other !== 'held') await write(A, typed); const C = await open(); if (!said) await write(C, '', []); await write(C, 'from C'); // `said`: with a line over it
    if (other === 'held') await away(A), assert.equal(A.m.box.text, 'from C', 'control: it shows what C has'), await write(A, `from C, ${typed}`); await A.show('bo'); if (other !== 'open') await shut(C); await A.show('ada'); await quiet(); if (then) await write(B, 'typed in B');
    const at = [said, typed, other, end, then].join(); if (end === 'ok') await answer('ok'); works(); await shut(A, B, ...(C.open ? [C] : [])); const t = await open(); await quiet(); const its = t.m.box.text;
    for (const x of [typed, 'from C', then && 'typed in B', end === 'closed' && 'see this']) if (x) assert.ok(its.includes(x), `${at}: ${its}`); if (end === 'ok') assert.ok(!its.includes('see this'), `${at}: ${its}`); if (other === 'held') assert.equal(its.split('from C').length, 2, `${at}: ${its}`);
  }
});
test('the same, and the message is taken in any moment while its bot is being opened: it does not come back', async () => {
  for (const drawn of [true, false]) for (let n = 0; n < 40; n += 2) {
    const { A, B, answer } = await onItsWay('has no room for the message\'s own row', { files: [] }), C = await open(); await write(C, '', []); await write(C, 'from C'); await A.show('bo'); await shut(C); const p = A.show('ada', drawn); for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); await answer('ok'); await p; await quiet(); works(); await shut(A, B); await later('from C', []);
  }
});

test('the message has a row of its own, and there is no room for the last word of it: the second tab has as much room for its words as before', async () => {
  // 671: 968 letters in all, the least that held B's words before tab 1's file was kept too. The mark of a bot with files (barkbot.waiting) gives them its place.
  for (const end of ['closed', '500']) for (const free of [671, 680, 691, 700, 800, 1000, 1200]) {
    reset(); const A = await open(); await write(A, 'mmmmmmmm', [ONE]); const B = await open(); await write(B, '', []); W.idbMode = (what, _t, name) => (what === 'readwrite' && name === 'barkbot-waiting' ? 'fail' : 'ok'); const max = used(W.disk) + free; W.quota = (k, v) => used(W.disk) - (k in W.disk ? k.length + W.disk[k].length : 0) + k.length + String(v).length > max; let answer; server.next = [() => new Promise((ok) => { answer = ok; })]; const p = A.send(); for (let i = 0; i < 500 && !answer; i++) await sleep(2); await quiet();
    await away(A); await write(B, 'typed in B'); if (end === '500') answer(end), await p, await quiet(); works(); await shut(A, B); const t = await open(); await quiet(); for (const x of ['mmmmmmmm', 'typed in B']) assert.ok(t.m.box.text.includes(x), `${end}, room ${free}: ${t.m.box.text}`); assert.match(t.says(), MAY);
  }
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
