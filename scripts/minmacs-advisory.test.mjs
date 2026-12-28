// Pure Node. The host has already checked sharing, host binding and the raw
// sensor file. BarkBot accepts only this smaller, typed runtime envelope.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks, stripTypeScriptTypes} from 'node:module';
import {test} from 'node:test';
import {fitsPulseLine, minmacsAdvisories} from '../app/src/chat/minmacsAdvisory.ts';

const DAY = 86400;
const base = 1800000000;
const reading = (time, pulse = {}, meta = {}) => ({
  ts: base + time, usedBytes: 0, quota: 'ok',
  pulse: {host: 'Studio', phase: 'normal', freeGiB: 12, reclaimGiB: 5, reclaimAgeSec: 20, ...pulse},
  ...meta,
});
const pressure = {phase: 'pressure'};

function fixture() {
  let now = base;
  const data = new Map();
  const calls = [];
  const store = {
    getItem(key) { calls.push(['get', key]); return data.get(key) ?? null; },
    setItem(key, value) { calls.push(['set', key]); data.set(key, value); },
  };
  const create = () => minmacsAdvisories(() => store, () => now);
  let show = create();
  return {
    calls, data, store,
    time(t) { now = base + t; },
    reload() { show = create(); },
    turn(t, pulse, meta) {
      now = base + t;
      return show(reading(t, pulse, meta));
    },
  };
}

function alertAt(f, t, pulse = pressure, meta = {}) {
  assert.equal(f.turn(t - 10, pulse, meta), null);
  return f.turn(t, pulse, meta);
}

test('120 printable ASCII bytes fit, 121 do not. The turn includes both other reservations', () => {
  assert.ok(fitsPulseLine('x'.repeat(120), 0));
  assert.ok(!fitsPulseLine('x'.repeat(121), 0));
  assert.ok(fitsPulseLine('x'.repeat(16), 120 + 120));
  assert.ok(!fitsPulseLine('x'.repeat(17), 120 + 120));
  for (const s of ['', 'Åpne', 'x\n', '\t', '\x7f', '\0']) assert.ok(!fitsPulseLine(s, 0));

  // Exercise the actual formatter too. Overflow must not consume the
  // transition or cooldown, or fall back to a clipped status line.
  const f = fixture();
  f.turn(0);
  const wide = {...pressure, freeGiB: 1e14, reclaimGiB: 1e15};
  f.turn(1, wide);
  assert.equal(f.turn(11, {...wide, freeGiB: 1e15}), null); // 121
  assert.equal(f.turn(12, wide, {usedBytes: 137}), null); // 257
  assert.equal(f.data.size, 0);
  const {line} = f.turn(13, wide, {usedBytes: 136});
  assert.equal(Buffer.byteLength(line), 120);
  assert.equal(136 + Buffer.byteLength(line), 256);
});

test('1,000 unchanged turns have no dynamic text, tokens or storage lookups', () => {
  const f = fixture();
  assert.deepEqual(f.turn(0), {line: 'MinMacs Studio: normal, 12 GiB free, 0s old'});
  f.calls.length = 0;
  const lines = [];
  for (let i = 1; i <= 1000; i++) {
    const note = f.turn(i, {freeGiB: i + 1, reclaimAgeSec: i});
    if (note) lines.push(note.line);
  }
  assert.deepEqual(lines, []);
  assert.equal(Buffer.byteLength(lines.join('')), 0); // no input to tokenize
  assert.deepEqual(f.calls, []);
});

test('distinct readings confirm the same transition at 10s, not 9s, after a reversal or on replay', () => {
  const f = fixture();
  f.turn(0);
  const idle = {phase: 'idle'};
  assert.equal(f.turn(1, idle), null);
  assert.equal(f.turn(10, idle), null);
  assert.equal(f.turn(11), null);
  assert.equal(f.turn(12, idle), null);
  assert.equal(f.turn(22, idle, {ts: base + 12}), null);
  assert.equal(f.turn(22, idle, {ts: base + 21}), null);
  assert.match(f.turn(22, idle).line, /idle/);
  assert.equal(f.turn(32, idle), null);
  assert.equal(f.turn(33, pressure), null);
  assert.equal(f.turn(60, pressure), null); // stale gap breaks sustained pressure
  assert.match(f.turn(70, pressure).line, /Open MinMacs on Studio/);
});

test('a delayed burst cannot confirm pressure at once', () => {
  const f = fixture();
  f.turn(0);
  assert.equal(f.turn(11, pressure, {ts: base + 1}), null);
  assert.equal(f.turn(11, pressure), null);
  assert.ok(f.turn(21, pressure).dismiss);
});

