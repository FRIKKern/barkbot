// The second of three files (line-handed-on.test.mjs says what is asked): the line that is handed on where locks, room or time are short, only where it is true, and
// beside another draft that comes to the box.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, server, writer, sleep, reset, close } from './lib/tabs.mjs';
import { MAY, NOROOM, NOT, ONE, OTHER, STORES, TWO, away, chain, count, is, later, names, onItsWay, open, quiet, room, shut, works, write } from './lib/line-handed-on.mjs';

const alive = setInterval(() => {}, 1000); after(() => clearInterval(alive));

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

// The message's words stay in this page's own row while its bot is opened again, and another draft comes to the box.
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
