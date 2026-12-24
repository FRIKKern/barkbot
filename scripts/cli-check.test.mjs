import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { path } from './lib/data.mjs';

function checkout(t, entries) {
  // realpath: macOS TMPDIR (/var/folders) is a symlink to /private/var; import.meta.url resolves it, argv[1] does not.
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'barkbot cli ')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const entry of entries) cpSync(path(entry), join(root, entry), { recursive: true });
  return root;
}

// The whole check runs in here once more: on a busy machine it takes longer than 30 s. A run that is ended for its time gave no answer, and says so.
const RUN_MS = 120_000;
function run(root, script, args = [], env = process.env, ms = RUN_MS) {
  const result = spawnSync(process.execPath, [join(root, 'scripts', script), ...args], {
    cwd: root, encoding: 'utf8', timeout: ms, env,
  });
  if (result.error?.code === 'ETIMEDOUT') assert.fail(`${script} ran out of time: it was not done after ${ms / 1000} s, so this says nothing about its answer (a busy machine?)`);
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

test('a script that is not done in its time is said to have run out of time', (t) => {
  const root = checkout(t, []);
  mkdirSync(join(root, 'scripts'));
  writeFileSync(join(root, 'scripts', 'slow.mjs'), 'setTimeout(() => {}, 60_000);\n');
  assert.throws(() => run(root, 'slow.mjs', [], process.env, 300), /^AssertionError.*: slow\.mjs ran out of time: it was not done after 0\.3 s/);
  assert.equal(RUN_MS, 120_000);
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

// Both generators look for --check alone: a typo (--chek) or an extra word used to fall through to a write, exit 0,
// over the SVGs npm run check compares (transcript-scenes.mjs had the same hole, #700).
for (const [script, outputs] of [
  ['generate-marks.mjs', ['docs/images/brand/marks-light.svg', 'docs/images/brand/marks-dark.svg', 'favicon.svg', 'app/src/components/mark.ts', 'tui/mark.ts']],
  ['generate-hero.mjs', ['docs/images/brand/hero-light.svg', 'docs/images/brand/hero-dark.svg', 'docs/images/hero.svg']],
]) {
  test(`${script} refuses an argument other than --check and writes nothing`, (t) => {
    const root = checkout(t, ['scripts/lib', 'scripts/marks', 'scripts/hero', `scripts/${script}`, 'docs/images']);
    const sentinel = '<!-- not written by the generator -->\n';
    for (const file of outputs) { mkdirSync(dirname(join(root, file)), { recursive: true }); writeFileSync(join(root, file), sentinel); }
    for (const args of [['--chek'], ['--checks'], ['--check', '--check'], ['--check', 'extra']]) {
      const result = run(root, script, args);
      assert.equal(result.status, 2, `${args.join(' ')}: ${result.stderr}`);
      assert.match(result.stderr, new RegExp(`usage: node scripts/${script.replace('.', '\\.')} \\[--check\\]`));
      for (const file of outputs) assert.equal(readFileSync(join(root, file), 'utf8'), sentinel, `${args.join(' ')} wrote ${file}`);
    }
    // A lone --check still only compares: stale, exit 1, nothing written.
    const result = run(root, script, ['--check']);
    assert.equal(result.status, 1, result.stderr);
    for (const file of outputs) assert.equal(readFileSync(join(root, file), 'utf8'), sentinel);
  });
}