test('pressure or fleet warning must be sustained with a clean estimate of at least 5 GiB', () => {
  for (const [pulse, meta, eligible] of [
    [pressure, {}, true], [{}, {quota: 'warn'}, true], [{phase: 'idle'}, {quota: 'critical'}, true],
    [{phase: 'sprint'}, {}, false], [{phase: 'idle'}, {quota: 'unknown'}, false],
    [{...pressure, reclaimGiB: 4.999}, {}, false],
    [{...pressure, reclaimGiB: null, reclaimAgeSec: null}, {}, false],
    [{...pressure, reclaimAgeSec: 300}, {}, true],
    [{...pressure, reclaimAgeSec: 301}, {}, false],
  ]) {
    const f = fixture();
    f.turn(0);
    const note = alertAt(f, 11, pulse, meta);
    assert.equal(!!note.dismiss, eligible);
    assert.equal(note.line.includes('Open MinMacs on Studio.'), eligible);
    assert.equal(note.line.includes('Review 5 GiB'), eligible);
  }
  const f = fixture();
  assert.ok(!f.turn(0, pressure).dismiss); // first reading is status only
  assert.equal(f.turn(10, pressure), null);
  const g = fixture();
  g.turn(0);
  g.turn(1, pressure);
  assert.ok(!g.turn(12, {...pressure, reclaimAgeSec: 300}, {ts: base + 11}).dismiss);
});

test('24h per host and type, including across conversations', () => {
  for (const dt of [DAY - 1, DAY]) {
    const f = fixture();
    f.turn(0);
    const first = alertAt(f, 11);
    assert.ok(first.dismiss);
    f.reload();
    f.turn(12);
    f.turn(22);
    assert.ok(alertAt(f, 33, {}, {quota: 'warn'}).dismiss, 'independent quota cooldown');
    f.turn(34, {host: 'Air'});
    assert.ok(alertAt(f, 45, {...pressure, host: 'Air'}).dismiss, 'independent host');
    assert.equal(!!alertAt(f, 11 + dt).dismiss, dt === DAY);
  }
});

test('No thanks starts seven days at dismissal, even after reload and two normal readings', () => {
  for (const dt of [7 * DAY - 1, 7 * DAY]) {
    const f = fixture();
    f.turn(0);
    const note = alertAt(f, 11);
    f.time(26);
    note.dismiss();
    assert.deepEqual([...f.data.values()].map((v) => JSON.parse(v)), [{until: base + 26 + 7 * DAY, blocked: true}]);
    f.reload();
    f.turn(27);
    f.turn(37);
    assert.equal(!!alertAt(f, 26 + dt).dismiss, dt === 7 * DAY);
  }
});

test('elapsed time alone, one normal, a replay or two interrupted normals cannot re-arm', () => {
  const f = fixture();
  f.turn(0);
  assert.ok(alertAt(f, 11).dismiss);
  f.reload();
  f.turn(12);
  f.turn(13, {}, {ts: base + 12});
  f.turn(14, {phase: 'idle'});
  f.turn(15);
  assert.ok(!alertAt(f, 2 * DAY).dismiss);
  f.turn(2 * DAY + 1);
  f.turn(2 * DAY + 11);
  assert.ok(alertAt(f, 2 * DAY + 22).dismiss);
});

test('invalid or unfiltered inputs cannot reach the line or storage', () => {
  const f = fixture();
  for (const extra of [
    {host: 'host_air_01'}, {host: 'Åir'}, {host: 'Air\n'}, {host: 'pid123'}, {host: 'echo hi'},
    {phase: 'PRESSURE'}, {phase: ['normal']}, {phase: 'idle\n'}, {phase: null},
    {path: '/tmp/file'}, {pid: 42}, {argv: ['rm']}, {text: 'model output'}, {hint: 'act'}, {undo: true},
    {freeGiB: NaN}, {freeGiB: -1}, {freeGiB: Infinity}, {reclaimGiB: '7'}, {reclaimAgeSec: -1},
    {reclaimGiB: null}, {reclaimAgeSec: null}, {reclaimDirty: true},
  ]) assert.equal(f.turn(0, extra), null);
  for (const meta of [
    {pulse: null}, {pulse: []}, {pulse: {}}, {quota: 'bad'}, {ts: base + 1}, {ts: base - 16},
    {ts: 1.5}, {ts: NaN}, {usedBytes: -1}, {usedBytes: 0.5}, {usedBytes: 257}, {usedBytes: undefined},
    {approval_id: 'bad'}, {command: 'act'}, {raw: 'dump'},
  ]) assert.equal(f.turn(0, {}, meta), null);
  assert.deepEqual(f.calls, []);
  assert.match(f.turn(0, {}, {ts: base - 15}).line, /15s old/);
});

