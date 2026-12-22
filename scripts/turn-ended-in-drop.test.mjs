// A turn that ends while the conversation's stream is down (app/src/chat/useConversation.ts unseen).
// Barkpark says a turn's events only to the streams open at the time and never replays them: a
// turn_completed said during a drop is heard by no one. Before, the page that opened again kept the
// turn running: the working line stayed up for good (Activity said Working too), and the next turn's
// text was taken for a tail, so none of it landed until that turn's own end. Now the bot's state
// says it: Working in this turn, then idle with nothing of the turn heard since the drop. The turn
// ends there, as turn_completed would, and its stored rows land the reply once.
// It ends only when that reply is there: with the stream still down the line stays (from «The stream is still down» on).
// Node only: no browser, no Barkpark, no model. The real hook runs with stand-in React.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks, stripTypeScriptTypes} from 'node:module';
import {test} from 'node:test';
import {statusLine} from '../app/src/chat/status-line.ts';

// Stand-in React with hook slots that keep their values, memos and effects across renders, so the hook
// runs as a mounted component: an effect runs after its render when its deps changed, its cleanup first.
const REACT = `
  let slots = []
  let index = 0, effects = []
  const same = (a, b) => !!a && !!b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]))
  export function reset() { for (const s of slots) s?.cleanup?.(); slots = [] }
  export function render(f) { index = 0; effects = []; const out = f(); for (const run of effects) run(); return out }
  export function useState(initial) {
    const i = index++
    if (!(i in slots)) { const box = {value: initial}; box.set = (v) => { box.value = typeof v === 'function' ? v(box.value) : v }; slots[i] = box }
    return [slots[i].value, slots[i].set]
  }
  export function useRef(v) { const i = index++; if (!(i in slots)) slots[i] = {current: v}; return slots[i] }
  export function useCallback(f, deps) { const i = index++; if (!(i in slots) || !same(slots[i].deps, deps)) slots[i] = {f, deps}; return slots[i].f }
  export function useEffect(f, deps) {
    const i = index++
    const was = slots[i]
    if (was && deps && same(was.deps, deps)) return
    slots[i] = {deps, cleanup: was?.cleanup}
    effects.push(() => { slots[i].cleanup?.(); slots[i].cleanup = f() })
  }
`;
const API = 'export const answerApproval = () => { throw Error("unexpected API call") }; export const answerQuestion = answerApproval, sendMessage = answerApproval, uploadAttachment = answerApproval';
const AT = '2026-12-21T10:00:00Z';
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function harness(t) {
  const stubs = {react: REACT, './api': API};
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (Object.hasOwn(stubs, name)) return next('data:text/javascript,' + encodeURIComponent(stubs[name]), context);
      if (context.parentURL?.includes('/app/src/') && name.startsWith('./') && !name.endsWith('.ts')) return next(name + '.ts', context);
      return next(name, context);
    },
    load(url, context, next) {
      if (!url.endsWith('/chat/useConversation.ts')) return next(url, context);
      const source = readFileSync(new URL(url), 'utf8').replaceAll('import.meta.env.DEV', 'false');
      return {format: 'module', shortCircuit: true, source: stripTypeScriptTypes(source)};
    },
  });
  t.after(() => hooks.deregister());
  const frames = new Map();
  let frame = 0;
  const streams = [];
  Object.assign(globalThis, {
    window: Object.assign(new EventTarget(), {localStorage: {getItem: () => null, setItem: () => {}}}),
    document: Object.assign(new EventTarget(), {hidden: false, visibilityState: 'visible'}),
    requestAnimationFrame: (f) => (frames.set(++frame, f), frame),
    cancelAnimationFrame: (id) => frames.delete(id),
    EventSource: class extends EventTarget {
      static CLOSED = 2;
      readyState = 1;
      constructor(url) { super(); this.url = url; streams.push(this); }
      close() { this.readyState = 2; }
    },
  });
  const {render, reset} = await import('react');
  const {useConversation} = await import('../app/src/chat/useConversation.ts');
  t.after(() => {
    reset();
    for (const k of ['window', 'document', 'requestAnimationFrame', 'cancelAnimationFrame', 'EventSource']) delete globalThis[k];
  });
  const transport = {events: () => '/events', send: assert.fail, upload: assert.fail, answer: assert.fail, choose: assert.fail};
  // The bot's state as the page's fleet stream says it (useFleet), handed to the hook.
  let state = null, session = 'session';
  const view = () => {
    for (let n = 0; frames.size && n < 50; n++) { const due = [...frames.values()]; frames.clear(); due.forEach((f) => f(0)); }
    return render(() => useConversation(session, transport, state));
  };
  view();
  // The conversation's own stream: the first one opened. The browser opens it again itself after a drop, or the
  // page opens a new one once it is shut for good (`shut`).
  let main = streams[0];
  const say = (kind, more = {}) => main.dispatchEvent(new MessageEvent('runtime', {data: JSON.stringify({kind, ...more})}));
  const stored = (r) => main.dispatchEvent(new MessageEvent('message', {data: JSON.stringify(r)}));
  const textEnds = () => say('item_completed', {native: {params: {item: {type: 'text'}}}});
  const drop = () => { main.readyState = 0; main.onerror(); };
  const reopen = () => { if (main.readyState === 2) main = streams.at(-1); main.readyState = 1; main.onopen(); };
  const shut = () => { main = streams.at(-1); main.readyState = 2; main.onerror(); };
  const pick = (id) => { session = id; view(); };
  const fleet = (s) => { state = s; return view(); };
  const replies = (h) => h.bubbles.filter((b) => b.role === 'assistant' && !b.answered).map((b) => `${b.text}${b.seq === undefined ? '' : `@${b.seq}`}`);
  const line = (h) => (h.working && !h.working.ended && !h.working.leaving ? h.working.label : null);
  reopen();
  stored({seq: 1, role: 'user', source_markdown: 'Tidy the folder', inserted_at: AT, metadata: {}});
  return {view, say, stored, textEnds, drop, shut, reopen, pick, fleet, replies, line, streams};
}

