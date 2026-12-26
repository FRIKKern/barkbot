// The Chrome starts in scripts/lib/chrome-launch.mjs (barkpark-supervision #302): every one has --use-mock-keychain
// and a profile of its own, no other file builds Chrome launch flags, and a start that does not answer within the
// launch wait (here a short one, passed in) is stopped with its whole group and named. No browser starts here: the "Chrome" is a shell script.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { path } from './lib/data.mjs';
import { CHROME_ARGS, LAUNCH_MS, LINUX_ARGS, chromeArgs, chromeReady, dropChrome, runChrome, startChrome } from './lib/chrome-launch.mjs';

function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'barkbot-chrome-launch-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const freePort = () => new Promise((ok) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
// A stand-in Chrome that never answers: it writes its arguments, starts a worker in its group, and waits.
function standIn(dir) {
  const bin = join(dir, 'chrome');
  writeFileSync(bin, '#!/bin/sh\necho "$@" > "$0.args"\nsleep 60 & echo $! > "$0.worker"\nwait\n', { mode: 0o755 });
  return bin;
}
const until = async (ok) => { for (let i = 0; i < 100 && !ok(); i++) await new Promise((r) => setTimeout(r, 20)); };

test('every start has --use-mock-keychain and a profile of its own, and the launch wait is at least 60 s', () => {
  assert.ok(CHROME_ARGS.includes('--use-mock-keychain'));
  assert.ok(Object.isFrozen(CHROME_ARGS));
  assert.ok(LAUNCH_MS >= 60000);
  const args = chromeArgs({ port: 9, profile: '/tmp/p' }, 'about:blank');
  assert.ok(args.includes('--use-mock-keychain') && args.includes('--user-data-dir=/tmp/p') && args.includes('--remote-debugging-port=9'));
  assert.throws(() => chromeArgs({ port: 9 }), /--user-data-dir of its own/);
});

test('on Linux, where a rented machine has no mouse, Chrome is told that it has one; elsewhere nothing is added', () => {
  const args = chromeArgs({ profile: '/tmp/p' }), told = (a) => LINUX_ARGS.every((x) => a.includes(x));
  assert.match(LINUX_ARGS[0], /^--blink-settings=(?=.*primaryHoverType=2)(?=.*availableHoverTypes=2)(?=.*primaryPointerType=4)(?=.*availablePointerTypes=4)/);
  assert.equal(told(args), process.platform === 'linux');
  if (process.platform !== 'linux') assert.ok(!args.some((a) => /blink-settings|lcd-text/.test(a)));
});

// A file that quotes one of these flags builds Chrome arguments of its own. Only chrome-launch.mjs may. The mark
// shooters (docs/brand/mark) start Chrome through Playwright's chromium.launch, which passes --use-mock-keychain.
const OWN_FLAGS = /['"`]--(?:headless|remote-debugging-port|user-data-dir|use-mock-keychain)\b/;
function* code(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (!['node_modules', '.git', '.cache'].includes(e.name)) yield* code(p); }
    else if (/\.(mjs|cjs|js|ts|tsx|sh|py)$/.test(e.name)) yield p;
  }
}
test('no file but lib/chrome-launch.mjs builds Chrome launch flags', () => {
  const found = [];
  for (const top of ['scripts', 'docs', 'app/src', 'tui']) {
    if (!existsSync(path(top))) continue;
    for (const file of code(path(top))) {
      const rel = relative(path(), file);
      if (rel !== 'scripts/chrome-launch.test.mjs' && OWN_FLAGS.test(readFileSync(file, 'utf8'))) found.push(rel);
    }
  }
  assert.deepEqual(found, ['scripts/lib/chrome-launch.mjs']);
});

test('a Chrome that never answers is stopped with its group at the launch limit, and the error names the step', async (t) => {
  const dir = temp(t);
  const bin = standIn(dir);
  const port = await freePort();
  const child = startChrome(bin, { port, profile: join(dir, 'profile') }, ['about:blank']);
  t.after(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch {} });
  await until(() => existsSync(`${bin}.worker`));
  await assert.rejects(chromeReady(child, port, 'Gate X', 500), /^Error: Gate X: Chrome launch timed out after 0\.5 s: DevTools never answered/);
  assert.ok(readFileSync(`${bin}.args`, 'utf8').trim().split(' ').includes('--use-mock-keychain'));
  assert.equal(alive(Number(readFileSync(`${bin}.worker`, 'utf8'))), false, 'the worker in its group outlived the stop');
});

test('a one-shot Chrome that prints nothing is stopped with its group at the limit', async (t) => {
  const dir = temp(t);
  const bin = standIn(dir);
  await assert.rejects(runChrome(bin, { profile: join(dir, 'profile') }, ['--dump-dom'], 'measure-text', 500),
    /^Error: measure-text: Chrome launch timed out after 0\.5 s/);
  assert.ok(readFileSync(`${bin}.args`, 'utf8').trim().split(' ').includes('--use-mock-keychain'));
  assert.equal(alive(Number(readFileSync(`${bin}.worker`, 'utf8'))), false, 'the worker in its group outlived the stop');
});

test('a run that ends at once takes a Chrome of its own with it: the whole group, and its profile', async (t) => {
  const dir = temp(t), profile = join(dir, 'profile');
  mkdirSync(join(profile, 'Default'), { recursive: true });
  // Its worker keeps writing in the profile, as Chrome's helpers do.
  const bin = join(dir, 'chrome');
  writeFileSync(bin, `#!/bin/sh\n(while :; do mkdir -p "${profile}/Default"; echo x > "${profile}/Default/$RANDOM"; done) & echo $! > "$0.worker"\nwait\n`, { mode: 0o755 });
  const child = startChrome(bin, { port: 9, profile });
  t.after(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch {} });
  await until(() => existsSync(`${bin}.worker`) && readdirSync(join(profile, 'Default')).length > 3);
  dropChrome(child, profile);
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(alive(Number(readFileSync(`${bin}.worker`, 'utf8'))), false, 'its worker outlived the run');
  assert.equal(existsSync(profile), false, 'its profile was left behind');
});

test('a last writer that makes the profile again after it was removed does not leave it behind', async (t) => {
  const dir = temp(t), profile = join(dir, 'profile');
  mkdirSync(join(profile, 'Default'), { recursive: true });
  // Waits for the folder to go and makes it again, once: what a helper does that one stop has missed.
  const late = spawn('/bin/sh', ['-c', `echo > "${dir}/ready"; while [ -d "${profile}" ]; do :; done; mkdir -p "${profile}/Default"; echo > "${dir}/wrote"`], { stdio: 'ignore' });
  t.after(() => late.kill('SIGKILL'));
  await until(() => existsSync(join(dir, 'ready')));
  dropChrome(null, profile);
  await until(() => existsSync(join(dir, 'wrote')));
  assert.equal(existsSync(join(dir, 'wrote')), true, 'the writer never came');
  assert.equal(existsSync(profile), false, 'its profile was left behind');
});
