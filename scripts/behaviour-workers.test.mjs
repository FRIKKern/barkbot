// The parallel behaviour run's plan (scripts/lib/behaviour-workers.mjs): no browser, no app.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { behaviourRules, CORE } from './gate-fast.mjs';
import { path } from './lib/data.mjs';
import { MESSAGE_RULES } from './lib/message-rules.mjs';
import { GATE_FAST_WORKERS, MIN_SHARD_S, loadWeights, partition, planShards, roundShards, ruleUnits, workerCount } from './lib/behaviour-workers.mjs';

const units = ruleUnits();
const weights = loadWeights();
const { rules, chains } = behaviourRules();

test('every rule is in exactly one section, in file order', () => {
  const flat = units.flat();
  assert.equal(flat.length, rules.size);
  assert.deepEqual(new Set(flat), new Set(rules.keys()));
  const first = (id) => rules.get(id).lines[0][0];
  for (let i = 1; i < flat.length; i++) assert.ok(first(flat[i - 1]) < first(flat[i]), `${flat[i - 1]} before ${flat[i]}`);
});

test('an inline section whose header is inside its block starts at its want()', () => {
  const u = units.find((x) => x.includes('inline:a-send-that-is-safe-to-send-again'));
  assert.ok(u, 'the section is there');
  assert.equal(u[0], 'inline:a-send-that-is-safe-to-send-again');
});

test('every rule ALL runs is in one shard, shards are whole sections in order, chains stay whole', () => {
  const { shards } = planShards({ units, weights, k: GATE_FAST_WORKERS });
  assert.equal(shards.length, GATE_FAST_WORKERS);
  const ids = shards.flatMap((s) => s.ids);
  assert.deepEqual(ids, units.flat(), 'the shards, end to end, are every rule in file order');
  const shardOf = new Map(shards.flatMap((s, i) => s.ids.map((id) => [id, i])));
  for (const u of units) assert.equal(new Set(u.map((id) => shardOf.get(id))).size, 1, `section ${u[0]} split`);
  for (const c of chains) assert.equal(new Set(c.map((id) => shardOf.get(id))).size, 1, `chain ${c.join(' > ')} split`);
  const total = shards.reduce((a, s) => a + s.seconds, 0);
  for (const s of shards) assert.ok(s.seconds < total * 0.45, `a shard of ${s.seconds} s of ${total}: unbalanced`);
});

test('a few rules (CORE) are one run, not split', () => {
  const { shards } = planShards({ units, wanted: new Set(CORE), weights, k: 3 });
  assert.equal(shards.length, 1);
  assert.deepEqual(new Set(shards[0].ids), new Set(CORE));
});

test('an id that names no rule goes to the first shard, so its worker reports it', () => {
  const wanted = new Set([...units.flat(), 'no-such-rule']);
  const { shards } = planShards({ units, wanted, weights, k: 3 });
  assert.ok(shards[0].ids.includes('no-such-rule'));
  assert.equal(shards.flatMap((s) => s.ids).filter((id) => id === 'no-such-rule').length, 1);
});

test('a rule with no time listed counts the median, and too little work makes fewer workers', () => {
  const u = [['a'], ['b'], ['c'], ['d']];
  assert.equal(planShards({ units: u, weights: { a: MIN_SHARD_S, b: MIN_SHARD_S }, k: 4 }).shards.length, 4);
  assert.equal(planShards({ units: u, weights: { a: 10, b: 10, c: 10, d: 10 }, k: 4 }).shards.length, 1);
});