// One turn: Working, a tool, then the drop with the line up. `there`: the replies before it.
const turnThenDrop = (h) => turnThenDropAfter(h, []);
function turnThenDropAfter(h, there) {
  h.fleet('working');
  h.say('turn_started');
  h.say('item_started', {native: {params: {item: {type: 'tool_use', name: 'Bash', input: {command: 'ls', description: 'Listing the folder'}}}}});
  const before = h.view();
  assert.equal(h.line(before), 'Listing the folder', 'the working line says the tool before the drop');
  assert.deepEqual(h.replies(before), there);
  h.drop();
}

// The next turn, heard live from its start: its text lands as each message ends, not at the turn's end.
function nextTurnLive(h) {
  h.fleet('working');
  h.say('turn_started');
  h.say('item_started', {native: {params: {item: {type: 'text'}}}});
  h.say('text_delta', {native: {delta: 'Hello again.'}});
  h.textEnds();
  return h.replies(h.view());
}

test('a turn that ends while the stream is down, the fleet saying idle first: the line goes when the stream opens again, and the next turn is heard live', async (t) => {
  const h = await harness(t);
  turnThenDrop(h);
  // While the stream is down the turn ends: turn_completed is said to no stream, the reply is stored, the bot goes idle.
  h.fleet('idle');
  h.reopen();
  h.stored({seq: 2, role: 'assistant', source_markdown: 'Done: three files.', inserted_at: AT, metadata: {}});
  await pause(300);
  const after = h.view();
  assert.equal(after.working, null, 'the working line is gone once the stream is open again and the bot is idle');
  assert.deepEqual(h.replies(after), ['Done: three files.@2'], 'the stored row is the reply, once');
  assert.deepEqual(nextTurnLive(h), ['Done: three files.@2', 'Hello again.'], 'the next turn\'s first message lands live');
});

