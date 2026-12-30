// Your own message from Enter on, with the page (routes/index.tsx) and its conversation (chat/useConversation.ts) as they are
// together: it stands in the conversation or in the box, always in one of the two and once, through files being stored, the
// seconds the bot has to finish, a turn begun elsewhere, a drop, its stored row, and any answer. The box, Barkpark and the bot are
// the test's. Node only: no browser. (That it is so on every drawn frame: scripts/lib/shown-at-once.mjs.)
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {named} from './lib/app-lines.mjs';
import {clock, pages} from './lib/home-page.mjs';
import {saveName} from '../app/src/components/savePicture.ts';

const PICTURE = {id: 'p', name: 'image.png', data: 'x', src: 'data:,mine'};
const none = () => {}, nothing = async () => null, settled = () => ({mount: none, again: none, pick: none, rename: none});

async function open(t, {session = 's-1'} = {}) {
  const tick = clock(t, Date.parse('2026-12-21T10:00:00Z'));
  const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {configurable: true, value: {}}); // no lock that outlives the test
  const frames = new Map(), streams = [], posts = [], stores = [], had = new Set();
  let frame = 0, ids = 0, seq = 10;
  Object.assign(globalThis, {
    requestAnimationFrame: (f) => (frames.set(++frame, f), frame), cancelAnimationFrame: (id) => frames.delete(id),
    EventSource: class extends EventTarget { static CLOSED = 2; readyState = 0; constructor(url) { super(); this.url = url; streams.push(this); } close() { this.readyState = 2; } },
  });
  t.after(() => {
    for (const k of ['requestAnimationFrame', 'cancelAnimationFrame', 'EventSource']) delete globalThis[k];
    if (nav) Object.defineProperty(globalThis, 'navigator', nav); else delete globalThis.navigator;
  });
  const p = await pages(t, {
    live: true, startChat: async () => ({sessionId: 's-1', startedAt: null, kept: true}), plainLine: (x) => x, renamer: settled, voiceSaver: settled, computerOnline: () => new Promise(none), took: none,
    createFileRoute: () => () => ({}), useRouter: () => ({}), useNavigate: () => none, placeholderFor: () => '', refusalReason: (e) => e.message,
    draftKept: {letGo: none, wentWith: none, wentAway: () => [], load: nothing, placed: none, hold: nothing, moving: none, again: none, returned: none},
    // As Barkpark: a message it has, sent again under its key, is answered as the first time (`replay`). `lost`: it has it, and nobody hears so.
    sendMessage: ({data, signal}) => new Promise((ok, no) => {
      const {key} = data, again = () => (had.has(key) ? {replay: true} : (had.add(key), {}));
      posts.push({key, to: data.id, signal, known: () => had.has(key), words: data.content, attachments: data.attachments, no, ok: (answer) => ok(answer.accepted ? {...answer, ...again()} : answer), lost: () => { again(); no(new Error('gone')); }});
    }),
    uploadAttachment: () => new Promise((ok, no) => stores.push({ok: (type = 'image/png') => ok({id: `stored-${++ids}`, media_type: type, byte_size: 3}), no})),
  });
  let page = await p.mount('routes/index.tsx');
  let box = null, v;
  const props = {
    newer: null,
    chat: {host: {id: 'h', online: true}, botId: 'ada', sessionId: session, startedAt: null, bots: [{id: 'ada', name: 'Ada'}], bot: 'Ada', sessions: {}},
    openBox: {current: {botId: 'ada', box: {say: none, take: (id) => { if (box?.id !== id) return false; box = null; return true; }}}}, onReturn: none, described: {notes: {}}, previews: {}, previewTimes: {}, state: 'idle', working: [], waitingBots: [], unread: [],
    onOpened: none, onRenamed: none, onVoice: none, onPref: none, onPick: none, onKeep: none, onDraft: none, prefs: {}, voice: {},
  };
  const see = async (more = {}) => {
    Object.assign(props, more);
    for (let i = 0; i < 3; i++) { await p.soon(); const due = [...frames.values()]; frames.clear(); due.forEach((f) => f(0)); v = page.draw(props); }
    return v;
  };
  v = page.draw(props);
  const main = () => streams.findLast((s) => s.onopen);
  const freshStream = (before, sessionId) => {
    assert.notEqual(main(), before);
    assert.deepEqual([before.readyState, main().readyState, main().url], [2, 0, `/api/chat/${sessionId}/events`]);
  };
  const h = {
    posts, stores, see, transcript: () => v.part('Transcript'), box: () => box?.text ?? '', line: () => box?.line, stays: () => v.part('Composer').stays(),
    clear: () => { box = null; },
    /** Another bot, and back: the page of this one is made anew. */
    anew: async (botId = 'ada', sessionId = session) => {
      const before = main();
      (await import('react')).reset();
      page = await p.mount('routes/index.tsx');
      await see({chat: {...props.chat, botId, sessionId, bot: botId === 'ada' ? 'Ada' : botId}});
      freshStream(before, sessionId);
      await h.up();
      assert.deepEqual([main().readyState, h.transcript().of.botId, h.transcript().place], [1, botId, sessionId]);
      return v;
    },
    asks: p.asks, streamState: () => main().readyState,
    refresh: async (sessionId) => {
      const before = main();
      await see({chat: {...props.chat, sessionId}});
      freshStream(before, sessionId);
      await h.up();
      assert.deepEqual([main().readyState, h.transcript().of.botId, h.transcript().place], [1, props.chat.botId, sessionId]);
    },
    fill: (text, line) => { box = {id: `id-${++ids}`, text, pictures: [], files: [], line}; },
    up: async () => { main().readyState = 1; main().onopen(); return see(); },
    down: async () => { main().readyState = 0; main().onerror(); return see(); },
    tickWithoutDrawing: tick,
    /** The browser gives this stream up: the page opens another, a few times. */
    shut: async () => { main().readyState = 2; main().onerror(); return see(); },
    pass: async (ms) => { for (let k = 0; k < ms; k += 250) { tick(250); await see(); } },
    /** The person's messages in the conversation: those on their way with an ellipsis, those in a row with their number. */
    mine: () => v.part('Transcript').bubbles.filter((b) => b.role === 'user').map((b) => b.text + (b.sending ? '…' : '')),
    bubble: (text) => v.part('Transcript').bubbles.find((b) => b.text === text),
    say: (kind, more = {}) => main().dispatchEvent(new MessageEvent('runtime', {data: JSON.stringify({kind, ...more})})),
    row: async (...x) => { h.rowNow(...x); return see(); },
    rowNow: (role, words, attachments) => { main().dispatchEvent(new MessageEvent('message', {data: JSON.stringify({seq: ++seq, role, source_markdown: words, inserted_at: new Date().toISOString(), metadata: {}, attachments})})); },
    turn: async (state) => { if (state === 'working') h.say('turn_started'); else h.say('turn_completed'); return see({state}); },
    /** Enter, as the box does it (Composer.tsx submit): what holds it leaves it there; else the box is empty, and has it again if it did not go. */
    enter: async (text, pictures = [], files = []) => {
      const same = box?.text === text && box, id = same ? same.id : `id-${++ids}`; // what came back is the same message, with what it had
      if (same) ({pictures, files} = same);
      box = {id, text, pictures, files};
      if (h.stays()) return false;
      box = null;
      const at = {id, here: () => true, line: same?.line || undefined};
      void v.part('Composer').onSend(text, pictures, files, at).then((why) => { if (why === null) return; box = {id: at.id, text, pictures, files, line: why}; v.part('Composer').onHolds({id: at.id, text, pictures, files}); });
      await see();
      return true;
    },
  };
  await see();
  if (session) await h.up();
  return h;
}
const failed = {failed: 'The computer is not there.'}, unsure = {unsure: 'no answer', again: 'safe'};

