import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { ALSO, SKIP, testFiles } from './check-tests.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const RUNNER = join(ROOT, 'scripts', 'check-tests.mjs');

function tree(t, files) {
  const dir = mkdtempSync(join(tmpdir(), 'barkbot-check-tests-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [file, body] of Object.entries(files)) {
    mkdirSync(join(dir, file, '..'), { recursive: true });
    writeFileSync(join(dir, file), body);
  }
  return dir;
}
const pass = "import test from 'node:test'; test('ok', () => {});\n";
const extras = Object.fromEntries([...ALSO, ...Object.keys(SKIP)].map((file) => [file, pass]));

test('a *.test.mjs anywhere under scripts/ is found; ALSO first, SKIP and other names left out', (t) => {
  const root = tree(t, {
    ...extras,
    'scripts/b.test.mjs': pass, 'scripts/a.test.mjs': pass, 'scripts/ui/c.test.mjs': pass,
    'scripts/helper.mjs': pass, 'scripts/node_modules/x/d.test.mjs': pass, 'app/e.test.mjs': pass,
  });
  assert.deepEqual(testFiles(root), [...ALSO, 'scripts/a.test.mjs', 'scripts/b.test.mjs', 'scripts/ui/c.test.mjs']);
});

test('a name on ALSO or SKIP that no longer exists fails, so the lists cannot go stale', (t) => {
  const root = tree(t, { 'scripts/a.test.mjs': pass });
  assert.throws(() => testFiles(root), /names files that do not exist/);
});

test('the repo: every SKIP entry says why, and package.json runs the runner, naming no test file', () => {
  for (const [file, why] of Object.entries(SKIP)) assert.ok(why.length > 10, `${file} is skipped without a reason`);
  const check = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts.check;
  assert.match(check, /&& node scripts\/check-tests\.mjs$/, 'the tests run last in npm run check, through the runner');
  assert.doesNotMatch(check, /\.test\.mjs|--test\b/, 'name a test by its file name instead of on the check line');
  const files = testFiles();
  assert.ok(files.includes('scripts/check-tests.test.mjs') && !files.some((file) => file in SKIP));
});

test('--list prints exactly the files the runner hands to node --test', () => {
  const listed = spawnSync(process.execPath, [RUNNER, '--list'], { encoding: 'utf8' });
  assert.equal(listed.status, 0, listed.stderr);
  assert.deepEqual(listed.stdout.trim().split('\n'), testFiles());
});