test('a turn that ends while the stream is down, the stream opening first: the fleet\'s idle then ends it', async (t) => {
  const h = await harness(t);
  turnThenDrop(h);
  h.reopen();
  // Still Working as far as the page knows: the turn may run on, so the line stays.
  assert.equal(h.line(h.view()), 'Listing the folder', 'the line stays while the bot is still said Working');
  h.stored({seq: 2, role: 'assistant', source_markdown: 'Done: three files.', inserted_at: AT, metadata: {}});
  const asked = h.streams.length;
  h.fleet('idle');
  await pause(300);
  const after = h.view();
  assert.equal(after.working, null, 'the bot going idle with nothing of the turn heard since the drop ends it');
  assert.equal(h.streams.length, asked + 1, 'the stored rows are asked for once more, as at a tail\'s end');
  assert.deepEqual(nextTurnLive(h), ['Done: three files.@2', 'Hello again.'], 'the next turn\'s first message lands live');
});

test('control: a turn that goes on after the drop keeps its line, and ends as before', async (t) => {
  const h = await harness(t);
  turnThenDrop(h);
  h.reopen();
  h.say('text_delta', {native: {delta: 'Still going.'}});
  // Heard again: an idle now is the usual race with turn_completed, not a missed end.
  h.fleet('idle');
  assert.notEqual(h.view().working, null, 'the line stays: the stream heard the turn after the drop');
  h.say('turn_completed');
  await pause(300);
  assert.equal(h.view().working, null, 'turn_completed ends it');
});

test('control: a bot never said Working is not judged, so a stand-in fleet that stays idle leaves the line and the ask up', async (t) => {
  const h = await harness(t);
  h.fleet('idle');
  h.say('turn_started');
  h.say('approval_requested', {approval_id: 'ap-1', native: {tool_name: 'Bash', input: {command: 'pwd'}}});
  h.drop();
  h.reopen();
  h.fleet('idle');
  await pause(300);
  const after = h.view();
  assert.notEqual(after.working, null, 'the line stays');
  assert.equal(after.ask?.id, 'ap-1', 'the ask stays');
});

// ── The stream is still down when the bot goes idle: the turn is over, but its answer has not come. ──
// Before, the page ended the turn there and then: the line went, and with a first message of the turn on the
// page the status said "Ada replied", up to half a minute before the answer could come.

const says = (h) => statusLine('Ada', {ask: h.ask, working: h.working, bubbles: h.bubbles, live: true, openedAt: 0, turned: true});
const answer = (h, seq, text) => h.stored({seq, role: 'assistant', source_markdown: text, inserted_at: AT, metadata: {}});
// A turn that says a first message, then drops.
function saidThenDrop(h) {
  h.fleet('working');
  h.say('turn_started');
  h.say('item_started', {native: {params: {item: {type: 'text'}}}});
  h.say('text_delta', {native: {delta: 'Let me look.'}});
  h.textEnds();
  h.drop();
}

test('the bot goes idle while the stream is down: nothing says it replied until the answer is there', async (t) => {
  const h = await harness(t);
  saidThenDrop(h);
  h.fleet('idle');
  await pause(300);
  const down = h.view();
  assert.notEqual(h.line(down), null, 'the line stays while the answer has not come');
  assert.equal(says(down), 'Ada is working');
  h.reopen();
  await pause(300);
  assert.equal(says(h.view()), 'Ada is working', 'open again, the rows still on their way');
  answer(h, 2, 'Done: three files.');
  await pause(300);
  const after = h.view();
  assert.equal(after.working, null);
  assert.equal(h.replies(after).at(-1), 'Done: three files.@2');
  assert.equal(says(after), 'Ada replied');
});

test('two drops in the same turn, the bot idle in the second', async (t) => {
  const h = await harness(t);
  turnThenDrop(h);
  h.reopen();
  h.say('text_delta', {native: {delta: 'Half'}});
  h.drop();
  h.fleet('idle');
  await pause(300);
  assert.notEqual(h.line(h.view()), null, 'the line stays through the second drop');
  h.reopen();
  h.drop();
  h.reopen();
  answer(h, 2, 'Half and whole.');
  await pause(300);
  const after = h.view();
  assert.equal(after.working, null);
  assert.deepEqual(h.replies(after), ['Half and whole.@2']);
  assert.deepEqual(nextTurnLive(h), ['Half and whole.@2', 'Hello again.']);
});

