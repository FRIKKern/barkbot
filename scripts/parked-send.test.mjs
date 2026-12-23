// A message that waits for its conversation's stream (routes/index.tsx: a first message, or one written while the stream
// is down) is one of its own: what becomes of another never touches it. Before, a message sent as the stream came back
// and answered after the next drop took the next one's waiting with it: that one was gone, and the box took nothing more
// until a reload.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {pages} from './lib/home-page.mjs';

let n = 0;
const settled = () => ({mount: () => {}, again: () => {}, pick: () => {}, rename: () => {}});
/** The page of a bot with a conversation (`session` null: a new bot's), its stream down. */
async function home(t, {session = 's-1', startChat = async () => ({sessionId: 's-1', startedAt: null, kept: true})} = {}) {
  t.mock.timers.enable({apis: ['setTimeout', 'setInterval', 'Date'], now: 1_800_000_000_000});
  const sends = [], returned = [];
  const convo = {bubbles: [], ready: false, stopped: false, error: null, ask: null, working: null, picture: () => null, send: (words, _out, failed) => new Promise((ok) => sends.push({words, ok, fail: (why) => (failed(why), ok(''))}))};
  const nothing = async () => null;
  const p = await pages(t, {
    useConversation: () => ({...convo}), startChat, besideOthers: (x) => x, plainLine: (x) => x, renamer: settled, voiceSaver: settled, computerOnline: () => new Promise(() => {}),
    createFileRoute: () => () => ({}), useRouter: () => ({}), useNavigate: () => () => {}, placeholderFor: () => '', refusalReason: (e) => e.message,
    draftKept: {load: nothing, placed: () => {}, hold: nothing, moving: () => {}, again: () => {}},
  });
  const page = await p.mount('routes/index.tsx');
  const none = () => {};
  const picked = [];
  let v = page.draw({
    chat: {host: {id: 'h', online: true}, botId: 'ada', sessionId: session, startedAt: null, bots: [{id: 'ada', name: 'Ada'}, {id: 'bea', name: 'Bea'}], bot: 'Ada', sessions: {}},
    openBox: {current: null}, onReturn: (out, held, line) => returned.push([held.text, line]), described: {notes: {}}, previews: {}, previewTimes: {}, state: null, working: [], waitingBots: [], unread: [], onOpened: none, onPick: (id) => picked.push(id), onKeep: none, onDraft: none, prefs: {}, onPref: none, voice: {}, onVoice: none, onRenamed: none,
  });
  const see = async (now = {}) => { Object.assign(convo, now); await p.soon(); v = page.draw(); await p.soon(); return (v = page.draw()); };
  return {
    sends, returned, picked, see, asks: p.asks,
    /** Enter in the box: what it answers, once it has. */
    enter: async (text, pictures = []) => { const got = {}; void v.part('Composer').onSend(text, pictures, [], {id: `id-${++n}`, here: () => true}).then((why) => (got.why = why)); await see(); return got; },
    shut: () => !!v.part('Composer').disabled, box: () => v.part('Composer'), page: () => v,
    pick: async (id) => { v.part('Shell').onPickBot(id); return see(); },
    pass: async (ms) => { t.mock.timers.tick(ms); return see(); },
  };
}

for (const [name, open] of [['a message written while the stream was down', {}], ['a new bot\'s first message', {session: null}]]) {
  test(`${name} goes, the stream drops, another is written: both go, and the box is open again`, async (t) => {
    const h = await home(t, open);
    const one = await h.enter('one');
    assert.ok(h.shut(), 'one waits');
    await h.see({ready: true});
    assert.deepEqual(h.sends.map((s) => s.words), ['one']);
    await h.see({ready: false});
    const two = await h.enter('two');
    h.sends[0].ok(null);
    await h.see();
    assert.equal(one.why, null);
    await h.see({ready: true});
    assert.deepEqual(h.sends.map((s) => s.words), ['one', 'two'], 'the second goes as the stream is back');
    h.sends[1].ok(null);
    await h.see();
    assert.equal(two.why, null);
    assert.ok(!h.shut(), 'the box takes the next');
  });

  test(`${name} is on its way when the next one's 10 s are over: that one's words come back`, async (t) => {
    const h = await home(t, open);
    await h.enter('one');
    await h.see({ready: true}); await h.see({ready: false});
    const two = await h.enter('two');
    await h.pass(10_000);
    assert.match(two.why ?? '', /was not sent/);
    assert.ok(!h.shut());
    await h.see({ready: true});
    assert.equal(h.sends.length, 1, 'and it is never sent on its own');
  });

  test(`${name} is on its way when the stream gives up: the next one is told at once`, async (t) => {
    const h = await home(t, open);
    await h.enter('one');
    await h.see({ready: true}); await h.see({ready: false});
    const two = await h.enter('two');
    await h.see({stopped: true});
    assert.match(two.why ?? '', /stopped listening/);
    assert.ok(!h.shut());
  });

  test(`${name} fails while the next one waits: that one goes all the same`, async (t) => {
    const h = await home(t, open);
    await h.enter('one');
    await h.see({ready: true}); await h.see({ready: false});
    await h.enter('two');
    h.sends[0].fail('The computer is not there.');
    await h.see(); await h.see({ready: true});
    assert.deepEqual(h.sends.map((s) => s.words), ['one', 'two']);
  });
}

