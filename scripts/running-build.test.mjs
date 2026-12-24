// Settings > Updates on a dev server that stays up while git switches the files under it: the version, What's new
// and Check for updates name the commit BarkBot runs now (app/running-build.ts, app/vite.config.ts). Before, all
// three were read once, when the server started, and a tab with old code was told it was up to date.
// No browser: what a page would hold is read from the document the server sends. The drawn Settings page, focus
// and the words are in scripts/lib/updates-check.mjs and whats-new.mjs (`npm run behaviour`).
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { checkForUpdate } from '../app/src/chat/version.ts';

const APP = fileURLToPath(new URL('../app/', import.meta.url));
const HELD = 1200; // a little over the second an answer is remembered

const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const temp = (t) => { const dir = mkdtempSync(join(tmpdir(), 'running-build-')); t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })); return dir; };
const commit = (dir, subject) => { git(dir, 'add', '-A'); git(dir, 'commit', '-q', '--allow-empty', '-m', subject); return git(dir, 'rev-parse', '--short', 'HEAD'); };

const FIRST = 'The first build';
const SECOND = 'A subject with </script> & "quotes" in it';

test('the commit checked out now, with its own list; null without a repository', async (t) => {
  const { readBuild } = await import('../app/running-build.ts');
  const dir = temp(t);
  assert.equal(readBuild(dir), null);
  git(dir, 'init', '-q');
  assert.equal(readBuild(dir), null, 'a repository without a commit has no name');
  const x = commit(dir, FIRST);
  assert.deepEqual(readBuild(dir), { version: x, changes: [FIRST] });
  const y = commit(dir, SECOND);
  assert.deepEqual(readBuild(dir), { version: y, changes: [SECOND, FIRST] });
  git(dir, 'checkout', '-q', x);
  assert.deepEqual(readBuild(dir), { version: x, changes: [FIRST] });
  for (let i = 0; i < 13; i++) commit(dir, `Change ${i}`);
  assert.equal(readBuild(dir).changes.length, 12);
});

test('many requests read git once a second at most, and a read that fails keeps the last answer', async () => {
  const { holdBuild } = await import('../app/running-build.ts');
  const x = { version: 'aaaaaaa', changes: ['x'] }, y = { version: 'bbbbbbb', changes: ['y'] };
  let head = x, reads = 0;
  const now = holdBuild(() => { reads++; return head; }, 40);
  for (let i = 0; i < 100; i++) assert.equal(now(), x);
  head = y;
  const from = performance.now();
  while (performance.now() - from < 60); // one long drawing: the timer cannot end the hold inside it
  assert.equal(now(), x, 'the answer changed in the middle of one drawing');
  assert.equal(reads, 1);
  await wait(60);
  assert.equal(now(), y);
  head = null;
  await wait(60);
  assert.equal(now(), y);
  assert.equal(reads, 3);
  let asked = 0;
  const none = holdBuild(() => { asked++; return null; }, 40);
  for (let i = 0; i < 100; i++) assert.equal(none(), null);
  assert.equal(asked, 1, 'no git is remembered too');
});

const freePort = () => new Promise((resolve, reject) => { const s = createServer(); s.on('error', reject); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); }); });

// What a page holds once loaded: the names Vite's client sets (the way a dev server hands out constants), and
// those the document sets itself, in the order a browser runs them (the document's own first).
async function load(base) {
  const res = await fetch(`${base}/gate/oracle-settings-updates`);
  const html = await res.text();
  assert.equal(res.status, 200, html.slice(0, 500));
  const page = {};
  page.window = page;
  page.globalThis = page;
  for (const [, code] of html.matchAll(/<script(?:\s[^>]*)?>([^]*?)<\/script>/g)) if (code.includes('__BARKBOT_')) runInNewContext(code, page);
  const env = await (await fetch(`${base}/@vite/env`)).text();
  runInNewContext(env.replace(/^\/\/# sourceMappingURL.*$/m, ''), page);
  return { version: page.__BARKBOT_VERSION__, changes: page.__BARKBOT_CHANGES__ && [...page.__BARKBOT_CHANGES__] };
}

test('a dev server whose files are switched to another commit: /api/version, a new page and an old tab', { timeout: 180_000 }, async (t) => {
  const dir = temp(t);
  mkdirSync(join(dir, 'app'));
  for (const f of ['src', 'package.json', 'tsconfig.json', 'vite.config.ts', 'running-build.ts']) if (existsSync(join(APP, f))) cpSync(join(APP, f), join(dir, 'app', f), { recursive: true });
  symlinkSync(join(APP, 'node_modules'), join(dir, 'app/node_modules'));
  writeFileSync(join(dir, '.gitignore'), 'node_modules\n.cache\n');
  git(dir, 'init', '-q');
  const x = commit(dir, FIRST);
  writeFileSync(join(dir, 'app/src/later.ts'), 'export const later = true\n');
  const y = commit(dir, SECOND);
  git(dir, 'checkout', '-q', x);

  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const env = { ...process.env, BARKBOT_VITE_CACHE_DIR: join(dir, '.cache/vite') };
  for (const k of Object.keys(env)) if (k.startsWith('BARKPARK_') || k === 'BARKBOT_VERSION' || k.startsWith('GIT_') || k === 'NODE_TEST_CONTEXT') delete env[k];
  const vite = join(APP, 'node_modules/vite/bin/vite.js');
  const kid = spawn(process.execPath, [vite, 'dev', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: join(dir, 'app'), env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  for (const s of [kid.stdout, kid.stderr]) s.on('data', (d) => { log += d; });
  const gone = new Promise((resolve) => kid.once('exit', resolve));
  t.after(async () => { kid.kill(); await gone; });
  const served = async () => (await fetch(`${base}/api/version`)).json();
  for (let i = 0; ; i++) {
    try { await served(); break; } catch (e) { if (i > 240 || kid.exitCode !== null) throw new Error(`the dev server did not answer: ${e.message}\n${log}`); await wait(250); }
  }

  assert.deepEqual(await served(), { build: x });
  const tab = await load(base);
  assert.deepEqual(tab, { version: x, changes: [FIRST] });
  const check = (page) => checkForUpdate(page.version, (href, init) => fetch(base + href, init));
  assert.deepEqual(await check(tab), { state: 'current' });

  git(dir, 'checkout', '-q', y);
  await wait(HELD);
  const after = { served: (await served()).build, page: await load(base), tab: await check(tab) };
  assert.deepEqual(after, {
    served: y,
    page: { version: y, changes: [SECOND, FIRST] },
    tab: { state: 'newer', build: y },
  });
  assert.deepEqual(await check(after.page), { state: 'current' });
  assert.doesNotMatch(log, /restarting server/, 'the switch did not touch the config, so the server stayed up');

  // Back again, with the switch half done: a lock left in place, and git unable to name the commit.
  writeFileSync(join(dir, '.git/index.lock'), '');
  git(dir, 'update-ref', '--no-deref', 'HEAD', x);
  await wait(HELD);
  assert.deepEqual(await served(), { build: x });
  const head = join(dir, '.git/HEAD');
  writeFileSync(head, '');
  await wait(HELD);
  assert.deepEqual(await served(), { build: x });
  assert.deepEqual(await load(base), { version: x, changes: [FIRST] });
});
