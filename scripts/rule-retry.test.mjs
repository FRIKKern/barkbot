// How behaviour.mjs runs a rule file (retry): once more when it fails, and red when it fails twice. A precondition that does
// not hold, or a throw, is that rule's red, and the rules after it still run, from a page and a stand-in put back (putBack);
// the rules asked for that never started are named. The harness's own code, read from its source; no browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { path } from './lib/data.mjs';

const src = readFileSync(path('scripts', 'behaviour.mjs'), 'utf8');
const from = src.indexOf('let attempt = null;'), to = src.indexOf('\n}\n', src.indexOf('async function retry(run, most = 2) {')) + 3;
assert.ok(from > 0 && to > from, 'retry is where this test reads it');

/** `rules`: name -> what the rule does with { check, precondition, stub, page }, on its first and its second try (`n`).
 *  `once`: the rules that get one try (oneTry). `stub`: the stand-in. `loads`: whether a page still opens. */
async function run(rules, strict = [], { once = [], stub = {}, loads = () => true } = {}) {
  const said = [], sent = [], opened = [];
  const process = { exit: (code) => { throw new Error(`the run ended with ${code}`); } };
  const console = { log: (x) => said.push(x), error: (x) => said.push(x) };
  const page = { send: async (method) => void sent.push(method) };
  const open = async (url) => { if (!loads()) throw new Error('the page does not load'); opened.push(url); };
  const until = async (fn) => { if (!(await fn())) throw new Error('timed out'); };
  const none = async () => {}, given = { process, console, page, strict: new Set(strict), stub, open, until, wait: none, ev: none, windowFocus: none, moreLine: { on: none, off: none } };
  const make = new Function(...Object.keys(given), `let ran = 0, failed = 0, wanted = null; const reds = new Set();\n${src.slice(from, to)}\nlastOpened = '/before'; return { retry, oneTry, check, precondition, as: (id) => { wanted = id; }, sum: () => ({ ran, failed, flaky: flaky.map((f) => f.rule), reds: [...reds] }) };`);
  const h = make(...Object.values(given)), tries = {};
  for (const [id, rule] of Object.entries(rules)) { h.as(id); await (once.includes(id) ? h.oneTry : h.retry)(async () => rule({ ...h, stub, page, n: (tries[id] = (tries[id] ?? 0) + 1) })); }
  return { ...h.sum(), said, sent, tries, opened, h };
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

test('a rule that throws is its own red, with the error\'s words, and the rules after it still run', async () => {
  const gone = () => { throw new Error('the menu never came'); };
  const r = await run({ gone, chained: gone, after: good }, [], { once: ['chained'] });
  assert.deepEqual(r.tries, { gone: 2, chained: 1, after: 1 });
  assert.deepEqual([r.failed, r.ran, r.reds, r.flaky], [2, 3, ['gone', 'chained'], []]);
  for (const id of ['gone', 'chained']) assert.ok(r.said.some((x) => x.startsWith(`  ✗ ${id}: stopped before its end: the menu never came (at `)), id);
});

test('a rule with one try is red the first time, and never flaky', async () => {
  const r = await run({ chained: ({ check, n }) => check('it holds', n === 2), after: good }, [], { once: ['chained'] });
  assert.deepEqual([r.tries, r.failed, r.flaky, r.reds], [{ chained: 1, after: 1 }, 1, [], ['chained']]);
});

test('what a stopped rule left is put back before the next one: the stand-in as it was, held answers given, the page loaded anew', async () => {
  const answers = ['one'], prefs = new Map([['bots', 1]]), streams = ['open line'];
  const stub = { answers, prefs, streams, slow: new Set(), hosts: ['up'], holdSend: false, heldSends: [], hung: [] };
  let given = 0, cut = 0, seen = null;
  const r = await run({
    bad: ({ stub, precondition }) => {
      Object.assign(stub, { holdSend: true, hosts: [], madeUp: 1 });
      stub.answers.push('two'); stub.prefs.set('bots', 2); stub.slow.add('x');
      stub.heldSends.push(() => { given++; stub.answers.push('late'); }); stub.hung.push({ destroy: () => cut++ });
      precondition('up', false);
    },
    next: ({ stub, check }) => { seen = { ...stub, prefs: [...stub.prefs], slow: stub.slow.size }; check('it holds', true); },
  }, [], { once: ['bad'], stub });
  assert.deepEqual(seen, { answers: ['one'], prefs: [['bots', 1]], streams, slow: 0, hosts: ['up'], holdSend: false, heldSends: [], hung: [] });
  assert.deepEqual([given, cut], [1, 1]);
  assert.ok(stub.answers === answers && stub.prefs === prefs && stub.streams === streams, 'the same lists as before, not copies');
  assert.deepEqual(r.opened, ['/before']);
  assert.equal(r.failed, 1);
});

test('control: a rule that fails a check but does not stop puts nothing back', async () => {
  const r = await run({ bad: ({ check, stub }) => { stub.hosts = []; check('no', false); } }, [], { once: ['bad'], stub: { hosts: ['up'] } });
  assert.deepEqual([r.opened, r.sent], [[], []]);
});

test('a page that no longer loads after a stopped rule ends the run', async () => {
  await assert.rejects(run({ bad: ({ precondition }) => precondition('up', false), after: good }, [], { loads: () => false }), /the page does not load/);
});

test('in a setup section a precondition is a red by the section\'s name, and the section goes on', async () => {
  const { h, said } = await run({});
  h.as('two bots');
  h.precondition('it is up', true); h.precondition('the row is there', false, { top: 1 });
  assert.deepEqual(h.sum(), { ran: 1, failed: 1, flaky: [], reds: ['two bots'] });
  assert.ok(said[0].startsWith('  ✗ two bots: precondition failed: the row is there {"top":1}'));
});

test('no rule is called bare: one that stops would take the run with it', () => {
  const bare = src.split('\n').filter((l) => /^\s*if \((?:want\('[^']+'\)|once)\) (?!await (?:retry|oneTry)\(|\{ await oneTry\()/.test(l));
  assert.deepEqual(bare, []);
});

// The end: what process.on('exit') says, run as it stands in the source.
const at = src.indexOf("process.on('exit', () => {\n  let asked"), endOf = src.indexOf('\n});\n', at) + 5;
assert.ok(at > 0 && endOf > at, 'the last word is where this test reads it');
function atExit({ only = null, seen, ended, code = 0 }) {
  const said = [], process = { exitCode: code, on: (_, f) => f() };
  new Function('process', 'console', 'only', 'seen', 'ended', 'ruleUnits', src.slice(at, endOf))(process, { log: (x) => said.push(x) }, only && new Set(only), new Set(seen), ended, () => [['a', 'b'], ['c']]);
  return { said, code: process.exitCode };
}

test('the rules asked for that never started are named, and no such run is green', () => {
  assert.deepEqual(atExit({ only: ['a', 'b', 'c'], seen: ['a'], ended: false }), { said: ['Behaviour: 2 of the rules asked for never started: b, c'], code: 1 });
  assert.deepEqual(atExit({ seen: ['a'], ended: false, code: 143 }), { said: ['Behaviour: 2 of the rules asked for never started: b, c'], code: 143 });
  assert.deepEqual(atExit({ only: ['a'], seen: ['a', 'b'], ended: true }), { said: [], code: 0 });
  assert.deepEqual(atExit({ seen: ['a', 'b'], ended: true }), { said: [], code: 0 }, 'with --url the rules of the live page are not asked for');
});

test('a rule that is held strictly gets no second try: what would have been flaky is red, by name', async () => {
  const shaky = ({ check, n }) => check('the words are kept', n === 2), late = ({ precondition, n }) => precondition('up', n === 2);
  const strict = await run({ shaky, late, other: shaky, good }, ['shaky', 'late', 'good']);
  assert.deepEqual(strict.tries, { shaky: 1, late: 1, other: 2, good: 1 });
  assert.deepEqual([strict.failed, strict.flaky, strict.reds], [2, ['other'], ['shaky', 'late']]);
  const gone = await run({ gone: ({ n }) => { if (n === 1) throw new Error('the page is gone'); } }, ['gone']);
  assert.deepEqual([gone.tries, gone.failed, gone.reds], [{ gone: 1 }, 1, ['gone']]);
  const usual = await run({ shaky, late, good });
  assert.deepEqual([usual.failed, usual.flaky, usual.reds], [0, ['shaky', 'late'], []]);
});
