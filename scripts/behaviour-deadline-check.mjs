import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { path } from './lib/data.mjs';

// Run the real harness with a DevTools peer that accepts requests and withholds one response.
// The mock runs in the harness process before cdp.mjs loads. No Chrome or app is needed.
function fakeBrowser() {
  const stall = process.env.STALL;
  const pending = () => new Promise(() => {});
  globalThis.fetch = async (url) => {
    if (url.endsWith('/json/version')) {
      console.log('Browser port', new URL(url).port);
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
      this.onmessage({ data: JSON.stringify({ id, result: { result: { value: true } } }) });
    }
    close() {
      console.log('Browser socket closed');
    }
  };
}

const preload = 'data:text/javascript,' + encodeURIComponent(`(${fakeBrowser})()`);
const run = (stall, ...args) => spawnSync(process.execPath, [
  '--import', preload, path('scripts', 'behaviour.mjs'), '--url', 'http://127.0.0.1', ...args,
], { env: { ...process.env, CHROME: 'true', STALL: stall }, encoding: 'utf8', timeout: 4000 });

for (const [stall, action] of [
  ['startup', 'waiting for Chrome'],
  ['connection', 'connecting to Chrome'],
  ['Page.navigate', 'rename · Page.navigate'],
  ['hydration', 'rename · Runtime.evaluate'],
  // Reached after three successful calls and a 500 ms settle. Their 100 ms timers must all be gone.
  ['Emulation.setFocusEmulationEnabled', 'rename · Emulation.setFocusEmulationEnabled'],
]) {
  test(`behaviour exits cleanly when ${stall} stalls`, () => {
    const result = run(stall, '--page-ms', '100');
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.equal(result.stderr.trim(), `Behaviour: page deadline exceeded after 100 ms (${action})`);
    const port = result.stdout.match(/Browser port (\d+)/)?.[1];
    assert.ok(port);
    assert.equal(existsSync(path('.cache', `behaviour-chrome-${port}`)), false);
    if (stall !== 'startup' && stall !== 'connection') assert.match(result.stdout, /Browser socket closed/);
  });
}

test('behaviour rejects out-of-range deadlines before starting Chrome', () => {
  for (const ms of ['0', '2147483648']) {
    const result = run('startup', '--page-ms', ms);
    assert.ifError(result.error);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /--page-ms must be between 1 and 2147483647/);
    assert.equal(result.stdout, '');
  }
});