test('Enter: the bubble is there in the next drawing, marked, and is the same one when Barkpark has it', async (t) => {
  const h = await open(t);
  await h.enter('one');
  assert.deepEqual([h.mine(), h.box()], [['one…'], '']);
  const {key, at} = h.bubble('one');
  await h.pass(3000);
  assert.deepEqual(h.mine(), ['one…'], 'however slow');
  h.posts[0].ok({accepted: true}); await h.see();
  assert.deepEqual([h.mine(), h.bubble('one').key, h.bubble('one').at], [['one'], key, at]);
});

test('a picture: there from Enter with the box\'s own copy, through its upload and after, one bubble; what it opens by is Barkpark\'s id once that is known', async (t) => {
  const h = await open(t);
  assert.deepEqual([h.mine(), h.box(), h.stays(), h.stores.length, h.posts.length], [[], '', null, 0, 0]);
  assert.equal(await h.enter('look', [PICTURE]), true);
  const look = () => ((b) => [h.mine(), b.key, b.srcs, b.images])(h.bubble('look')), {key} = h.bubble('look');
  assert.ok(key);
  assert.equal(h.stores.length, 1);
  assert.deepEqual(look(), [['look…'], key, ['data:,mine'], ['unsent-0']]);
  assert.equal(h.posts.length, 0, 'control: it is not stored yet');
  h.stores[0].ok(); await h.see();
  assert.equal(h.posts.length, 1);
  const [{id, name}] = h.posts[0].attachments;
  assert.match(id, /^stored-\d+$/);
  assert.deepEqual(h.posts[0].attachments, [{id, name: PICTURE.name}]);
  assert.deepEqual(look(), [['look…'], key, ['data:,mine'], [id]]);
  h.posts[0].ok({accepted: true}); await h.see();
  assert.deepEqual(look(), [['look'], key, ['data:,mine'], [id]]);
  assert.deepEqual([h.bubble('look').seq, h.bubble('look').imageNames], [undefined, [PICTURE.name]]);
  const row = [{id, name, media_type: 'image/png'}];
  await h.row('user', 'look', row);
  assert.deepEqual([h.mine(), h.bubble('look').key, h.bubble('look').seq, h.bubble('look').images], [['look'], key, 11, [id]]);
  await h.anew();
  assert.deepEqual(h.mine(), []);
  await h.row('user', 'look', row);
  assert.deepEqual([h.mine(), h.bubble('look').images, h.bubble('look').imageNames], [['look'], [id], [PICTURE.name]]);
  assert.deepEqual([h.bubble('look').seq, h.stores.length, h.posts.length], [12, 1, 1]);
});
test('map.webp uploaded as PNG saves as map.webp.png before its row, when claimed and on a fresh page', async (t) => {
  const h = await open(t), name = 'map.webp';
  try {
    assert.deepEqual([h.mine(), h.stores.length, h.posts.length], [[], 0, 0]);
    assert.equal(await h.enter('map', [{...PICTURE, name}]), true);
    assert.deepEqual([h.stores.length, h.posts.length], [1, 0]);
    h.stores[0].ok('image/png'); await h.see();
    assert.equal(h.posts.length, 1);
    const [{id}] = h.posts[0].attachments;
    assert.match(id, /^stored-\d+$/);
    assert.deepEqual(h.posts[0].attachments, [{id, name}]);
    h.posts[0].ok({accepted: true}); await h.see();
    const saved = (seq) => {
      const b = h.bubble('map');
      assert.deepEqual([h.mine(), b.seq, b.images, b.imageNames], [['map'], seq, [id], [name]]);
      assert.equal(saveName(b.imageNames[0], b.imageKinds?.[0]), 'map.webp.png');
      assert.deepEqual(b.imageKinds, ['image/png']);
    };
    saved(undefined);
    const row = [{id, name, media_type: 'image/png'}];
    await h.row('user', 'map', row);
    saved(11);
    await h.anew();
    assert.deepEqual(h.mine(), []);
    await h.row('user', 'map', row);
    saved(12);
    assert.deepEqual([h.stores.length, h.posts.length], [1, 1]);
  } finally {
    h.stores[0]?.no(new Error('test over'));
    h.posts[0]?.ok(failed);
    await h.see();
  }
});

test('a queued send retried with the same ids keeps the PNG type on the upload after a picture sent by id', async (t) => {
  const h = await open(t);
  const first = {id: 'q', name: 'first.webp', data: '', ref: 'earlier', of: 's-1'};
  try {
    await h.down();
    assert.deepEqual([h.mine(), h.stores.length, h.posts.length], [[], 0, 0]);
    assert.equal(await h.enter('pair', [first, {...PICTURE, name: 'map.webp'}]), true);
    assert.deepEqual([h.mine(), h.stores.length, h.posts.length], [['pair…'], 0, 0]);
    await h.up();
    assert.deepEqual([h.stores.length, h.posts.length], [1, 0]);
    h.stores[0].ok('image/png'); await h.see();
    assert.equal(h.posts.length, 1);
    const {key, attachments} = h.posts[0];
    assert.match(attachments[1].id, /^stored-\d+$/);
    assert.deepEqual(attachments, [{id: first.ref, name: first.name}, {id: attachments[1].id, name: 'map.webp'}]);
    h.posts[0].ok(unsure); await h.see();
    assert.deepEqual([h.mine(), h.box(), h.posts.length], [[], 'pair', 1]);
    assert.equal(await h.enter('pair'), true);
    assert.deepEqual([h.stores.length, h.posts.length], [1, 2]);
    assert.deepEqual([h.posts[1].key, h.posts[1].attachments], [key, attachments]);
    h.posts[1].ok({accepted: true}); await h.see();
    const b = h.bubble('pair');
    assert.deepEqual([h.mine(), b.seq, b.images], [['pair'], undefined, attachments.map((a) => a.id)]);
    assert.deepEqual(b.imageNames.map((name, i) => saveName(name, b.imageKinds?.[i])), ['first.webp', 'map.webp.png']);
    assert.deepEqual(b.imageKinds, ['', 'image/png']);
  } finally {
    for (const store of h.stores) store.no(new Error('test over'));
    for (const post of h.posts) post.ok(failed);
    await h.see();
  }
});

test('a picture that cannot be stored: out of the conversation, and in the box', async (t) => {
  const h = await open(t);
  await h.enter('look', [PICTURE]);
  h.stores[0].no(new Error('502')); await h.see();
  assert.deepEqual([h.mine(), h.box(), h.posts.length], [[], 'look', 0]);
});

/** One turn, begun and over: the next message rests for three seconds. */
const justOver = async (h) => { await h.turn('working'); await h.turn('idle'); };
test('Enter as the answer ends: it rests, and then goes: one bubble, the same one, all the way', async (t) => {
  const h = await open(t);
  await justOver(h);
  await h.enter('two');
  const {key} = h.bubble('two');
  for (let ms = 0; ms < 2750; ms += 250) { await h.pass(250); assert.deepEqual([h.mine(), h.posts.length], [['two…'], 0], `${ms}`); }
  await h.pass(500);
  assert.deepEqual([h.mine(), h.posts.length, h.bubble('two').key], [['two…'], 1, key]);
  h.posts[0].ok({accepted: true}); await h.see();
  assert.deepEqual([h.mine(), h.bubble('two').key], [['two'], key]);
});
test('it rests with a picture: still drawn from the box\'s own copy', async (t) => {
  const h = await open(t);
  await justOver(h);
  await h.enter('two', [PICTURE]); h.stores[0].ok(); await h.see();
  assert.deepEqual([h.mine(), h.posts.length, h.bubble('two').srcs], [['two…'], 0, ['data:,mine']]);
});
test('what the bot says while a message rests or is stored stands above it', async (t) => {
  const h = await open(t);
  await justOver(h);
  await h.enter('two', [PICTURE]);
  const order = () => h.transcript().bubbles.map((b) => b.text);
  await h.row('assistant', 'the answer before');
  assert.deepEqual(order(), ['the answer before', 'two']);
  h.stores[0].ok(); await h.see(); await h.row('assistant', 'and its end');
  assert.deepEqual([order(), h.posts.length], [['the answer before', 'and its end', 'two'], 0]);
});

