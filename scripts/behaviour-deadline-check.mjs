import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import { path } from './lib/data.mjs';

// Run the real harness with a DevTools peer that accepts requests and withholds one response.
// The mock runs in the harness process before cdp.mjs loads. No Chrome or app is needed.
function fakeBrowser({ childProcesses, fs, join, syncBuiltinESMExports, writeSync }) {
  const stall = process.env.STALL;
  const pending = () => new Promise(() => {});
  const startupBudget = { 'startup-default': 30000, 'startup-extended': 60000 }[stall];
  let elapsed = 0;
  let expire;
  if (startupBudget) {
    // Let the next poll run after 30 seconds have passed on the wall clock. Deliver the watchdog
    // after that poll starts, so the test catches a competing deadline in the polling loop.
    Date.now = () => elapsed;
    const realTimeout = globalThis.setTimeout;
    globalThis.setTimeout = (fn, ms, ...args) => {
      if (ms === startupBudget) { expire = fn; return; }
      if (ms === 200) { elapsed += 31000; return setImmediate(fn, ...args); }
      return realTimeout(fn, ms, ...args);
    };
    const stop = (signal) => writeSync(1, `Browser stop ${signal}\n`);
    process.kill = (_, signal) => stop(signal);
    childProcesses.spawn = () => ({ pid: 42, exitCode: null, signalCode: null, kill: stop });
    syncBuiltinESMExports();
  }
  globalThis.fetch = async (url) => {
    if (url.endsWith('/json/version')) {
      const port = new URL(url).port;
      const profile = join(process.env.BARKBOT_TEST_CACHE_DIR, `behaviour-chrome-${port}`);
      console.log('Browser port', port);
      if (fs.existsSync(profile)) console.log('Browser profile', profile);
      if (startupBudget) {
        if (elapsed >= startupBudget) expire();
        return { ok: false };
      }
      return stall === 'startup' ? pending() : { ok: true };
    }
    if (url.endsWith('/json/list')) {
      return { json: async () => [{ type: 'page', url: 'about:blank', webSocketDebuggerUrl: 'ws://127.0.0.1' }] };
    }
    throw new Error('unexpected fetch');
  };
  globalThis.WebSocket = class {
    constructor() {
      if (stall !== 'connection') queueMicrotask(() => this.onopen());
    }
    send(raw) {
      const { id, method, params } = JSON.parse(raw);
      if (method === stall || (stall === 'hydration' && params?.expression?.includes('document.readyState'))) return;
      this.onmessage({ data: JSON.stringify({ id, result: { result: { value: 'cleared' } } }) });
    }
    close() {
      console.log('Browser socket closed');
    }
  };
}

// The harness refuses on a machine marked no-browser (lib/no-browser.mjs: /Users/Shared/fleet/no-browser, then
// ~/.config/fleet/no-browser). The fake starts no browser, so it also fakes a machine with neither marker: in the
// harness process, before the guard runs, existsSync says no for exactly those two paths and nothing else. A new
// HOME no longer hides the machine-wide one, and there is no env switch for this.
function noMarkers({ fs, syncBuiltinESMExports, NO_BROWSER_MARKERS }) {
  const realExists = fs.existsSync;
  fs.existsSync = (p) => !NO_BROWSER_MARKERS.includes(String(p)) && realExists(p);
  syncBuiltinESMExports();
}
const guard = pathToFileURL(path('scripts', 'lib', 'no-browser.mjs')).href;
const preload = 'data:text/javascript,' + encodeURIComponent(`
  import childProcesses from 'node:child_process';
  import fs, { writeSync } from 'node:fs';
  import { syncBuiltinESMExports } from 'node:module';
  import { join } from 'node:path';
  import { NO_BROWSER_MARKERS } from ${JSON.stringify(guard)};
  (${noMarkers})({ fs, syncBuiltinESMExports, NO_BROWSER_MARKERS });
  (${fakeBrowser})({ childProcesses, fs, join, syncBuiltinESMExports, writeSync });
`);

