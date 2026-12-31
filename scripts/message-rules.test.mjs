// The list of rules for sending and keeping messages, and that a train runs it three times with no second try.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { behaviourRules } from './gate-fast.mjs';
import { path } from './lib/data.mjs';
import { MESSAGE_RULES, OTHER_RULES, touches } from './lib/message-rules.mjs';

const workflow = (name) => readFileSync(path('.github', 'workflows', `${name}.yml`), 'utf8');

test('each name is a rule, once, in the order they run, with the rules it goes on from', () => {
  const { rules, chains } = behaviourRules();
  const listed = new Set(MESSAGE_RULES);
  assert.equal(listed.size, MESSAGE_RULES.length);
  assert.ok(listed.size >= 20, 'the list has lost its rules');
  assert.deepEqual(MESSAGE_RULES.filter((id) => !rules.has(id)), []);
  for (const c of chains) c.forEach((id, i) => { if (listed.has(id)) assert.deepEqual(c.slice(0, i).filter((x) => !listed.has(x)), [], `${id} goes on from these`); });
});

test('every rule that sends a message or writes in a message box is in one of the two lists, and in one only', () => {
  const { rules } = behaviourRules();
  const source = (id) => (id.startsWith('inline:') ? rules.get(id).source : readFileSync(path('scripts', 'lib', `${id}.mjs`), 'utf8'));
  const seen = [...rules.keys()].filter((id) => touches(source(id))), other = Object.keys(OTHER_RULES);
  assert.ok(seen.length >= 70, `only ${seen.length} seen: the test has lost its eyes`);
  assert.deepEqual(seen.filter((id) => !MESSAGE_RULES.includes(id) && !other.includes(id)), [], 'about sending or keeping words: MESSAGE_RULES; about something else: OTHER_RULES, with what (scripts/lib/message-rules.mjs)');
  assert.deepEqual(other.filter((id) => MESSAGE_RULES.includes(id)), [], 'in both');
  assert.deepEqual(other.filter((id) => !seen.includes(id)), [], 'sends and writes nothing: take it off OTHER_RULES');
  assert.ok(Object.values(OTHER_RULES).every((why) => why.length > 5));
});

test('control: it sees a send, words put in Prompt and a helper that does either, and not a comment about one', () => {
  for (const s of ["const n = stub.sent.length;", "await typeSend('hello');", "await askHere(options, 'hello');", "await ev(() => document.querySelector('.prompt').focus()); await page.send('Input.insertText', { text });"]) assert.equal(touches(s), true, s);
  for (const s of ['// after stub.sent has it', 'const x = 1; // typeSend(', "document.querySelector('.prompt').getBoundingClientRect()", "await page.send('Input.insertText', { text: 'a name' });"]) assert.equal(touches(s), false, s);
});

test('a train runs them three times: strict in the run of every rule, then two rounds in a job of their own, and only a plan of ALL is a train', () => {
  const y = workflow('gate-fast');
  const at = ['behaviour', 'behaviour-rounds', 'gate-fast', 'train-gate'].map((j) => y.indexOf(`\n  ${j}:\n`));
  assert.ok(at.every((n, i) => n > (i ? at[i - 1] : 0)), 'the four jobs are there, in this order');
  const steps = y.slice(at[0], at[1]), rounds = y.slice(at[1], at[2] + 1), fast = y.slice(at[2], at[3]), train = y.slice(at[3]);
  assert.match(steps, /= ALL \]; then node scripts\/behaviour\.mjs --strict\n/);
  assert.match(rounds, /\n      - name: [^\n]*\n        run: node scripts\/behaviour\.mjs --rounds 2\n$/);
  assert.match(rounds, /\n    needs: plan\n/);
  assert.match(rounds, /\n    if: >-\n      needs\.plan\.outputs\.mode == 'all' && \(/);
  assert.doesNotMatch(steps + rounds, /continue-on-error|\|\| true/);
  // Both checks wait for the rounds and are red without them.
  for (const job of [fast, train]) {
    assert.match(job, /\n    needs: \[plan, behaviour, behaviour-rounds[\],]/);
    assert.match(job, /\n          ROUNDS: \$\{\{ needs\.behaviour-rounds\.result \}\}\n/);
  }
  assert.match(fast, /if \[ "\$MODE" = all \] && \[ "\$ROUNDS" != success \]; then echo "::error::gate-fast: [^\n]*exit 1; fi\n/);
  assert.match(train, /\[ "\$ROUNDS" = success \] \|\| \{ echo "::error::merge-gate: [^\n]*ok=0; \}\n/);
  assert.match(y, /\[ "\$PLAN" = success \] && \[ "\$MODE" = all \] \|\| \{ echo "::error::merge-gate/);
  assert.match(y, /\[ "\$RUN" = success \] && \[ "\$FAST" = success \] \|\| \{ echo "::error::merge-gate/);
});

test('a round is strict in every worker', () => {
  const b = readFileSync(path('scripts', 'behaviour.mjs'), 'utf8'), w = readFileSync(path('scripts', 'lib', 'behaviour-workers.mjs'), 'utf8');
  assert.match(b, /roundShards\(\{ units: ruleUnits\(\), ids: MESSAGE_RULES, rounds: n, weights: loadWeights\(\) \}\), strict: true \}/);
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
