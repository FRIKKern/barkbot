import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import test from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { path } from './lib/data.mjs';
import { startTestApp } from './lib/start-test-app.mjs';

async function countingService(t) {
  let hits = 0;
  const counter = createServer((_, res) => { hits++; res.writeHead(503).end(); });
  counter.listen(0, '127.0.0.1');
  await once(counter, 'listening');
  t.after(() => new Promise((resolve) => counter.close(resolve)));
  return { server: `http://127.0.0.1:${counter.address().port}`, hits: () => hits };
}

test('the app draws the document without using the made-up settings file in the parent home', async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'app-home-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const { server, hits } = await countingService(t);
  const dir = join(home, '.config', 'barkpark');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'config.json'), JSON.stringify({ server, token: 'fixture' }));

  // Use the existing document test. It starts the app in a temporary copy and fetches /.
  const run = spawn(process.execPath, ['--test', '--test-reporter=tap', '--test-name-pattern=^the document links the manifest', path('scripts', 'own-window.test.mjs')], {
    env: { HOME: home, USERPROFILE: home, PATH: process.env.PATH }, stdio: ['ignore', 'pipe', 'ignore'],
  });
  let report = '';
  run.stdout.setEncoding('utf8').on('data', (chunk) => { report += chunk; });
  const [code] = await once(run, 'close');
  assert.ok(code === 0 && /^ok \d+ - the document links the manifest,/m.test(report) && /^# pass 1$/m.test(report),
    'the server must draw the page and the document check must pass');
  assert.equal(hits(), 0, 'the service in the parent home must receive no requests');
});

for (const source of ['shell', 'made-up settings file']) {
  test(`the app ignores the address in the ${source}`, async (t) => {
    const root = mkdtempSync(join(tmpdir(), 'app-settings-')), cwd = join(root, 'app');
    t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
    mkdirSync(cwd);
    for (const file of ['src', 'package.json', 'tsconfig.json', 'vite.config.ts', 'running-build.ts']) {
      cpSync(path('app', file), join(cwd, file), { recursive: true });
    }
    symlinkSync(path('app', 'node_modules'), join(cwd, 'node_modules'));
    const { server, hits } = await countingService(t);
    const env = { HOME: root, USERPROFILE: root, PATH: process.env.PATH, BARKBOT_VITE_CACHE_DIR: join(root, '.cache/vite') };
    if (source === 'shell') Object.assign(env, { BARKPARK_URL: server, BARKPARK_TOKEN: 'fixture' });
    else writeFileSync(join(root, '.env'), `BARKPARK_URL=${server}\nBARKPARK_TOKEN=fixture\n`);

    const socket = createServer();
    socket.listen(0, '127.0.0.1');
    await once(socket, 'listening');
    const { port } = socket.address();
    await new Promise((resolve) => socket.close(resolve));
    const app = startTestApp(port, { cwd, env, args: ['--host', '127.0.0.1'], stdio: 'ignore' });
    const closed = once(app, 'close');
    try {
      const signal = AbortSignal.timeout(60_000);
      let page;
      while (!page && !signal.aborted && app.exitCode === null && app.signalCode === null) {
        page = await fetch(`http://127.0.0.1:${port}/`, { headers: { accept: 'text/html' }, signal }).catch(() => null);
        if (!page) await wait(200);
      }
      assert.ok(page?.ok && (await page.text()).includes('Could not load your bots'), 'the app must draw the failed load panel');
    } finally {
      app.kill();
      await closed;
    }
    assert.equal(hits(), 0, 'the counting service must receive no requests');
  });
}

function* sources(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!['.git', '.cache', 'node_modules'].includes(entry.name)) yield* sources(file);
    } else if (entry.isFile() && /\.(?:[cm]?[jt]sx?|sh|bash|zsh|py)$/.test(entry.name)) yield file;
  }
}

// Look for the command itself, even in a file that already uses the helper for another start.
function directStart(source) {
  const cli = /--strictPort\b|\.bin[\\/]vite\b|vite[\\/]bin|\bvite\.m?js\b|['"`](?:dev|serve)['"`]|\b(?:pnpm|npm|yarn|bun|npx)\s+[^\n;]*?\b(?:dev|serve|preview|vite(?!\s+build\b))\b/;
  const command = /(?:spawn|exec(?:File)?|start)(?:Sync)?\s*\(\s*['"`](?:[^'"`]*\/)?vite\b|['"`]vite['"`]\s*,\s*['"`]preview|\bvite\s+(?:preview|serve)\b|\bvite dev(?:\s+--|['"`]|$)/m;
  const api = /\bvite\.(?:createServer|preview)\s*\(|(?:from\s*|import\s*\(\s*)['"`]vite['"`]/;
  const built = /(?:\.output|dist)(?:[\\/]|['"`]\s*,\s*['"`])server\b|server[\\/]index\.[cm]?js\b/;
  return cli.test(source) || command.test(source) || api.test(source) || built.test(source);
}

test('every test app starts through startTestApp', () => {
  assert.ok(directStart('node_modules/.bin/vite') && directStart('node_modules\\.bin\\vite'));
  const bare = [], calls = new Map();
  for (const file of sources(path('scripts'))) {
    const name = relative(path('scripts'), file).split(sep).join('/');
    if (name === 'turn-live.mjs' || name === 'app-home.test.mjs') continue;
    let source = readFileSync(file, 'utf8').replace(/^\s*\/\/.*$/gm, '');
    if (name === 'lib/start-test-app.mjs') {
      assert.equal(source.match(/\bspawn\s*\(/g)?.length, 1);
      continue;
    }
    // The queue probe transforms one module in memory with the app plugins disabled.
    if (name === 'lib/queue-probe.mjs') source = source.replace(/vite\.createServer\(\{[^\n]*configFile: false[^\n]*middlewareMode: true[^\n]*\}\)/, '');
    if (directStart(source)) bare.push(name);
    calls.set(name, source.match(/\bstartTestApp\s*\(/g)?.length ?? 0);
  }
  assert.deepEqual(bare, [], 'use startTestApp for every app launch');
  for (const name of ['behaviour.mjs', 'gate.mjs', 'gate-b.mjs', 'interactions.mjs', 'load-again.test.mjs', 'own-window.test.mjs', 'running-build.test.mjs']) {
    assert.ok(calls.get(name) >= (name === 'load-again.test.mjs' ? 2 : 1), name);
  }
});
