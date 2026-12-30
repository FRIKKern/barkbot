// A message whose fate is not known keeps its Idempotency-Key until it is answered for sure (useConversation.ts send).
// The page gives the message with each try (chat/outbox.ts keeps it), so what is one message is never guessed from its words.
// A try that stops before the message goes says nothing of the earlier one, so the key stays, and the words go once.
// Node only: the real hook runs with stand-in React.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks, stripTypeScriptTypes} from 'node:module';
import {test} from 'node:test';

const REACT = `
  export const useState = (v) => [v, () => {}], useRef = (v) => ({current: v}), useCallback = (f) => f, useSyncExternalStore = () => null, useEffect = (f) => void globalThis.__effects?.push(f)
`;
const API = 'export const answerApproval = () => { throw Error("unexpected API call") }; export const answerQuestion = answerApproval, sendMessage = answerApproval, uploadAttachment = answerApproval';
const stubs = {react: REACT, './api': API};
registerHooks({
  resolve(name, context, next) {
    if (Object.hasOwn(stubs, name)) return next('data:text/javascript,' + encodeURIComponent(stubs[name]), context);
    if (context.parentURL?.includes('/app/src/') && name.startsWith('./') && !name.endsWith('.ts')) return next(name + '.ts', context);
    return next(name, context);
  },
  load(url, context, next) {
    if (!url.endsWith('/chat/useConversation.ts')) return next(url, context);
    return {format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(new URL(url), 'utf8').replaceAll('import.meta.env.DEV', 'false'))};
  },
});
const {useConversation, NO_ANSWER, NO_ANSWER_SAFE, ANSWER_MS = 80_000, uploadMs = () => 208_000} = await import('../app/src/chat/useConversation.ts');
const WHY = 'This message was not sent: Barkpark did not confirm that Claude Opus answers here (Bad Gateway). Send it again.';

/** A conversation whose answers the test gives, and the requests it saw. */
function setup() {
  const seen = [];
  const s = {seen, uploads: 0, answer: null};
  s.send = useConversation('session', {
    events: () => '/events',
    upload: async () => ({id: `file-${++s.uploads}`, media_type: 'text/plain', byte_size: 3}),
    send: async (_id, words, refs, key) => { seen.push({key, body: JSON.stringify([words, refs])}); return s.answer(key); },
  }, null).send;
  return s;
}
const lost = (key) => ({unsure: 'no answer', again: 'safe', key}), yes = (key) => ({accepted: true, key});
const message = () => { const id = crypto.randomUUID(); return {id, key: id}; };
const NOTE = [{data: 'bm90ZQ==', name: 'note.txt', file: true}];

test('a try stopped before the message went keeps the key of an earlier, unsure one, and still says it may have gone', async () => {
  const s = setup(), m = message(), told = [];
  s.answer = lost;
  assert.equal(await s.send('keep these words', [], undefined, m), NO_ANSWER_SAFE);
  s.answer = () => ({failed: WHY, kept: true});
  assert.equal(await s.send('keep these words', [], (w) => void told.push(w), m), NO_ANSWER_SAFE);
  assert.deepEqual(told, [WHY], 'and the person is told why');
  s.answer = (key) => ({...yes(key), replay: true});
  assert.equal(await s.send('keep these words', [], undefined, m), null);
  assert.equal(new Set(s.seen.map((x) => x.key)).size, 1, 'one message, one key');
});

test('the same message with a file goes again as it went: the same key and the same stored file, also from what a page kept of it', async () => {
  const s = setup(), m = message();
  let kept;
  s.answer = lost;
  await s.send('did this go', NOTE, undefined, m, () => (kept = JSON.stringify(m)));
  s.answer = yes;
  await s.send('did this go', NOTE, undefined, JSON.parse(kept));
  assert.deepEqual(s.seen[0], s.seen[1]);
  assert.equal(s.uploads, 1);
});

test('two messages with the same words and files have a key each, whatever became of the first', async () => {
  const s = setup();
  s.answer = lost;
  await s.send('ok', NOTE, undefined, message());
  await s.send('ok', NOTE, undefined, message());
  await s.send('ok', NOTE);
  assert.equal(new Set(s.seen.map((x) => x.key)).size, 3);
});

