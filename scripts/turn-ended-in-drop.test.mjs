// A turn that ends while the conversation's stream is down (app/src/chat/useConversation.ts unseen).
// Barkpark says a turn's events only to the streams open at the time and never replays them: a
// turn_completed said during a drop is heard by no one. Before, the page that opened again kept the
// turn running: the working line stayed up for good (Activity said Working too), and the next turn's
// text was taken for a tail, so none of it landed until that turn's own end. Now the bot's state
// says it: Working in this turn, then idle with nothing of the turn heard since the drop. The turn
// ends there, as turn_completed would, and its stored rows land the reply once.
// Node only: no browser, no Barkpark, no model. The real hook runs with stand-in React.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks, stripTypeScriptTypes} from 'node:module';
import {test} from 'node:test';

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
  let state = null;
  const view = () => {
    for (let n = 0; frames.size && n < 50; n++) { const due = [...frames.values()]; frames.clear(); due.forEach((f) => f(0)); }
    return render(() => useConversation('session', transport, state));
  };
  view();
  // The conversation's own stream: the first one opened. The browser opens it again itself after a drop.
  const main = streams[0];
  const say = (kind, more = {}) => main.dispatchEvent(new MessageEvent('runtime', {data: JSON.stringify({kind, ...more})}));
  const stored = (r) => main.dispatchEvent(new MessageEvent('message', {data: JSON.stringify(r)}));
  const textEnds = () => say('item_completed', {native: {params: {item: {type: 'text'}}}});
  const drop = () => { main.readyState = 0; main.onerror(); };
  const reopen = () => { main.readyState = 1; main.onopen(); };
  const fleet = (s) => { state = s; return view(); };
  const replies = (h) => h.bubbles.filter((b) => b.role === 'assistant' && !b.answered).map((b) => `${b.text}${b.seq === undefined ? '' : `@${b.seq}`}`);
  const line = (h) => (h.working && !h.working.ended && !h.working.leaving ? h.working.label : null);
  reopen();
  stored({seq: 1, role: 'user', source_markdown: 'Tidy the folder', inserted_at: AT, metadata: {}});
  return {view, say, stored, textEnds, drop, reopen, fleet, replies, line, streams, main};
}

// One turn: Working, a tool, then the drop with the line up.
function turnThenDrop(h) {
  h.fleet('working');
  h.say('turn_started');
  h.say('item_started', {native: {params: {item: {type: 'tool_use', name: 'Bash', input: {command: 'ls', description: 'Listing the folder'}}}}});
  const before = h.view();
  assert.equal(h.line(before), 'Listing the folder', 'the working line says the tool before the drop');
  assert.deepEqual(h.replies(before), []);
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
