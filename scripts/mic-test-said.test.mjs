// Settings > General's Microphone Test (micRun.ts, drawn by MicTest.tsx), driven with a stand-in
// microphone and clock. Node only: starts no browser and asks for no real microphone.
//
//   a  no certainty after a maybe-landed action: an answer the browser gives after Stop says nothing
//   b  no stale answer over newer state: an older Test's answer never lands on a newer one
//   c  no writes from a closed Settings: nothing is shown or said once the run is let go
//   d  one message per step, the same answer twice said twice; a double click acts once;
//      a Stop that lands after the ten seconds ended does not start another test
//   e  no focus moves at all: Test and Stop are one button, so the focus stays on it
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { HEARS, LISTENING, MIC_IDLE, REFUSED, SILENT, heldKey, micRun } from '../app/src/components/overlays/micRun.ts';

const settle = () => new Promise((resolve) => setImmediate(resolve));
const refused = () => new DOMException('denied', 'NotAllowedError');

function rig({ devices = [] } = {}) {
  const asks = [];
  const views = [];
  const said = [];
  const every = new Map();
  const after = new Map();
  let id = 0;
  let loud = 0;
  const audio = { opened: 0, closed: 0 };
  const stream = (label, readyState) => {
    const track = Object.assign(new EventTarget(), {
      label, readyState, stopped: false, stops: 0,
      stop() { this.stopped = true; this.stops++; this.readyState = 'ended'; },
      lose() { this.readyState = 'ended'; this.dispatchEvent(new Event('ended')); },
    });
    return { track, getTracks: () => [track], getAudioTracks: () => [track] };
  };
  const media = {
    getUserMedia: () => new Promise((resolve, reject) => asks.push({ resolve, reject })),
    enumerateDevices: typeof devices === 'function' ? devices : async () => devices,
  };
  const deps = {
    media: () => media,
    audio: () => {
      audio.opened++;
      return {
        resume: async () => {},
        close: async () => { audio.closed++; },
        createAnalyser: () => ({ fftSize: 0, getFloatTimeDomainData: (buf) => buf.fill(loud) }),
        createMediaStreamSource: () => ({ connect() {} }),
      };
    },
    every: (fn) => (every.set(++id, fn), id),
    after: (fn) => (after.set(++id, fn), id),
    stopEvery: (k) => every.delete(k),
    stopAfter: (k) => after.delete(k),
  };
  const run = micRun((v) => views.push(v), (s) => said.push(s), deps);
  return {
    run, asks, views, said, every, after, audio,
    view: () => views.at(-1) ?? MIC_IDLE,
    words: () => said.filter(Boolean).map((s) => s.text),
    grant: async (at, label = 'MacBook Pro Microphone', readyState = 'live') => {
      const s = stream(label, readyState);
      asks[at].resolve(s);
      await settle();
      return s.track;
    },
    refuse: async (at) => {
      asks[at].reject(refused());
      await settle();
    },
    hear: (level) => { loud = level; for (const fn of every.values()) fn(); },
    tenSeconds: () => { for (const fn of [...after.values()]) fn(); },
  };
}

const lost = 'The microphone is no longer available. Check the input in System Settings > Sound.';

function firstPress(r) {
  assert.equal(r.asks.length, 0);
  assert.deepEqual(r.view(), { phase: 'idle', level: 0, line: null, name: null });
  r.run.press('test');
  assert.equal(r.view().phase, 'asking');
  assert.equal(r.asks.length, 1);
}

function released(r, track, graphs) {
  assert.equal(track.stops, 1);
  assert.equal(getEventListeners(track, 'ended').length, 0);
  assert.deepEqual(r.audio, { opened: graphs, closed: graphs });
  assert.equal(r.every.size, 0);
  assert.equal(r.after.size, 0);
}

test('losing the microphone overrides earlier sound immediately and leaves the next test alone', async () => {
  const r = rig();
  try {
    firstPress(r);
    const track = await r.grant(0, 'Desk Mic');
    assert.equal(r.view().phase, 'listening');
    assert.deepEqual(r.words(), [LISTENING]);
    assert.equal(r.every.size, 1);
    assert.equal(r.after.size, 1);
    const [tick] = r.every.values();
    const [timeout] = r.after.values();
    r.hear(0.1);
    assert.ok(r.view().level > 0.4);
    assert.equal(track.stops, 0);
    assert.deepEqual(r.audio, { opened: 1, closed: 0 });
    track.lose();
    assert.deepEqual(r.view(), { ...MIC_IDLE, line: lost });
    assert.deepEqual(r.words(), [LISTENING, lost]);
    released(r, track, 1);

    timeout();
    assert.deepEqual(r.words(), [LISTENING, lost]);
    assert.deepEqual(r.view(), { ...MIC_IDLE, line: lost });
    r.run.press('test');
    assert.equal(r.view().phase, 'asking');
    assert.equal(r.view().line, null);
    assert.equal(r.said.at(-1), null);
    const next = await r.grant(1, 'New Mic');
    assert.equal(r.view().phase, 'listening');
    const shown = r.views.length;
    // Deliver even the old callbacks the clock was told to cancel.
    track.lose();
    tick();
    timeout();
    assert.equal(r.views.length, shown);
    assert.equal(next.stops, 0);
    assert.equal(r.after.size, 1);
    r.hear(0);
    r.tenSeconds();
    const silent = SILENT.replace('came in', 'came in from New Mic');
    assert.equal(r.view().line, silent);
    assert.deepEqual(r.words(), [LISTENING, lost, LISTENING, silent]);
    assert.equal(track.stops, 1);
    released(r, next, 2);
  } finally {
    r.run.dispose();
  }
});

