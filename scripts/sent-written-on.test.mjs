// Words that one tab sent, with no answer or refused, and that another tab had read before and written on with: when their bot is opened again they
// stand once, in what was written on, with the line of the message (app/src/chat/own-draft.ts inLater). When it is not certain that the draft has all
// of the message, both stay. On lib/tabs.mjs's `writer`: the real modules, a box for each tab.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { W, server, writer, sleep, tick, reset, close } from './lib/tabs.mjs';

const FILE = (name) => ({ id: name, name, size: '3B', data: 'bm8=' }), ONE = FILE('one.txt'), TWO = FILE('two.txt');
const MAY = /may have been sent/, NOT = /This message was not sent/, OTHER = /Some of this was written in another tab/;
const open = async (bot = 'ada') => { const t = await writer(bot); await tick(); return t; };
const quiet = async () => { for (let calm = 0; calm < 3;) { const was = Object.values(W.dbs).map((d) => d.tail); await Promise.all(was); await tick(); await sleep(1); calm = W.tabs.every((t) => !t.open || !t.inbox.length) && Object.values(W.dbs).every((d, i) => d.tail === was[i]) ? calm + 1 : 0; } };
const write = async (t, words, files) => { t.write(words, files); await quiet(); };
const shut = async (...tabs) => { for (const t of tabs) { close(t); await tick(); } };
const names = (t) => t.m.box.files.map((f) => f.name);
const messages = () => Object.keys(W.disk).filter((k) => k.startsWith('barkbot.out.')).length;
/** `one` holds `words` and `three` has read them and made them `then`; `one` sends, which ends as `end`. */
const sent = async (end, { words = 'w4.', then = 'w4. w5.', files = [], on = files, slow, between } = {}) => {
  reset(); const one = await open(); await write(one, words, files); if (slow) W.idbMode = (what) => (what === 'readwrite' ? { late: 60 } : 'ok');
  const two = between && await open(), three = await open(); assert.equal(three.m.box.text, words, 'control: it is read');
  await write(three, then, on); await one.send(end); await quiet();
  assert.deepEqual([one.m.box.text, three.m.box.text], [words, then], 'control: not sent, and written on');
  return { one, two, three };
};
/** The next tab, and the one after it. */
const later = async () => { let its; for (const again of ['opened', 'once more']) { const t = await open(); await quiet(); const now = { text: t.m.box.text, files: names(t), line: t.m.box.line ?? '' }; if (its) assert.deepEqual(now, its, again); its = now; await shut(t); } return its; };

for (const [end, line] of [['lost', MAY], ['500', MAY], ['refuse', NOT]]) for (const tabs of [2, 3]) for (const slow of [false, true]) for (const files of [[], [ONE]]) for (const first of ['the one that sent', 'the one that wrote on']) for (const away of [false, true])
  test(`${end}; ${tabs} tabs; a ${slow ? 'slow' : 'quick'} store; ${files.length ? 'with' : 'without'} a file; ${first} is closed first${away ? ', and the one that sent is at another bot' : ''}: once, with its line`, async () => {
    const { one, two, three } = await sent(end, { files, slow, between: tabs === 3 });
    if (away) await one.show('bo');
    await write(three, 'w4. w5. w6.'); await shut(...(first === 'the one that sent' ? [one, three] : [three, one]), ...(two ? [two] : [])); W.idbMode = () => 'ok';
    const now = await later();
    assert.deepEqual([now.text, now.files], ['w4. w5. w6.', files.map((f) => f.name)]); assert.match(now.line, line); assert.equal(MAY.test(now.line), line === MAY);
    assert.equal(messages(), 0, 'the message is the draft\'s now');
  });