test('Enter while the bot works: it stays in the box and no bubble shows, not for one drawing', async (t) => {
  const h = await open(t);
  await h.turn('working');
  assert.equal(await h.enter('two'), false);
  assert.deepEqual([h.mine(), h.box()], [[], 'two']);
  await h.pass(5000);
  assert.deepEqual([h.mine(), h.box(), h.posts.length], [[], 'two', 0]);
});
for (const [name, first, pictures] of [['rests', justOver, []], ['has a picture being stored', async () => {}, [PICTURE]], ['waits for its stream', (h) => h.down(), []]]) test(`a turn begins elsewhere while a message ${name}: the bubble goes as the words are back in the box, and Enter after it sends it, once`, async (t) => {
  const h = await open(t);
  await first(h);
  await h.enter('two', pictures);
  assert.deepEqual([h.mine(), h.box()], [['two…'], '']);
  await h.see({state: 'working'});
  if (name.startsWith('waits')) await h.up(); else h.say('turn_started');
  h.stores[0]?.ok(); await h.pass(3250);
  assert.deepEqual([h.mine(), h.box(), h.posts.length], [[], 'two', 0]);
  h.say('turn_started'); await h.turn('idle'); await h.pass(3000);
  assert.equal(await h.enter('two', pictures), true);
  h.stores[1]?.ok(); await h.see();
  assert.deepEqual([h.mine(), h.box(), h.posts.length], [['two…'], '', 1]);
});

test('its own stored row comes before the send is answered: Barkpark has it, so it is marked no more, and it is one bubble', async (t) => {
  const h = await open(t);
  await h.enter('one'); await h.row('user', 'one');
  assert.deepEqual(h.mine(), ['one']);
  h.posts[0].ok({accepted: true}); await h.see();
  assert.deepEqual(h.mine(), ['one']);
});
test('its row comes, and then the send has no sure answer: Barkpark has it, so it stays in the conversation, and the box lets go of it', async (t) => {
  const h = await open(t);
  await h.enter('one'); await h.row('user', 'one');
  h.posts[0].ok(unsure); await h.see(); await h.pass(250);
  assert.deepEqual([h.mine(), h.box()], [['one'], '']);
});
test('the bot\'s words under it do not say that it was taken: they can be to the message before', async (t) => {
  const h = await open(t);
  await h.enter('one'); await h.row('assistant', 'to the one before');
  assert.equal(h.bubble('one').sending, true);
});

// The first try went, and its answer was lost: the words are back, and are sent again while the page reconnects.
for (const [name, before] of [['waits for its stream', (h) => h.down()], ['is at Barkpark', nothing], ['rests', (h) => justOver(h)]]) test(`a message sent again ${name} when the row of its first try comes: one bubble, to the end`, async (t) => {
  const h = await open(t);
  await h.enter('one'); h.posts[0].lost(); await h.see();
  assert.deepEqual([h.mine(), h.box()], [[], 'one']);
  await before(h);
  await h.enter('one');
  assert.deepEqual([h.mine(), h.box()], [['one…'], '']);
  if (name.startsWith('waits')) await h.up(); // it goes, and its row comes after it or before: both
  await h.row('user', 'one');
  assert.deepEqual([h.mine(), h.box()], [['one'], '']);
  await h.pass(3250);
  assert.deepEqual([h.mine(), h.posts.length, h.posts[1].key === h.posts[0].key], [['one'], 2, true]);
  h.posts[1].ok({accepted: true}); await h.see();
  assert.deepEqual([h.mine(), h.box()], [['one'], '']);
});
test('sent again, and its row is heard in the moment the stream opens, before it goes: one bubble', async (t) => {
  const h = await open(t);
  await h.enter('one'); h.posts[0].lost(); await h.see(); await h.down(); await h.enter('one');
  h.rowNow('user', 'one'); await h.see();
  assert.deepEqual([h.mine(), h.posts.length], [['one'], 1], 'its stream does not open yet: control');
  await h.up();
  assert.deepEqual([h.mine(), h.posts.length], [['one'], 2]);
  h.posts[1].ok({accepted: true}); await h.see();
  assert.deepEqual(h.mine(), ['one'], 'and nothing is left of the one on its way');
});
test('the same words twice, the second one\'s answer lost: which its row is of nobody can say, so it may be sent again; it had gone, and nothing is left on its way', async (t) => {
  const h = await open(t);
  await h.enter('one'); h.posts[0].ok({accepted: true}); await h.row('user', 'one'); await justOver(h); await h.pass(3250);
  await h.enter('one'); h.posts[1].lost(); await h.see(); await h.row('user', 'one'); await h.pass(250);
  assert.deepEqual([h.mine(), h.box()], [['one', 'one'], 'one']);
  await h.enter('one'); h.posts[2].ok({accepted: true}); await h.see();
  assert.deepEqual([h.mine(), h.box(), h.posts[2].key === h.posts[1].key], [['one', 'one'], '', true]);
});
test('a file: its card is there from Enter, and is Barkpark\'s once it is stored', async (t) => {
  const h = await open(t), files = () => h.bubble('read').files.map((f) => [f.name, f.id]);
  await h.enter('read', [], [{id: 'f', name: 'a.txt', size: '3B', data: 'x'}]);
  assert.deepEqual([h.mine(), files()], [['read…'], [['a.txt', undefined]]]);
  h.stores[0].ok('text/plain'); await h.see();
  assert.deepEqual([h.mine(), files()], [['read…'], [['a.txt', h.posts[0].attachments[0].id]]]);
});

test('a line that an earlier message may not have been got: with a new one on its way under it, it says so, and Send again is not there; the new one gone, the line is too', async (t) => {
  const h = await open(t), NONE = (await import('../app/src/chat/run-failure.ts')).NO_TURN;
  await h.enter('one'); h.posts[0].ok({accepted: true}); await h.see();
  h.say('error', {native: {kind: 'terminal', terminal_state: 'error', error: {message: NONE}}}); await h.see(); await h.pass(31_000);
  const line = () => [h.transcript().error, !!h.transcript().onRetry];
  assert.deepEqual(line(), ['Ada was busy and may not have got this one. Look in the conversation first.', true]);
  await h.enter('two', [PICTURE]);
  assert.deepEqual([h.mine(), ...line()], [['one', 'two…'], 'Ada was busy and may not have got an earlier message. Look in the conversation first.', false]);
  h.stores[0].ok(); await h.see();
  assert.deepEqual([h.mine(), ...line()], [['one', 'two…'], null, false]);
});
test('Send again of that message: one new bubble, not two; it is not there while a message is at Barkpark', async (t) => {
  const h = await open(t), NONE = (await import('../app/src/chat/run-failure.ts')).NO_TURN;
  const none = async () => { h.say('error', {native: {kind: 'terminal', terminal_state: 'error', error: {message: NONE}}}); return h.see(); };
  await h.enter('one'); await none();
  assert.deepEqual([h.mine(), !!h.transcript().onRetry], [['one…'], false], 'told before the send is answered');
  h.posts[0].ok({accepted: true}); await h.see(); await h.pass(31_000);
  h.transcript().onRetry(); await h.see();
  assert.deepEqual([h.mine(), h.posts.length], [['one', 'one…'], 2]);
});

