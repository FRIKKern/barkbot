// How behaviour.mjs runs a rule file (retry): once more when it fails, and red when it fails twice. A precondition that does
// not hold is that rule's red, and the rules after it still run. The harness's own code, read from its source; no browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { path } from './lib/data.mjs';

const src = readFileSync(path('scripts', 'behaviour.mjs'), 'utf8');
const from = src.indexOf('let attempt = null;'), to = src.indexOf('\n}\n', src.indexOf('async function retry(run) {')) + 3;
assert.ok(from > 0 && to > from, 'retry is where this test reads it');

/** `rules`: name -> what the rule does with { check, precondition }, on its first and its second try (`n`). */
async function run(rules, strict = []) {
  const said = [], sent = [];
  const process = { exit: (code) => { throw new Error(`the run ended with ${code}`); } };
  const console = { log: (x) => said.push(x), error: (x) => said.push(x) };
  const page = { send: async (method) => void sent.push(method) };
  const make = new Function('process', 'console', 'page', 'strict', `let ran = 0, failed = 0, wanted = null; const reds = new Set();\n${src.slice(from, to)}\nreturn { retry, check, precondition, as: (id) => { wanted = id; }, sum: () => ({ ran, failed, flaky: flaky.map((f) => f.rule), reds: [...reds] }) };`);
  const h = make(process, console, page, new Set(strict)), tries = {};
  for (const [id, rule] of Object.entries(rules)) { h.as(id); await h.retry(async () => rule({ ...h, n: (tries[id] = (tries[id] ?? 0) + 1) })); }
  return { ...h.sum(), said, sent, tries };
}
const good = ({ check }) => check('it holds', true);

test('a precondition that fails twice is that rule\'s red, and the rules after it still run', async () => {
  const r = await run({ first: good, bad: ({ precondition }) => precondition('the row is there', false, { top: 116 }), after: good, last: ({ check }) => check('this one is wrong', false) });
  assert.deepEqual(r.tries, { first: 1, bad: 2, after: 1, last: 2 });
  assert.equal(r.failed, 2, 'the precondition, and the last rule');
  assert.equal(r.ran, 4, 'and it counts as one that ran, so the sum is never fewer reds than rules');
  assert.ok(r.said.includes('  ✗ bad: precondition failed, nothing measured: the row is there {"top":116}'));
  assert.deepEqual(r.flaky, []);
  assert.ok(r.sent.includes('Emulation.clearDeviceMetricsOverride'), 'and the window is put back');
});

test('what failed before the precondition did is red as well', async () => {
  const r = await run({ bad: ({ check, precondition }) => { check('one', true); check('two', false); precondition('three', false); } });
  assert.deepEqual([r.failed, r.ran], [2, 3]);
});

test('a precondition that holds on the second try is flaky, as before, only if as much was checked', async () => {
  const held = await run({ slow: ({ check, precondition, n }) => { precondition('up', n === 2); check('it holds', true); } });
  assert.deepEqual([held.failed, held.flaky], [0, ['slow']]);
  const less = await run({ short: ({ check, precondition, n }) => { check('it holds', true); if (n === 1) { check('this too', true); precondition('up', false); } } });
  assert.deepEqual([less.failed, less.flaky], [1, []]);
});

test('control: outside a rule file a precondition ends the run, and so does a rule that throws twice', async () => {
  const h = async (rule) => run({ rule });
  await assert.rejects(h(() => { throw new Error('the page is gone'); }), /the page is gone/);
  assert.match(src, /if \(attempt\) throw new Unmet\([^\n]*process\.exit\(1\); \};/);
});

test('a rule that is held strictly gets no second try: what would have been flaky is red, by name', async () => {
  const shaky = ({ check, n }) => check('the words are kept', n === 2), late = ({ precondition, n }) => precondition('up', n === 2);
  const strict = await run({ shaky, late, other: shaky, good }, ['shaky', 'late', 'good']);
  assert.deepEqual(strict.tries, { shaky: 1, late: 1, other: 2, good: 1 });
  assert.deepEqual([strict.failed, strict.flaky, strict.reds], [2, ['other'], ['shaky', 'late']]);
  await assert.rejects(run({ gone: ({ n }) => { if (n === 1) throw new Error('the page is gone'); } }, ['gone']), /the page is gone/);
  const usual = await run({ shaky, late, good });
  assert.deepEqual([usual.failed, usual.flaky, usual.reds], [0, ['shaky', 'late'], []]);
});
