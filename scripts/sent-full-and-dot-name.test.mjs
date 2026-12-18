// Two edge cases in pure-Node helpers. Node only: no browser.
//
// 1. Prompt's sent history (app/src/chat/sent-history.ts) with storage that reads but will not write
//    (full, or a browser that refuses writes only): the newest send was kept in the page's copy, but
//    the next read took the older list still in storage, so Up never showed what was just sent.
// 2. Library's Download all ZIP names (app/src/chat/library-download.ts zipNames): a file named "."
//    went in as the entry ".", which unpacks as the folder itself, so the file was lost.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addSent, sentList } from '../app/src/chat/sent-history.ts';
import { zipNames } from '../app/src/chat/library-download.ts';

// A stand-in localStorage: `writes` false makes setItem throw as a full store does; getItem still reads.
function storage(seed = {}) {
  const items = new Map(Object.entries(seed));
  const s = {
    writes: true,
    getItem: (k) => (items.has(k) ? items.get(k) : null),
    setItem: (k, v) => {
      if (!s.writes) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      items.set(k, String(v));
    },
    removeItem: (k) => void items.delete(k),
    items,
  };
  return s;
}
// Puts `store` on globalThis.window for one test, and takes it off after.
function useStorage(t, store) {
  globalThis.window = { localStorage: store };
  t.after(() => { delete globalThis.window; });
}

test('a send storage will not keep is still the newest on Up', (t) => {
  const store = storage({ 'barkbot.sent.full-bot': JSON.stringify(['older']) });
  store.writes = false;
  useStorage(t, store);
  addSent('full-bot', 'just sent');
  assert.deepEqual(sentList('full-bot'), ['older', 'just sent']);
  addSent('full-bot', 'and this');
  assert.deepEqual(sentList('full-bot'), ['older', 'just sent', 'and this']);
  // Storage still holds the older list: nothing was written.
  assert.equal(store.getItem('barkbot.sent.full-bot'), JSON.stringify(['older']));
});

test('once storage keeps a write again, it is read from storage (and another tab’s sends with it)', (t) => {
  const store = storage({ 'barkbot.sent.back-bot': JSON.stringify(['one']) });
  useStorage(t, store);
  store.writes = false;
  addSent('back-bot', 'two');
  store.writes = true;
  addSent('back-bot', 'three');
  assert.equal(store.getItem('barkbot.sent.back-bot'), JSON.stringify(['one', 'two', 'three']));
  // Another tab adds one: this tab reads it, as it did before any write failed.
  store.items.set('barkbot.sent.back-bot', JSON.stringify(['one', 'two', 'three', 'other tab']));
  assert.deepEqual(sentList('back-bot'), ['one', 'two', 'three', 'other tab']);
});

test('storage that works keeps the list as before', (t) => {
  const store = storage();
  useStorage(t, store);
  addSent('ok-bot', 'a');
  addSent('ok-bot', 'a');
  addSent('ok-bot', 'b');
  assert.deepEqual(sentList('ok-bot'), ['a', 'b']);
  assert.equal(store.getItem('barkbot.sent.ok-bot'), JSON.stringify(['a', 'b']));
});

test('a file named "." goes into the ZIP as a file, not as the folder', () => {
  assert.deepEqual(zipNames(['.']), ['file']);
  assert.deepEqual(zipNames(['.', 'file', 'notes.txt']), ['file', 'file (2)', 'notes.txt']);
  // Unchanged: ".." and longer runs were already a dash, and a name with a dot in it stays.
  assert.deepEqual(zipNames(['..', '.hidden', 'a.b']), ['-', '.hidden', 'a.b']);
});