for (const [name, session] of [['a new bot\'s first message', null], ['a message sent while the connection is away', 's-1']]) test(`${name}: there from Enter, and the same bubble once its conversation listens`, async (t) => {
  const h = await open(t, {session});
  if (session) await h.down();
  await h.enter('one');
  assert.deepEqual([h.mine(), h.box(), h.posts.length], [['one…'], '', 0]);
  const {key} = h.bubble('one');
  await h.up();
  assert.deepEqual([h.mine(), h.posts.length, h.bubble('one').key], [['one…'], 1, key]);
  h.posts[0].ok({accepted: true}); await h.see();
  assert.deepEqual(h.mine(), ['one']);
});
for (const [name, answer] of [['is refused', failed], ['has no sure answer', unsure], ['is lost', null]]) test(`a send that ${name}: the words are in the box, and no bubble`, async (t) => {
  const h = await open(t);
  await h.enter('one');
  if (answer) h.posts[0].ok(answer); else h.posts[0].no(new Error('gone'));
  await h.see();
  assert.deepEqual([h.mine(), h.box()], [[], 'one']);
});

// Barkpark refuses it, and it is not known that it looked at the message's key.
const busy = {failed: 'Too many requests.', kept: true};
test('refused before its key was looked at, a first try: the words are in the box, the reason in the conversation, no bubble, and nothing says that it may have gone; the next goes under the same key', async (t) => {
  const h = await open(t);
  await h.enter('one'); h.posts[0].ok(busy); await h.see(); await h.pass(250);
  assert.deepEqual([h.mine(), h.box(), h.line(), h.transcript().error], [[], 'one', '', busy.failed]);
  await h.enter('one'); h.posts[1].ok({accepted: true}); await h.see();
  assert.deepEqual([h.mine(), h.box(), h.posts[1].key === h.posts[0].key], [['one'], '', true]);
});
for (const [name, lose, says] of [['no sure answer', (p) => p.ok(unsure), /may have been sent, but sending it again is safe/], ['its answer lost', (p) => p.lost(), /may have been sent: look in the conversation/]]) for (const row of [true, false]) test(`the same after a try with ${name}: the words are back with both, no bubble; ${row ? 'its row then takes them out of the box' : 'sent again it is under the same key'}`, async (t) => {
  const h = await open(t);
  await h.enter('one'); lose(h.posts[0]); await h.see();
  await h.enter('one');
  assert.deepEqual([h.mine(), h.box()], [['one…'], '']);
  h.posts[1].ok(busy); await h.see(); await h.pass(250);
  assert.deepEqual([h.mine(), h.box(), h.transcript().error], [[], 'one', busy.failed]);
  assert.match(h.line(), says);
  if (row) await h.row('user', 'one'), await h.pass(250);
  else {
    await h.enter('one');
    assert.equal(h.posts[2].key, h.posts[0].key);
    h.posts[2].ok({accepted: true}); await h.see();
  }
  assert.deepEqual([h.mine(), h.box()], [['one'], '']);
});
test('a draft whose line says that its words may have gone, and Barkpark refuses it again and again: the box says so each time', async (t) => {
  for (const answer of [busy, failed]) for (const line of ['It may have been sent: look in the conversation before sending it again.', undefined]) await t.test(`${answer.failed} ${line ? 'in doubt' : 'not in doubt'}`, async (t) => {
    const h = await open(t);
    h.fill('one', line);
    for (const n of [0, 1]) {
      await h.enter('one'); h.posts[n].ok(answer); await h.see(); await h.pass(250);
      assert.deepEqual([h.mine(), h.box(), h.transcript().error, /may have been sent: look/.test(h.line())], [[], 'one', answer.failed, !!line]);
    }
  });
});
test('the row of the first try comes while the second is at Barkpark, which then refuses it so: the row stands, and the box is empty', async (t) => {
  const h = await open(t);
  await h.enter('one'); h.posts[0].lost(); await h.see(); await h.enter('one'); await h.row('user', 'one');
  h.posts[1].ok(busy); await h.see(); await h.pass(250);
  assert.deepEqual([h.mine(), h.box()], [['one'], '']);
});

const RUNS = Number(process.env.RUNS ?? 100), FROM = Number(process.env.FROM ?? 0);
test(`${RUNS} orders of what can come: every message is in the conversation or in the box, one of the two and once, and marked till Barkpark has it`, async (t) => {
  let sent = 0, rested = 0, back = 0, lost = 0, kept = 0, twice = 0;
  for (let run = FROM; run < FROM + RUNS; run++) await t.test(`order ${run}`, async (t) => {
    let x = run * 7919 + 1;
    const roll = (n) => ((x = (x * 48271) % 2147483647), x % n);
    const h = await open(t), all = [], log = [];
    let up = true, bot = 'idle', n = 0, then = [];
    const has = new Set(), rowed = new Set(), waits = () => h.posts.filter((p) => !p.done), stores = () => h.stores.filter((s) => !s.done);
    const toStore = () => h.posts.find((p) => !rowed.has(p.key) && (!p.done || p.has)); // Barkpark has it, or does now
    const look = () => {
      const mine = h.mine();
      for (const w of all) {
        const here = mine.filter((m) => m.replace('…', '') === w);
        assert.equal(here.length + (h.box() === w ? 1 : 0), 1, `${w}: ${JSON.stringify([mine, h.box()])} after ${log.join(', ')}`);
        if (here.length) assert.equal(here[0].endsWith('…'), !has.has(w), `${w} marked? ${JSON.stringify(mine)} after ${log.join(', ')}`);
      }
    };
    for (let step = 0; step < 30; step++) {
      const what = then.shift() ?? [0, 1, 1, 2, 3, 3, 4, 4, 5, 6, 7, 8][roll(12)];
      if (what < 2 && !h.transcript().bubbles.some((b) => b.sending)) {
        const w = h.box() || `m${++n}`;
        const over = bot === 'idle'; log.push(`enter ${w}`);
        if (await h.enter(w, roll(3) ? [] : [PICTURE])) { if (!all.includes(w)) all.push(w); sent++; if (over && up && !waits().length && !stores().length) rested++; }
        else if (!all.includes(w)) h.clear(); // held: its person takes it out, so what comes back has the box alone
      } else if (what === 2 && stores().length) { const s = stores()[0]; s.done = true; log.push('stored'); if (roll(4)) s.ok(); else s.no(new Error('502')), back++; await h.see(); }
      else if (what === 3 && waits().length) {
        // Its own row is there: it was taken, and is not refused.
        const p = waits()[0], how = p.has ? roll(2) : p.known() ? [0, 1, 4][roll(3)] : roll(5); p.done = true; log.push(['taken', 'lost', 'refused', 'taken', 'refused before its key'][how]);
        if (how === 1) back++, lost++, (then = roll(2) ? [1, 4] : []), // sent again, and the row of the first try comes
          p.has = true, p.lost();
        else if (how === 2) back++, p.ok(failed);
        else if (how === 4) back++, kept++, (then = p.known() && roll(2) ? [4] : []), p.ok(busy);
        else has.add(p.words), p.has = true, p.ok({accepted: true});
        await h.see();
      } else if (what === 4 && up && toStore()) {
        const p = toStore(); p.has = true; rowed.add(p.key); has.add(p.words); log.push(`row of ${p.words}`);
        if (p.done && h.mine().includes(`${p.words}…`)) twice++;
        await h.row('user', p.words, p.attachments?.map((ref) => ({...(typeof ref === 'string' ? {id: ref} : ref), media_type: 'image/png'})));
      }
      else if (what === 5) { bot = bot === 'idle' ? 'working' : 'idle'; log.push(bot); if (up) await h.turn(bot); else await h.see({state: bot}); }
      else if (what === 6) { up = !up; log.push(up ? 'up' : 'down'); await (up ? h.up() : h.down()); }
      else if (what === 7 && up) { log.push('words'); await h.row('assistant', `answer ${step}`); }
      else { const ms = [250, 1000, 3250][roll(3)]; log.push(`${ms} ms`); await h.pass(ms); }
      await h.pass(250); // the box lets go of a message whose row has come a moment after it
      look();
    }
  });
  assert.ok(sent > RUNS && rested && back > RUNS / 20 && lost && kept && twice, `control: the orders hold all of it: ${JSON.stringify({sent, rested, back, lost, kept, twice})}`);
});

