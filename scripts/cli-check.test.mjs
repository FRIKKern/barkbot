import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { path } from './lib/data.mjs';

function checkout(t, entries) {
  const root = mkdtempSync(join(tmpdir(), 'barkbot cli '));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const entry of entries) cpSync(path(entry), join(root, entry), { recursive: true });
  return root;
}

function run(root, script, args = [], env = process.env) {
  const result = spawnSync(process.execPath, [join(root, 'scripts', script), ...args], {
    cwd: root, encoding: 'utf8', timeout: 30000, env,
  });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  return result;
}

test('check reads Git paths with non-ASCII characters and ignores deleted working files', (t) => {
  const root = checkout(t, ['.gitignore', 'AGENTS.md', 'CONTRIBUTING.md', 'JOURNEYS.md', 'QUALITY.md',
    'README.md', 'favicon.svg', 'app/src', 'docs', 'fixtures', 'parity', 'scripts', 'traces']);
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'pipe' });
  git('init', '-q');
  const note = 'notes å.md';
  const deleted = 'deleted.md';
  writeFileSync(join(root, note), '[broken](missing.md)\n');
  writeFileSync(join(root, deleted), '[deleted](also-missing.md)\n');
  git('add', '--', deleted);
  rmSync(join(root, deleted));
  const result = run(root, 'check.mjs');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /notes å\.md: broken link missing\.md/);
  assert.doesNotMatch(result.stderr, /deleted\.md|ENOENT/);
});

test('transcript-scenes names invalid captures without printing their contents', (t) => {
  const root = checkout(t, ['scripts/lib', 'scripts/transcript-scenes.mjs']);
  const id = 'oracle-turn-1040';
  const captures = join(root, 'fixtures', 'states');
  mkdirSync(captures, { recursive: true });
  const file = join(captures, `${id}.json`);
  for (const [data, message] of [
    ['a private fixture value', /invalid JSON/],
    [JSON.stringify({ id }), /expected an elements array/],
    [JSON.stringify({ id, elements: [{ i: 0, parent: 0 }] }), /element 0 has an invalid parent/],
    [JSON.stringify({ id, elements: [] }), /has no transcript/],
  ]) {
    writeFileSync(file, data);
    const result = run(root, 'transcript-scenes.mjs', ['--check']);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /fixtures\/states\/oracle-turn-1040\.json/);
    assert.match(result.stderr, message);
    assert.doesNotMatch(result.stderr, /a private fixture value/);
  }
});

test('build-check names the missing pnpm executable', (t) => {
  const root = checkout(t, ['scripts/lib/data.mjs', 'scripts/build-check.mjs']);
  mkdirSync(join(root, 'app'));
  const result = run(root, 'build-check.mjs', [], { ...process.env, PATH: root });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /pnpm.*ENOENT/);
});
