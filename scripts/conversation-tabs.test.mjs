// One real useConversation with the other tabs' locks in the test's hands.
// The browser rule exercises the actual arbitration and a send end to end.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { harness, AT } from './lib/conversation-hook.mjs';
import { clock } from './lib/home-page.mjs';

const flush = () => new Promise((ok) => setImmediate(ok));
const tab = (i) => 'barkbot.conversation peer-' + i;
const row = (seq, role, source_markdown) => ({ seq, role, source_markdown, inserted_at: AT, metadata: {} });
async function scenario(t, run) {
  const globals = ['navigator', 'BroadcastChannel', 'performance'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  const set = (k, value) => Object.defineProperty(globalThis, k, { configurable: true, value });
  const held = new Set([tab(1), tab(2), tab(3)]), watchers = new Map();
  let channel, h, release, delay = false, deny = false;
  const locks = {
    async query() {
      if (deny) throw new Error('no snapshot');
      const snapshot = { held: [...held].map((name) => ({ name, mode: 'exclusive' })) };
      if (delay) {
        delay = false;
        await new Promise((ok) => { release = ok; });
      }
      return snapshot;
    },
    async request(name, options, grant) {
      if (options.mode === 'shared') {
        if (held.has(name)) await new Promise((ok) => {
          watchers.set(name, ok);
          options.signal.addEventListener('abort', ok, { once: true });
        });
        if (!options.signal.aborted) return grant({ name, mode: 'shared' });
        return;
      }
      if (held.has(name)) return grant(null);
      held.add(name);
      try { return await grant({ name, mode: 'exclusive' }); }
      finally { held.delete(name); }
    },
  };
  const tick = clock(t, Date.parse(AT));
  const hide = (hidden) => {
    Object.assign(document, { hidden, visibilityState: hidden ? 'hidden' : 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  };
  const announce = () => channel?.onmessage?.({ data: null });
  const active = () => h.streams.filter((s) => s.onopen && s.readyState !== 2).length;
  const shown = () => { h.view(); return h.view(); };
  try {
    set('navigator', { locks });
    set('BroadcastChannel', class { constructor() { channel = this; } postMessage() {} close() { channel = null; } });
    h = await harness(t, { auto: false });
    set('performance', { now: () => Date.now() });
    h.fleet('idle');
    h.reopen();
    h.stored(row(1, 'user', 'First'));
    h.stored(row(2, 'assistant', 'Old'));
    shown();
    tick(3100);
    assert.equal(shown().stored, 'known');
    hide(true);
    await flush();
    assert.equal(active(), 1, 'hidden with three other conversations');
    const join = async (i = 4) => { held.add(tab(i)); announce(); await flush(); };
    const crash = async (i) => { held.delete(tab(i)); watchers.get(tab(i))?.(); await flush(); };
    const stale = async (f) => {
      delay = true;
      try { await join(); f(); }
      finally { release?.(); await flush(); }
    };
    await run({ h, held, hide, join, crash, stale, tick, active, shown, refuse: () => { deny = true; announce(); } });
  } finally {
    release?.();
    h?.pick(null);
    await flush();
    for (const [k, descriptor] of globals) {
      if (descriptor) Object.defineProperty(globalThis, k, descriptor);
      else delete globalThis[k];
    }
  }
}

test('a count that comes after showing cannot close a visible tab, and a crash needs no goodbye', (t) =>
  scenario(t, async ({ h, active, stale, hide, crash, tick, shown }) => {
    await stale(() => hide(false));
    assert.equal(active(), 1);
    hide(true);
    await flush();
    assert.equal(active(), 0, 'five, hidden and idle');
    tick(90000);
    assert.equal(shown().error, null);
    assert.equal(h.streams.length, 1, 'no retry while paused');
    await crash(2);
    assert.equal(active(), 1, 'four again, still hidden');
    h.reopen();
    tick(3100);
    assert.deepEqual(shown().bubbles.map((b) => b.text), ['First', 'Old']);
  }));

test('one other tab already at rest, a sixth joins, then a refused count keeps the stream', (t) =>
  scenario(t, async ({ held, join, active, refuse }) => {
    held.add('barkbot.rest 5');
    await join();
    assert.equal(active(), 1);
    await join(5);
    assert.equal(active(), 0, 'the sixth gives up one more place');
    assert.ok(held.has('barkbot.rest 6'));
    refuse();
    await flush();
    assert.equal(active(), 1);
    assert.ok(!held.has('barkbot.rest 6'));
  }));

test('a file on its way holds the stream until the upload is answered', (t) =>
  scenario(t, async ({ h, join, active, shown }) => {
    const was = h.transport.upload;
    let finish, sent;
    try {
      h.transport.upload = () => new Promise((ok) => { finish = () => ok({ refused: 'not accepted' }); });
      sent = shown().send('With a file', [{ file: true, name: 'note.txt', data: 'YQ==' }]);
      assert.ok(finish, 'the upload is in progress');
      await join();
      assert.equal(active(), 1);
    } finally {
      h.transport.upload = was;
      finish?.();
      await sent;
    }
    await join(5);
    assert.equal(active(), 0, 'only after the file was refused');
  }));

test('both a send on the wire and a send taken but still waiting for its turn keep listening', (t) =>
  scenario(t, async ({ h, join, active, shown, tick }) => {
    const was = h.transport.send;
    let take, sent;
    try {
      h.transport.send = () => new Promise((ok) => { take = () => ok({ accepted: true }); });
      sent = shown().send('Still here');
      await flush();
      assert.ok(take && shown().turn().going);
      await join();
      assert.equal(active(), 1);
    } finally {
      h.transport.send = was;
      take?.();
      await sent;
    }
    assert.ok(shown().turn().sentAt && !shown().turn().going);
    await join(5);
    assert.equal(active(), 1);
    h.say('turn_started');
    shown();
    h.say('turn_completed');
    tick(500);
    shown();
    await flush();
    assert.equal(active(), 0, 'only after the turn ends');
  }));

test('a live turn and its question outrank a late count, then a new stored ask wakes the hidden page once', (t) =>
  scenario(t, async ({ h, stale, active, tick, shown }) => {
    await stale(() => h.say('turn_started'));
    h.say('approval_requested', { approval_id: 'a', native: { tool_name: 'Bash', input: { command: 'example' } } });
    assert.equal(shown().ask.id, 'a');
    assert.equal(active(), 1);
    h.say('turn_completed');
    tick(500);
    shown();
    await flush();
    assert.equal(active(), 0, 'now idle');
    h.keep({ ...row(3, 'approval', 'Write'), metadata: { request_id: 'b', tool_name: 'Write', input: { file_path: 'note' }, approval_status: 'pending' } });
    h.fleet('blocked');
    assert.equal(active(), 1);
    h.reopen();
    tick(3100);
    const after = shown();
    assert.equal(after.ask.id, 'b');
    assert.equal(after.ask.recovered, true);
    assert.equal(active(), 1);
    assert.deepEqual(after.bubbles.map((b) => b.text), ['First', 'Old']);
  }));

test('when the fleet wakes a tab mid-answer, the stored reply replaces the tail exactly once', (t) =>
  scenario(t, async ({ h, join, active, tick, shown }) => {
    await join();
    assert.equal(active(), 0, 'idle before the remote turn');
    h.keep(row(3, 'user', 'Next'));
    h.fleet('working');
    assert.equal(active(), 1);
    h.reopen();
    h.say('text_delta', { native: { delta: 'end.' } });
    h.textEnds();
    tick(30);
    assert.deepEqual(h.replies(shown()), ['Old@2']);
    h.keep(row(4, 'assistant', 'The whole end.'));
    h.say('turn_completed');
    h.fleet('idle');
    const read = h.streams.at(-1);
    assert.ok(!read.onopen && read.readyState !== 2, 'a separate read of stored rows');
    read.readyState = 1;
    for (const r of h.db) read.dispatchEvent(h.row(r));
    tick(100);
    assert.deepEqual(shown().bubbles.map((b) => b.text), ['First', 'Old', 'Next', 'The whole end.']);
  }));
