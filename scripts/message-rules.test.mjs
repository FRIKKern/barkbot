// The list of rules for sending and keeping messages, and that a train runs it three times with no second try.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { behaviourRules } from './gate-fast.mjs';
import { path } from './lib/data.mjs';
import { MESSAGE_RULES } from './lib/message-rules.mjs';

const workflow = (name) => readFileSync(path('.github', 'workflows', `${name}.yml`), 'utf8');

test('each name is a rule, once, in the order they run, with the rules it goes on from', () => {
  const { rules, chains } = behaviourRules();
  const listed = new Set(MESSAGE_RULES);
  assert.equal(listed.size, MESSAGE_RULES.length);
  assert.ok(listed.size >= 20, 'the list has lost its rules');
  assert.deepEqual(MESSAGE_RULES.filter((id) => !rules.has(id)), []);
  for (const c of chains) c.forEach((id, i) => { if (listed.has(id)) assert.deepEqual(c.slice(0, i).filter((x) => !listed.has(x)), [], `${id} goes on from these`); });
});

test('a rule named for sending or keeping words is in the list', () => {
  const named = [...behaviourRules().rules.keys()].filter((id) => /^(send|keep-words|words-reload|waiting-reload|draft|rail-draft)|^inline:.*-(send|words)-/.test(id));
  assert.deepEqual(named.filter((id) => !MESSAGE_RULES.includes(id)), []);
});

test('a train runs them three times: strict in the run of every rule, then two rounds, and only a plan of ALL is a train', () => {
  const y = workflow('gate-fast');
  const steps = y.slice(y.indexOf('\n  behaviour:\n'), y.indexOf('\n  gate-fast:\n'));
  assert.match(steps, /= ALL \]; then node scripts\/behaviour\.mjs --strict\n/);
  assert.match(steps, /\n        if: needs\.plan\.outputs\.mode == 'all'\n        run: node scripts\/behaviour\.mjs --rounds 2\n/);
  assert.doesNotMatch(steps, /continue-on-error|\|\| true/);
  assert.match(y, /\[ "\$PLAN" = success \] && \[ "\$MODE" = all \] \|\| \{ echo "::error::merge-gate/);
  assert.match(y, /\[ "\$RUN" = success \] && \[ "\$FAST" = success \] \|\| \{ echo "::error::merge-gate/);
});

test('a round is strict in every worker', () => {
  const b = readFileSync(path('scripts', 'behaviour.mjs'), 'utf8'), w = readFileSync(path('scripts', 'lib', 'behaviour-workers.mjs'), 'utf8');
  assert.match(b, /ids: \[\.\.\.MESSAGE_RULES\], seconds \}\)\), strict: true \}/);
  assert.match(b, /new Set\(has\('strict'\) \? MESSAGE_RULES : \[\]\)/);
  assert.match(w, /\.\.\.\(strict \? \['--strict'\] : \[\]\)/);
});

test('one red round is a red run, and names the rule; both green is green', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rounds-'));
  try {
    // A stand-in for behaviour.mjs: it says what it was given, and its second worker finds a red when told to.
    const script = join(dir, 'rules.mjs'), redFile = join(dir, 'red');
    writeFileSync(script, `import { writeFileSync, readFileSync } from 'node:fs';
      const a = process.argv, of = (k) => a[a.indexOf(k) + 1];
      if (!a.includes('--strict') || readFileSync(of('--only'), 'utf8').trim().split('\\n').length !== ${MESSAGE_RULES.length}) process.exit(9);
      if (process.env.BEHAVIOUR_WORKER === process.env.RED_IN) { writeFileSync(of('--red'), 'keep-words-same\\n'); console.log('Behaviour: 1 of 9 rules fail'); process.exit(1); }
      console.log('Behaviour: all 9 rules hold');`);
    const driver = join(dir, 'run.mjs');
    writeFileSync(driver, `const { runWorkers } = await import(${JSON.stringify(path('scripts', 'lib', 'behaviour-workers.mjs'))});
      const { MESSAGE_RULES } = await import(${JSON.stringify(path('scripts', 'lib', 'message-rules.mjs'))});
      const shard = () => ({ ids: [...MESSAGE_RULES], seconds: 1 });
      process.exit(await runWorkers({ shards: [shard(), shard()], script: ${JSON.stringify(script)}, pageMs: 1, flakyFile: ${JSON.stringify(join(dir, 'flaky'))}, strict: true, redFile: ${JSON.stringify(redFile)} }));`);
    const go = (red) => spawnSync(process.execPath, [driver], { encoding: 'utf8', env: { ...process.env, RED_IN: red, GITHUB_STEP_SUMMARY: '' } });
    const good = go('none'), bad = go('2/2');
    assert.equal(good.status, 0, good.stdout + good.stderr);
    assert.equal(bad.status, 1, bad.stdout + bad.stderr);
    assert.equal(readFileSync(redFile, 'utf8'), 'keep-words-same\n');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('--rounds asks for 1 to 3 and picks its own rules', () => {
  for (const a of [['--rounds', '0'], ['--rounds', '4'], ['--rounds', '2', '--only', 'rename'], ['--rounds', '2', '--url', 'http://x'], ['--rounds', '2', '--workers', '3']]) {
    const r = spawnSync(process.execPath, [path('scripts', 'behaviour.mjs'), ...a], { encoding: 'utf8', timeout: 30000 });
    assert.equal(r.status, 2, `${a.join(' ')}: ${r.stdout}${r.stderr}`);
    assert.match(r.stderr, /--rounds takes 1 to 3/);
  }
});