test('what the page tells its two boxes of words they hold: that they may have gone, only while that is not known, in this conversation, from its own notes of what it sent', async (t) => {
  const h = await open(t);
  const asked = (text) => [h.see().then((v) => v.part('Composer').lost), h.see().then((v) => v.all.find((x) => x.type === 'provider').props.value.lost)].map((f) => f.then((lost) => lost({text, marks: []}, [])?.line ?? null));
  const says = async (text, line, when) => { for (const x of await Promise.all(asked(text))) line ? assert.match(x ?? '', /may have been sent: look in the conversation/, when) : assert.equal(x, null, when); };
  await h.enter('the words'); await says('the words', false, 'on its way');
  h.posts[0].lost(); await h.see(); await says('the words', true, 'no answer');
  h.clear(); await h.pass(250); await says('so, the words', true, 'and others hold it');
  await h.enter('the words'); h.posts[1].ok({accepted: true}); await h.see(); await says('the words', false, 'said again, and taken');
  await justOver(h); await h.pass(3250);
  await h.enter('never took'); h.posts[2].ok(failed); await h.see(); await says('never took', false, 'refused');
});

// ── The conversation's own line, beside the one over the box (outbox.ts ADVICE) ──
const NOT = 'This message was not sent (the computer is offline).', refused = {failed: `${NOT} Send it again when the computer is reachable.`};
/** The same where an earlier try may have gone: only this one was surely not sent, and it says no more than that. */
const thisTime = (line) => line.replace(/^This message was/, 'This time it was'), LEFT = thisTime(NOT);
/** Every reason the conversation says why a message did not go, and what is left of it where the box says to look first. */
const TOLD = [
  [refused.failed, LEFT],
  ...['Barkpark did not open its conversation within 30 s', 'Barkpark did not make its conversation (Bad Gateway)', 'Barkpark did not confirm that Claude Opus answers here (Bad Gateway)'].map((why) => [`This message was not sent: ${why}. Send it again.`, `This time it was not sent: ${why}.`]),
  [named('NOT_OWN'), named('NOT_OWN').replace('Reload to try again.', 'Reload the page.')],
  [named('CANNOT_RUN_HERE'), named('CANNOT_RUN_HERE')],
  [named('CANNOT_TAKE_FILES'), named('CANNOT_TAKE_FILES').replace(', or send the words alone.', '.')],
  ['This message was not sent (Too many requests). Wait a minute, then send it again.', 'This time it was not sent (Too many requests).'],
  ["This message was not sent: the bot's computer cannot run this conversation. Check that its chat host is set up and up to date, then send it again.", "This time it was not sent: the bot's computer cannot run this conversation. Check that its chat host is set up and up to date."],
  ...['Too many requests.', 'rate limit exceeded', 'The computer is not there.'].map((why) => [why, why]),
];
test('each reason the conversation gives, and then the box says to look first: the reason stays, nothing asks to send again, and that does not come back', async (t) => {
  const h = await open(t), look = async (is) => { (await h.see()).part('Composer').onLook(is); await h.see(); };
  for (const [i, [line, left]] of TOLD.entries()) {
    await h.enter(`words ${i}`); h.posts.at(-1).ok({failed: line}); await h.see();
    assert.equal(h.transcript().error, line, 'refused for sure, and nothing else is known: it asks');
    await look(true); assert.equal(h.transcript().error, left);
    await look(false); assert.equal(h.transcript().error, left, 'the box emptied, or written in');
  }
});
for (const [what, answer] of [['refused', refused], ['refused before its key was looked at', {...refused, kept: true}]]) test(`no answer, sent again and ${what}: the box says to look first, and the conversation why, from the first drawing on, and no more`, async (t) => {
  const h = await open(t);
  await h.enter('one'); h.posts[0].no(new Error('the line died')); await h.see();
  assert.equal(h.line(), named('NO_ANSWER')); assert.equal(h.transcript().error, null);
  await h.enter('one'); const seen = new Set(); h.posts[1].ok(answer);
  for (let i = 0; i < 6; i++) seen.add((await h.see()).part('Transcript').error);
  assert.ok(h.line().endsWith('look in the conversation before sending it again.'), h.line());
  assert.deepEqual([...seen].filter(Boolean), [LEFT]);
  h.clear(); await h.see(); assert.equal(h.transcript().error, LEFT, 'the box emptied');
  await h.enter('two'); h.posts[2].ok(refused); await h.see();
  assert.deepEqual([h.line(), h.transcript().error], ['', refused.failed], 'another message, refused for the same reason and never in doubt: it asks');
});
test('no answer, but its key is known: sent again and refused, it did not go, and the conversation asks for it to be sent', async (t) => {
  const h = await open(t);
  await h.enter('one'); h.posts[0].ok(unsure); await h.see(); assert.equal(h.line(), named('NO_ANSWER_SAFE'));
  await h.enter('one'); h.posts[1].ok(refused); await h.see();
  assert.deepEqual([h.line(), h.transcript().error], ['', refused.failed]);
});
test('words that may have gone wait for their conversation to open, and are refused there: the same', async (t) => {
  const h = await open(t, {session: null});
  h.fill('one', named('EARLIER')); await h.enter('one'); await h.up(); h.posts[0].ok(refused); await h.see();
  assert.ok(h.line().endsWith('look in the conversation before sending it again.'), h.line());
  assert.equal(h.transcript().error, LEFT);
});
// What has left its advice out, and another line in its place meanwhile: the order is the box said to look, that line, the box emptied, and it stands again.
const looking = async (h, is) => { (await h.see()).part('Composer').onLook(is); await h.see(); };
const told = (h) => h.transcript().error;
const RECONNECTING = /^Reconnecting to the conversation…/, STOPPED = /^The conversation stopped listening for replies\./, FAILED = 'The run failed on the bot\'s computer';
/** `one` had no answer, was sent again, and is refused: it may have gone. The box has it, and says to look. */
const inDoubt = async (h, words = 'one') => {
  await h.enter(words); h.posts.at(-1).no(new Error('the line died')); await h.see();
  await h.enter(words); h.posts.at(-1).ok(refused); await h.see(); await looking(h, true);
  assert.deepEqual([h.line().endsWith('look in the conversation before sending it again.'), told(h)], [true, LEFT]);
};
/** A message is taken, and its run fails: Send again is there. */
const runFails = async (h, words) => {
  await h.enter(words); h.posts.at(-1).ok({accepted: true}); await h.see(); await h.turn('working');
  h.say('turn_failed', {message: 'it broke'}); await h.see({state: 'idle'}); await h.pass(4000);
  assert.ok(told(h).includes(FAILED) && h.transcript().onRetry, told(h));
};
const pressed = async (h) => { const n = h.posts.length; h.transcript().onRetry(); await h.pass(4000); assert.equal(h.posts.length, n + 1); };
const away = async (h) => { await h.down(); await h.pass(2500); assert.match(told(h), RECONNECTING); };
const stopped = async (h) => { await h.down(); for (let i = 0; i < 6; i++) { await h.shut(); await h.pass(1000 * 2 ** i + 250); } assert.match(told(h), STOPPED); };
const back = async (h) => { await h.up(); await h.pass(500); };
const again = async (h) => { h.transcript().onListen(); await h.see(); assert.match(told(h), /^Listening for replies again/); await back(h); };

