// One message in several tabs, or in a browser whose stores are full, slow or refusing (lib/tabs.mjs): it goes once, is said
// to be unsure where it is, and a message only this page has just goes.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {W, server, tab, tick, sleep, reset, close, BLIND, OTHER, EARLIER} from './lib/tabs.mjs'

const LOOK = /look in the conversation/, SAFE = /again is safe/
const FILE = () => ({id: `file-${Math.random()}`, name: 'note.txt', size: '3B', data: 'bm8='})
const used = (t) => Object.keys(t.ls).reduce((n, k) => n + k.length + t.ls[k].length, 0)
/** localStorage has room for this much more. */
const room = (t, more) => { const max = used(t) + more; W.quota = (k, v, x) => used(x) - (Object.hasOwn(x.ls, k) ? k.length + x.ls[k].length : 0) + k.length + v.length > max }
const slowWrites = () => { W.idbMode = (m) => (m === 'readwrite' ? {late: 2500} : 'ok') }
const start = () => { reset(); server.ms = 5 }
/** The same message in two tabs, its first try refused for sure, and both persons told. */
const shared = async (sessions = ['s', 's'], files = []) => {
  start()
  const a = await (await tab(sessions[0])).start(); await a.type('once', files); server.next = ['refuse']; await a.enter(); await tick()
  const b = await (await tab(sessions[1])).start(); assert.equal(b.box.id, a.box.id)
  return {a, b}
}

for (const [name, order, late, boxes] of [
  ['each reads its own copy, the first sent from the second tab', 'ba', 'ab', ['once', 'once']], ['each reads its own copy, the first sent from the first tab', 'ab', 'ab', ['once', 'once']],
  ['only the one that is second reads its own copy', 'ba', 'a', ['once', 'once']],
  // Told in time, the other box is empty before Enter is pressed there: the words are in the tab that sent them.
  ['all is told in time', 'ba', '', ['', 'once']],
]) test(`Enter in two tabs a moment apart, the first with an unknown outcome, ${name}: it ran once, and the words stand where it was sent`, async () => {
  const t = await shared(), n = server.ran.length
  server.ms = 40
  server.next = ['500', '500']
  for (const x of late) W.lag.add(t[x])
  const first = t[order[0]].enter(); await sleep(4)
  await Promise.all([first, t[order[1]].enter()])
  await sleep(5); W.lag.clear(); W.deliver(t.a); W.deliver(t.b); await tick()
  assert.deepEqual([server.ran.length - n, t.a.box.text, t.b.box.text], [1, ...boxes])
})

test('each outcome of the first try and of the second, told late, with a file and in conversations of their own: never twice, and never in no place', async () => {
  for (const one of ['ok', '500', 'refuse', 'lost']) for (const two of ['ok', '500', 'refuse', 'lost']) for (const file of [0, 1]) for (const own of [0, 1]) {
    const {a, b} = await shared(own ? ['s1', 's2'] : ['s', 's'], file ? [FILE()] : []), n = server.ran.length
    W.lag.add(a).add(b); server.next = [one, two]
    const first = a.enter(); await sleep(3); await Promise.all([first, b.enter()]); await sleep(3)
    W.lag.clear(); W.deliver(a); W.deliver(b); await tick()
    const ran = server.ran.length - n, what = [one, two, file, own].join(' ')
    assert.ok(ran <= 1, `${what}: ran ${ran}`)
    assert.ok(ran === 1 || a.box.text || b.box.text, `${what}: in no place`)
  }
})

test('a first try the server remembers, in a conversation of its own, and no file to tell it by: the second tab says to look first', async () => {
  const {a, b} = await shared(['s1', 's2']), n = server.ran.length
  W.lag.add(a).add(b); server.next = ['lost']
  const first = a.enter(); await sleep(3); await Promise.all([first, b.enter()])
  assert.equal(server.ran.length - n, 1)
  assert.equal(b.box.line, OTHER)
})

for (const free of [50, 300, 1000, 2000]) test(`a draft in two tabs, and room for ${free} characters: sent from the first with an unknown outcome, the second says to look first`, async () => {
  start()
  const a = await (await tab()).start(); await a.type('x'.repeat(2000)); const b = await (await tab()).start()
  room(a, free); server.next = ['500']
  await a.enter(); await tick(); await b.enter(); await tick()
  assert.equal(server.ran.length, 1)
  if (!b.box.text) { assert.equal(a.box.text.length, 2000); assert.match(a.box.line, LOOK); return } // told in time: they stand where they were sent
  assert.equal(b.box.text.length, 2000); assert.match(b.box.line, LOOK)
  await b.enter(); await tick()
  assert.equal(server.ran.length, 2, 'told, its person may send it')
})
test('sent from one tab with an unknown outcome and then changed there: the other tab, not told of the Enter, says to look first', async () => {
  start()
  const a = await (await tab()).start(); await a.type('pay the bill'); const b = await (await tab()).start(); b.onstorage = null
  server.next = ['500']; await a.enter(); await tick(); await a.type('other words'); await b.enter(); await tick()
  assert.equal(server.ran.length, 1); assert.match(b.box.line, LOOK)
})