test('no cleanup advice when local suppression state cannot be trusted or saved', () => {
  for (const store of [
    () => { throw Error('unavailable'); },
    () => ({getItem: () => '{', setItem: assert.fail}),
    () => ({getItem: () => null, setItem: () => { throw Error('full'); }}),
  ]) {
    let t = 0;
    const advise = minmacsAdvisories(store, () => base + t);
    advise(reading(t));
    advise(reading(t = 1, pressure));
    assert.ok(!advise(reading(t = 11, pressure)).dismiss);
  }
});

// Run the live handler and its dismissal with stand-in hooks. No browser,
// packages, API or real clock. A second render reads the updated state slots.
test('runtime pulse stays outside bubbles, tools and approvals, and No thanks sends nothing', async (t) => {
  const stubs = {
    react: `
      const slots = []
      let index = 0, mounted = false
      export function render(f) { index = 0; const result = f(); mounted = true; return result }
      export function useState(initial) {
        const i = index++
        if (!mounted) slots[i] = initial
        return [slots[i], v => { slots[i] = typeof v === 'function' ? v(slots[i]) : v }]
      }
      export const useEffect = f => { if (!mounted) f() }, useRef = v => ({current:v}), useCallback = f => f
    `,
    './api': `
      export const answerApproval = () => { throw Error('unexpected API call') }
      export const answerQuestion = answerApproval, sendMessage = answerApproval, uploadAttachment = answerApproval
    `,
  };
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (Object.hasOwn(stubs, name)) return next('data:text/javascript,' + encodeURIComponent(stubs[name]), context);
      if (context.parentURL?.includes('/app/src/') && name.startsWith('./') && !name.endsWith('.ts')) return next(name + '.ts', context);
      return next(name, context);
    },
    load(url, context, next) {
      if (!url.endsWith('/chat/useConversation.ts')) return next(url, context);
      const source = readFileSync(new URL(url), 'utf8').replaceAll('import.meta.env.DEV', 'false');
      return {format: 'module', shortCircuit: true, source: stripTypeScriptTypes(source)};
    },
  });
  t.after(() => hooks.deregister());
  const {render} = await import('react');
  const {useConversation} = await import('../app/src/chat/useConversation.ts');
  const f = fixture();
  let time = 0;
  t.mock.method(Date, 'now', () => (base + time) * 1000);
  const remote = t.mock.fn();
  t.mock.method(globalThis, 'fetch', remote);
  let stream;
  globalThis.window = Object.assign(new EventTarget(), {localStorage: f.store});
  globalThis.document = new EventTarget();
  globalThis.EventSource = class extends EventTarget {
    constructor() { super(); stream ??= this; }
    close() {}
  };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.EventSource;
  });
  const transport = {events: () => 'test', answer: remote, choose: remote, send: remote, upload: remote};
  const show = () => render(() => useConversation('session', transport));
  const emit = (kind, native) => stream.dispatchEvent(new MessageEvent('runtime', {data: JSON.stringify({kind, native})}));
  const pulse = (p) => emit('minmacs_advisory', reading(time, p));
  show();
  pulse({});
  assert.equal(show().advisory, null, 'ignore outside the live turn');
  emit('turn_started');
  pulse({});
  const first = show().advisory;
  assert.match(first.line, /normal/);
  emit('turn_started'); // another model message in this same turn
  time = 1;
  pulse({host: 'Air'});
  assert.equal(show().advisory, first);
  emit('turn_completed');
  emit('turn_started');
  pulse(pressure);
  assert.equal(show().advisory, null);
  time = 11; // a second, confirming reading in the same turn
  pulse(pressure);
  const live = show();
  assert.match(live.advisory.line, /Open MinMacs on Studio/);
  assert.deepEqual([live.ask, live.bubbles, live.tools], [null, [], []]);
  live.advisory.dismiss();
  assert.equal(show().advisory, null);
  assert.equal(JSON.parse(f.data.get('barkbot.minmacs.Studio.pressure')).until, base + 11 + 7 * DAY);
  emit('turn_completed');
  emit('turn_started');
  pulse({argv: ['act'], tool_name: 'undo', approval_id: 'bad'});
  const after = show();
  assert.deepEqual([after.advisory, after.ask, after.bubbles, after.tools], [null, null, [], []]);
  assert.equal(remote.mock.callCount(), 0);

  const view = readFileSync(new URL('../app/src/components/Transcript.tsx', import.meta.url), 'utf8');
  const note = view.split('{advisory && (')[1].split('</p>')[0];
  assert.match(note, /\{advisory\.line\}/);
  assert.deepEqual(note.match(/onClick=\{[^}]+\}/g), ['onClick={advisory.dismiss}']);
  assert.doesNotMatch(note, /href|onAnswer|onChoose|Card|Rich|dangerouslySetInnerHTML/);
});
