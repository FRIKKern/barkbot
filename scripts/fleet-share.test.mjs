// The stream of the bots' states, shared between tabs (app/src/chat/fleet-share.ts). With Web Locks one tab opens it for all;
// a browser that has no locks, or refuses them (site data blocked), opens one in each tab, so a bot's tile is live there too.
// Node only: stand-in locks, channels and streams, and as many tabs as the test asks for.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({ resolve: (name, context, next) => next(context.parentURL?.includes('/app/src/') && name.startsWith('./') && !name.endsWith('.ts') ? `${name}.ts` : name, context) });
const { shareFleet } = await import('../app/src/chat/fleet-share.ts');

const settle = async () => { for (let i = 0; i < 20; i++) await null; };
const refusal = () => Object.assign(new Error('Access to the LockManager is denied in this context.'), { name: 'SecurityError' });

/** A browser. `locks` is what navigator.locks is there: 'work', or what a refusing one does. */
function browser(t, locks) {
  const streams = [], queue = [], channels = new Set(), late = [];
  const next = () => { // one lock: the first in the line holds it until its callback's promise is over
    const first = queue[0];
    if (!first || first.held) return;
    first.held = true;
    Promise.resolve(first.run({ name: first.name })).then((v) => { queue.shift(); first.ok(v); next(); }, first.no);
  };
  const manager = {
    request: (name, { signal }, run) => {
      if (locks === 'throws') throw refusal();
      if (locks === 'refuses') return Promise.reject(refusal());
      return new Promise((ok, no) => {
        const one = { name, run, ok, no, held: false };
        signal.addEventListener('abort', () => { if (one.held) return; const i = queue.indexOf(one); if (i >= 0) queue.splice(i, 1); no(signal.reason); });
        if (locks === 'refuses late') return void late.push(() => no(refusal()));
        queue.push(one);
        queueMicrotask(next);
      });
    },
  };
  const was = Object.fromEntries(['navigator', 'BroadcastChannel', 'EventSource'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  const set = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  set('navigator', locks === 'missing' ? {} : locks === 'denies the name' ? { get locks() { throw refusal(); } } : { locks: manager });
  set('BroadcastChannel', class {
    constructor(name) { if (locks === 'no channel') throw refusal(); this.name = name; channels.add(this); }
    postMessage(data) { for (const c of channels) if (c !== this && c.name === this.name) queueMicrotask(() => channels.has(c) && c.onmessage?.({ data })); }
    close() { channels.delete(this); }
  });
  set('EventSource', class extends EventTarget {
    constructor(url) { super(); this.url = url; this.readyState = 1; streams.push(this); }
    close() { this.readyState = 2; }
  });
  t.after(() => { for (const [k, d] of Object.entries(was)) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; });
  const open = () => streams.filter((s) => s.readyState !== 2);
  const tab = () => {
    const fleet = shareFleet('/api/chat/events'), told = [];
    for (const kind of ['snapshot', 'state']) fleet.addEventListener(kind, (e) => told.push(`${kind} ${e.data}`));
    return { fleet, told };
  };
  /** Barkpark says it once on each stream that is open, and the tabs tell each other. */
  const say = async (kind, data) => { for (const s of open()) s.dispatchEvent(new MessageEvent(kind, { data: JSON.stringify(data) })); await settle(); };
  return { tab, open, say, streams, refuseNow: () => late.splice(0).forEach((f) => f()) };
}
const WORKING = { session_id: 'bea', agent_state: 'working' };
const TOLD = `state ${JSON.stringify(WORKING)}`;

for (const how of ['missing', 'denies the name', 'throws', 'refuses', 'refuses late', 'no channel']) {
  test(`Web Locks: ${how}. Each tab opens its own stream and hears a bot start working, once`, async (t) => {
    const b = browser(t, how), tabs = [b.tab(), b.tab()];
    await settle();
    if (how === 'refuses late') { assert.equal(b.open().length, 0, 'not yet answered'); b.refuseNow(); await settle(); }
    // A browser with locks and no channel is the one case that never got as far as asking for the lock.
    assert.equal(b.open().length, 2, 'one stream a tab');
    await b.say('state', WORKING);
    assert.deepEqual(tabs.map((x) => x.told), [[TOLD], [TOLD]]);
    tabs[0].fleet.close();
    assert.equal(b.open().length, 1, 'and it closes with its tab');
    await b.say('state', WORKING);
    assert.deepEqual(tabs[1].told, [TOLD, TOLD]);
  });
}

test('refused locks: a stream that is shut for good tells the page, which opens another', async (t) => {
  const b = browser(t, 'refuses'), { fleet } = b.tab();
  let failed = 0;
  fleet.onerror = () => failed++;
  await settle();
  b.streams[0].readyState = 2;
  b.streams[0].onerror(new Event('error'));
  assert.deepEqual([failed, fleet.readyState], [1, 2]);
  b.tab();
  await settle();
  assert.equal(b.open().length, 1);
});

test('refused after the page has let go of it: nothing is opened', async (t) => {
  const b = browser(t, 'refuses late'), { fleet } = b.tab();
  await settle();
  fleet.close();
  b.refuseNow();
  await settle();
  assert.equal(b.streams.length, 0);
});

test('control: with working locks three tabs share one stream, and it moves when the tab that holds it closes', async (t) => {
  const b = browser(t, 'work'), tabs = [b.tab(), b.tab(), b.tab()];
  await settle();
  assert.equal(b.streams.length, 1);
  await b.say('state', WORKING);
  assert.deepEqual(tabs.map((x) => x.told), [[TOLD], [TOLD], [TOLD]]);
  tabs[0].fleet.close();
  await settle();
  assert.deepEqual([b.streams.length, b.open().length], [2, 1], 'the next in line opened one, and only that');
  await b.say('state', WORKING);
  assert.deepEqual(tabs.map((x) => x.told.length), [1, 2, 2]);
  // One that waited and closes was never holding it: nothing moves.
  tabs[2].fleet.close();
  await settle();
  assert.deepEqual([b.streams.length, b.open().length], [2, 1]);
});

test('control: with working locks a tab that comes later is told how things stand by the one that has the stream', async (t) => {
  const b = browser(t, 'work');
  b.tab();
  await settle();
  await b.say('snapshot', { sessions: [WORKING] });
  const later = b.tab();
  await settle();
  assert.equal(b.streams.length, 1);
  assert.equal(later.told.length, 1);
  assert.match(later.told[0], /^snapshot .*"bea".*working/);
});
