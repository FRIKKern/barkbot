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

// Let the real useFleet open a stream per page and read the very flag FleetNote reads.
// Each import gets its own page's flag. The clock and the interruption are ours.
const hooks = 'data:text/javascript,' + encodeURIComponent(`
  export const stops = [];
  export const useEffect = start => stops.push(start());
  export const states = [];
  export const useState = initial => {
    const i = states.push(initial) - 1;
    return [initial, change => { states[i] = change(states[i]); }];
  };
  export const useCallback = f => f;
  export const useSyncExternalStore = (_, get) => get();
`);
registerHooks({ resolve: (name, context, next) => next(name === 'react' && context.parentURL?.includes('/useFleet.ts?') ? hooks : name, context) });

async function fleetPages(t, locks) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const b = browser(t, locks), { stops, states } = await import(hooks);
  Object.assign(EventSource, { CONNECTING: 0, OPEN: 1, CLOSED: 2 });
  globalThis.window = new EventTarget();
  globalThis.document = new EventTarget();
  t.after(() => {
    for (const stop of stops.splice(0)) stop();
    states.length = 0;
    delete globalThis.window;
    delete globalThis.document;
  });
  const pages = [];
  const join = async () => {
    const page = await import(`../app/src/chat/useFleet.ts?${encodeURIComponent(t.name)}-${pages.length}`);
    page.useFleet();
    pages.push(page.useFleetDown);
    await settle();
  };
  const line = (expected, why) => assert.deepEqual(pages.map((down) => down()), expected, why);
  await join();
  const snapshot = async (row = WORKING) => {
    for (const s of b.open()) s.readyState = EventSource.OPEN;
    await b.say('snapshot', { sessions: [row] });
  };
  const drop = async () => {
    for (const s of b.open()) {
      s.readyState = EventSource.CONNECTING;
      s.onerror(new Event('error'));
    }
    await settle();
  };
  const resume = async () => {
    for (const s of b.open()) {
      s.readyState = EventSource.OPEN;
      s.dispatchEvent(new Event('open'));
    }
    await settle();
  };
  return { b, states, stops, pages, join, line, snapshot, drop, resume };
}

for (const locks of ['missing', 'work']) test(`a browser retry lasting three seconds warns every tab until a fresh snapshot (locks: ${locks})`, async (t) => {
  const { b, states, pages, join, line, snapshot, drop } = await fleetPages(t, locks);
  if (locks === 'work') await join();
  const yes = pages.map(() => true), no = pages.map(() => false);
  await snapshot();
  await drop();
  t.mock.timers.tick(2500);
  await snapshot();
  t.mock.timers.tick(3000);
  line(no, 'a short drop stays quiet');
  await drop();
  t.mock.timers.tick(2000);
  await drop();
  t.mock.timers.tick(999);
  line(no, 'not yet three seconds');
  t.mock.timers.tick(1);
  line(yes, 'Working can be stale while the browser reconnects');
  if (locks === 'work') {
    await join();
    line([true, true, false], 'the last known snapshot is no proof of recovery');
    t.mock.timers.tick(3000);
    line([true, true, true], 'a tab joining during the drop hears about it too');
  }
  assert.deepEqual(b.open(), [b.streams[0]], 'the browser still owns the one retry');
  const bea = () => states.map((state) => state?.rows.get('bea'));
  assert.deepEqual(bea(), pages.map(() => 'working'), 'all tabs have the last known state');
  await snapshot({ ...WORKING, agent_state: 'idle' });
  line(pages.map(() => false), 'the next snapshot clears every line');
  assert.deepEqual(bea(), pages.map(() => 'idle'), 'all tabs see the new state');
});

// A current Last-Event-ID can leave the resumed stream silent, or bring only a later state.
for (const locks of ['missing', 'work']) {
  for (const how of ['short', 'long', 'state only']) {
    test(`browser retry without a snapshot: ${how} (locks: ${locks})`, async (t) => {
      const { b, states, pages, join, line, snapshot, drop, resume } = await fleetPages(t, locks);
      await join();
      await snapshot();
      assert.equal(b.open().length, locks === 'work' ? 1 : 2);
      await drop();
      if (locks === 'work') await join();
      const short = how === 'short';
      t.mock.timers.tick(short ? 1000 : 3100);
      line(pages.map(() => !short), 'only a long drop shows the line');
      await resume();
      if (how === 'state only') await b.say('state', { ...WORKING, agent_state: 'idle' });
      line(pages.map(() => false), 'the resumed stream clears every line without a snapshot');
      assert.deepEqual(states.map((s) => s?.rows.get('bea')), pages.map(() => how === 'state only' ? 'idle' : 'working'));
      if (locks === 'work') await join();
      t.mock.timers.tick(3000);
      line(pages.map(() => false), 'no stale timer or retry notice after recovery');
    });
  }
}

test('a new lock holder carries the drop until its own stream opens', async (t) => {
  const { b, stops, join, line, snapshot, drop, resume } = await fleetPages(t, 'work');
  await join();
  await join();
  await snapshot();
  await drop();
  t.mock.timers.tick(2000);
  stops.shift()();
  await settle();
  assert.deepEqual(b.open(), [b.streams[1]], 'the second tab took over');
  await join();
  t.mock.timers.tick(1000);
  line([false, true, true, false], 'the waiting tabs keep their original timers');
  t.mock.timers.tick(2000);
  line([false, true, true, true], 'the new holder tells a late tab about the drop');
  await resume();
  line([false, false, false, false], 'the first open after handover clears every line');
});