test('a drop that never comes back: after five tries the line goes, nothing says it replied, and Listen again brings the answer', async (t) => {
  const h = await harness(t);
  saidThenDrop(h);
  t.mock.timers.enable({apis: ['setTimeout']});
  h.fleet('idle');
  h.shut();
  for (const s of [1, 2, 4, 8, 16]) { t.mock.timers.tick(s * 1000); h.shut(); }
  t.mock.timers.tick(1000);
  const gone = h.view();
  assert.equal(gone.stopped, true, 'five tries, then it stops');
  assert.ok(!gone.working || gone.working.held, 'no working line for a bot that is idle');
  assert.equal(says(gone), '', 'and nobody says it replied');
  gone.listen();
  h.reopen();
  answer(h, 2, 'Done: three files.');
  h.view();
  for (const ms of [20, 100, 140]) t.mock.timers.tick(ms);
  const after = h.view();
  assert.equal(after.working, null);
  assert.equal(h.replies(after).at(-1), 'Done: three files.@2');
  assert.equal(says(after), 'Ada replied');
});

test('a drop that never comes back, and the bot starts anew after the stop: the line is there again', async (t) => {
  const h = await harness(t);
  saidThenDrop(h);
  t.mock.timers.enable({apis: ['setTimeout']});
  h.shut();
  for (const s of [1, 2, 4, 8, 16]) { t.mock.timers.tick(s * 1000); h.shut(); }
  assert.notEqual(h.line(h.view()), null, 'still Working: the line stays');
  h.fleet('idle');
  assert.equal(says(h.view()), '');
  h.fleet('working');
  const on = h.view();
  assert.equal(on.working.held, false);
  assert.equal(says(on), 'Ada is working');
});

test('the turn is stopped during the drop, with no answer: the line goes soon after the stream is back', async (t) => {
  const h = await harness(t);
  turnThenDrop(h);
  h.fleet('idle');
  t.mock.timers.enable({apis: ['setTimeout']});
  h.reopen();
  t.mock.timers.tick(1000);
  assert.notEqual(h.line(h.view()), null);
  t.mock.timers.tick(1100);
  t.mock.timers.tick(100);
  t.mock.timers.tick(140);
  assert.equal(h.view().working, null);
  assert.deepEqual(nextTurnLive(h), ['Hello again.']);
});

test('another conversation picked during the drop: nothing of the first comes with it', async (t) => {
  const h = await harness(t);
  turnThenDrop(h);
  h.fleet('idle');
  h.reopen(); // waiting for the answer
  h.pick('other');
  const other = h.view();
  assert.equal(other.working, null);
  assert.deepEqual(other.bubbles, []);
  await pause(2300);
  assert.equal(h.view().working, null);
  assert.equal(h.view().error, null);
});

test('a question waiting through the drop stays, and one the bot no longer waits for goes', async (t) => {
  const h = await harness(t);
  h.fleet('working');
  h.say('turn_started');
  h.say('approval_requested', {approval_id: 'ap-1', native: {tool_name: 'Bash', input: {command: 'pwd'}}});
  h.fleet('blocked');
  h.drop();
  await pause(50);
  assert.equal(h.view().ask?.id, 'ap-1', 'it stays through the drop');
  h.reopen();
  await pause(300);
  const back = h.view();
  assert.equal(back.ask?.id, 'ap-1', 'and after it');
  assert.notEqual(back.working, null);
  h.drop();
  h.fleet('idle');
  assert.equal(h.view().ask, null, 'the bot is idle: there is nothing to answer');
});

test('a new turn begun during the drop: both answers land whole, once each, and the line goes with the second', async (t) => {
  const h = await harness(t);
  turnThenDrop(h);
  h.fleet('idle');
  h.fleet('working');
  h.reopen();
  answer(h, 2, 'The first.');
  await pause(300);
  assert.notEqual(h.line(h.view()), null, 'the second turn goes on');
  h.say('text_delta', {native: {delta: 'nd.'}});
  h.textEnds();
  h.say('turn_completed');
  answer(h, 4, 'The second.');
  h.fleet('idle');
  await pause(300);
  const after = h.view();
  assert.equal(after.working, null);
  assert.deepEqual(h.replies(after), ['The first.@2', 'The second.@4']);
});