test('closed while it is on its way: once, and the line says that it may have been sent; sent again its person has read that', async () => {
  reset(); const one = await open(); await write(one, 'w4.'); const three = await open(); await write(three, 'so w4. w5.');
  void one.send(() => new Promise(() => {}));
  // Closed before the request has left, it is rightly «not sent»: so wait for the request, not for a time.
  for (let i = 0; i < 5000 && !server.asked.length; i++) await sleep(1);
  assert.equal(server.asked.length, 1, 'control: on its way'); await shut(one, three);
  const t = await open(); assert.equal(t.m.box.text, 'so w4. w5.'); assert.match(t.m.box.line, MAY);
  await t.send('ok'); await quiet(); assert.deepEqual([server.asked.length, server.ran.map((x) => x.content)], [2, ['so w4. w5.']]); assert.match(server.ran[0].by.line, MAY);
});
test('opened again, nothing is sent by itself', async () => {
  const { one, three } = await sent('lost'), n = server.asked.length; await shut(one, three); await later(); assert.equal(server.asked.length, n);
});
for (const files of [[], [ONE]]) test(`the tab that wrote on is still open, and comes back to the bot after the other was closed, ${files.length ? 'with' : 'without'} a file: once, with the line`, async () => {
  const { one, three } = await sent('lost', { files }); await shut(one); await three.show('bo'); await three.show('ada'); await quiet();
  assert.deepEqual([three.m.box.text, names(three)], ['w4. w5.', files.map((f) => f.name)]); assert.match(three.m.box.line, MAY); assert.equal(messages(), 0);
  await shut(three); const now = await later(); assert.deepEqual([now.text, now.files], ['w4. w5.', files.map((f) => f.name)]); assert.match(now.line, MAY);
});
test('the same, and the bot is left before that is drawn: the line comes the next time', async () => {
  const { one, three } = await sent('lost'); await shut(one); await three.show('bo'); await three.show('ada', false); await three.show('bo'); await quiet();
  assert.equal(messages(), 1); await three.show('ada'); await quiet(); assert.equal(three.m.box.text, 'w4. w5.'); assert.match(three.m.box.line, MAY); assert.equal(messages(), 0);
});
test('typed while the closed tabs\' words are read: what is typed stands beside them, and they stand once', async () => {
  const { one, three } = await sent('lost'); await shut(one, three);
  const t = await open('bo'), p = t.show('ada'); t.write('w7.'); await p; await quiet();
  assert.equal(t.m.box.text, 'w4. w5.\nw7.'); assert.match(t.m.box.line, MAY); await shut(t);
  const now = await later(); assert.equal(now.text, 'w4. w5.\nw7.'); assert.match(now.line, MAY); assert.equal(messages(), 0);
});
test('long words too', async () => {
  const words = 'a longer letter to Ada about the summer house'; const { one, three } = await sent('lost', { words, then: `${words}, and more`, files: [ONE] }); await shut(one, three);
  const now = await later(); assert.deepEqual([now.text, now.files], [`${words}, and more`, ['one.txt']]); assert.match(now.line, MAY);
});

