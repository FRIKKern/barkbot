// The rule find-modal (scripts/lib/find-modal.mjs) presses Command+F when the open text reader hears it, however slow the Mac: the
// reader is drawn first, listens a moment later, and its text comes later still. Node only: the page is played here, one
// reading at a time, with no browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findModal } from './lib/find-modal.mjs';

/** The rule against a page whose reader listens `listens` readings after it is drawn, and has its text `text` readings after. */
async function run(t, { listens = 0, text = 0 }) {
  const was = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { platform: 'MacIntel' } });
  t.after(() => { delete globalThis.window; delete globalThis.document; if (was) Object.defineProperty(globalThis, 'navigator', was); else delete globalThis.navigator; });
  let since = null, bar = false, find = false; // readings since the reader was drawn, or null: no reader
  const hears = () => since !== null && since >= listens, has = () => since !== null && since >= text;
  const card = { getBoundingClientRect: () => ({ x: 0, y: 0, width: 10, height: 10 }) }, close = { click: () => { since = null; find = false; } };
  const reader = { hasAttribute: () => false, querySelector: (q) => (q === '.reader-text' && has() ? {} : null) }, behind = { hasAttribute: (a) => a === 'inert' && hears() };
  const DRAWN = { '.turn-attached .file-card': () => card, '.find-bar': () => bar && {}, '[role="dialog"].text-reader': () => since !== null && reader, '.text-reader .reader-find': () => find && {}, '.text-reader [aria-label="Close"]': () => since !== null && close };
  globalThis.document = { get body() { return { children: since === null ? [behind] : [behind, reader] }; }, querySelector: (q) => { assert.ok(q in DRAWN, `the page is asked for ${q}`); return DRAWN[q]() || null; } };
  globalThis.window = new EventTarget();
  const f = (then) => (e) => { if (e.key === 'f') then(e); };
  window.addEventListener('keydown', f((e) => { if (since === null) { e.preventDefault(); bar = true; } })); // FindBar
  let own = false;
  const presses = [], checks = [];
  await findModal({
    check: (what, ok, detail) => checks.push([ok, detail]), precondition: (what, ok) => assert.ok(ok, what),
    ev: async (read) => { if (since !== null) since++; return read(); }, open: async () => {}, base: '', session: 's',
    until: async (ok, ms, what) => { for (let at = 0; at < ms; at += 200) if (await ok()) return; throw new Error(`timed out waiting for ${what}`); },
    stub: { pictures: new Map() }, click: async () => { since = 0; },
    page: { send: async (_, { type, key }) => {
      if (type !== 'rawKeyDown') return;
      if (key === 'Escape') return void (bar = false);
      presses.push(since !== null);
      // The reader's own listener comes after the rule's.
      if (!own) { own = true; window.addEventListener('keydown', f((e) => { if (hears() && has()) { e.preventDefault(); find = true; } })); }
      window.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key }));
    } },
  });
  return { presses, checks };
}
for (const [what, slow] of [['at once', {}], ['20 readings after it is drawn', { listens: 20 }], ['at once, and its text comes 30 readings later', { text: 30 }]])
  test(`the reader listens ${what}: Command+F is pressed once over it, and is heard`, async (t) => {
    const { presses, checks } = await run(t, slow);
    assert.deepEqual([presses, checks.map(([ok]) => ok)], [[true, false], [true, true]], JSON.stringify(checks));
  });
test('control: a reader that never listens is a red that says so', async (t) => {
  const { checks: [[ok, detail]] } = await run(t, { listens: Infinity });
  assert.deepEqual([ok, detail.hears], [false, false]);
});