function cache(t) {
  const dir = mkdtempSync(join(tmpdir(), 'barkbot-behaviour-deadline-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const run = (cacheDir, stall, ...args) => spawnSync(process.execPath, [
  '--import', preload, path('scripts', 'behaviour.mjs'), '--url', 'http://127.0.0.1', ...args,
], {
  env: { ...process.env, BARKBOT_TEST_CACHE_DIR: cacheDir, CHROME: 'true', STALL: stall }, encoding: 'utf8', timeout: 4000,
});

for (const [stall, action] of [
  ['startup', 'waiting for Chrome'],
  ['connection', 'connecting to Chrome'],
  ['Page.navigate', 'rename · Page.navigate'],
  ['hydration', 'rename · Runtime.evaluate'],
  // Reached after three successful calls and a 500 ms settle. Their 100 ms timers must all be gone.
  ['Emulation.setFocusEmulationEnabled', 'rename · Emulation.setFocusEmulationEnabled'],
]) {
  test(`behaviour exits cleanly when ${stall} stalls`, (t) => {
    const cacheDir = cache(t);
    const result = run(cacheDir, stall, '--page-ms', '100');
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.equal(result.stderr.trim(), `Behaviour: page deadline exceeded after 100 ms (${action})`);
    const port = result.stdout.match(/Browser port (\d+)/)?.[1];
    assert.ok(port);
    const profile = join(cacheDir, `behaviour-chrome-${port}`);
    assert.ok(result.stdout.split('\n').includes(`Browser profile ${profile}`), 'the harness used the private profile');
    assert.equal(existsSync(profile), false);
    if (stall !== 'startup' && stall !== 'connection') assert.match(result.stdout, /Browser socket closed/);
  });
}

test('behaviour rejects out-of-range deadlines before starting Chrome', (t) => {
  const cacheDir = cache(t);
  for (const ms of ['0', '2147483648']) {
    const result = run(cacheDir, 'startup', '--page-ms', ms);
    assert.ifError(result.error);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /--page-ms must be between 1 and 2147483647/);
    assert.equal(result.stdout, '');
  }
});

for (const [stall, budget, probes, args] of [
  ['startup-default', 30000, 2, []],
  ['startup-extended', 60000, 3, ['--page-ms', '60000']],
]) {
  test(`Chrome startup uses the ${budget} ms watchdog and force-stops its process group`, (t) => {
    const result = run(cache(t), stall, ...args);
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.equal(result.stderr.trim(), `Behaviour: page deadline exceeded after ${budget} ms (waiting for Chrome)`);
    assert.equal([...result.stdout.matchAll(/^Browser port /gm)].length, probes);
    assert.deepEqual(result.stdout.match(/^Browser stop .*$/gm), ['Browser stop SIGKILL']);
  });
}

// Exercise the runner's actual selection and continuation code with the unrelated page actions
// stubbed. This keeps the test independent of Chrome and the app.
const source = readFileSync(path('scripts', 'behaviour.mjs'), 'utf8');
function between(start, end) {
  const from = source.indexOf(start);
  assert.notEqual(from, -1, start);
  const to = source.indexOf(end, from + start.length);
  assert.notEqual(to, -1, end);
  return source.slice(from, to);
}
for (const [section, rule, runRule, nextAction] of [
  ['the bot store', 'prefs-shape', 'prefsShape', '  stub.fail.set('],
  ['Create makes a bot', 'quiet-stream', 'quietStream', '  const folderTry = await'],
  ['Create makes a bot', 'create-once', 'createOnce', '  // A bot already listed when'],
  ['picking a bot', 'bot-address', 'botAddress', '  await open('],
  ['the bot asks leave', 'ask-answered-card', 'askAnsweredCard', '  const errorLine ='],
  ['the bot asks a question', 'ask-marks', 'askMarks', '  asks('],
]) {
  test(`deadline context returns to ${section} after ${rule}`, async () => {
    const selection = between('const seen = new Set()', 'const freePort =');
    const retry = between('let failed = 0, ran = 0;', '// Real input, as a person gives it.');
    const heading = between(`  wanted = '${section}';`, '  console.log(');
    const guard = source.split('\n').find((line) => line.startsWith(`  if (want('${rule}'))`) && line.includes(`${runRule}(`));
    assert.ok(guard, rule);
    const continuation = between(guard, nextAction);
    const needed = 'ev page live until wait key openDialog typeName press open base ADA BEA'
      + ' freshStore showing alertLine rec session ids botPuts HOST_ID S1 SA SB KEY MINT'
      + ' since main click asks say card choices';
    const context = Object.fromEntries(needed.split(' ').map((name) => [name, null]));
    const observed = [];
    await runInNewContext(`(async () => {
      ${selection}
      ${retry}
      ${heading}
      const ${runRule} = () => observed.push(wanted);
      ${continuation}
      observed.push(wanted);
    })()`, { ...context, only: new Set([rule]), strict: new Set(), reds: new Set(), stub: { made: [] }, console: { log() {} }, observed });
    assert.deepEqual(observed, [rule, section]);
  });
}