// In doubt, both stay.
for (const [what, more, text, files] of [
  ['a word of it was changed', { then: 'w3. w5.' }, 'w3. w5.\nw4.', []],
  ['it was made longer in its last word', { words: 'I can', then: "I can't come" }, "I can't come\nI can", []],
  ['its file was taken out', { files: [ONE], on: [] }, 'w4. w5.\nw4.', ['one.txt']],
  ['its file was taken out and another put in', { files: [ONE], on: [TWO] }, 'w4. w5.\nw4.', ['two.txt', 'one.txt']],
]) test(`${what}: both stay, with the line`, async () => {
  const { one, three } = await sent('lost', more); await shut(one, three); const now = await later(); assert.deepEqual([now.text, now.files], [text, files]); assert.match(now.line, MAY); assert.match(now.line, OTHER);
});
test('the same words written in another tab, not read from the first: both stay', async () => {
  reset(); const one = await open(), three = await open(); await write(one, 'w4.'); await write(three, 'w4. w5.'); await one.send('lost'); await quiet(); await shut(one, three);
  assert.equal((await later()).text, 'w4. w5.\nw4.');
});
const without = (name, where) => { for (const [k, v] of W.dbs['barkbot-waiting'].all) if (where(k)) W.dbs['barkbot-waiting'].all.set(k, { ...v, files: v.files.filter((f) => f.name !== name) }); };
test('the browser has the message\'s file, and has lost it for the draft: both stay, and the file', async () => {
  const { one, three } = await sent('lost', { files: [ONE] }); await write(three, 'w4. w5. w6.'); await shut(one, three);
  W.dbs['barkbot-waiting'].all.set(`out:${one.m.box.id}`, { pictures: [], files: [ONE] }); without('one.txt', (k) => k === 'ada');
  const t = await open(); assert.deepEqual([t.m.box.text, names(t)], ['w4.\nw4. w5. w6.', ['one.txt']]);
});
test('its file is asked for and is there after all, in the draft: both stay, and the file', async () => {
  const { one, three } = await sent('lost', { files: [ONE] }); await write(three, 'w4. w5. w6.'); await shut(one, three);
  const d = W.dbs['barkbot-waiting'].all; d.set(`out:${three.m.box.id}`, { pictures: [], files: [ONE] }); without('one.txt', (k) => k !== `out:${three.m.box.id}`);
  const t = await open(); assert.equal(t.m.box.text, 'w4.\nw4. w5. w6.'); assert.match(t.m.box.line, OTHER);
});
test('three tabs, each written on from the one before: once; and where the browser has the file only for the first two of them, it does not go', async () => {
  for (const lost of [false, true]) {
    const { one, three } = await sent('lost', { files: [ONE] }); await write(three, 'w4. w5. w6.'); const five = await open(); await write(five, `${five.m.box.text} w7.`); await shut(one, three, five);
    if (lost) { const d = W.dbs['barkbot-waiting'].all; for (const x of [one, three]) d.set(`out:${x.m.box.id}`, { pictures: [], files: [ONE] }); without('one.txt', (k) => k === 'ada'); }
    const t = await open(); assert.equal(names(t).length, 1); assert.match(t.m.box.line, MAY); if (!lost) assert.equal(t.m.box.text, 'w4. w5. w6. w7.'); await shut(t);
  }
});
test('the one that wrote on has sent it too, with no answer: both messages stay, as before', async () => {
  const { one, three } = await sent('lost'); await three.send('lost'); await quiet(); await shut(one, three);
  const now = await later(); assert.equal(now.text, 'w4.\nw4. w5.'); assert.match(now.line, MAY);
});
test('the browser has the file for neither: both stay, and it is asked for once', async () => {
  const { one, three } = await sent('lost', { files: [ONE] }); await shut(one, three); without('one.txt', () => true);
  const now = await later(); assert.deepEqual([now.text, now.files, now.line.split('one.txt').length], ['w4. w5.\nw4.', [], 2]);
});
test('a message alone comes back as it was, with its own id', async () => {
  reset(); const one = await open(); await write(one, 'w4.'); await one.send('lost'); await quiet(); const { id } = one.m.box; await shut(one); const t = await open(); assert.deepEqual([t.m.box.id, t.m.box.text], [id, 'w4.']);
});
test('it stands in the box of a tab that is open: it is that tab\'s still, also when the draft is opened in a new one', async () => {
  const { one, three } = await sent('lost'); await shut(three); const t = await open(); await quiet();
  assert.equal(messages(), 1); assert.equal(one.m.box.text, 'w4.'); await shut(one, t); const now = await later(); assert.equal(now.text, 'w4. w5.'); assert.match(now.line, MAY);
});
test('the storage has little room as the bot is opened: no word, file or line goes', async () => {
  for (const files of [[], [ONE]]) for (const room of [0, 75, 125, 200, 400]) {
    const { one, three } = await sent('lost', { files }); await shut(one, three); const used = (o) => Object.keys(o).reduce((n, k) => n + k.length + o[k].length, 0), max = used(W.disk) + room; W.quota = (k, v, t) => used(t.ls) - (Object.hasOwn(t.ls, k) ? k.length + t.ls[k].length : 0) + k.length + v.length > max;
    const t = await open(); await quiet(); assert.equal(t.m.box.text, 'w4. w5.'); assert.match(t.m.box.line, MAY); await shut(t);
    W.quota = () => false; const now = await later(); assert.deepEqual([now.text, now.files], ['w4. w5.', files.map((f) => f.name)], `room ${room}`); assert.match(now.line, MAY, `room ${room}`); assert.equal(messages(), 0);
  }
});