test('another bot picked while one message is on its way and one waits: the pick goes when both have gone', async (t) => {
  const h = await home(t);
  await h.enter('one');
  await h.see({ready: true}); await h.see({ready: false});
  await h.enter('two');
  await h.pick('bea');
  h.sends[0].ok(null);
  await h.see();
  assert.deepEqual(h.picked, [], 'the second waits still');
  await h.see({ready: true});
  h.sends[1].ok(null);
  await h.see();
  assert.deepEqual(h.picked, ['bea']);
  assert.deepEqual(h.returned, []);
});

test('the pick\'s 6 s are over: the waiting one\'s words go back to their bot, the one on its way is left to its answer', async (t) => {
  const h = await home(t);
  await h.enter('one');
  await h.see({ready: true}); await h.see({ready: false});
  await h.enter('two');
  await h.pick('bea');
  await h.pass(6000);
  assert.deepEqual(h.picked, ['bea']);
  assert.deepEqual(h.returned.map(([words]) => words), ['two']);
});

test('leaving the page asks first while a message waits, and no more once it has gone or its words are back', async (t) => {
  const h = await home(t);
  assert.ok(!h.asks());
  await h.enter('one');
  assert.ok(h.asks(), 'waiting');
  await h.see({ready: true});
  h.sends[0].ok(null);
  await h.see();
  assert.ok(!h.asks(), 'gone');
  await h.see({ready: false});
  await h.enter('two');
  await h.pass(10_000);
  assert.ok(!h.asks(), 'its words are in the box again');
});

test('while a message waits, both boxes are told why Enter sends nothing', async (t) => {
  const h = await home(t);
  const said = () => [h.box().waits, h.page().all.find((x) => x.type === 'provider').props.value.waits];
  assert.deepEqual(said(), [undefined, undefined]);
  await h.enter('one');
  const [box, viewer] = said();
  assert.match(box ?? '', /has not gone yet/);
  assert.equal(viewer, box);
  await h.see({ready: true}); h.sends[0].ok(null); await h.see();
  assert.deepEqual(said(), [undefined, undefined]);
});

for (const [name, words, pictures] of [['words', 'two', []], ['only a picture', '', [{id: 'p', name: 'image.png', data: '', src: 'data:,'}]]]) test(`Enter with ${name} while a message waits: the box keeps it and says why; empty it says nothing`, async (t) => {
  const p = await pages(t, {newId: () => 'n', sentList: () => []});
  const box = await p.mount('components/Composer.tsx');
  const WHY = 'Your last message has not gone yet.', sent = [];
  let v = box.draw({placeholder: '', onSend: async (...x) => (sent.push(x), null), disabled: true, waits: WHY, start: {draft: words || undefined, pictures}, historyKey: 'ada'});
  const prompt = () => v.all.find((x) => x.props?.className === 'prompt').props;
  prompt().ref.current = Object.assign(new EventTarget(), {innerText: words, replaceChildren() { this.innerText = ''; }, focus() {}});
  const press = () => prompt().onKeyDown({key: 'Enter', nativeEvent: {}, preventDefault() {}, currentTarget: prompt().ref.current});
  const alert = () => v.all.find((x) => x.props?.role === 'alert')?.props.children ?? null;
  assert.equal(alert(), null);
  press(); await p.soon(); v = box.draw();
  assert.equal(alert(), WHY);
  assert.equal(sent.length, 0);
  v = box.draw({waits: undefined, disabled: false});
  assert.equal(alert(), null, 'over: the line goes');
});

// The page of a browser that refuses Web Locks, and with them, or not, its storage.
const denied = () => new DOMException('The request was denied.', 'SecurityError');
const later = () => new Promise((r) => setImmediate(r));
for (const [name, locks] of [
  ['has no Web Locks', undefined], ['throws for a lock', {request() { throw denied(); }, query() { throw denied(); }}],
  ['refuses a lock', {request: async () => { throw denied(); }, query: async () => { throw denied(); }}],
  ['refuses a lock late', {request: async () => { await later(); throw denied(); }, query: async () => { throw denied(); }}],
]) for (const storage of ['keeps', 'refuses']) test(`Enter in a browser that ${name} and ${storage} storage: the message goes, once; one that fails is given back with why`, async (t) => {
  const was = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {configurable: true, value: {locks}});
  t.after(() => (was ? Object.defineProperty(globalThis, 'navigator', was) : delete globalThis.navigator));
  const h = await home(t);
  if (storage === 'refuses') Object.defineProperty(window, 'localStorage', {configurable: true, get() { throw denied(); }});
  await h.see({ready: true});
  const press = async (words) => { const got = {}; void h.box().onSend(words, [], [], {id: `id-${++n}`, here: () => true}).then((why) => (got.why = why), (e) => (got.lost = e.name)); await h.see(); await later(); await later(); await h.see(); return got; };
  const one = await press('one');
  assert.deepEqual(one, {}, 'on its way');
  assert.deepEqual(h.sends.map((s) => s.words), ['one']);
  h.sends[0].ok(null); await h.see();
  assert.deepEqual(one, {why: null});
  const two = await press('two');
  h.sends[1].ok('Why it did not go.'); await h.see();
  assert.deepEqual(two, {why: 'Why it did not go.'});
  assert.equal(h.sends.length, 2);
});