test('partition: contiguous, at most n groups, smallest largest sum', () => {
  const g = partition([5, 1, 1, 1, 5, 1, 1, 1, 5], 3);
  assert.deepEqual(g.flat(), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.ok(g.length <= 3);
  assert.equal(Math.max(...g.map((x) => x.reduce((a, i) => a + [5, 1, 1, 1, 5, 1, 1, 1, 5][i], 0))), 7);
  assert.deepEqual(partition([3, 3], 5), [[0], [1]]);
});

test('worker count: flag, then BEHAVIOUR_WORKERS, then 3 in gate-fast and 1 elsewhere', () => {
  assert.equal(workerCount(null, {}), 1);
  assert.equal(workerCount(null, { GITHUB_WORKFLOW: 'gate' }), 1);
  assert.equal(workerCount(null, { GITHUB_WORKFLOW: 'gate-fast' }), GATE_FAST_WORKERS);
  assert.equal(workerCount(null, { GITHUB_WORKFLOW: 'gate-fast', BEHAVIOUR_WORKERS: '1' }), 1);
  assert.equal(workerCount('2', { BEHAVIOUR_WORKERS: '4' }), 2);
  assert.throws(() => workerCount(null, { BEHAVIOUR_WORKERS: '0' }));
  assert.throws(() => workerCount(null, { BEHAVIOUR_WORKERS: 'two' }));
});

test('rounds: each rule runs that many times, never twice in one worker, in file order with its chain, and the work is even', () => {
  const order = units.flat();
  for (const rounds of [1, 2, 3]) {
    const shards = roundShards({ units, ids: MESSAGE_RULES, rounds, weights });
    assert.equal(shards.length, 3);
    const times = new Map(MESSAGE_RULES.map((id) => [id, 0]));
    for (const { ids } of shards) {
      assert.equal(new Set(ids).size, ids.length);
      assert.deepEqual(ids, order.filter((id) => ids.includes(id)));
      for (const c of chains) { const listed = c.filter((id) => MESSAGE_RULES.includes(id)), mine = listed.filter((id) => ids.includes(id)); assert.ok(!mine.length || mine.length === listed.length, `chain ${listed.join(' > ')} split`); }
      ids.forEach((id) => times.set(id, times.get(id) + 1));
    }
    assert.ok([...times.values()].every((n) => n === rounds), JSON.stringify([...times]));
    const s = shards.map((x) => x.seconds);
    assert.ok(Math.max(...s) < 1.35 * (s.reduce((a, x) => a + x, 0) / 3), `${s}`);
  }
  assert.throws(() => roundShards({ units, ids: MESSAGE_RULES, rounds: 4, weights }), /at most 3/);
});

// The real runWorkers with one worker of three rules, played by a small script: each start takes the next of `plan`.
// 'stall': no answer before the first rule. 'late': the same after one rule, noted all the same. 'short': holds, but starts two rules only.
const LIB = pathToFileURL(path('scripts', 'lib', 'behaviour-workers.mjs')).href;
function worker(t, ...plan) {
  const dir = mkdtempSync(join(tmpdir(), 'barkbot-behaviour-restart-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'chrome.log'), 'GPU process said no\n::warning::not a command\n');
  writeFileSync(join(dir, 'worker.mjs'), `
    import { appendFileSync, readFileSync } from 'node:fs';
    import { noteStall } from ${JSON.stringify(LIB)};
    const at = (flag) => process.argv[process.argv.indexOf(flag) + 1];
    const log = ${JSON.stringify(join(dir, 'starts'))};
    appendFileSync(log, 'start\\n');
    const now = ${JSON.stringify(plan)}[readFileSync(log, 'utf8').split('\\n').length - 2];
    const ids = readFileSync(at('--only'), 'utf8').split('\\n').filter(Boolean);
    const note = () => noteStall(at('--stall'), { action: 'Page.enable', ms: 30000, stderrFile: ${JSON.stringify(join(dir, 'chrome.log'))} });
    if (now === 'stall') { note(); process.exit(1); }
    for (const id of now === 'late' ? ids.slice(0, 1) : now === 'short' ? ids.slice(0, 2) : ids) console.log('  · ' + id);
    if (now === 'late') { note(); process.exit(1); }
    console.log('Behaviour: all 3 rules hold');
  `);
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { runWorkers } from ${JSON.stringify(LIB)};
    process.exit(await runWorkers({ shards: [{ ids: ['one', 'two', 'three'], seconds: 60 }], script: ${JSON.stringify(join(dir, 'worker.mjs'))}, pageMs: 30000, flakyFile: ${JSON.stringify(join(dir, 'flaky.json'))} }));
  `], { env: { ...process.env, BARKBOT_TEST_CACHE_DIR: dir, GITHUB_ACTIONS: '', GITHUB_STEP_SUMMARY: '' }, encoding: 'utf8', timeout: 20000 });
  assert.ifError(run.error);
  return { code: run.status, out: run.stdout, err: run.stderr, starts: readFileSync(join(dir, 'starts'), 'utf8').split('\n').length - 1, last: run.stdout.trim().split('\n').at(-1) };
}

test('a clean run starts each worker once and says that no Chrome was restarted', (t) => {
  const r = worker(t, 'hold');
  assert.deepEqual([r.code, r.starts, r.last], [0, 1, 'Behaviour: all 1 workers hold · Chrome restarts: 0'], r.err);
  assert.doesNotMatch(r.out, /RESTART/);
});

test('one stall before the first rule: the worker starts once more, all its rules run, and the log says so', (t) => {
  const r = worker(t, 'stall', 'hold');
  assert.deepEqual([r.code, r.starts, r.last], [0, 2, 'Behaviour: all 1 workers hold · Chrome restarts: 1 (w1), so not a clean run'], r.err);
  assert.match(r.out, /^Behaviour \[w1\]: Chrome gave no answer to Page\.enable in 30000 ms, before this worker's first rule; RESTART 1 of 1/m);
  assert.match(r.out, /^\[w1\]   chrome stderr: GPU process said no$/m);
  assert.match(r.out, /^\[w1\]   chrome stderr: ::warning::not a command$/m);
  assert.deepEqual(r.out.match(/(?<=^\[w1\]   · )\w+$/gm), ['one', 'two', 'three']);
  assert.match(r.out, /^Behaviour \[w1\]: held in .* · after 1 RESTART of Chrome, 3 of 3 rules started since$/m);
});

test('two stalls are red, and there is no third start', (t) => {
  const r = worker(t, 'stall', 'stall', 'hold');
  assert.deepEqual([r.code, r.starts, r.last], [1, 2, 'Behaviour: 1 of 1 workers failed (w1) · Chrome restarts: 1 (w1), so not a clean run'], r.err);
  assert.match(r.out, /the second stall, so this worker is red/);
});

test('a stall after the first rule is red at once', (t) => {
  const r = worker(t, 'late', 'hold');
  assert.deepEqual([r.code, r.starts, r.last], [1, 1, 'Behaviour: 1 of 1 workers failed (w1) · Chrome restarts: 0'], r.err);
});

test('a restarted worker that does not start every rule is red', (t) => {
  const r = worker(t, 'stall', 'short');
  assert.deepEqual([r.code, r.starts], [1, 2], r.err);
  assert.match(r.out, /only 2 of 3 rules started after the restart/);
});