// The message is let go of as well where the box holds it all already, and only its line is new: nothing of it comes back once what was written on is gone.
const never = () => new Promise(() => {}), STANDS = (t, files) => { assert.deepEqual([t.m.box.text, names(t)], ['w4. w5.', files.map((f) => f.name)]); assert.match(t.m.box.line ?? '', /may have been sent|was not sent/); };
/** 'box': no answer came, its tab was closed. 'back': its tab was at another bot when that was known. 'going': closed while it was on its way. */
const put = async (state, end, { files = [], between } = {}) => {
  reset(); const one = await open(); await write(one, 'w4.', files); const two = between && await open(), three = await open(); await write(three, 'w4. w5.');
  if (state === 'box') await one.send(end); else if (state === 'going') void one.send(never), await sleep(20); else { server.ms = 30; const p = one.send(end); await sleep(5); await one.show('bo'); await p; server.ms = 0; }
  await quiet(); assert.equal(JSON.parse(W.disk[Object.keys(W.disk).find((k) => k.startsWith('barkbot.out.'))]).state, state, 'control'); if (two) await shut(two); return { one, three };
};
const WHERE = { 'the same tab': async (one, three) => (await three.show('bo'), await three.show('ada'), three), 'a new tab': async (one, three) => (await shut(three), open()), 'the first tab': async (one, three) => { await shut(three); if (one.open) return await one.show('ada'), one; const t = await writer('bo', false, new Map(one.ses)), real = performance.now; performance.now = () => real.call(performance) + 40_000; try { await t.show('ada'); } finally { performance.now = real; } return t; } }; // loaded again, and it does not wait for other tabs any more (this-tab.ts)
const THEN = { 'sent and taken': async (t) => { const n = server.ran.length; await t.send('ok'); await quiet(); assert.equal(server.ran.length, n + 1); return ''; }, 'sent and refused': async (t) => { await t.send('refuse'); await quiet(); return 'w4. w5.'; }, 'emptied by hand': async (t) => { await write(t, '', []); return ''; } };
/** What stands there, in this tab after another bot and in the two next ones. */
const stays = async (t, left, files) => {
  const is = (x, when) => { assert.deepEqual([x.m.box.text, names(x)], [left, left ? files.map((f) => f.name) : []], when); if (left) assert.match(x.m.box.line ?? '', /may have been sent|was not sent/, when); };
  await t.show('bo'); await t.show('ada'); await quiet(); is(t, 'to another bot and back'); await shut(t);
  for (const when of ['the next tab', 'and the next']) { const u = await open(); await quiet(); is(u, when); await shut(u); } if (!left) assert.equal(messages(), 0);
};
for (const [state, away] of [['box', false], ['back', true], ['back', false], ['going', false]]) for (const where of Object.keys(WHERE)) for (const then of Object.keys(THEN)) for (const files of [[], [ONE]])
  test(`${state}, its tab ${away ? 'at another bot' : 'closed'}; opened again in ${where}; ${then}; ${files.length ? 'with' : 'without'} a file: once, and it never comes back`, async () => {
    for (const [end, between] of [['refuse', false], ['500', true]]) {
      const { one, three } = await put(state, end, { files, between }); if (!away) await shut(one);
      const t = await WHERE[where](one, three); await quiet(); STANDS(t, files); assert.equal(messages(), 0, 'the message is the draft\'s now');
      await stays(t, await THEN[then](t), files);
    }
  });
