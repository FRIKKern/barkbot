// Two copies of notify.ts, with separate hooks and shared locks. Each query sees
// the locks at the time of the call, even if its answer comes back much later.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import test from 'node:test';
import { setImmediate as drain } from 'node:timers/promises';
import { runInNewContext } from 'node:vm';

const source = stripTypeScriptTypes(readFileSync(new URL('../app/src/chat/notify.ts', import.meta.url), 'utf8'))
  .replace(/^import .*|^export /gm, '');
const same = (s) => s;

function pair(t) {
  const held = new Set(), channels = new Set(), sent = [];
  const locks = {
    async request(name, run) {
      await Promise.resolve();
      held.add(name);
      try { await run(); } finally { held.delete(name); }
    },
    async query() { return { held: [...held].map((name) => ({ name })) }; },
  };
  class Channel {
    constructor(name) { this.name = name; channels.add(this); }
    postMessage(data) {
      sent.push({ data, locks: [...held] });
      for (const c of channels) if (c !== this && c.name === this.name) queueMicrotask(() => c.onmessage?.({ data }));
    }
    close() { channels.delete(this); }
  }

  function tab(focused) {
    const window = new EventTarget(), document = new EventTarget(), notes = [], effects = [];
    document.hasFocus = () => focused;
    document.hidden = false;
    class Notification {
      static permission = 'granted';
      constructor(title, { tag, body }) {
        this.record = { title, tag, body, closes: 0 };
        notes.push(this.record);
      }
      close() { this.record.closes++; }
    }
    const ref = { current: null };
    let index;
    function useEffect(start, deps) {
      const i = index++, old = effects[i];
      if (old && deps.every((v, j) => old.deps[j] === v)) return;
      old?.stop?.();
      effects[i] = { deps, stop: start() };
    }
    const api = runInNewContext(source + '\n;({useFront, notifyReply, notifyAsk, notifyWaiting})', {
      window, document, navigator: { locks }, Notification, BroadcastChannel: Channel,
      useEffect, useRef: () => ref, plainText: same, plainLine: same, oneLine: same,
    });
    t.after(() => { for (const effect of effects) effect.stop?.(); });
    const pick = (id) => { index = 0; api.useFront(id); };
    pick('a');
    return {
      ...api, notes, pick,
      blur() { focused = false; window.dispatchEvent(new Event('blur')); },
      reply(id, name, body) { api.notifyReply(id, name, body, () => {}); },
    };
  }
  const a = tab(false), b = tab(true);
  t.after(() => assert.equal(channels.size, 0));
  return { a, b, locks, sent };
}

test('reading Bea in B closes only her open reply in A, once', async (t) => {
  const { a, b, sent } = pair(t);
  await drain();
  a.reply('b', 'Bea', 'Ready');
  a.reply('c', 'Cal', 'Done');
  await drain();
  const closes = () => a.notes.map((n) => n.closes);
  assert.deepEqual(closes(), [0, 0]);
  b.pick('b');
  await drain();
  assert.deepEqual(closes(), [1, 0]);
  assert.deepEqual(sent.map((m) => m.data), ['a', 'b']);
  assert.ok(sent.every((m) => m.locks.some((name) => name.endsWith(' ' + m.data))));
  b.pick('a');
  await drain();
  a.reply('b', 'Bea', 'More');
  await drain();
  assert.deepEqual(closes(), [1, 0, 0]);
});

test('an ask and a fleet waiting alert stay open when their bot is picked', async (t) => {
  const { a, b } = pair(t);
  await drain();
  a.notifyAsk('b', 'Bea', { what: 'Continue?' }, () => {});
  a.notifyWaiting('c', 'Cal', () => {});
  await drain();
  b.pick('b');
  await drain();
  b.pick('c');
  await drain();
  assert.deepEqual(a.notes.map((n) => n.closes), [0, 0]);
});

test('a late lock answer cannot close a newer reply for the same bot', async (t) => {
  const { a, b, locks } = pair(t);
  await drain();
  a.reply('b', 'Bea', 'First');
  await drain();
  const query = locks.query, pause = Promise.withResolvers();
  locks.query = async () => { const snapshot = query(); await pause.promise; return snapshot; };
  b.pick('b');
  await drain();
  locks.query = query;
  b.pick('a');
  await drain();
  a.reply('b', 'Bea', 'Next');
  await drain();
  pause.resolve();
  await drain();
  assert.deepEqual(a.notes.map((n) => [n.body, n.closes]), [['First', 0], ['Next', 0]]);
});

test('losing focus before the lock is granted sends nothing for Bea', async (t) => {
  const { a, b, sent } = pair(t);
  await drain();
  a.reply('b', 'Bea', 'Ready');
  await drain();
  b.pick('b');
  b.blur();
  await drain();
  assert.ok(!sent.some((m) => m.data === 'b'));
  assert.deepEqual(a.notes.map((n) => n.closes), [0]);
});
