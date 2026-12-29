// The rail's own read, move and storage listener. Each page gets a fresh module and a browser store.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { test } from 'node:test';

const rail = new URL('../app/src/chat/railOrder.ts', import.meta.url);
const source = stripTypeScriptTypes(readFileSync(rail, 'utf8'), { mode: 'transform' });
const react = 'data:text/javascript,' + encodeURIComponent('export const useSyncExternalStore = (_, read) => read();');
registerHooks({
  resolve(from, context, next) {
    if (from === 'react' && context.parentURL?.startsWith(rail.href)) return next(react, context);
    return next(from, context);
  },
  load(url, context, next) {
    return url.startsWith(rail.href) ? { format: 'module', shortCircuit: true, source } : next(url, context);
  },
});

let loads = 0;
async function page(t, order) {
  const { ORDER_KEY, useRailOrder, setRailOrder, arrange } = await import(`${rail.href}?${++loads}`);
  let stored = JSON.stringify(order), hear;
  const store = {
    getItem(key) { assert.equal(key, ORDER_KEY); return stored; },
    setItem(key, value) { assert.equal(key, ORDER_KEY); stored = value; },
  };
  const previous = globalThis.window;
  globalThis.window = { localStorage: store, addEventListener(type, f) { if (type === 'storage') hear = f; } };
  t.after(() => { globalThis.window = previous; });
  return {
    store, move: setRailOrder, read: useRailOrder, kept: () => JSON.parse(stored),
    elsewhere(ids) { stored = JSON.stringify(ids); hear({ key: ORDER_KEY }); },
    show: (ids) => arrange(ids.map((id) => ({ id })), useRailOrder()).map((b) => b.id),
  };
}

for (const [was, expected] of [
  [['Cy', 'Ada', 'Bea'], ['Cy', 'Bea', 'Ada']],
  [['Ada', 'Cy', 'Bea'], ['Bea', 'Ada', 'Cy']],
  [['Ada', 'Cy', 'Dot', 'Bea'], ['Bea', 'Ada', 'Cy', 'Dot']],
  [['Ada', 'Bea'], ['Bea', 'Ada']],
]) {
  test(`moving Bea before Ada keeps the places of bots missing from this page: ${was.join(', ')}`, async (t) => {
    const p = await page(t, was);
    p.move(['Bea', 'Ada']);
    assert.deepEqual(p.kept(), expected);
    assert.deepEqual(p.read(), expected);
    assert.deepEqual(p.show(['New', 'Ada', 'Bea']), ['Bea', 'Ada', 'New']);
  });
}

test('a move follows the order just heard from another tab', async (t) => {
  const p = await page(t, ['Cy', 'Ada', 'Bea']);
  assert.deepEqual(p.read(), ['Cy', 'Ada', 'Bea']);
  p.elsewhere(['Ada', 'Cy', 'Bea']);
  p.move(['Bea', 'Ada']);
  assert.deepEqual(p.kept(), ['Bea', 'Ada', 'Cy']);
});

test('with storage blocked the page still keeps a move and the place of an unseen bot', async (t) => {
  const p = await page(t, []);
  p.store.getItem = p.store.setItem = () => { throw new Error('blocked'); };
  p.move(['Ada', 'Cy', 'Bea']);
  p.move(['Bea', 'Ada']);
  assert.deepEqual(p.read(), ['Bea', 'Ada', 'Cy']);
  assert.deepEqual(p.kept(), []);
});
