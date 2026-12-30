// Settings > General's Theme and Text size say what the page shows, also when the browser keeps nothing: its storage is full, or
// refused (app/src/chat/theme.ts and text-size.ts). Before, the page took the pick, and the row, drawn again, said the old one.
// The two modules over one stand-in storage with two windows, then the real rows with a stand-in React (lib/drawn-overlay.mjs).
// Node only: no browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { overlays } from './lib/drawn-overlay.mjs';

// `old`, `pick` and `other` are three different picks, `none` what is read when nothing was picked; `shows` is what stands on <html>
// for each (the computer is in dark mode). `called` is the pick's name in Settings.
const ROWS = [
  { row: 'Theme', file: 'theme.ts', key: 'barkbot.theme', on: 'data-theme', does: ['readTheme', 'pickTheme', 'followTheme'],
    old: 'dark', pick: 'light', other: 'system', none: null, shows: { dark: 'dark', light: 'light', system: 'dark' }, called: { dark: 'Dark', light: 'Light' } },
  { row: 'Text size', file: 'text-size.ts', key: 'barkbot.textSize', on: 'data-text', does: ['readTextSize', 'pickTextSize', 'followTextSize'],
    old: 'small', pick: 'large', other: 'default', none: 'default', shows: { small: 'small', large: 'large' }, called: { small: 'Small', large: 'Large' } },
];
const REFUSALS = ['full', 'refused'];

let opened = 0;
/** A window on the browser whose storage is `data`: a page of its own and a fresh copy of the module. `w.fails`: null, 'full' (a write
 *  throws) or 'refused' (the storage itself does). As in a browser, only a write that changes something is heard, and only by the others. */
async function open(r, data, all) {
  const at = new Map(), page = new EventTarget(), w = { fails: null, refusals: 0 };
  const no = (name) => { w.refusals++; throw new DOMException('no', name); };
  const store = {
    getItem: (k) => data.get(k) ?? null,
    setItem(k, v) {
      if (w.fails === 'full') no('QuotaExceededError');
      if (data.get(k) === v) return;
      data.set(k, v);
      for (const x of all) if (x !== w) x.hears(k);
    },
  };
  Object.defineProperty(page, 'localStorage', { get: () => (w.fails === 'refused' ? no('SecurityError') : store) });
  page.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  const document = { documentElement: { setAttribute: (k, v) => at.set(k, v), removeAttribute: (k) => at.delete(k) } };
  const run = (f) => {
    const names = ['window', 'document'], was = names.map((n) => Object.getOwnPropertyDescriptor(globalThis, n));
    Object.assign(globalThis, { window: page, document });
    try { return f(); } finally { names.forEach((n, i) => (was[i] ? Object.defineProperty(globalThis, n, was[i]) : delete globalThis[n])); }
  };
  const m = await import(`../app/src/chat/${r.file}?unkept=${++opened}`), [read, pick, follow] = r.does.map((name) => m[name]);
  Object.assign(w, {
    read: () => run(read), pick: (v) => run(() => pick(v)), follow: (f) => run(() => follow(f)), shown: () => at.get(r.on),
    hears: (key) => run(() => page.dispatchEvent(Object.assign(new Event('storage'), { key }))),
  });
  /** All a step can change here: the refusals so far, what is read, what the page shows, and what the browser keeps. */
  w.stands = () => [w.refusals, w.read(), w.shown(), data.get(r.key)];
  all.push(w);
  return w;
}
const browser = async (r, kept) => {
  const data = new Map(kept ? [[r.key, kept]] : []), all = [];
  return { data, a: await open(r, data, all), b: await open(r, data, all), again: () => open(r, data, all) };
};

test('control: a stand-in window leaves no global behind that was not there before', async () => {
  const there = () => ['window', 'document'].map((n) => Object.hasOwn(globalThis, n)), before = there();
  const { a } = await browser(ROWS[0], null);
  a.pick('light');
  assert.equal(a.shown(), 'light', 'its page was in place');
  assert.deepEqual(there(), before);
});