test('refused for sure, the next try has the next key, the same in every tab; what it knew of its try is gone', async () => {
  const s = setup(), m = message(), other = {...m};
  s.answer = () => ({failed: 'rejected'});
  await s.send('again', [], () => {}, m);
  await s.send('again', [], () => {}, other);
  assert.notEqual(m.key, m.id);
  assert.match(m.key, /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
  assert.equal(m.key, other.key);
  assert.equal(m.went, undefined);
});

test('refused under a new key, as its own was used before: the next try goes under the new one, or the one after it, never the old; its line says to look first', async () => {
  for (const kept of [true, undefined]) {
    const s = setup(), m = message(), old = m.key, fresh = crypto.randomUUID();
    s.answer = () => ({failed: 'too many requests', kept, key: fresh});
    assert.equal(await s.send('again', [], () => {}, m), NO_ANSWER);
    s.answer = yes;
    await s.send('again', [], undefined, m);
    assert.equal(s.seen[0].key, old);
    assert.equal(s.seen[1].key === fresh, !!kept);
    assert.equal(s.seen[1].key.slice(0, -12), fresh.slice(0, -12));
  }
});

test('an earlier try had no answer, and this one goes on under a new key: that key does not find the earlier one out, so no line says safe', async () => {
  for (const answer of [{failed: 'too many requests', kept: true}, {failed: 'rejected'}, {unsure: 'no answer', again: 'safe'}]) {
    const s = setup(), m = message();
    s.answer = lost;
    await s.send('again', [], undefined, m);
    s.answer = () => ({...answer, key: crypto.randomUUID()});
    assert.equal(await s.send('again', [], () => {}, m), NO_ANSWER);
  }
});

test('it is kept as one that may have gone before it goes', async () => {
  const s = setup(), m = message(), order = [];
  s.answer = (key) => (order.push('goes'), yes(key));
  await s.send('hello', [], undefined, m, () => order.push(m.went ? 'kept' : 'kept without'));
  assert.deepEqual(order, ['kept', 'goes']);
});

const soon = () => new Promise((r) => setImmediate(r));
const waits = (p) => Promise.race([p, soon().then(soon).then(() => 'waits')]);

test('an answer that never comes: after a bounded time the words are back and the line says to look first; the call is let go, and a late yes changes nothing', async (t) => {
  t.mock.timers.enable({apis: ['setTimeout']});
  const {taken} = await import('../app/src/chat/sent-notes.ts');
  const m = message(), calls = [];
  const {send} = useConversation('session', {events: () => '/events', send: (_id, _words, _refs, key, signal) => new Promise((ok) => calls.push({key, signal, ok}))}, null);
  const first = send('are you there', [], undefined, m);
  await soon();
  t.mock.timers.tick(ANSWER_MS - 1);
  assert.equal(await waits(first), 'waits');
  t.mock.timers.tick(1);
  assert.equal(await waits(first), NO_ANSWER, 'never "safe": Barkpark may have failed after taking it');
  assert.equal(calls[0].signal.aborted, true);
  calls[0].ok(yes(calls[0].key));
  await soon();
  assert.equal(taken(m.id), false);
  const second = send('are you there', [], undefined, m);
  await soon();
  assert.equal(calls[1].key, calls[0].key, 'one message, one key');
  calls[1].ok(yes(calls[1].key));
  assert.equal(await second, null);
});

test('while a call is dead the next Enter on the message waits its turn, and has it when the time is up; the page stops asking about unsent work', async (t) => {
  t.mock.timers.enable({apis: ['setTimeout']});
  const queue = new Map(), asks = [];
  const was = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {configurable: true, value: {locks: {request: (name, f) => { const run = (queue.get(name) ?? Promise.resolve()).then(f); queue.set(name, run.catch(() => {})); return run; }}}});
  globalThis.window = {addEventListener: (type, f) => type === 'beforeunload' && asks.push(f), removeEventListener() {}};
  globalThis.__effects = [];
  try {
    const {alone} = await import('../app/src/chat/outbox.ts');
    const m = message(), calls = [];
    const {send} = useConversation('session', {events: () => '/events', send: (_id, _words, _refs, key) => new Promise((ok) => calls.push(() => ok(yes(key))))}, null);
    for (const f of globalThis.__effects) try { f(); } catch { /* the others need a whole page */ }
    assert.equal(asks.length, 1);
    const asked = () => { let on = false; asks[0]({preventDefault: () => (on = true)}); return on; };
    const turn = () => alone(`message.${m.id}`, () => send('hello', [], undefined, m));
    const first = turn(), second = turn();
    await soon(); await soon();
    assert.deepEqual([calls.length, asked()], [1, true]);
    t.mock.timers.tick(ANSWER_MS);
    assert.equal(await waits(first), NO_ANSWER);
    await soon();
    assert.equal(calls.length, 2, 'the second try has its turn');
    calls[1]();
    assert.equal(await second, null);
    assert.equal(asked(), false);
  } finally {
    if (was) Object.defineProperty(globalThis, 'navigator', was);
    globalThis.window = undefined; globalThis.__effects = undefined;
  }
});

test('after Barkpark\'s own 5xx no later try says "safe": not one that stops early, not one whose answer is lost, not one refused for sure', async () => {
  const s = setup(), m = message(), told = [];
  const why = (w) => void told.push(w);
  s.answer = (key) => ({unsure: 'internal error', again: 'look', key});
  assert.equal(await s.send('did it run', [], why, m), NO_ANSWER);
  s.answer = () => ({failed: WHY, kept: true});
  assert.equal(await s.send('did it run', [], why, m), NO_ANSWER);
  s.answer = lost;
  assert.equal(await s.send('did it run', [], why, m), NO_ANSWER);
  s.answer = () => ({failed: 'rejected'});
  assert.equal(await s.send('did it run', [], why, m), NO_ANSWER);
  assert.deepEqual(told, [WHY, 'rejected'], 'and the reason is told each time');
  assert.notEqual(m.went, undefined, 'it still may have gone');
});