async function retryPending(t, visit) {
  const h = await open(t);
  try {
    h.fill('one');
    assert.deepEqual([h.box(), h.mine(), h.posts.length, h.stays(), told(h)], ['one', [], 0, null, null]);
    await runFails(h, 'one');
    await h.row('user', 'one'); // a later phone row must come below the original
    assert.ok(h.bubble('one').seq && h.posts[0].known());
    assert.deepEqual([h.box(), h.mine(), h.posts.length, h.stays(), told(h), typeof h.transcript().onRetry], ['', ['one'], 1, null, FAILED, 'function']);
    await pressed(h);
    assert.deepEqual([h.posts.map((p) => p.words), h.mine(), told(h), h.transcript().onRetry], [['one', 'one'], ['one', 'one…'], null, undefined]);
    const retry = h.posts[1];
    assert.ok(retry.key && retry.key !== h.posts[0].key && !retry.known());
    await visit(h, async () => {
      assert.equal(h.posts.length, 2);
      retry.ok(refused); await h.see();
      assert.equal(retry.known(), false);
    });
    assert.deepEqual([h.box(), h.posts.length, h.stores.length], ['', 2, 0]);
  } finally {
    h.posts.forEach((p) => p.ok({failed: 'test over'}));
    await h.see();
  }
}
const refusedView = (h) => [told(h), h.transcript().onRetry, h.mine()];
const noAction = [refused.failed, undefined, ['one']];
test('failed run, Send again refused offline during a drop: the reason stands once through reconnect, without a button', (t) => retryPending(t, async (h, refuse) => {
  await away(h);
  await refuse();
  assert.deepEqual(refusedView(h), noAction);
  await back(h);
  assert.deepEqual(refusedView(h), noAction);
}));
test('failed run, Send again refused offline in the same drawing as Reconnecting', (t) => retryPending(t, async (h, refuse) => {
  await h.down();
  assert.equal(told(h), null);
  h.tickWithoutDrawing(2000);
  await refuse();
  assert.deepEqual(refusedView(h), noAction);
  await back(h);
  assert.deepEqual(refusedView(h), noAction);
  await away(h); await back(h);
  assert.deepEqual(refusedView(h), noAction);
}));
test('failed run, Send again refused offline after another turn starts', (t) => retryPending(t, async (h, refuse) => {
  await h.turn('working');
  await refuse();
  assert.match(h.stays(), /still answering/);
  assert.deepEqual(refusedView(h), noAction);
  await h.turn('idle');
  assert.deepEqual(refusedView(h), noAction);
}));
test('failed run, Send again refused offline with a new question waiting for its first drawing', (t) => retryPending(t, async (h, refuse) => {
  h.rowNow('user', 'phone');
  await refuse();
  assert.deepEqual(refusedView(h), [refused.failed, undefined, ['one', 'phone']]);
}));
test('failed run, Send again refused offline beside a newer failure: each reason once', (t) => retryPending(t, async (h, refuse) => {
  await h.turn('working');
  h.say('turn_failed', {error: 'The newer turn failed.'});
  await refuse();
  assert.deepEqual(refusedView(h), [refused.failed + ' The newer turn failed.', undefined, ['one']]);
  await h.turn('working');
  assert.deepEqual(refusedView(h), noAction);
}));
test('failed run, Send again refused offline with the original question still last: only it keeps the button', (t) => retryPending(t, async (h, refuse) => {
  await refuse();
  assert.deepEqual([told(h), typeof h.transcript().onRetry, h.mine()], [refused.failed, 'function', ['one']]);
  await away(h); await back(h);
  assert.deepEqual([told(h), typeof h.transcript().onRetry, h.mine()], [refused.failed, 'function', ['one']]);
  await h.turn('working');
  assert.deepEqual(refusedView(h), [null, undefined, ['one']]);
}));

for (const [what, over, heal] of [['is away for a while', away, back], ['stopped, and Listen again', stopped, again]]) {
  for (const when of ['before', 'while', 'after']) test(`refused, and it may have gone; the box is emptied ${when} the connection ${what}: the conversation does not ask for it to be sent then either`, async (t) => {
    const h = await open(t), empty = async () => { h.clear(); await looking(h, false); };
    await inDoubt(h);
    if (when === 'before') await empty();
    await over(h);
    if (when === 'while') await empty();
    await heal(h); assert.equal(told(h), LEFT);
    if (when === 'after') await empty();
    assert.equal(told(h), LEFT);
    await over(h); await heal(h); assert.equal(told(h), LEFT, 'and once more');
  });
  test(`refused for sure, and the connection ${what}: it asks as before`, async (t) => {
    const h = await open(t);
    await inDoubt(h); h.clear(); await looking(h, false);
    await h.enter('two'); h.posts.at(-1).ok(refused); await h.see(); assert.equal(told(h), refused.failed);
    await over(h); await heal(h); assert.equal(told(h), refused.failed);
  });
}
test('one may have gone; two is taken, its run fails, and Send again is refused for sure: the conversation asks, also after a drop; and one again, in doubt: it does not', async (t) => {
  const h = await open(t);
  await inDoubt(h); h.clear(); await looking(h, false);
  await runFails(h, 'two'); await pressed(h); assert.equal(h.posts.at(-1).words, 'two');
  h.posts.at(-1).ok(refused); await h.see(); assert.equal(told(h), refused.failed);
  await away(h); await back(h); assert.equal(told(h), refused.failed);
  await inDoubt(h, 'three'); h.clear(); await looking(h, false); assert.equal(told(h), LEFT);
});
for (const press of [false, true]) test(`a first message that may have gone is refused, and then a run from another device fails; ${press ? 'Send again is pressed on a later local failure' : 'the next turn takes that line away'}: the first one's advice does not come back`, async (t) => {
  const h = await open(t, {session: null});
  h.fill('one', named('EARLIER')); await h.enter('one'); await h.up(); h.posts[0].ok(refused); await h.see(); await looking(h, true); assert.equal(told(h), LEFT);
  await h.row('user', 'theirs'); await h.turn('working');
  h.say('turn_failed', {message: 'it broke'}); await h.see({state: 'idle'}); await h.pass(4000);
  assert.ok(told(h).includes(FAILED), told(h));
  h.clear(); await looking(h, false);
  assert.deepEqual([h.mine(), h.transcript().onRetry, h.posts.length], [['theirs'], undefined, 1]);
  if (!press) { await h.turn('working'); assert.equal(told(h), LEFT); return; }
  // The other Send again still clears the earlier refusal itself. A send
  // from the box would already have cleared it before the press.
  await h.turn('working');
  h.say('error', {native: {kind: 'terminal', terminal_state: 'error', error: {message: (await import('../app/src/chat/run-failure.ts')).NO_TURN}}});
  await h.turn('idle'); await h.pass(4000);
  assert.equal(told(h), NOT_GOT);
  h.transcript().onRetry(); await h.see();
  assert.deepEqual([told(h), h.posts.map((p) => p.words)], [null, ['one', 'theirs']]);
  h.posts[1].ok({accepted: true}); await h.see(); await h.turn('working');
  h.say('turn_failed', {error: 'local failure'}); await h.see({state: 'idle'}); await h.pass(4000);
  assert.equal(told(h), 'local failure');
  h.transcript().onRetry(); await h.see();
  assert.equal(told(h), null, 'on its way: nothing of an earlier one');
  assert.deepEqual(h.posts.map((p) => p.words), ['one', 'theirs', 'theirs']);
  h.posts.at(-1).ok(refused); await h.see(); assert.equal(told(h), refused.failed);
});

test('after a local failure, phone questions with the same words never inherit its button', async (t) => {
  const h = await open(t);
  await runFails(h, 'same');
  const press = h.transcript().onRetry;
  await h.row('user', 'same');
  assert.equal(typeof h.transcript().onRetry, 'function', 'the local bubble kept its button');
  for (const when of ['during', 'after', 'before']) {
    if (when === 'before') await h.row('user', 'same');
    await h.turn('working');
    if (when === 'during') h.rowNow('user', 'same');
    h.say('turn_failed', {error: when}); await h.see({state: 'idle'});
    assert.deepEqual([told(h), h.transcript().onRetry], [when, undefined]);
    if (when === 'after') await h.row('user', 'same');
    assert.deepEqual([told(h), h.transcript().onRetry], [when, undefined]);
  }
  await h.pass(4000);
  assert.equal(h.stays(), null, 'the bot is free when the old button is pressed');
  press(); await h.see();
  assert.deepEqual([h.mine(), h.posts.length, told(h)], [Array(4).fill('same'), 1, 'before']);
});
test('the picture viewer\'s box: its message may have gone and is refused; after a drop the conversation does not ask for it either, and one refused for sure does', async (t) => {
  const h = await open(t), at = (id) => ({id, here: () => true});
  const about = async (words, id, answer) => { const n = h.posts.length; void (await h.see()).part('Shell').onSendAbout(words, 'pic', 'image.png', at(id)); await h.see(); assert.equal(h.posts.length, n + 1); answer(h.posts.at(-1)); await h.see(); };
  await about('what is it', 'v-1', (p) => p.no(new Error('the line died')));
  await about('what is it', 'v-1', (p) => p.ok(refused)); assert.equal(told(h), LEFT);
  await away(h); await back(h); assert.equal(told(h), LEFT);
  await about('and this', 'v-2', (p) => p.ok(refused)); assert.equal(told(h), refused.failed);
});

