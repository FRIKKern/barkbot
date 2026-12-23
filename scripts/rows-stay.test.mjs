// The rows of a long conversation are the same bubbles from drawing to drawing (app/src/chat/useConversation.ts): the page
// draws a row again when its bubble is another object (Transcript.tsx `made`), so one that makes them anew draws them all, a
// second at a time for 2,000. React takes over a page from the server at its lowest priority, and what an effect sets as it
// mounts has that priority: it waits, and till its turn comes React works out each state that has such an update again, from
// it on, on every drawing. Node only: a stand-in React with that rule of React's (its updateReducer), no browser, no Barkpark.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AT, REACT, harness} from './lib/conversation-hook.mjs';

const swap = (s, a, b) => { assert.equal(s.split(a).length, 2, `the stand-in React has once: ${a}`); return s.replace(a, () => b); };
const STATE = `
  let mounted = false, mounting = false, idle = false
  // What waited has its turn.
  export const rested = () => { idle = true }
  export function useState(initial) {
    const i = index++
    if (!(i in slots)) { const box = {base: typeof initial === 'function' ? initial() : initial, queue: []}; box.set = (v) => { box.queue.push({v, late: mounting}) }; slots[i] = box }
    const box = slots[i]
    let value = box.base, base, left = null
    for (const u of box.queue) {
      if (u.late && !idle) { if (!left) base = value, left = []; left.push(u); continue }
      if (left) left.push({v: u.v, late: false})
      value = typeof u.v === 'function' ? u.v(value) : u.v
    }
    box.base = left ? base : value
    box.queue = left ?? []
    return [value, box.set]
  }
`;
const from = REACT.indexOf('  export function useState'), to = REACT.indexOf('  export function useRef');
let react = REACT.slice(0, from) + STATE + REACT.slice(to);
react = swap(react, 'for (const run of effects) run(); return out', 'mounting = !mounted; for (const run of effects) run(); mounting = false; mounted = true; return out');
react = swap(react, 's?.cleanup?.(); slots = [] }', 's?.cleanup?.(); slots = []; mounted = idle = false }');

const row = (seq) => ({seq, role: seq % 2 ? 'user' : 'assistant', source_markdown: `row ${seq}`, inserted_at: AT, metadata: {}});
const open = async (t, rows) => {
  const h = await harness(t, {react, auto: false}), main = h.streams[0];
  main.readyState = 1; main.onopen();
  for (let i = 1; i <= rows; i++) main.dispatchEvent(h.row(row(i)));
  return h;
};

test('rows that are drawn stay the same bubbles while what the page set as it mounted still waits', async (t) => {
  const h = await open(t, 600), {rested} = await import('react');
  let was = h.view().bubbles;
  assert.equal(was.length, 600);
  for (const [what, act] of [['a turn begins', () => h.say('turn_started')], ['it ends', () => h.say('turn_completed')], ['nothing', () => {}], ['what waited has its turn', rested]]) {
    act();
    const now = h.view().bubbles;
    assert.equal(now.filter((b, i) => b !== was[i]).length, 0, `${what}: no row is another bubble`);
    was = now;
  }
});

test('another conversation still opens empty, and has its own rows alone', async (t) => {
  const h = await open(t, 4);
  assert.equal(h.view().bubbles.length, 4);
  h.pick('another');
  assert.deepEqual(h.view().bubbles, []);
  const main = h.streams.findLast((s) => s.onopen);
  main.readyState = 1; main.onopen(); main.dispatchEvent(h.row(row(9)));
  assert.deepEqual(h.view().bubbles.map((b) => b.text), ['row 9']);
});

// Heard live only: no stored row ever drew the list, so the answer's own way in has to say that there is something in it.
test('an answer heard live, with no stored row, and another conversation picked: it opens empty', async (t) => {
  const h = await harness(t, {react, auto: false}), main = h.streams[0];
  main.readyState = 1; main.onopen();
  h.say('turn_started'); h.say('text_delta', {native: {delta: 'Hello.'}}); h.textEnds();
  assert.deepEqual(h.view().bubbles.map((b) => b.text), ['Hello.']);
  h.pick('another');
  assert.deepEqual(h.view().bubbles, []);
});

// ── The working line's time, and the tools, on a page whose first updates still wait: React works them out again on every drawing. ──
test('the working line counts from when it was put up, however often the page is drawn before that has its turn', async (t) => {
  t.mock.timers.enable({apis: ['setTimeout', 'Date'], now: Date.parse(AT)});
  const h = await open(t, 1), began = Date.now();
  h.say('turn_started');
  assert.equal(h.view().working.since, began);
  for (const ms of [4000, 8000]) { t.mock.timers.tick(ms); assert.equal(h.view().working.since, began, `${ms / 1000} s on`); }
  // The same where the line says something from the start.
  h.say('turn_completed'); t.mock.timers.tick(1000);
  const next = Date.now();
  h.say('item_started', {native: {params: {item: {type: 'tool_use', id: 'x', name: 'LS', input: {}}}}});
  t.mock.timers.tick(5000);
  assert.equal(h.view().working.since, next);
});

test('the list of tools stays the same one from drawing to drawing, and another conversation starts with none', async (t) => {
  const h = await open(t, 1);
  const none = h.view().tools;
  h.say('turn_started');
  assert.equal(h.view().tools, none, 'empty, it is not made anew');
  h.say('item_started', {native: {params: {item: {type: 'tool_use', id: 'x', name: 'LS', input: {}}}}});
  const one = h.view().tools;
  assert.deepEqual(one.map((x) => x.name), ['LS']);
  h.view(); assert.equal(h.view().tools, one);
  h.pick('another');
  assert.deepEqual(h.view().tools, []);
});