// The name belongs to the message. Exercise both a fresh upload and an existing picture, beside a file.
for (const [kind, names, named] of [
  ['valid picture names survive the send and a retry', ['Bergen.png', 'Bergen marked.png', 'image', '📷'.repeat(63) + 'abc'], true],
  ['an absent or refused picture name leaves the id and the rest of the message intact', [
    '', '.', '..', 'a/b', 'a\\b', 'a\nb', 'a\u007fb', 'a\u200db', 'a\u2028b', 'a\u2029b', 'a\ud800b', '📷'.repeat(64),
  ], false],
]) test(kind, async () => {
  const seen = [], uploads = [];
  const transport = {
    events: () => '/events',
    upload: async (_session, data) => (uploads.push(data), {id: 'new', media_type: 'image/png', byte_size: 3}),
    send: async (_session, words, refs, key) => (seen.push({words, refs: structuredClone(refs), key}), seen.length % 2 ? lost(key) : yes(key)),
  };
  const file = {id: 'note', name: 'note.txt'};
  for (const [i, name] of names.entries()) {
    // No turn events here. An accepted pair would hold the next name behind its unanswered turn.
    const {send} = useConversation('session', transport, null);
    assert.deepEqual([seen.length, uploads.length], [2 * i, i]);
    const m = message(), words = 'look', parts = [{data: 'cGlj', name}, {data: '', id: 'held', name}, {data: '', file: true, ...file}];
    const refs = named ? [{id: 'new', name}, {id: 'held', name}, file] : ['new', 'held', file];
    const post = {words, refs, key: m.key};
    assert.equal(await send(words, parts, undefined, m), NO_ANSWER_SAFE);
    assert.deepEqual(seen.slice(2 * i), [post], JSON.stringify(name));
    assert.equal(uploads.length, i + 1);
    assert.equal(await send(words, parts, undefined, JSON.parse(JSON.stringify(m))), null);
    assert.deepEqual(seen.slice(2 * i), [post, post]);
  }
  assert.ok(names.length > 0);
  assert.deepEqual(uploads, names.map(() => 'cGlj'));
});

test('the largest file on a slow line has the time it needs, and one that never arrives ends with its name', async (t) => {
  t.mock.timers.enable({apis: ['setTimeout']});
  const data = 'A'.repeat(4_000_000), tick = () => new Promise((r) => setImmediate(r)); // 3 MB, as base64
  const upload = [];
  const sent = [];
  const {send} = useConversation('session', {
    events: () => '/events',
    upload: () => new Promise((ok) => upload.push(() => ok({id: 'big', media_type: 'image/png', byte_size: 3_000_000}))),
    send: async (_id, _words, refs, key) => (sent.push(refs), yes(key)),
  }, null);
  // 32 s to the server at 1 Mbit/s, and the 60 s the server itself waits for Barkpark: the plain limit is too short.
  const slow = 32_000 + 60_000;
  assert.ok(slow > ANSWER_MS);
  const one = send('look', [{data, name: 'big.png'}]);
  await tick();
  t.mock.timers.tick(slow);
  await tick();
  upload[0]();
  assert.equal(await one, null);
  assert.deepEqual(sent, [[{id: 'big', name: 'big.png'}]]);
  const m = message(), two = send('look', [{data, name: 'big.png'}], undefined, m);
  await tick();
  t.mock.timers.tick(uploadMs(data));
  assert.equal(await waits(two), 'big.png could not be stored, so nothing was sent: there was no answer', 'a sure no: it never says it may have gone');
  assert.equal(m.went, undefined);
  assert.equal(sent.length, 1);
});

test('the page\'s own call is lost on its way back: nobody heard what became of the message, so the line says to look first, under the same key', async () => {
  const s = setup(), m = message();
  s.answer = () => { throw new TypeError('Failed to fetch'); };
  assert.equal(await s.send('lost on the way', [], undefined, m), NO_ANSWER);
  s.answer = lost;
  assert.equal(await s.send('lost on the way', [], undefined, m), NO_ANSWER);
  assert.equal(new Set(s.seen.map((x) => x.key)).size, 1);
});

test('leaving asks first while a message is on its way, also from another bot\'s page', async () => {
  const asks = [];
  globalThis.window = {addEventListener: (type, f) => type === 'beforeunload' && asks.push(f), removeEventListener() {}};
  globalThis.__effects = [];
  try {
    let answer;
    const page = (id) => useConversation(id, {events: () => '/events', send: (_id, _words, _refs, key) => new Promise((ok) => (answer = () => ok(yes(key))))}, null);
    const ada = page('ada');
    const sent = ada.send('on its way', [], undefined, message());
    await soon();
    globalThis.__effects.length = 0;
    page('bea'); // Ada's page is gone, Bea's is open
    for (const f of globalThis.__effects) try { f(); } catch { /* the others need a whole page */ }
    const asked = () => { let on = false; asks.at(-1)({preventDefault: () => (on = true)}); return on; };
    assert.equal(asked(), true);
    answer(); await sent;
    assert.equal(asked(), false);
  } finally {
    globalThis.window = undefined; globalThis.__effects = undefined;
  }
});
