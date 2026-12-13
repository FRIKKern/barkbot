// The parallel behaviour run's plan (scripts/lib/behaviour-workers.mjs): no browser, no app.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { behaviourRules, CORE } from './gate-fast.mjs';
import { GATE_FAST_WORKERS, MIN_SHARD_S, loadWeights, partition, planShards, ruleUnits, workerCount } from './lib/behaviour-workers.mjs';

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
