// A Text size picked in one window is on in the others too, and Settings says so there (app/src/chat/text-size.ts), as a Theme is.
// Each "window" is a fresh import of the module with a page of its own, over one browser storage. Node only: no browser. That
// a real page hears it and draws it: scripts/lib/text-size.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (f) => readFileSync(new URL(`../app/src/${f}`, import.meta.url), 'utf8');
let opened = 0;
/** One browser with `n` windows. The module reads `window` and `document` as it runs, so each window's are put in place while it does. */
async function windows(n) {
  const data = new Map(), all = [];
  for (let i = 0; i < n; i++) {
    const at = new Map(), page = new EventTarget();
    page.localStorage = {
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => {
        data.set(k, String(v));
        for (const w of all) if (w.page !== page) w.in(() => w.page.dispatchEvent(Object.assign(new Event('storage'), { key: k, newValue: String(v) })));
      },
    };
    const html = { setAttribute: (k, v) => at.set(k, v), removeAttribute: (k) => at.delete(k) };
    const w = {
      page,
      in(f) {
        const was = [globalThis.window, globalThis.document];
        Object.assign(globalThis, { window: page, document: { documentElement: html } });
        try { return f(); } finally { [globalThis.window, globalThis.document] = was; }
      },
      get size() { return at.get('data-text') ?? 'default'; },
      m: await import(`../app/src/chat/text-size.ts?window=${++opened}`),
    };
    all.push(w);
  }
  return { all, data };
}

test('Large picked in one window is on in the other at once, and Settings there is told; Default takes it off again', async () => {
  const { all: [a, b] } = await windows(2), says = [];
  b.in(() => b.m.followTextSize()); // the page's own (routes/__root.tsx)
  const leave = b.in(() => b.m.followTextSize(() => says.push(b.m.readTextSize()))); // Settings' row
  a.in(() => a.m.pickTextSize('large'));
  assert.deepEqual([a.size, b.size, says], ['large', 'large', ['large']]);
  a.in(() => a.m.pickTextSize('small'));
  a.in(() => a.m.pickTextSize('default'));
  assert.deepEqual([a.size, b.size, says], ['default', 'default', ['large', 'small', 'default']]);
  leave(); // Settings closed: the page still follows
  a.in(() => a.m.pickTextSize('large'));
  assert.deepEqual([b.size, says.length], ['large', 3]);
});

test('another choice kept in the browser changes no size; storage emptied there puts Default on here', async () => {
  const { all: [a, b], data } = await windows(2);
  b.in(() => b.m.followTextSize());
  a.in(() => a.m.pickTextSize('large'));
  let told = 0;
  b.in(() => b.m.followTextSize(() => told++));
  a.in(() => a.page.localStorage.setItem('barkbot.theme', 'light'));
  assert.deepEqual([b.size, told], ['large', 0]);
  data.clear();
  b.in(() => b.page.dispatchEvent(Object.assign(new Event('storage'), { key: null, newValue: null })));
  assert.deepEqual([b.size, told], ['default', 1]);
});

test('the page follows it wherever it is, and so does Settings', () => {
  assert.match(read('routes/__root.tsx'), /useEffect\(\(\) => followTextSize\(\), \[\]\)/);
  assert.match(read('components/overlays/Settings.tsx'), /useEffect\(\(\) => followTextSize\(\(\) => setSize\(readTextSize\(\)\)\), \[\]\)/);
});