const REFUSES = { slow: () => { W.idbMode = (what) => (what === 'readwrite' ? { late: 60 } : 'ok'); }, refuses: () => { W.idbMode = (what) => (what === 'readwrite' ? 'fail' : 'ok'); }, 'is full': () => { const used = (o) => Object.keys(o).reduce((n, k) => n + k.length + o[k].length, 0), max = used(W.disk); W.quota = (k, v, t) => used(t.ls) - (Object.hasOwn(t.ls, k) ? k.length + t.ls[k].length : 0) + k.length + v.length > max; } };
for (const how of Object.keys(REFUSES)) for (const state of ['box', 'back', 'going']) for (const files of [[], [ONE]]) test(`${state}; the store ${how} as the bot is shown again, ${files.length ? 'with' : 'without'} a file: once, nothing goes, and when it works again nothing comes back`, async () => {
  const { one, three } = await put(state, '500', { files }); await shut(one); REFUSES[how](); await three.show('bo'); await three.show('ada'); await sleep(80); STANDS(three, files);
  W.idbMode = () => 'ok'; W.quota = () => false; await quiet(); await shut(three);
  const t = await open(); await quiet(); if (how === 'is full') assert.ok(['w4. w5.', 'w4. w5.\nw4.'].includes(t.m.box.text) && names(t).length === files.length && MAY.test(t.m.box.line)); else STANDS(t, files); await stays(t, await THEN['sent and taken'](t), files);
});
test('no tab is closed, and the first one is shown again after: its message is not there either', async () => {
  for (const files of [[], [ONE]]) { const { one, three } = await put('back', 'refuse', { files }); await three.show('bo'); await three.show('ada'); await quiet(); STANDS(three, files); await THEN['sent and taken'](three); await one.show('ada'); await quiet(); assert.equal(one.m.box.text, ''); assert.equal(messages(), 0); await shut(one); await stays(three, '', files); }
});
test('it had no answer, and sent again would be safe: over what was written on the line says to look first', async () => {
  const { three } = await put('back', 'lost'); await three.show('bo'); await three.show('ada'); assert.match(three.m.box.line, /look in the conversation/); assert.doesNotMatch(three.m.box.line, /again is safe/);
});
for (const drawn of [true, false]) test(`its words are taken out of the box while the message is read, ${drawn ? 'and the line is drawn' : 'and the bot is left'}: the message waits, and comes the next time`, async () => {
  for (const [text, files] of [['only w5.', []], ['only w5.', [ONE]], ['', []]]) {
    const { one, three } = await put('back', 'refuse', { files }); await shut(one); await three.show('bo'); const p = three.show('ada', drawn); three.write(text, text ? files : []); await p; await quiet(); assert.equal(messages(), 1);
    await three.show('bo'); await three.show('ada'); await quiet(); assert.equal(three.m.box.text, text ? 'w4.\nonly w5.' : 'w4.'); assert.deepEqual(names(three), files.map((f) => f.name)); await shut(three); const now = await later(); assert.ok(now.text.includes('w4.')); assert.deepEqual(now.files, files.map((f) => f.name));
  }
});
test('written in the box after the message is read and before its line is drawn: the message waits', async () => {
  for (const state of ['box', 'back', 'going']) { const { one, three } = await put(state, 'refuse'); await shut(one); await three.show('bo'); await three.show('ada', false); await write(three, 'only w5.'); assert.equal(messages(), 1, state); await shut(three); assert.ok((await later()).text.includes('w4.'), state); }
});
test('its words are taken out while the message is read, and another tab\'s draft comes to the box in the same moment: the message waits', async () => {
  reset(); const one = await open(); await write(one, 'w4.'); const two = await open(), three = await open(); await write(two, 'w8.'); await write(three, 'w4. w5.'); await one.send('refuse'); await quiet(); await shut(one, two);
  await three.show('bo'); const q = three.show('ada'); three.write('only w5.'); await q; await quiet(); const all = () => three.m.box.text + Object.keys(W.disk).filter((k) => k.startsWith('barkbot.out.')).map((k) => JSON.parse(W.disk[k]).text).join();
  assert.match(all(), /w4\./); assert.match(all(), /w8\./);
});
test('the page is killed at each write of the storage and of the store, as the bot is shown again in the tab that wrote on, and in a new one: no word, file or line goes', async () => {
  let cut = 0;
  for (const state of ['box', 'back', 'going']) for (const files of [[], [ONE]]) for (const same of [true, false]) for (const what of ['storage', 'store']) for (const before of what === 'store' ? [false] : [true, false]) for (let n = 0; ; n++) {
    const { one, three } = await put(state, '500', { files }); await shut(one, ...(same ? [] : [three])); if (same) await three.show('bo'); await quiet();
    let i = 0, dead = false; const die = (t) => { dead = true; close(t, true); };
    if (what === 'store') W.log = (t) => { if (!dead && i++ === n) die(t); }; else W.quota = (k, v, t) => { if (!dead && i++ === n) { if (before) return die(t), true; queueMicrotask(() => die(t)); } return false; };
    void (same ? three.show('ada') : writer('ada')).catch(() => {}); await sleep(20); W.quota = () => false; W.log = undefined; for (const t of W.tabs) if (t.open) close(t, true); for (const d of Object.values(W.dbs)) d.tail = d.write = Promise.resolve();
    const now = await later(), at = `${state}, ${what} ${n}`; assert.deepEqual([now.text, now.files], ['w4. w5.', files.map((f) => f.name)], at); assert.match(now.line, MAY, at); assert.equal(messages(), 0, at);
    if (!dead) break; cut++;
  }
  assert.ok(cut > 60, `cut ${cut}`);
});
test('without locks, killed, and the storage\'s keys in either order: the line is there each time', async () => {
  const real = Date.now;
  try { for (let i = 0; i < 16; i++) {
    reset(); W.nolocks = true; const files = i % 2 ? [ONE] : [], one = await open(); await write(one, 'w4.', files); const three = await open(); await write(three, 'w4. w5.'); await one.send('500'); await quiet(); for (const t of [one, three]) close(t, true);
    for (let j = 1; j < 5; j++) { Date.now = () => real() + j * 120_000; W.disk = Object.fromEntries(Object.entries(W.disk).sort(([a], [b]) => (a < b ? -1 : 1) * (i % 4 < 2 ? 1 : -1))); const t = await open(); await quiet(); assert.equal(t.m.box.text, 'w4. w5.'); assert.match(t.m.box.line ?? '', MAY, `${i}, opened ${j}`); assert.deepEqual(names(t), files.map((f) => f.name)); close(t, true); }
    Date.now = real;
  } } finally { Date.now = real; }
});