for (const free of [0, 50, 300]) test(`one tab, a file, and room for ${free} characters: what is said to go once goes once`, async () => {
  start()
  const a = await (await tab()).start(); await a.type('see file', [FILE()]); server.next = ['refuse', 'lost']
  await a.enter(); await tick(); room(a, free)
  await a.enter(); await tick(); assert.match(a.box.line, SAFE)
  await a.enter(); await tick()
  assert.deepEqual([server.ran.length, a.box.text], [1, ''])
})

test('a store whose writes are slow, and a message refused for sure: it goes at the next Enter', async () => {
  start(); slowWrites()
  const a = await (await tab()).start(); await a.type('hello'); server.next = ['refuse']
  await a.enter(); await sleep(700); assert.equal(server.ran.length, 0)
  await a.enter(); await tick()
  assert.deepEqual([server.ran.length, a.box.text], [1, ''])
})
test('the first tab is closed while its message is on its way: its own row in the conversation still clears it from the second', async () => {
  const {a, b} = await shared()
  let go; server.next = [() => new Promise((ok) => { go = ok })]
  void a.enter(); const second = b.enter(); await sleep(20); close(a); go('ok'); await second; await sleep(30)
  assert.match(b.box.line, LOOK)
  assert.equal(b.o.sure(b.o.find(b.box.id).out, [{role: 'user', text: 'once', seq: 5, at: new Date().toISOString()}], 's'), true)
})
for (const [name, off] of [['refuses writes', () => { W.idbMode = (m) => (m === 'readwrite' ? 'fail' : 'ok') }], ['is slow to write', slowWrites]]) {
  test(`the store ${name}, and another tab is open: a message written here just goes, one the other tab may have says to look first, once`, async () => {
    start()
    const b = await (await tab()).start(), a = await (await tab()).start(); off()
    for (const words of ['one', 'two']) { await a.type(words); await a.enter(); await tick(); assert.equal(a.box.text, '', words) }
    assert.equal(server.ran.length, 2)
    await a.type('in both'); const c = await (await tab()).start(); assert.equal(c.box.id, a.box.id)
    await c.enter(); await sleep(700); assert.equal(c.box.line, BLIND)
    await c.enter(); await tick(); assert.deepEqual([server.ran.length, c.box.text], [3, ''])
    void b
  })
}
test('one tab, no answer and again is safe; a day later it is not, also after a reload: its line says that an earlier try had no answer, and the next Enter sends it', async () => {
  for (const reload of [false, true]) {
    start();
    let a = await (await tab()).start(); await a.type('hello'); server.next = ['lost'];
    await a.enter(); await tick(); assert.match(a.box.line, SAFE);
    if (reload) { close(a); a = await (await tab('s', a)).start(); assert.match(a.box.line, SAFE); }
    const now = Date.now;
    try {
      Date.now = () => now() + 23.5 * 3600e3;
      await a.enter(); await tick(); assert.equal(a.box.line, EARLIER); assert.equal(server.ran.length, 1);
      await a.enter(); await tick(); assert.equal(a.box.text, '');
    } finally { Date.now = now; }
  }
});
for (const [lost, hour] of [[2, 25], [2, 20], [1, 25], [1, 20]]) test(`retry window from the first lost answer: ${lost} lost, Enter at hour ${hour}`, async () => {
  reset()
  const a = await tab(), now = Date.now, again = server.again, end = a.end
  try {
    await a.start()
    await a.type('make a booking')
    const id = a.box.id, first = now()
    Date.now = () => first
    a.end = 'lost'
    server.again = true // lose the replay's answer too
    assert.equal(server.asked.length, 0)
    assert.equal(a.box.line, undefined)
    assert.equal(await a.enter(), a.conv.NO_ANSWER_SAFE)
    assert.deepEqual([server.asked.length, server.ran.length], [1, 1])
    if (lost === 2) {
      Date.now = () => first + 12 * 3600e3
      assert.equal(await a.enter(), a.conv.NO_ANSWER_SAFE)
    }
    assert.deepEqual(server.asked.map((p) => p.key), Array(lost).fill(id))
    assert.equal(server.ran.length, 1)
    assert.match(a.box.line, SAFE)
    assert.deepEqual([a.box.id, a.box.text], [id, 'make a booking'])
    a.end = end
    server.again = again
    Date.now = () => first + hour * 3600e3
    if (hour === 25) {
      assert.equal(await a.enter(), EARLIER)
      assert.deepEqual([a.box.line, a.box.id, a.box.text], [EARLIER, id, 'make a booking'])
      assert.equal(server.asked.length, lost)
    } else {
      assert.equal(await a.enter(), null)
      assert.deepEqual([a.box.text, a.box.line], ['', undefined])
      assert.deepEqual(server.asked.map((p) => p.key), Array(lost + 1).fill(id))
    }
    assert.equal(server.ran.length, 1)
  } finally {
    Date.now = now
    server.again = again
    a.end = end
    close(a)
    reset()
  }
})
test('one tab, and a try that stops early: its line says only why, and the next Enter sends it', async () => {
  start();
  const a = await (await tab()).start(); await a.type('hello'); server.next = ['kept'];
  await a.enter(); await tick(); assert.equal(a.box.line, 'The model was not confirmed.');
  await a.enter(); await tick(); assert.deepEqual([a.box.text, server.ran.length], ['', 1]);
});
test('one that may have gone, and a next try that stops early: that it was sent is still noted', async () => {
  start();
  const a = await (await tab()).start(); await a.type('hello'); server.next = ['500', 'kept'];
  const id = a.box.id;
  await a.enter(); await tick(); await a.enter(); await tick();
  assert.match(a.box.line, LOOK);
  assert.equal(a.notes.noted(id), true);
});
for (const [what, before] of [
  ['the page opens', () => {}],
  ['the page opens as old notes are cleared', (b) => void b.prune()],
  ['a message has just gone from another tab', async (b, a) => { await a.type('a message'); void a.enter(); await sleep(400); }],
]) test(`a store that is slow to write: ${what}, words are typed at once, and it is closed: they are there the next time`, async () => {
  start();
  const a = await (await tab()).start(); await a.type('kept'); await a.enter(); await tick();
  slowWrites();
  const b = await tab('s', a);
  await before(b, a);
  void b.start(); await sleep(5); await b.type('typed at once'); await sleep(300); close(b);
  W.idbMode = () => 'ok'; await sleep(2600);
  assert.equal((await (await tab('s', b)).start()).box.text, 'typed at once');
});
test('a bot opens with a message that came back, and its note is never read: its box is soon filled, and words typed then are kept when it is closed', async () => {
  start();
  const a = await (await tab()).start(); await a.type('came back'); server.next = ['500']; await a.enter(); await tick(); close(a);
  W.idbMode = (_mode, _tab, name) => (name === 'barkbot-tries' ? 'stuck' : 'ok');
  const b = await tab('s', a); void b.start();
  await sleep(400); assert.equal(b.box.text, 'came back');
  await b.type('came back, and more'); await sleep(300); close(b);
  W.dbs = {}; W.idbMode = () => 'ok';
  assert.equal((await (await tab('s', b)).start()).box.text, 'came back, and more');
});
test('the notes have a store of their own, and that one is refused: a message goes, and one another tab may have says to look first, once', async () => {
  start(); W.idbMode = (_mode, _tab, name) => (name === 'barkbot-tries' ? 'fail' : 'ok');
  const a = await (await tab()).start(); await a.type('one'); await a.enter(); await tick();
  assert.deepEqual([a.box.text, server.ran.length], ['', 1]);
  await a.type('in both', [FILE()]); const c = await (await tab()).start();
  await c.enter(); await tick(); assert.equal(c.box.line, BLIND);
  assert.equal(c.box.files.length, 1, 'its files are kept as ever');
  await c.enter(); await tick(); assert.deepEqual([server.ran.length, c.box.text], [2, '']);
});
test('the notes of tries are gone two days later, when a page is opened', async () => {
  start()
  const a = await (await tab()).start(); await a.type('bye'); await a.enter(); await tick(); close(a)
  const notes = () => W.dbs['barkbot-tries'].all.size, now = Date.now
  assert.equal(notes(), 1)
  try { Date.now = () => now() + 48 * 3600e3; const b = await (await tab('s', a)).start(); await b.prune(); await tick() } finally { Date.now = now }
  assert.equal(notes(), 0)
})