test('a microphone already ended at grant says so without starting to listen', async () => {
  const r = rig();
  try {
    firstPress(r);
    const track = await r.grant(0, 'Desk Mic', 'ended');
    assert.deepEqual(r.view(), { ...MIC_IDLE, line: lost });
    assert.deepEqual(r.words(), [lost]);
    released(r, track, 0);
  } finally {
    r.run.dispose();
  }
});

for (const end of ['Stop', 'timeout']) test(`a live microphone still reports sound on ${end}`, async () => {
  const r = rig();
  try {
    firstPress(r);
    const track = await r.grant(0, 'Desk Mic');
    r.hear(0.1);
    assert.ok(r.view().level > 0.4);
    assert.equal(r.after.size, 1);
    assert.deepEqual(r.words(), [LISTENING]);
    assert.equal(r.view().phase, 'listening');
    if (end === 'Stop') r.run.press('stop');
    else r.tenSeconds();
    assert.equal(r.view().phase, 'idle');
    assert.equal(r.view().line, `${HEARS} on Desk Mic`);
    assert.deepEqual(r.words(), [LISTENING, `${HEARS} on Desk Mic`]);
    released(r, track, 1);
  } finally {
    r.run.dispose();
  }
});

test('d: each step says its words once, and the same answer twice is two messages', async () => {
  const r = rig();
  r.run.press('test', 1);
  await r.refuse(0);
  r.run.press('test', 1);
  await r.refuse(1);
  assert.deepEqual(r.words(), [REFUSED, REFUSED]);
  const [first, second] = r.said.filter(Boolean);
  assert.notEqual(first.n, second.n, 'a repeat is a new message, so a screen reader says it again');
  // Each Test empties the region first, so the last answer is not read as this one's.
  assert.deepEqual(r.said.map((s) => s && s.text), [null, REFUSED, null, REFUSED]);

  r.run.press('test', 1);
  await r.grant(2);
  assert.equal(r.view().phase, 'listening');
  r.hear(0.3);
  r.tenSeconds();
  assert.deepEqual(r.words().slice(2), [LISTENING, `${HEARS} on MacBook Pro Microphone`]);
  assert.equal(r.view().line, `${HEARS} on MacBook Pro Microphone`);
});

test('d: a double click on Test starts the test once and does not stop it', async () => {
  const r = rig();
  r.run.press('test', 1);
  // The button now reads Stop; the double click's second click lands on it.
  r.run.press('stop', 2);
  assert.equal(r.view().phase, 'asking');
  assert.equal(r.asks.length, 1);
  await r.grant(0);
  assert.equal(r.view().phase, 'listening');
});

test('d: a double click on Stop stops the test once and does not start another', async () => {
  const r = rig();
  r.run.press('test', 1);
  await r.grant(0);
  r.run.press('stop', 1);
  r.run.press('test', 2);
  assert.equal(r.view().phase, 'idle');
  assert.equal(r.asks.length, 1);
  assert.deepEqual(r.words(), [LISTENING, `${SILENT.replace('came in', 'came in from MacBook Pro Microphone')}`]);
});

test('d: a Stop that lands just after the ten seconds ended starts no new test and says nothing more', async () => {
  const r = rig();
  try {
    r.run.press('test', 1);
    const track = await r.grant(0);
    assert.equal(r.view().phase, 'listening');
    assert.equal(r.after.size, 1);
    r.tenSeconds();
    const result = r.view();
    assert.match(result.line, /^No sound came in/);
    assert.deepEqual(r.words(), [LISTENING, result.line]);
    const messages = r.said.length;
    // The button still read Stop when it was pressed.
    r.run.press('stop', 1);
    assert.equal(r.asks.length, 1);
    assert.equal(r.view().phase, 'idle');
    assert.equal(r.words().length, 2);
    assert.equal(r.view(), result);
    assert.equal(r.said.length, messages);
    released(r, track, 1);
  } finally {
    r.run.dispose();
  }
});

test('a: an answer the browser gives after Stop says nothing about the microphone', async () => {
  const r = rig();
  r.run.press('test', 1);
  r.run.press('stop', 1);
  await r.refuse(0);
  assert.deepEqual(r.words(), []);
  assert.equal(r.view().line, null);
  assert.equal(r.view().phase, 'idle');

  r.run.press('test', 1);
  r.run.press('stop', 1);
  const track = await r.grant(1);
  assert.equal(track.stopped, true, 'a late grant is let go at once');
  assert.equal(r.view().name, null, 'the row does not name an input the test never listened to');
  assert.deepEqual(r.words(), []);
});