// ── Send again by the line that the bot may not have got a message ──
const NOT_GOT = 'Ada was busy and may not have got this one. Look in the conversation first.';
/** `one` is taken, and the bot may not have got it. */
const maybeGot = async (h) => {
  await h.enter('one'); h.posts.at(-1).ok({accepted: true}); await h.see();
  h.say('error', {native: {kind: 'terminal', terminal_state: 'error', error: {message: (await import('../app/src/chat/run-failure.ts')).NO_TURN}}}); await h.pass(31_000);
  assert.equal(told(h), NOT_GOT);
};
for (const [what, answer, left] of [
  ['refused', refused, LEFT], ['refused before its key was looked at', {...refused, kept: true}, LEFT],
  ['this computer cannot run it', {refused: 'chat_unsupported'}, named('CANNOT_RUN_HERE')],
]) test(`the bot may have got one; Send again, ${what}: the conversation says why, from the first drawing on, and does not ask for it to be sent, also after a drop; the next, refused for sure, is asked for`, async (t) => {
  const h = await open(t), seen = new Set();
  await maybeGot(h); await pressed(h); assert.equal(told(h), null, 'on its way');
  h.posts.at(-1).ok(answer);
  for (let i = 0; i < 6; i++) seen.add((await h.see()).part('Transcript').error);
  assert.deepEqual([[...seen].filter(Boolean), h.mine()], [[left], ['one']]);
  await away(h); await back(h); assert.equal(told(h), left);
  await stopped(h); await again(h); assert.equal(told(h), left);
  await h.enter('one'); h.posts.at(-1).ok(refused); await h.see(); assert.equal(told(h), refused.failed, 'the same words, written once more on purpose');
});
test('the bot may have got one; Send again, and the connection is away as it is refused: the same', async (t) => {
  const h = await open(t);
  await maybeGot(h); await pressed(h); await away(h);
  h.posts.at(-1).ok(refused); await h.see(); assert.equal(told(h), LEFT);
  await back(h); assert.equal(told(h), LEFT);
});
test('the bot may have got one; another bot and back, and Send again is refused: the same, and gone with the page', async (t) => {
  const h = await open(t);
  await maybeGot(h); await h.anew(); assert.equal(told(h), NOT_GOT);
  await h.row('user', 'one'); await pressed(h); h.posts.at(-1).ok(refused); await h.see(); assert.equal(told(h), LEFT);
  await h.anew(); assert.equal(told(h), null);
});
test('the bot may have got one; Send again is taken: no line; its run fails, and Send again by that is refused for sure: it asks', async (t) => {
  const h = await open(t);
  await maybeGot(h); await pressed(h); h.posts.at(-1).ok({accepted: true}); await h.see();
  assert.deepEqual([told(h), h.mine()], [null, ['one', 'one']]);
  await h.turn('working'); h.say('turn_failed', {message: 'it broke'}); await h.see({state: 'idle'}); await h.pass(4000);
  assert.ok(told(h).includes(FAILED), told(h));
  await pressed(h); h.posts.at(-1).ok(refused); await h.see(); assert.equal(told(h), refused.failed);
});
test('the bot may have got one; Send again, and the bot begins to work as it is to go: nothing went and the line stands; another message, refused for sure, is asked for', async (t) => {
  const h = await open(t);
  await maybeGot(h); await justOver(h); const n = h.posts.length;
  h.transcript().onRetry(); await h.pass(500); await h.turn('working'); await h.pass(4000);
  assert.deepEqual([told(h), h.posts.length], [NOT_GOT, n]);
  await h.turn('idle'); await h.pass(4000);
  await h.enter('two'); h.posts.at(-1).ok(refused); await h.see(); assert.equal(told(h), refused.failed);
});

// A failed turn's retry is still at Barkpark. Only the original row has been stored.
const onItsWay = 'Your last message is on its way. Send this after.';
const sentTo = (h) => h.posts.map((p) => [p.to, p.words]);
const twice = [['s-1', 'one'], ['s-1', 'one']];
async function withRetryHere(t, visit) {
  const h = await open(t);
  try {
    assert.deepEqual([h.streamState(), h.transcript().of.botId, h.transcript().place, h.box()], [1, 'ada', 's-1', '']);
    h.fill('one');
    assert.deepEqual([h.box(), h.mine(), sentTo(h), h.stays(), h.asks(), told(h)], ['one', [], [], null, false, null]);
    await runFails(h, 'one');
    assert.ok(h.posts[0].known() && told(h).includes(FAILED));
    assert.deepEqual([h.box(), h.mine(), sentTo(h), h.stays(), h.asks()], ['', ['one'], [twice[0]], null, false]);
    assert.equal(typeof h.transcript().onRetry, 'function');
    h.transcript().onRetry(); await h.see();
    assert.deepEqual([sentTo(h), h.mine(), h.stays(), h.asks(), told(h)], [twice, ['one', 'one…'], onItsWay, true, null]);
    const retry = h.posts[1];
    assert.ok(retry.key && retry.key !== h.posts[0].key && !retry.signal.aborted && !retry.known());
    await visit(h, retry);
  } finally {
    for (const post of h.posts) post.ok({failed: 'test over'});
    await h.see();
  }
}

for (const [state, drop, readyState, line] of [['reconnecting', away, 0, RECONNECTING], ['stopped', stopped, 2, STOPPED]]) {
  test(`Send again here: the deadline speaks while the stream is ${state}`, (t) => withRetryHere(t, async (h, retry) => {
    const start = Date.now();
    await drop(h);
    await h.pass(80_000 - (Date.now() - start) - 250);
    assert.match(told(h), line);
    assert.deepEqual([h.streamState(), retry.signal.aborted, h.asks(), h.mine(), sentTo(h)], [readyState, false, true, ['one', 'one…'], twice]);
    await h.pass(250);
    assert.deepEqual([retry.signal.aborted, h.streamState(), h.asks(), h.mine(), sentTo(h)], [true, readyState, false, ['one'], twice]);
    assert.deepEqual([told(h), h.transcript().onRetry], [named('NO_ANSWER'), undefined]);
    assert.equal(typeof h.transcript().onListen, state === 'stopped' ? 'function' : 'undefined');
  }));
}