test('a page opened in the middle of an answer, then a drop in which it ends: the line goes and the answer is there', async (t) => {
  const h = await harness(t);
  h.fleet('working');
  h.say('text_delta', {native: {delta: 'the rest'}});
  h.view();
  assert.equal(h.line(h.view()), 'Typing…');
  h.drop();
  h.fleet('idle');
  h.reopen();
  answer(h, 2, 'The start and the rest.');
  await pause(300);
  const after = h.view();
  assert.equal(after.working, null);
  assert.deepEqual(h.replies(after), ['The start and the rest.@2']);
});

test('the turn before it was heard live and is stored first: the line waits for this turn\'s own answer', async (t) => {
  const h = await harness(t);
  assert.deepEqual(nextTurnLive(h), ['Hello again.']);
  h.say('turn_completed');
  await pause(300);
  turnThenDropAfter(h, ['Hello again.']);
  h.fleet('idle');
  h.reopen();
  answer(h, 2, 'Hello again.');
  h.stored({seq: 3, role: 'user', source_markdown: 'And now?', inserted_at: AT, metadata: {}});
  await pause(300);
  assert.equal(says(h.view()), 'Ada is working');
  answer(h, 4, 'Now this.');
  await pause(300);
  const after = h.view();
  assert.equal(after.working, null);
  assert.deepEqual(h.replies(after), ['Hello again.@2', 'Now this.@4']);
});

// ── What was heard before the drop is not shown again with the stored answer (stored-row.ts unheard). ──
const TOOL = {native: {params: {item: {type: 'tool_use', name: 'Bash', input: {command: 'ls', description: 'Listing the folder'}}}}};
const message = (h, words) => { h.say('item_started', {native: {params: {item: {type: 'text'}}}}); h.say('text_delta', {native: {delta: words}}); h.textEnds(); };

for (const [what, before, whole, shows] of [
  ['one message', (h) => message(h, 'Let me look.'), 'Let me look.\n\nDone.', ['Let me look.@2', 'Done.@2']],
  ['two messages', (h) => (message(h, 'Let me look.'), message(h, 'Found it.')), 'Let me look.\n\nFound it.\n\nDone.', ['Let me look.@2', 'Found it.@2', 'Done.@2']],
  ['two messages with a tool between them', (h) => (message(h, 'Let me look.'), h.say('item_started', TOOL), message(h, 'Found it.'), h.say('item_started', TOOL)), 'Let me look.\n\nFound it.\n\nDone.', ['Let me look.@2', 'Found it.@2', 'Done.@2']],
  ['a message and half of the next', (h) => (message(h, 'Let me look.'), h.say('item_started', {native: {params: {item: {type: 'text'}}}}), h.say('text_delta', {native: {delta: 'Found'}})), 'Let me look.\n\nFound it.', ['Let me look.@2', 'Found it.@2']],
]) for (const back of ['the stream is back', 'Listen again']) test(`${what} before the drop, ${back}: each part stands there once, in order`, async (t) => {
  const h = await harness(t);
  h.fleet('working');
  h.say('turn_started');
  before(h);
  if (back === 'Listen again') {
    t.mock.timers.enable({apis: ['setTimeout']});
    h.shut();
    for (const s of [1, 2, 4, 8, 16]) { t.mock.timers.tick(s * 1000); h.shut(); }
    h.view().listen();
  } else h.drop();
  h.fleet('idle');
  h.reopen();
  answer(h, 2, whole);
  h.view();
  if (back === 'Listen again') for (const ms of [20, 100, 140]) t.mock.timers.tick(ms);
  else await pause(300);
  const after = h.view();
  assert.deepEqual(h.replies(after), shows);
  assert.equal(after.working, null);
  assert.deepEqual(nextTurnLive(h), [...shows, 'Hello again.']);
});