// What the message's line said stays with the draft that is some tab's own, or the message stays.
const SENT = /A later version of this was sent/;
for (const words of ['w4.', 'a longer letter to Ada about the summer house w4.']) for (const end of ['refuse', 'lost', '500']) for (const files of [[], [ONE]]) test(`${end}; ${words.length > 9 ? 'long' : 'short'} words, ${files.length ? 'with' : 'without'} a file, written on in two tabs, and one of those was sent and taken: the other says that a later version was sent`, async () => {
  for (const same of [false, true]) {
    reset(); const one = await open(); await write(one, words, files); const two = await open(), three = await open(); await write(two, `${words} w5.`); await write(three, `${words} w6.`);
    await one.send(end); await quiet(); await two.send('ok'); await quiet(); await shut(one, two);
    if (same) { await three.show('bo'); await three.show('ada'); await quiet(); assert.match(three.says() ?? '', SENT); } await shut(three);
    for (let i = 0; i < 2; i++) { const t = await open(); await quiet(); if (!same) assert.equal(t.m.box.text, `${words} w6.`); assert.ok(t.m.box.text.includes('w6.')); assert.match(t.says() ?? '', SENT); await shut(t); }
  }
});
for (const end of ['lost', 'refuse']) for (const files of [[], [ONE]]) for (const first of [true, false]) test(`${end}, ${files.length ? 'with' : 'without'} a file; a third tab only shows the draft and is told of the message, ${first ? 'it' : 'the one that has the draft'} is closed first: the line is there the next time`, async () => {
  reset(); const one = await open(); await write(one, 'w4.', files); const three = await open(); await write(three, 'w4. w5. w6.'); const five = await open(); assert.equal(five.m.box.text, 'w4. w5. w6.'); await one.send(end); await quiet(); await shut(one); await five.show('bo'); await five.show('ada'); await quiet();
  const line = end === 'lost' ? MAY : NOT; assert.match(five.says() ?? '', line); await shut(...(first ? [five, three] : [three, five])); const now = await later(); assert.ok(now.text.includes('w4. w5. w6.')); assert.deepEqual(now.files, files.map((f) => f.name)); assert.match(now.line, line);
});
test('a third tab only shows the draft, is told of the message, and sends: the message is not there any more', async () => {
  reset(); const one = await open(); await write(one, 'w4.'); const three = await open(); await write(three, 'w4. w5.'); const five = await open(); await one.send('refuse'); await quiet(); await shut(one); await five.show('bo'); await five.show('ada'); await quiet(); await five.send('ok'); await quiet(); assert.equal(messages(), 0);
});
test('what was written on was sent as well, and refused, and stands in its box: both messages stay, and what each line said', async () => {
  for (const files of [[], [ONE]]) { const { one, three } = await put('back', '500', { files }); await three.send('refuse'); await quiet(); await shut(one); await three.show('bo'); await three.show('ada'); await quiet(); assert.match(three.says() ?? '', MAY); await shut(three); const now = await later(); assert.ok(now.text.includes('w4. w5.')); assert.match(now.line, MAY); assert.deepEqual(now.files, files.map((f) => f.name)); }
});
test('there is no room to keep the line in the tab\'s own draft as the bot is shown again: the message waits', async () => {
  const { one, three } = await put('back', '500'); await shut(one); await three.show('bo'); W.quota = (k, v) => k.startsWith('barkbot.own.') && MAY.test(v); await three.show('ada', true); await sleep(5); assert.equal(messages(), 1); W.quota = () => false; assert.equal(three.m.box.text, 'w4. w5.');
  await shut(three); const now = await later(); assert.ok(now.text.includes('w4. w5.')); assert.match(now.line, MAY);
});
for (const again of [false, true]) test(`the file of another tab\'s message on its way stands in the draft that takes the message in${again ? ', shown again in its own tab, where the line is the same already' : ''}: when that is taken its file goes, and the doubt of this one stays`, async () => {
  const until = async (is) => { for (let i = 0; i < 1500 && !is(); i++) await sleep(2); assert.ok(is()); }, stands = (t, on) => { assert.deepEqual([t.m.box.text, names(t)], ['w2. on', on]); assert.match(t.says() ?? '', MAY); };
  reset(); const x = await open(); x.write('a.', [ONE]); await until(() => W.dbs['barkbot-waiting']?.all.get('ada')?.files.length); await sleep(10); W.idbMode = (what, _t, name) => (what === 'readwrite' && name === 'barkbot-waiting' ? 'fail' : 'ok');
  let answer; server.next = [() => new Promise((ok) => { answer = ok; })]; const gone = x.send(); await until(() => answer); x.write('w2.', []); await sleep(10);
  const p = await open(), d = await open(); p.write('w2. on'); await sleep(10); if (again) void d.send(never), await sleep(20); else await d.send('500'), await sleep(10);
  await shut(d); let c = p; if (again) await p.show('bo'), await p.show('ada'), await sleep(10); else await shut(p), c = await open();
  stands(c, ['one.txt']); answer('ok'); await gone; await sleep(20); stands(c, []);
});