for (const when of ['before', 'during']) test(`Send again here: answer lost ${when} reconnection, Enter while down leaves no old warning beside the new message`, (t) => withRetryHere(t, async (h, retry) => {
  if (when === 'during') await away(h);
  assert.deepEqual([retry.known(), h.asks(), sentTo(h)], [false, true, twice]);
  retry.lost(); await h.see();
  if (when === 'before') {
    assert.equal(told(h), named('NO_ANSWER'));
    await away(h);
  }
  h.fill('next');
  // Check the actual send independently of which line won while disconnected.
  const before = told(h);
  assert.ok(RECONNECTING.test(before) || before === named('NO_ANSWER'));
  assert.deepEqual([h.streamState(), retry.known(), h.asks(), h.stays(), h.box(), h.mine(), sentTo(h)], [0, true, false, null, 'next', ['one'], twice]);
  assert.equal(await h.enter('next'), true);
  assert.deepEqual([h.box(), h.mine(), sentTo(h), h.asks()], ['', ['one', 'next…'], twice, true]);
  await h.up();
  assert.deepEqual([h.streamState(), sentTo(h), h.mine()], [1, [...twice, ['s-1', 'next']], ['one', 'next…']]);
  assert.equal(told(h), null, 'the old warning must not appear when the new POST goes');
  assert.equal(h.posts[2].known(), false);
  h.posts[2].ok({accepted: true}); await h.see();
  assert.deepEqual([h.posts[2].known(), h.mine(), h.asks(), told(h), sentTo(h)], [true, ['one', 'next'], false, null, [...twice, ['s-1', 'next']]]);
  if (when === 'during') assert.equal(before, named('NO_ANSWER'));
}));

test('Send again here: a busy notice cannot hide the lost answer or offer another retry', (t) => withRetryHere(t, async (h, retry) => {
  h.say('error', {error: (await import('../app/src/chat/run-failure.ts')).NO_TURN}); await h.see();
  assert.equal(told(h), 'Ada was busy and may not have got an earlier message. Look in the conversation first.');
  assert.deepEqual([retry.known(), h.asks(), h.mine()], [false, true, ['one', 'one…']]);
  retry.lost(); await h.see();
  assert.deepEqual([retry.known(), h.asks(), h.mine(), sentTo(h)], [true, false, ['one'], twice]);
  assert.deepEqual([told(h), h.transcript().onRetry], [named('NO_ANSWER'), undefined]);
}));

const withRetry = (t, visit) => withRetryHere(t, async (h, retry) => {
  await h.anew('bea', 's-2');
  assert.deepEqual([h.mine(), h.stays(), h.asks(), told(h)], [[], null, true, null]);
  await h.anew('cy', 's-3');
  assert.deepEqual([h.mine(), h.stays(), h.asks(), told(h), sentTo(h)], [[], null, true, null, twice]);
  assert.deepEqual([retry.signal.aborted, retry.known()], [false, false]);
  await visit(h, retry);
});

test('Send again, Bea, Cy and back while it waits: Enter keeps the next words until another Enter after the deadline', (t) => withRetry(t, async (h, retry) => {
  await h.anew();
  assert.deepEqual([h.mine(), h.box(), told(h)], [[], '', null]);
  await h.row('user', 'one');
  h.fill('next');
  assert.deepEqual([h.box(), h.mine(), h.asks(), retry.signal.aborted, told(h), sentTo(h)], ['next', ['one'], true, false, null, twice]);
  const reason = h.stays();
  assert.equal(reason, onItsWay);
  const went = await h.enter('next');
  assert.deepEqual([went, h.box(), h.mine(), sentTo(h)], [false, 'next', ['one'], twice]);
  await h.pass(80_000);
  assert.equal(retry.signal.aborted, true, 'the held request hit its own deadline');
  assert.deepEqual([reason, went, h.box(), sentTo(h), h.mine()], [onItsWay, false, 'next', twice, ['one']]);
  assert.deepEqual([told(h), h.transcript().onRetry, h.asks(), h.stays()], [named('NO_ANSWER'), undefined, false, null]);
  assert.equal(await h.enter('next'), true);
  assert.deepEqual([h.box(), sentTo(h), h.mine(), told(h)], ['', [...twice, ['s-1', 'next']], ['one', 'next…'], null]);
  assert.equal(h.posts[2].known(), false);
  h.posts[2].ok({accepted: true}); await h.see();
  assert.deepEqual([h.mine(), h.asks()], [['one', 'next'], false]);
  assert.deepEqual([h.posts[2].known(), sentTo(h), told(h)], [true, [...twice, ['s-1', 'next']], null]);
}));

test('Send again waits for Ada alone, including when a new read changes her session in place', (t) => withRetry(t, async (h, retry) => {
  await h.anew('bea', 's-1');
  assert.deepEqual([h.stays(), told(h), h.asks()], [null, null, true]);
  await h.anew('ada', 's-4');
  assert.deepEqual([h.stays(), told(h), h.asks()], [null, null, true]);
  retry.lost(); await h.see();
  assert.deepEqual([told(h), h.asks(), retry.known()], [null, false, true]);
  await h.refresh('s-1'); assert.equal(told(h), named('NO_ANSWER'));
  await h.refresh('s-4'); assert.equal(told(h), null);
  await h.refresh('s-1'); assert.deepEqual([told(h), sentTo(h)], [null, twice]);
}));

for (const [outcome, settle, expected] of [
  ['lost answer', (p) => p.lost(), named('NO_ANSWER')],
  ['no sure answer', (p) => p.ok(unsure), named('NO_ANSWER')],
  ['accepted', (p) => p.ok({accepted: true}), null],
  ['refused', (p) => p.ok(refused), null],
]) test(`Send again settles while visiting Cy (${outcome}): only its own conversation can show a warning, once`, (t) => withRetry(t, async (h, retry) => {
  settle(retry); await h.see();
  assert.deepEqual([retry.signal.aborted, retry.known()], [false, outcome === 'lost answer' || outcome === 'accepted']);
  assert.deepEqual([h.asks(), told(h), h.mine(), h.stays()], [false, null, [], null]);
  await h.anew('bea', 's-1');
  assert.deepEqual([h.stays(), told(h)], [null, null], 'another bot even with the same session');
  await h.anew('ada', 's-4');
  assert.deepEqual([h.stays(), told(h)], [null, null], 'another conversation of Ada');
  await h.anew();
  assert.deepEqual([h.mine(), told(h)], [[], expected]);
  await h.row('user', 'one');
  assert.deepEqual([told(h), h.stays(), h.mine(), h.box(), sentTo(h)], [expected, null, ['one'], '', twice]);
  await h.anew('bea', 's-2'); assert.equal(told(h), null);
  await h.anew();
  assert.deepEqual([h.mine(), told(h)], [[], null]);
  await h.row('user', 'one');
  assert.deepEqual([told(h), h.stays(), h.mine(), sentTo(h)], [null, null, ['one'], twice]);
}));

// ── Either Send again, with no answer: its words are in no box, so nothing sends them again under their key ──
const AGAINS = [['the bot may have got one', maybeGot], ['its run failed', (h) => runFails(h, 'one')]];
for (const [first, begin] of AGAINS) {
  for (const [what, lose] of [['no sure answer', (p) => p.ok(unsure)], ['its answer lost', (p) => p.lost()]]) test(`${first}; Send again, ${what}: the conversation says to look first, from the first drawing on, never that again is safe; the same words written once more go under another key`, async (t) => {
    const h = await open(t), seen = new Set();
    await begin(h); await pressed(h); const {key} = h.posts.at(-1);
    lose(h.posts.at(-1));
    for (let i = 0; i < 6; i++) seen.add((await h.see()).part('Transcript').error);
    assert.deepEqual([...seen].filter(Boolean), [named('NO_ANSWER')]);
    assert.deepEqual([h.box(), h.mine(), h.transcript().onRetry], ['', ['one'], undefined], 'not in the box, and no Send again');
    await away(h); await back(h); assert.equal(told(h), named('NO_ANSWER'), 'also after a drop');
    assert.equal(await h.enter('one'), true); assert.notEqual(h.posts.at(-1).key, key);
  });
  test(`${first}; Send again has no sure answer, and then a message from the box has none: over the box again is safe, and is, under its key`, async (t) => {
    const h = await open(t);
    await begin(h); await pressed(h); h.posts.at(-1).ok(unsure); await h.see();
    await h.enter('two'); h.posts.at(-1).ok(unsure); await h.see();
    assert.deepEqual([h.box(), h.line()], ['two', named('NO_ANSWER_SAFE')]);
    const {key} = h.posts.at(-1); await h.enter('two'); assert.equal(h.posts.at(-1).key, key);
  });
}
