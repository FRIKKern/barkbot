// Run the reload dots with the same seen times two windows share, without focusing this one.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { REACT } from './lib/conversation-hook.mjs';

const hooks = registerHooks({
  resolve: (name, context, next) => next(name === 'react' ? 'data:text/javascript,' + encodeURIComponent(REACT) : name, context),
});
const { render, reset } = await import('react');
const { useKeptUnread, markBotSeen, botSeenAt } = await import('../app/src/chat/unread-kept.ts');
hooks.deregister();

const reply = (ms) => ({ at: new Date(ms).toISOString() });
function page(t) {
  const store = new Map();
  const localStorage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  globalThis.window = Object.assign(new EventTarget(), { localStorage });
  t.after(() => { reset(); delete globalThis.window; });
  markBotSeen('Ada', 1000);
  markBotSeen('Cy', 1000);
  const rows = { Ada: reply(2000), Cy: reply(3000) };
  const opened = {};
  const draw = (open = 'Bea') => render(() => useKeptUnread(open, rows, [], opened));
  draw();
  assert.deepEqual(draw(), ['Ada', 'Cy']);
  const readElsewhere = (id, at) => {
    markBotSeen(id, at);
    const key = 'barkbot.botSeen.' + id;
    window.dispatchEvent(Object.assign(new Event('storage'), { key, newValue: localStorage.getItem(key), storageArea: localStorage }));
  };
  return { draw, readElsewhere };
}

test('reading Ada in another window clears only her restored dot without focus', (t) => {
  const { draw, readElsewhere } = page(t);
  readElsewhere('Ada', 2000);
  assert.deepEqual(draw(), ['Cy']);
  assert.equal(botSeenAt('Cy'), 1000);
  readElsewhere('Cy', 4000);
  assert.deepEqual(draw(), []);
  assert.equal(botSeenAt('Cy'), 4000);
});

test('an older read leaves the newer reply marked until it is opened or the window gets focus', (t) => {
  const { draw, readElsewhere } = page(t);
  readElsewhere('Ada', 1900);
  assert.deepEqual(draw(), ['Ada', 'Cy']);
  assert.deepEqual(draw('Ada'), ['Cy']);
  assert.equal(botSeenAt('Ada') >= 2000, true);
  window.dispatchEvent(new Event('focus'));
  assert.deepEqual(draw(), []);
});
