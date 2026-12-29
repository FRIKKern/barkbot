// A message that waits for its conversation's stream (routes/index.tsx: a first message, or one written while the stream
// is down) is one of its own: what becomes of another never touches it. Before, a message sent as the stream came back
// and answered after the next drop took the next one's waiting with it: that one was gone, and the box took nothing more
// until a reload.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {clock, pages} from './lib/home-page.mjs';

let n = 0;
const settled = () => ({mount: () => {}, again: () => {}, pick: () => {}, rename: () => {}});
/** The page of a bot with a conversation (`session` null: a new bot's), its stream down. `hold`: a message has files to store before it goes. */
async function home(t, {session = 's-1', hold = false, startChat = async () => ({sessionId: 's-1', startedAt: null, kept: true}), read = async () => null, given = {}, ...more} = {}) {
  const pass = clock(t, 1_800_000_000_000);
  const sends = [], returned = [];
  const convo = {bubbles: [], ready: false, stopped: false, error: null, ask: null, working: null, picture: () => null, turn: () => ({state: 'idle', runs: false, sentAt: 0, heardAt: 0, endedAt: 0, going: false}),
    // As useConversation's: the bubble is the conversation's own while the message is at Barkpark, and goes if it did not take it.
    send: (words, _out, failed, message, _save, _go, shown) => new Promise((ok) => {
      const mine = (b) => b.key === shown.key;
      const post = () => { convo.bubbles = [...convo.bubbles, {...shown, role: 'user', text: words, sending: true}]; };
      const over = (why) => { convo.bubbles = why === null ? convo.bubbles.map((b) => (mine(b) ? {...b, sending: undefined} : b)) : convo.bubbles.filter((b) => !mine(b)); ok(why); };
      if (!hold) post();
      sends.push({words, session: message.session, post, ok: over, fail: (why) => { failed(why); over(''); }});
    })};
  const nothing = async () => null;
  const p = await pages(t, {
    useConversation: () => ({...convo}), startChat, besideOthers: (x) => x, plainLine: (x) => x, renamer: settled, voiceSaver: settled, computerOnline: () => new Promise(() => {}),
    createFileRoute: () => () => ({}), useRouter: () => ({}), useNavigate: () => () => {}, placeholderFor: () => '', MAY_HAVE_GONE: 'it may have been sent: look first.', refusalReason: (e) => e.message,
    draftKept: {load: read, placed: () => {}, hold: nothing, moving: () => {}, again: () => {}}, ...given,
  });
  const page = await p.mount('routes/index.tsx');
  const none = () => {};
  const picked = [];
  let v = page.draw({
    chat: {host: {id: 'h', online: true}, botId: 'ada', sessionId: session, startedAt: null, bots: [{id: 'ada', name: 'Ada'}, {id: 'bea', name: 'Bea'}], bot: 'Ada', sessions: {}},
    openBox: {current: null}, onReturn: (out, held, line) => returned.push([held.text, line]), described: {notes: {}}, previews: {}, previewTimes: {}, state: null, working: [], waitingBots: [], unread: [], onOpened: none, onPick: (id) => picked.push(id), onKeep: none, onDraft: none, prefs: {}, onPref: none, voice: {}, onVoice: none, onRenamed: none, ...more,
  });
  const see = async (now = {}) => { Object.assign(convo, now); await p.soon(); v = page.draw(); await p.soon(); return (v = page.draw()); };
  return {
    sends, returned, picked, see, asks: p.asks, turn: p.turn, soon: p.soon,
    // Leave Home and draw it anew on the same page, with the same cached loader answer.
    leave: async () => { (await import('react')).reset(); await p.soon(); },
    back: async (opened) => { Object.assign(convo, {ready: false, bubbles: []}); v = page.draw({opened}); return see(); },
    /** Enter in the box: what it answers, once it has. */
    enter: async (text, pictures = [], id = `id-${++n}`) => { const got = {}; void v.part('Composer').onSend(text, pictures, [], {id, here: () => true}).then((why) => (got.why = why)); await see(); return got; },
    /** The person's own messages in the conversation, those on their way with an ellipsis. */
    mine: () => v.part('Transcript').bubbles.filter((b) => b.role === 'user').map((b) => b.text + (b.sending ? '…' : '')),
    shut: () => !!v.part('Composer').disabled, box: () => v.part('Composer'), page: () => v,
    pick: async (id) => { v.part('Shell').onPickBot(id); return see(); },
    tick: pass, pass: async (ms) => { pass(ms); return see(); },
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

/** The router, as far as the page hears it: `rests` is a load that has ended and is drawn, with this bot's page still up. */
const router = () => {
  const heard = new Set(), it = {subscribe: (what, f) => { if (what === 'onRendered') heard.add(f); return () => heard.delete(f); }};
  return {given: {useRouter: () => it}, rests: () => { assert.ok(heard.size, 'the page listens'); for (const f of heard) f({type: 'onRendered'}); }};
};
const shows = (h) => h.page().part('Shell').picked;

test('Back while a picked bot is loading: the page shows its own bot again, its box is open, and a new pick goes', async (t) => {
  const r = router(), h = await home(t, {given: r.given});
  await h.see({ready: true});
  await h.pick('bea');
  assert.deepEqual([shows(h), h.shut(), h.picked], ['bea', true, ['bea']], 'on its way to Bea');
  r.rests();
  await h.see();
  assert.deepEqual([shows(h), h.shut()], ['ada', false]);
  await h.pick('ada');
  assert.deepEqual(h.picked, ['bea'], 'nothing is on its way to be taken back');
  await h.pick('bea');
  assert.deepEqual([shows(h), h.picked], ['bea', ['bea', 'bea']]);
});

test('a pick that waits for a first message is still held when the page comes to rest', async (t) => {
  const r = router(), h = await home(t, {session: null, given: r.given});
  await h.enter('one');
  await h.pick('bea');
  r.rests();
  await h.see();
  assert.deepEqual([shows(h), h.picked], ['bea', []]);
  await h.see({ready: true});
  h.sends[0].ok(null);
  await h.see();
  assert.deepEqual(h.picked, ['bea'], 'and goes when the message has gone');
});

test('Back after a held message was given up on: the page is made anew, once, as it can send no more', async (t) => {
  let anew = 0;
  const r = router(), h = await home(t, {session: null, given: r.given, onAnew: () => anew++});
  await h.enter('one');
  await h.pick('bea');
  await h.pass(6000);
  assert.deepEqual([h.picked, h.returned.map(([words]) => words), anew], [['bea'], ['one'], 0]);
  r.rests();
  await h.see();
  assert.equal(anew, 1);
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

test('a send answered before the box is drawn again: what comes back is the same message, with its own line, and a file read back stands before one added since', async (t) => {
  let n = 0;
  const p = await pages(t, {newId: () => `n${++n}`, sentList: () => []});
  const box = await p.mount('components/Composer.tsx');
  const picture = {id: 'p', name: 'image.png', data: 'x', src: 'data:,'}, holds = [];
  const el = Object.assign(new EventTarget(), {innerText: '', children: [], replaceChildren(...all) { this.innerText = all.map((x) => x.text ?? '').join('\n'); }, prepend() {}, focus() {}});
  document.createElement = () => ({append() {}});
  const props = {placeholder: '', onSend: async () => 'Not sent: it stopped listening.', onHolds: (h) => holds.push(h), beside: (l) => `beside: ${l}`, start: {id: 'the-message', draft: undefined, pictures: [picture]}, historyKey: 'ada'};
  let v = box.draw(props);
  const prompt = () => v.all.find((x) => x.props?.className === 'prompt').props;
  prompt().ref.current = el;
  prompt().onKeyDown({key: 'Enter', nativeEvent: {}, preventDefault() {}, currentTarget: el});
  await p.soon(); v = box.draw(); v = box.draw();
  assert.equal(v.all.find((x) => x.props?.role === 'alert')?.props.children, 'Not sent: it stopped listening.');
  assert.deepEqual([holds.at(-1)?.id ?? 'the-message', v.all.find((x) => x.props?.onRemovePicture)?.props.pictures.map((x) => x.id)], ['the-message', ['p']]);
  v = box.draw({restored: {id: 'r', pictures: [{...picture, id: 'kept'}]}}); v = box.draw();
  assert.deepEqual(v.all.find((x) => x.props?.onRemovePicture)?.props.pictures.map((x) => x.id), ['kept', 'p']);
});

/** The message box with a stand-in for its editor: its blocks, read as innerText reads them (a blank line around every p,
 *  as HTML says), and where the focus is. */
async function editor(t, start = {}) {
  let n = 0;
  const p = await pages(t, {newId: () => `n${++n}`, sentList: () => []});
  const mod = await p.mount('components/Composer.tsx');
  class Line { constructor(tag) { this.tag = tag; this.text = ''; } contains(x) { return x === this; } append(...all) { for (const x of all) this.text += typeof x === 'string' ? x : '\n'; } after(x) { const all = el.children; all.splice(all.indexOf(this) + 1, 0, x); } }
  document.createElement = (tag) => new Line(tag);
  document.hasFocus = () => true;
  document.activeElement = document.body = {};
  window.matchMedia = () => ({matches: false});
  const el = Object.assign(new EventTarget(), {children: [], prepend(...x) { this.children.unshift(...x); }, replaceChildren(...x) { this.children = x; }, focus() { document.activeElement = el; }});
  Object.defineProperty(el, 'childNodes', {get: () => el.children});
  Object.defineProperty(el, 'innerText', {get: () => el.children.map((x, i) => (i ? (x.tag === 'p' || el.children[i - 1].tag === 'p' ? '\n\n' : '\n') : '') + x.text).join('')});
  let box, v = mod.draw({placeholder: '', onSend: async () => null, onBox: (b) => (box ??= b), beside: (l) => l, start, historyKey: 'ada'});
  v.all.find((x) => x.props?.className === 'prompt').props.ref.current = el;
  const draw = (more) => { mod.draw(more); v = mod.draw(); };
  return {
    el, listens: async () => (await import('react')).effectsAgain(),
    draw, read: (restored) => draw({restored}), focused: () => document.activeElement === el,
    back: (text, at, ...ids) => { box.put({id: `m${at}`, text, pictures: ids.map((id) => ({id, name: 'image.png', data: id})), files: []}, 'not sent', at); draw(); },
    holds: () => [el.innerText, (v.all.find((x) => x.props?.onRemovePicture)?.props.pictures ?? []).map((x) => x.id).join()],
  };
}

test('messages that come back stand in the order they were sent, words and pictures, whichever answer is first', async (t) => {
  const e = await editor(t);
  e.back('two', 200, 'b');
  e.back('one', 100, 'a');
  assert.deepEqual(e.holds(), ['one\ntwo', 'a,b']);
});

test('one that comes back after an earlier one was read back with a draft stands between them', async (t) => {
  const e = await editor(t);
  const pictures = ['a', 'typed'].map((id) => ({id, name: 'image.png', data: id}));
  e.read({id: 'r', draft: 'one\na draft', pictures, pieces: [{at: 100, text: 'one', items: ['a']}, {text: 'a draft', items: ['typed']}]});
  assert.deepEqual(e.holds(), ['one\na draft', 'a,typed']);
  e.back('two', 200, 'b');
  assert.deepEqual(e.holds(), ['one\ntwo\na draft', 'a,b,typed']);
});

// Another tab's unsent message was read into the box while this page's own was on its way, and its person changes it by hand.
for (const [what, at, put, lines] of [
  ['a line break put into its middle', 0, ['onex', 'y two'], ['onex', 'y two', 'three', 'a draft']],
  ['a line pasted at its end, the caret beside the lines', 1, ['one two', 'pasted'], ['one two', 'pasted', 'three', 'a draft']],
]) test(`a message read back is changed by hand, ${what}; then a later one comes back: it goes after all of the first, before what was typed`, async (t) => {
  const e = await editor(t), {el} = e;
  await e.listens();
  e.read({id: 'r', draft: 'one two\na draft', pieces: [{at: 100, text: 'one two', items: []}, {text: 'a draft', items: []}]});
  const [first] = el.children;
  window.getSelection = () => (at ? {anchorNode: el, anchorOffset: 1} : {anchorNode: first, anchorOffset: 3});
  el.dispatchEvent(new Event('beforeinput'));
  first.text = put[0];
  const second = document.createElement('div'); second.append(put[1]); first.after(second);
  el.dispatchEvent(new Event('input'));
  e.back('three', 200);
  assert.deepEqual(e.holds()[0].split('\n'), lines);
});

test('a kept draft read back takes the focus only from the page itself, with nothing done meanwhile, and not on a phone', async (t) => {
  const idle = await editor(t);
  idle.read({id: 'r', draft: 'kept'});
  assert.equal(idle.focused(), true);
});
for (const [name, first] of [
  ['on a phone', () => { window.matchMedia = () => ({matches: true}); }],
  ['when a key was pressed meanwhile', () => window.dispatchEvent(Object.assign(new Event('keydown'), {key: 'Tab', code: 'Tab'}))],
  ['in another window', () => { document.hasFocus = () => false; }],
]) test(`a kept draft read back, ${name}: the focus is left alone, and the words are there`, async (t) => {
  const e = await editor(t);
  first();
  e.read({id: 'r', draft: 'kept'});
  assert.deepEqual([e.focused(), e.holds()[0]], [false, 'kept']);
});

/** What another tab has noted of its try of a message, its outcome unknown. */
const otherTab = (id, text, more = {}) => window.localStorage.setItem(`barkbot.out.ada.${id}`, JSON.stringify({id, key: id, botId: 'ada', text, items: [], since: 0, at: 1, page: 'another', state: 'box', tries: 1, went: Date.now() - 1000, look: true, parts: {refs: [], images: [], imageNames: [], files: []}, session: 's-1', ...more}));
for (const [name, open, more] of [['a new bot, whose tabs have a conversation each', {session: null}, {session: 's-0', look: undefined}], ['a bot whose stream is coming back', {}, {}]]) {
  test(`${name}: a message another tab tried meanwhile, its outcome unknown, does not go when the stream opens; the next Enter sends it`, async (t) => {
    const h = await home(t, open);
    const got = await h.enter('deploy', [], `same-${name}`);
    otherTab(`same-${name}`, 'deploy', more);
    await h.see({ready: true});
    assert.equal(h.sends.length, 0);
    assert.match(got.why ?? '', /another tab.*look first/);
    await h.enter('deploy', [], `same-${name}`);
    assert.equal(h.sends.length, 1);
  });
}
test('Enter for a message another tab has just tried, its outcome unknown: the words come back and say to look first', async (t) => {
  const h = await home(t);
  await h.see({ready: true});
  otherTab('just', 'deploy');
  const got = await h.enter('deploy', [], 'just');
  assert.equal(h.sends.length, 0);
  assert.match(got.why ?? '', /look first/);
});
test('a message whose earlier try has an unknown outcome and that does not go this time: the line says both', async (t) => {
  const h = await home(t);
  await h.see({stopped: true});
  otherTab('stopped', 'deploy', {look: undefined});
  assert.match((await h.enter('deploy', [], 'stopped')).why ?? '', /stopped listening.*look first/);
});

test('a message that comes back before the box is drawn again, and is then changed: the page is told of the change, as another message', async (t) => {
  let n = 0;
  const p = await pages(t, {newId: () => `n${++n}`, sentList: () => []});
  const box = await p.mount('components/Composer.tsx');
  const holds = [], el = Object.assign(new EventTarget(), {innerText: '', children: [], replaceChildren() {}, prepend() {}, focus() {}});
  document.createElement = () => ({append() {}});
  let v = box.draw({placeholder: '', onSend: async () => 'Not sent.', onHolds: (h) => holds.push(h), beside: (l) => `beside: ${l}`, start: {id: 'the-message', pictures: [{id: 'p', name: 'image.png', data: 'x', src: 'data:,'}]}, historyKey: 'ada'});
  const prompt = () => v.all.find((x) => x.props?.className === 'prompt').props;
  prompt().ref.current = el;
  prompt().onKeyDown({key: 'Enter', nativeEvent: {}, preventDefault() {}, currentTarget: el});
  await p.soon(); v = box.draw(); v = box.draw();
  assert.equal(holds.at(-1)?.id, 'the-message');
  el.innerText = 'and more';
  prompt().onInput({currentTarget: el});
  v = box.draw(); v = box.draw();
  assert.deepEqual([holds.at(-1).text, holds.at(-1).pictures.length, holds.at(-1).id === 'the-message', holds.at(-1).line], ['and more', 1, false, 'beside: Not sent.']);
});

test('what stands in the box is what is sent: one line break between messages that share it, and the blank lines the person wrote', async (t) => {
  const e = await editor(t);
  e.read({id: 'r', draft: 'one\n\nstill one\na draft', pieces: [{at: 100, text: 'one\n\nstill one', items: []}, {text: 'a draft', items: []}]});
  assert.equal(e.holds()[0], 'one\n\nstill one\na draft');
  e.back('two\n\nstill two', 200);
  assert.equal(e.holds()[0], 'one\n\nstill one\ntwo\n\nstill two\na draft');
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

for (const [name, more, of] of [['opened on this page', {session: null, opened: 's-9'}, 's-9'], ['its record names', {session: 's-1', opened: 's-9'}, 's-1'], ['it does not have yet', {session: null}, null]]) test(`what was kept for a bot is read as in the conversation ${name}, so the pictures of that one are its own`, async (t) => {
  const asked = [];
  await home(t, {...more, read: async (bot, session) => (asked.push([bot, session]), null)});
  assert.deepEqual(asked[0], ['ada', of]);
});
for (const leave of [false, true]) test(`old notes are cleared once the box has what was kept, and a while after${leave ? ': not when the bot is left first' : ''}`, async (t) => {
  let read, cleared = 0;
  const h = await home(t, {read: () => new Promise((ok) => (read = ok)), given: {stood: ['../chat/waiting-kept'], pruneTries: async () => void cleared++}});
  await h.pass(120_000);
  assert.equal(cleared, 0, 'not while it is read: a read waits for a write before it');
  read(null); await h.see(); await h.pass(9_000);
  assert.equal(cleared, 0);
  if (leave) (await import('react')).reset();
  h.tick(2_000);
  assert.equal(cleared, leave ? 0 : 1);
  h.tick(60_000);
  assert.equal(cleared, leave ? 0 : 1, 'once');
});

// ── From Enter on, one's own message stands in the conversation, or in the box: never both, never neither. ──
for (const [name, open, before] of [['in an open conversation', {}, {ready: true}], ['while the stream is down', {}, {}], ['as a new bot\'s first', {session: null}, {}], ['with files still to be stored', {hold: true}, {ready: true}]]) {
  test(`a message sent ${name} stands there at once, and once, through all that comes`, async (t) => {
    const h = await home(t, open);
    await h.see(before);
    await h.enter('one');
    assert.deepEqual(h.mine(), ['one…'], 'at once');
    const key = () => h.page().part('Transcript').bubbles.at(-1).key, was = key();
    await h.see({ready: true});
    assert.deepEqual(h.mine(), ['one…'], 'as it goes');
    if (open.hold) { h.sends[0].post(); await h.see(); assert.deepEqual(h.mine(), ['one…'], 'its files are stored'); }
    h.sends[0].ok(null);
    await h.see();
    assert.deepEqual(h.mine(), ['one']);
    assert.equal(key(), was, 'the same bubble all the way, so it is drawn once');
  });

  test(`a message sent ${name} that fails is out of the conversation as its words go back`, async (t) => {
    const h = await home(t, open);
    await h.see(before);
    const one = await h.enter('one');
    await h.see({ready: true});
    assert.equal(one.why, undefined);
    assert.deepEqual(h.mine(), ['one…']);
    h.sends[0].fail('The computer is not there.');
    await h.see();
    assert.equal(one.why, '');
    assert.deepEqual(h.mine(), []);
  });
}

test('a waiting message whose 10 s are over leaves the conversation; one told at once was never in it', async (t) => {
  const h = await home(t);
  const one = await h.enter('one');
  await h.pass(10_000);
  assert.match(one.why, /not sent/);
  assert.deepEqual(h.mine(), []);
  await h.see({stopped: true});
  assert.match((await h.enter('two')).why, /stopped listening/);
  assert.deepEqual(h.mine(), []);
});

/** The server's side of a first conversation: every call as it came, and what lets each be answered. */
const opener = () => {
  const calls = [];
  return {calls, startChat: ({data, signal}) => new Promise((ok, no) => calls.push({...data, signal, made: (sessionId, kept = true) => ok({sessionId, startedAt: null, kept}), lost: () => no(new TypeError('Failed to fetch'))}))};
};
// Back from Bea, the page remembers Ada's first conversation but the cached loader still says none.
for (const same of [true, false]) test(`back on Ada before refresh: ${same ? 'one Enter continues the conversation this page opened' : 'a different conversation still needs review'}`, async (t) => {
  const saved = same ? 's-9' : 's-10', calls = [], opened = [];
  const h = await home(t, {session: null, onOpened: (m) => opened.push(m.sessionId), startChat: async ({data}) => {
    calls.push(data);
    if (calls.length === 1) return {sessionId: 's-9', startedAt: null, kept: true};
    return {sessionId: saved, startedAt: null, kept: true, existing: true};
  }});
  assert.deepEqual([calls, h.sends, h.page().part('Transcript').place], [[], [], undefined]);
  const first = await h.enter('first');
  await h.see({ready: true});
  assert.deepEqual(h.sends.map((s) => [s.session, s.words]), [['s-9', 'first']]);
  h.sends[0].ok(null);
  await h.see();
  assert.deepEqual([first.why, opened, calls.length], [null, ['s-9'], 1]);
  await h.pick('bea');
  assert.deepEqual(h.picked, ['bea']);
  await h.leave();
  await h.back(opened[0]);
  assert.deepEqual([calls.length, h.sends.length, h.page().part('Transcript').place], [1, 1, undefined]);
  const draft = await h.enter('back on Ada');
  assert.equal(calls.length, 2);
  assert.ok(calls[1].botId === 'ada' && calls[1].key);
  assert.equal(h.page().part('Transcript').place, saved);
  assert.equal(h.sends.length, 1, 'wait for the stream');
  await h.see({ready: true});
  if (same) {
    assert.equal(draft.why, undefined, 'the message is on its way');
    assert.deepEqual(h.sends.map((s) => [s.session, s.words]), [['s-9', 'first'], ['s-9', 'back on Ada']]);
    h.sends[1].ok(null);
    await h.see();
  }
  await h.pass(60_000);
  assert.equal(draft.why, same ? null : 'This conversation started elsewhere, so your message was not sent.');
  assert.deepEqual([calls.length, h.sends.length, h.mine(), h.asks()], [2, same ? 2 : 1, same ? ['back on Ada'] : [], false]);
});
for (const way of ['the hold ends', 'Create', 'Back']) test(`leave Ada before hearing that another page was first (${way}): Enter on return shows the conversation and keeps the words`, async (t) => {
  const waiting = Promise.withResolvers(), existing = {sessionId: 's-9', startedAt: null, kept: true, existing: true};
  const calls = [], opened = [], returned = [], visits = [];
  const h = await home(t, {
    session: null, startChat: ({data}) => calls.push(data) === 1 ? waiting.promise : Promise.resolve(existing),
    onOpened: (m) => opened.push(m.sessionId),
    onReturn: (out, held, line) => { outbox.back(out, line); returned.push({...held, line}); },
    read: async () => returned[0] ?? null,
    given: {createBot: async () => ({id: 'pip'}), wentOn: () => false, useNavigate: () => async ({search}) => visits.push(search.bot)},
  });
  const outbox = await import(`../app/src/chat/outbox.ts?page=${h.turn}`);
  try {
    assert.deepEqual([calls, opened, h.sends, returned], [[], [], [], []]);
    await h.enter('waiting words', [], 'waiting');
    assert.ok(h.asks() && calls.length === 1 && calls[0].botId === 'ada');
    if (way === 'the hold ends') {
      await h.pick('bea');
      assert.deepEqual(h.picked, []);
      await h.pass(6000);
      assert.deepEqual(h.picked, ['bea']);
    } else if (way === 'Create') {
      await h.page().part('Shell').onCreateBot({name: 'Pip'});
      assert.deepEqual(visits, ['pip']);
    }
    await h.leave();
    assert.deepEqual([opened, h.sends, returned.map((r) => r.text)], [[], [], ['waiting words']]);
    assert.equal(outbox.find('waiting').out.state, 'back');
  } finally {
    waiting.resolve(existing);
    await h.soon();
  }
  assert.deepEqual(opened, ['s-9']);
  await h.back(opened[0]);
  const box = h.box().restored;
  assert.deepEqual([box.id, box.draft, h.shut(), calls.length, h.page().part('Transcript').place, h.sends], ['waiting', 'waiting words', false, 1, undefined, []]);
  const draft = await h.enter(box.draft, box.pictures, box.id);
  assert.deepEqual([calls.length, calls[1].botId, h.page().part('Transcript').place, h.sends], [2, 'ada', 's-9', []]);
  await h.see({ready: true});
  await h.pass(60_000);
  assert.deepEqual(h.sends, [], 'no send into a conversation the person has never seen');
  assert.equal(draft.why, 'This conversation started elsewhere, so your message was not sent.');
  const {out, held} = outbox.find(box.id);
  assert.deepEqual([out.state, held.text, out.line, h.shut(), h.mine(), h.asks(), calls.length], ['box', 'waiting words', draft.why, false, [], false, 2]);
});
for (const [name, elsewhere] of [
  ['a conversation started elsewhere keeps the retry in the box', true],
  ['control: a conversation made here takes the retry once', false],
]) test(`late answer on the open page: ${name}`, async (t) => {
  const waiting = Promise.withResolvers(), calls = [], opened = [];
  const answer = {sessionId: 's-9', startedAt: null, kept: true, ...(elsewhere && {existing: true})};
  const h = await home(t, {
    session: null, startChat: ({data}) => calls.push(data.botId) === 1 ? waiting.promise : Promise.resolve(answer),
    onOpened: (m) => opened.push(m.sessionId),
  });
  const outbox = await import(`../app/src/chat/outbox.ts?page=${h.turn}`);
  try {
    const first = await h.enter('first words', [], 'late');
    assert.deepEqual([calls, opened, h.asks()], [['ada'], [], true]);
    await h.pass(10_000);
    assert.equal(first.why, 'This message was not sent: its conversation did not open in time. Send it again.');
    assert.deepEqual([outbox.find('late').out.state, h.asks(), h.mine(), h.sends], ['box', false, [], []]);
  } finally {
    waiting.resolve(answer);
    await h.see();
  }
  const {held} = outbox.find('late');
  assert.deepEqual([opened, calls, held.text, h.shut(), h.sends], [['s-9'], ['ada'], 'first words', false, []]);
  let retry;
  try {
    retry = await h.enter(held.text, held.pictures, held.id);
    assert.deepEqual([h.page().part('Transcript').place, h.sends], ['s-9', []]);
    await h.see({ready: true});
    assert.deepEqual(h.sends.map((s) => [s.session, s.words]), elsewhere ? [] : [['s-9', 'first words']]);
  } finally {
    for (const send of h.sends) send.ok(null);
    await h.see({ready: false});
  }
  assert.deepEqual([h.shut(), h.asks()], [false, false]);
  if (elsewhere) {
    assert.equal(retry.why, 'This conversation started elsewhere, so your message was not sent.');
    const {out, held} = outbox.find('late');
    assert.deepEqual([calls, out.state, held.text, out.line, h.mine()], [['ada', 'ada'], 'box', 'first words', retry.why, []]);
  } else {
    assert.deepEqual([calls, retry.why, h.mine()], [['ada'], null, ['first words']]);
  }
});
for (const retry of [false, true]) test(`another page started this conversation: return the ${retry ? 'second try' : 'first message'} even if a refresh finds it first`, async (t) => {
  const chat = {host: {id: 'h', online: true}, botId: 'ada', bot: 'Ada', bots: [{id: 'ada', name: 'Ada'}], sessionId: null, sessions: {}};
  const calls = [], opened = [];
  const h = await home(t, {chat, startChat: () => new Promise((done) => calls.push(done)), onOpened: (m) => opened.push(m.sessionId)});
  let draft = await h.enter('first words');
  if (retry) {
    await h.pass(10_000);
    assert.match(draft.why, /was not sent/);
    draft = await h.enter('second try');
  }
  assert.equal(calls.length, 1);
  assert.ok(h.shut() && h.asks());
  chat.sessionId = 'elsewhere';
  await h.see();
  await h.see({ready: h.page().part('Transcript').place === 'elsewhere'});
  assert.deepEqual(h.sends, [], 'the refreshed stream cannot take the waiting message');
  calls[0]({sessionId: 'elsewhere', startedAt: null, kept: true, existing: true});
  await h.see({ready: true});
  await h.pass(60_000);
  assert.equal(draft.why, 'This conversation started elsewhere, so your message was not sent.');
  assert.deepEqual([opened, h.page().part('Transcript').place, h.mine(), h.sends, h.shut(), h.asks()], [['elsewhere'], 'elsewhere', [], [], false, false]);
  const confirmed = await h.enter('checked');
  assert.deepEqual(h.sends.map((s) => s.words), ['checked']);
  h.sends[0].ok(null);
  await h.see();
  assert.deepEqual([confirmed.why, calls.length], [null, 1]);
});
test('a new bot\'s conversation is asked for and no answer ever comes: after 30 s the call is let go, the next Enter asks again by the same name, and that message goes once', async (t) => {
  const {calls, startChat} = opener(), opened = [];
  const h = await home(t, {session: null, startChat, onOpened: (made) => opened.push(made.sessionId)});
  const one = await h.enter('one');
  await h.pass(10_000);
  assert.match(one.why ?? '', /was not sent: its conversation did not open in time/);
  const two = await h.enter('two');
  await h.pass(9_000);
  assert.deepEqual([calls.length, two.why, calls[0].signal.aborted], [1, undefined, false], 'at 19 s it is waited for still, and asked for once');
  await h.pass(6_000);
  assert.match(two.why ?? '', /was not sent/);
  const three = await h.enter('three');
  assert.equal(calls.length, 1, 'at 25 s: the same');
  await h.pass(5_000);
  assert.match(three.why ?? '', /was not sent: its conversation did not open in time/, 'told as the call is let go, not left to wait for nothing');
  assert.ok(calls[0].signal.aborted);
  const four = await h.enter('four');
  assert.equal(calls.length, 2, 'asked anew');
  assert.ok(calls[0].key && calls[1].key === calls[0].key, 'by the same name');
  assert.deepEqual([calls[1].botId, calls[1].hostId], ['ada', 'h']);
  calls[1].made('s-1'); await h.see();
  calls[0].made('s-late'); await h.see({ready: true});
  assert.deepEqual([opened, h.sends.map((s) => s.words)], [['s-1'], ['four']], 'an answer that comes after all is not heard, and only the one that waits goes');
  h.sends[0].ok(null); await h.see();
  await h.pass(60_000);
  assert.deepEqual([four.why, h.sends.length, calls.length, h.mine()], [null, 1, 2, ['four']]);
});
test('a new bot\'s conversation is made and its answer is lost: the words come back at once, and Enter asks by the same name', async (t) => {
  const {calls, startChat} = opener();
  const h = await home(t, {session: null, startChat});
  const one = await h.enter('one');
  calls[0].lost(); await h.see();
  assert.equal(one.why, 'This message was not sent: the connection was lost before its conversation was ready. Send it again.'); // composer-refusal.ts's own line
  await h.enter('one');
  assert.ok(calls.length === 2 && calls[0].key && calls[1].key === calls[0].key);
  calls[1].made('s-1'); await h.see({ready: true});
  assert.deepEqual(h.sends.map((s) => s.words), ['one']);
});
test('control: a new bot\'s conversation answered after 29 s is the one: nothing is asked for twice', async (t) => {
  const {calls, startChat} = opener(), opened = [];
  const h = await home(t, {session: null, startChat, onOpened: (made) => opened.push(made.sessionId)});
  await h.enter('one'); await h.pass(29_000);
  calls[0].made('s-1'); await h.see({ready: true});
  await h.enter('two'); await h.pass(60_000);
  assert.deepEqual([opened, calls.length, !!calls[0].signal?.aborted, h.sends.map((s) => s.words)], [['s-1'], 1, false, ['two']], 'the words given back do not go on their own');
});

test('what the bot says while a message waits stands above it', async (t) => {
  const h = await home(t);
  await h.enter('one');
  await h.see({bubbles: [{key: 'a', role: 'assistant', text: 'the answer before'}]});
  assert.deepEqual(h.page().part('Transcript').bubbles.map((b) => b.text), ['the answer before', 'one']);
});

test('a picture shows from the box\'s own copy at once, before it has an id to be opened by', async (t) => {
  const h = await home(t, {hold: true});
  await h.see({ready: true});
  await h.enter('look', [{id: 'p', name: 'image.png', data: '', src: 'data:,x'}]);
  const b = h.page().part('Transcript').bubbles.at(-1);
  assert.deepEqual([b.srcs, b.imageNames, b.sending], [['data:,x'], ['image.png'], true]);
});

test('a line of an earlier message, with a new one on its way under it: the line says which it is of, with no Send again until Barkpark has the new one or it is back', async (t) => {
  const h = await home(t, {hold: true, given: {MAYBE_NOT_GOT: 'busy'}});
  await h.see({ready: true, error: 'busy', retry: async () => {}, dismiss: () => {}});
  const line = () => { const p = h.page().part('Transcript'); return [p.error, !!p.onRetry, !!p.onDismiss]; };
  const THIS = 'Ada was busy and may not have got this one. Look in the conversation first.', EARLIER = 'Ada was busy and may not have got an earlier message. Look in the conversation first.';
  assert.deepEqual(line(), [THIS, true, true]);
  await h.enter('look', [{id: 'p', name: 'image.png', data: '', src: 'data:,x'}]);
  assert.deepEqual([h.mine(), line()], [['look…'], [EARLIER, false, true]]);
  h.sends[0].fail('It was not taken.');
  await h.see();
  assert.deepEqual([h.mine(), line()], [[], [THIS, true, true]]);
  await h.enter('look');
  h.sends[1].post(); await h.see();
  assert.deepEqual([h.mine(), line()], [['look…'], [EARLIER, false, true]], 'at Barkpark, not answered yet');
  h.sends[1].ok(null); await h.see();
  assert.deepEqual([h.mine(), line()], [['look'], [THIS, true, true]], 'taken');
});
