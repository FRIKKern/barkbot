// What the keep-words checks do before they press Enter (lib/keep-words.mjs, go and reloadNow): they wait for the bot's own
// live box. The server draws the same header and box first, and an Enter there sends nothing.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { hands } from './lib/keep-words.mjs';

const ADA = { name: 'Ada', id: 'ada' };
const real = Object.fromEntries(['document', 'window', 'location'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
afterEach(() => { for (const [k, d] of Object.entries(real)) d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k]; });

/** A page whose header stands from the start. Time is counted, not waited; the box is taken at `takenAt`, as `bot`'s. */
function page({ takenAt, bot = ADA.id }) {
  let now = 0;
  const box = { innerText: '', dataset: { bot }, get barkbotTaken() { return now >= takenAt || undefined; } };
  const one = { '.prompt': box, '.convo-head [role=heading]': { textContent: ADA.name } };
  const set = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  set('document', { querySelector: (s) => one[s] ?? null, querySelectorAll: () => [] });
  set('window', { dispatchEvent: () => true });
  set('location', { search: '?bot=' + ADA.id });
  const until = async (ready, ms, what) => { for (const end = now + ms; ; now += 50) { if (await ready()) return; if (now >= end) throw new Error('timed out: ' + what); } };
  const rule = { ev: async (f, ...a) => f(...a), open: async () => {}, reload: async () => {}, base: '', until, wait: async (ms) => { now += ms; }, page: { send: async () => {}, on: () => {} }, stub: {} };
  return { ...hands(rule), box, now: () => now };
}

for (const way of ['go', 'reloadNow']) {
  test(`${way}: a box the page takes late is waited for`, async () => {
    const p = page({ takenAt: 3000 });
    await p[way](ADA);
    assert.equal(p.box.barkbotTaken, true);
  });
  test(`${way}: a box live at once costs no more than before`, async () => {
    const p = page({ takenAt: 0 });
    await p[way](ADA);
    assert.equal(p.now(), 800);
  });
  test(`${way}: a box never taken, or another bot's, is red and says so`, async () => {
    await assert.rejects(page({ takenAt: Infinity })[way](ADA), /Ada's own box live/);
    await assert.rejects(page({ takenAt: 0, bot: 'bea' })[way](ADA), /Ada's own box live/);
  });
}