for (const r of ROWS) {
  for (const fails of REFUSALS) for (const kept of [null, r.old]) test(`${r.row}, storage ${fails}, ${kept ?? 'nothing'} kept before: what is read is the pick the page shows, and the last one`, async () => {
    const { data, a } = await browser(r, kept);
    assert.deepEqual(a.stands(), [0, kept ?? r.none, undefined, kept ?? undefined], 'before the pick');
    a.fails = fails;
    let on; // what the page shows: nothing is put on it yet
    for (const v of [r.pick, r.other, r.pick]) {
      assert.deepEqual([a.shown(), data.get(r.key) ?? null], [on, kept], `right before ${v}`);
      assert.notEqual(a.read(), v, `${v} is not read before it is picked`);
      const before = a.refusals;
      a.pick(v);
      assert.equal(a.refusals, before + 1, 'the browser said no to this one');
      assert.equal(a.shown(), r.shows[v], 'the page shows it');
      assert.equal(a.read(), v, 'and it is what is read');
      assert.equal(data.get(r.key) ?? null, kept, 'nothing new is kept');
      on = r.shows[v];
    }
  });

  test(`${r.row}: a pick that is kept takes the place of one that was not`, async () => {
    const { a } = await browser(r, null);
    a.fails = 'full';
    assert.deepEqual(a.stands(), [0, r.none, undefined, undefined], 'before the first pick');
    a.pick(r.pick);
    a.fails = null;
    assert.deepEqual(a.stands(), [1, r.pick, r.shows[r.pick], undefined], 'the pick that was not kept stands');
    a.pick(r.old);
    assert.deepEqual(a.stands(), [1, r.old, r.shows[r.old], r.old], 'the kept one, with no new refusal');
  });

  test(`${r.row}: a pick in another window wins over one that was not kept, and so does storage emptied there; another key does not`, async () => {
    const { data, a, b } = await browser(r, r.old), says = [];
    a.follow(); // the page's own (routes/__root.tsx)
    a.follow(() => says.push(a.read())); // Settings' row
    a.fails = 'full';
    assert.deepEqual([a.stands(), says], [[0, r.old, undefined, r.old], []], 'before the pick');
    a.pick(r.pick);
    const unkept = [[1, r.pick, r.shows[r.pick], r.old], []];
    assert.deepEqual([a.stands(), says], unkept, 'the pick that was not kept stands');
    assert.equal(b.shown(), undefined, 'nothing is picked in the other window yet');
    b.pick(r.old); // what is kept already: no window hears of it
    assert.deepEqual([b.stands(), a.stands(), says], [[0, r.old, r.shows[r.old], r.old], ...unkept], 'picked there, and not heard here');
    a.hears('barkbot.panelMore');
    assert.deepEqual([a.stands(), says], unkept, 'another key changes nothing');
    b.pick(r.other);
    assert.deepEqual([a.stands(), says], [[1, r.other, r.shows[r.other], r.other], [r.other]], 'the other window wins');
    a.pick(r.pick);
    assert.deepEqual([a.stands(), says], [[2, r.pick, r.shows[r.pick], r.other], [r.other]], 'not kept once more');
    data.clear();
    assert.deepEqual([a.stands(), says], [[2, r.pick, r.shows[r.pick], undefined], [r.other]], 'emptied, and not heard yet');
    a.hears(null);
    assert.deepEqual([a.stands(), says], [[2, r.none, undefined, undefined], [r.other, r.none]], 'emptied storage wins');
  });

  test(`control, ${r.row}: a pick that is kept is read here, in another window and after a reload; one that was not is gone after a reload`, async () => {
    const { a, b, again } = await browser(r, null), says = [];
    b.follow(() => says.push(b.read()));
    const none = [0, r.none, undefined, undefined], old = [0, r.old, r.shows[r.old], r.old];
    assert.deepEqual([a.stands(), b.stands(), says], [none, none, []], 'before the pick');
    a.pick(r.old);
    assert.deepEqual([a.stands(), b.stands(), says], [old, old, [r.old]], 'kept, and heard in the other window');
    a.fails = 'full';
    a.pick(r.pick);
    assert.deepEqual([a.refusals, a.shown()], [1, r.shows[r.pick]]);
    assert.deepEqual([b.stands(), says], [old, [r.old]], 'the other window hears nothing of one that was not kept');
    assert.deepEqual((await again()).stands(), [0, r.old, undefined, r.old], 'a reload reads what was kept');
  });

  // The rows themselves: General is left and opened again, so its rows are made anew.
  for (const fails of [null, 'full']) test(`${fails ? '' : 'control, '}Settings' ${r.row} row, ${fails ? 'nothing can be kept' : 'the pick is kept'}: back on General it says the pick the page shows`, async (t) => {
    const o = await overlays(t), data = new Map([[r.key, r.old]]), at = new Map(), now = { fails: null, refusals: 0 };
    window.localStorage = {
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => { if (now.fails) { now.refusals++; throw new DOMException('no', 'QuotaExceededError'); } data.set(k, v); },
    };
    globalThis.document = Object.create(document, { documentElement: { value: { setAttribute: (k, v) => at.set(k, v), removeAttribute: (k) => at.delete(k) } } });
    const m = await import(`../app/src/chat/${r.file}`); // the copy the rows use
    try {
      const page = await o.mount('Settings.tsx', 'Settings', { page: 'General', prefs: { notify: true }, onPref() {} });
      const list = () => page.find('Theme', 'combobox'), sizes = () => page.all().filter((n) => page.role(n) === 'radio');
      const says = () => (r.row === 'Theme' ? list() && page.words(list()) : sizes().filter((n) => n.props['aria-checked']).map(page.words).join() || undefined);
      const press = (name, role) => { const n = page.find(name, role); assert.ok(n, `${name} is there`); page.press(n); };
      const stands = () => [says(), at.get(r.on), now.refusals, data.get(r.key)];
      const before = [r.called[r.old], undefined, 0, r.old], after = [r.called[r.pick], r.shows[r.pick], fails ? 1 : 0, fails ? r.old : r.pick];
      assert.deepEqual(stands(), before, 'before the pick');
      now.fails = fails;
      if (r.row === 'Theme') press('Theme', 'combobox');
      assert.deepEqual(stands(), before, `right before the press on ${r.called[r.pick]}: nothing is picked, kept, put on the page or refused yet`);
      press(r.called[r.pick], r.row === 'Theme' ? 'option' : 'radio');
      assert.deepEqual(stands(), after, 'picked');
      press('Updates', 'button');
      assert.deepEqual(stands(), [undefined, ...after.slice(1)], 'General is gone, and nothing else changed');
      press('General', 'button');
      assert.deepEqual(stands(), after, 'the row says what the page shows, with no new pick');
    } finally {
      now.fails = null;
      m[r.does[1]](r.old); // kept: the next test's rows start from their own storage
    }
  });
}
