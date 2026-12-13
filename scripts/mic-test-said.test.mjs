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
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { HEARS, LISTENING, REFUSED, SILENT, heldKey, micRun } from '../app/src/components/overlays/micRun.ts';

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
  const stream = (label) => {
    const track = { label, stopped: false, stop() { this.stopped = true; } };
    return { track, getTracks: () => [track], getAudioTracks: () => [track] };
  };
  const media = {
    getUserMedia: () => new Promise((resolve, reject) => asks.push({ resolve, reject })),
    enumerateDevices: typeof devices === 'function' ? devices : async () => devices,
  };
  const deps = {
    media: () => media,
    audio: () => ({
      resume: async () => {},
      close: async () => {},
      createAnalyser: () => ({ fftSize: 0, getFloatTimeDomainData: (buf) => buf.fill(loud) }),
      createMediaStreamSource: () => ({ connect() {} }),
    }),
    every: (fn) => (every.set(++id, fn), id),
    after: (fn) => (after.set(++id, fn), id),
    stopEvery: (k) => every.delete(k),
    stopAfter: (k) => after.delete(k),
  };
  const run = micRun((v) => views.push(v), (s) => said.push(s), deps);
  return {
    run, asks, views, said, every, after,
    view: () => views.at(-1),
    words: () => said.filter(Boolean).map((s) => s.text),
    grant: async (at, label = 'MacBook Pro Microphone') => {
      const s = stream(label);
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
  r.run.press('test', 1);
  await r.grant(0);
  r.tenSeconds();
  // The button still read Stop when it was pressed.
  r.run.press('stop', 1);
  assert.equal(r.asks.length, 1);
  assert.equal(r.view().phase, 'idle');
  assert.equal(r.words().length, 2);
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
  listening.asks[0].resolve({ getTracks: () => [], getAudioTracks: () => [{ label: '' }] });
  await settle();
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
  r.asks[0].resolve({ getTracks: () => [], getAudioTracks: () => [{ label: '' }] });
  await settle();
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
  assert.match(markup, /onClick=\{\(e\) => run\.current\?\.press\(phase === 'idle' \? 'test' : 'stop', e\.detail\)\}/);
  for (const src of [tsx, run]) assert.doesNotMatch(src, /\.focus\(/);
});