test('b: an older Test\'s answer never lands on a newer one', async () => {
  const r = rig();
  r.run.press('test', 1);
  r.run.press('stop', 1);
  r.run.press('test', 1);
  const old = await r.grant(0);
  assert.equal(old.stopped, true);
  assert.equal(r.view().phase, 'asking', 'the newer Test is still waiting on the browser');
  await r.refuse(1);
  assert.deepEqual(r.words(), [REFUSED]);

  r.run.press('test', 1);
  r.run.press('stop', 1);
  r.run.press('test', 1);
  await r.grant(3, 'USB Microphone');
  await r.refuse(2);
  assert.equal(r.view().phase, 'listening');
  assert.equal(r.view().name, 'USB Microphone');
  assert.deepEqual(r.words().slice(1), [LISTENING]);
});

test('c: once Settings closes nothing is shown or said, and nothing keeps running', async () => {
  const asking = rig();
  asking.run.press('test', 1);
  const shown = asking.views.length;
  const spoken = asking.said.length;
  asking.run.dispose();
  const track = await asking.grant(0);
  assert.equal(track.stopped, true);
  assert.equal(asking.views.length, shown);
  assert.equal(asking.said.length, spoken);

  // A track with no label waits for the browser's device list: closing first drops that answer too.
  let listed;
  const listening = rig({ devices: () => new Promise((resolve) => { listed = resolve; }) });
  listening.run.press('test', 1);
  await listening.grant(0, '');
  assert.equal(listening.view().phase, 'listening');
  assert.ok(listed, 'the browser was asked for its device list');
  const before = listening.views.length;
  listening.run.dispose();
  listed([{ kind: 'audioinput', deviceId: 'default', label: 'Default - Studio Display Microphone' }]);
  await settle();
  assert.equal(listening.every.size, 0, 'the level meter stopped');
  assert.equal(listening.after.size, 0, 'the ten-second end will not fire');
  assert.equal(listening.views.length, before, 'the input\'s name is not written into a closed Settings');
});

test('c: left open, the unlabelled track is named once the browser lists it', async () => {
  const r = rig({ devices: [{ kind: 'audioinput', deviceId: 'default', label: 'Default - Studio Display Microphone' }] });
  r.run.press('test', 1);
  await r.grant(0, '');
  assert.equal(r.view().name, 'Studio Display Microphone');
});

test('d: Enter held on Test counts once; Space presses on release', () => {
  assert.equal(heldKey({ repeat: false, key: 'Enter' }), false);
  assert.equal(heldKey({ repeat: true, key: 'Enter' }), true);
  assert.equal(heldKey({ repeat: true, key: ' ' }), true);
  assert.equal(heldKey({ repeat: true, key: 'Tab' }), false);
});

test('d and e: MicTest has one status region, there before its words, and moves no focus', () => {
  const tsx = readFileSync(new URL('../app/src/components/overlays/MicTest.tsx', import.meta.url), 'utf8');
  const run = readFileSync(new URL('../app/src/components/overlays/micRun.ts', import.meta.url), 'utf8');
  const markup = tsx.slice(tsx.indexOf('return ('));
  assert.equal(markup.match(/role="status"/g)?.length, 1, 'one region says the words, so they are heard once');
  const region = markup.indexOf('role="status"');
  const shownOnly = markup.indexOf("(phase === 'listening' || line) &&");
  assert.ok(region > 0 && shownOnly > region, 'the region is drawn before, not inside, the block that comes and goes');
  assert.match(markup, /<span key=\{said\.n\}>/, 'each message is its own keyed span');
  assert.match(markup, /className="set-mic-line" aria-hidden="true"/, 'the visible line is for the eye; the region says it');
  // A standalone click still sends the current phase's action and the click count.
  // A matching release sends the original action instead (exercised on the page in mic-test.mjs).
  assert.match(tsx, /const action = phase === 'idle' \? 'test' : 'stop'/);
  assert.match(markup, /onPointerDown=\{[^}]*pointer\.current = \{action, released: false/);
  assert.match(markup, /onKeyDown=\{[^}]*if \(heldKey\(e\)\) e\.preventDefault\(\)\s+else if \(e\.key === ' '\) space\.current = \{action, released: false/);
  const click = markup.match(/onClick=\{[^}]*?(const native = [\s\S]*?)\}\}/)?.[1];
  assert.equal(click?.trim().replace(/\s+/g, ' '), [
    'const native = e.nativeEvent as PointerEvent',
    'const delayedTap = !!tap.current && (native?.pointerId === undefined || native.pointerId === tap.current.id)',
    'const press = e.detail === 0 ? space : delayedTap ? tap : pointer',
    'const as = press.current?.released ? press.current.action : action',
    'if (press.current?.released) {',
    'window.clearTimeout(timers.current.get(press.current))',
    'timers.current.delete(press.current)',
    'press.current = null',
    '}',
    'run.current?.press(as, e.detail)',
  ].join(' '));
  for (const src of [tsx, run]) assert.doesNotMatch(src, /\.focus\(/);
});
