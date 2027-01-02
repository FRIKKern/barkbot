// A few rules over and over (scripts/lib/behaviour-repeat.mjs, behaviour.mjs --repeat): no browser.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { pathToFileURL } from 'node:url';
import { path } from './lib/data.mjs';
import { notRepeatable, repeatRules } from './lib/behaviour-repeat.mjs';

/** `plan`: what each run gives, in the order they run; the rest hold with two checks. */
async function passes(n, plan = [], more = {}) {
  const ran = [], log = [], kept = [];
  const rules = ['first', 'second'].map((id) => ({ id, run: id }));
  const one = async (run, id) => { ran.push(id); more.tick?.(); return { fails: [], checked: 2, ...plan[ran.length - 1] }; };
  const out = await repeatRules({ rules, passes: n, one, saw: async () => ({ box: 'words' }), write: (t) => kept.push(structuredClone(t)), log: (l) => log.push(l), ...more.given });
  return { ...out, ran, log, kept };
}

test('the rules keep their order in every pass, and a red stops neither its pass nor the next', async () => {
  const r = await passes(3, [{ fails: ['threw: no message'] }]);
  assert.deepEqual(r.ran, ['first', 'second', 'first', 'second', 'first', 'second']);
  assert.equal(r.passes, 3);
  assert.deepEqual(r.reds, [{ pass: 1, id: 'first', fails: ['threw: no message'], page: { box: 'words' } }]);
});

test('the count is kept after every red and every pass, and says it is over only at the end', async () => {
  const r = await passes(2, [{}, { fails: ['red'] }]);
  assert.deepEqual(r.kept.map((t) => [t.passes, t.reds.length, t.over]), [[0, 0, false], [0, 1, false], [0, 1, false], [1, 1, false], [2, 1, false], [2, 1, true]]);
});

test('a red is counted before its page is read, and one in the setup counts as well', async () => {
  const kept = [];
  await assert.rejects(repeatRules({ rules: [{ id: 'first', run: 'first' }], passes: 1, before: 2, one: async () => ({ fails: ['red'], checked: 1 }), saw: async () => { throw new Error('the page is gone'); }, write: (t) => kept.push(structuredClone(t)), log() {} }));
  assert.deepEqual(kept.at(-1).reds.map((r) => [r.pass, r.id]), [[0, 'the setup'], [1, 'first']]);
  assert.equal(kept.at(-1).over, false);
});

test('a rule that checks nothing, or less than when it held, is red', async () => {
  const r = await passes(2, [{ checked: 0 }, {}, {}, { checked: 1 }]);
  assert.deepEqual(r.reds.map((x) => [x.pass, x.id, x.fails[0]]), [[1, 'first', 'checked 0 of at least 1'], [2, 'second', 'checked 1 of 2']]);
});

test('no pass begins that would not be over in time', async () => {
  let t = 0;
  const r = await passes(50, [], { tick: () => { t += 100; }, given: { now: () => t, until: 1000 } });
  assert.deepEqual([r.passes, t], [4, 800], 'a fifth of 200 would end at 1000, with the margin later');
  assert.match(r.log.at(-1), /No time for pass 5: 4 of 50 passes done/);
  assert.equal(r.kept.at(-1).over, true);
});

// The harness's own code for a worker of --repeat, with two made-up rules between which another stands that was not asked for.
test('in the harness the rules asked for are kept where they stand and run in passes, and the run ends there', async () => {
  const src = readFileSync(path('scripts', 'behaviour.mjs'), 'utf8');
  const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return src.slice(i, j); };
  const order = [], flags = { passes: '2', until: null, tally: 'count' }, left = {}, out = [];
  const stub = { heldSends: [(ok) => order.push(`let go ${ok}`)], holdSend: false, sawWait: null };
  const rule = { first: 0 };
  class Exit extends Error {}
  await assert.rejects(runInNewContext(`(async () => {
    let ended = false;
    ${cut('const seen = new Set()', 'const freePort =')}
    ${cut('let failed = 0, ran = 0;', 'const mouse =')}
    if (want('first')) await retry(async () => { order.push('first'); if (!rule.first++) { stub.holdSend = true; stub.sawWait = { box: 'mine' }; throw new Error('no message'); } check('it holds', true); });
    if (want('other')) await retry(async () => order.push('other'));
    if (want('second')) await retry(async () => { order.push('second'); check('it holds', true); });
    order.push('the rest of the file');
  })()`, { order, rule, stub, reds: new Set(), strict: new Set(['first', 'second']), only: new Set(['first', 'second']), opt: (k) => flags[k] ?? null, ev: async () => ({}), page: { send: async () => {} },
    hands: () => ({ showing: async () => ({ box: '' }) }), repeatRules, writeFileSync: (f, s) => { left[f] = JSON.parse(s); }, console: { log: (l) => out.push(l), error: (l) => out.push(l) }, process: { exit: (c) => { throw new Exit(String(c)); } } }), /^Error: 1$|^1$/);
  assert.deepEqual(order, ['first', 'let go false', 'second', 'first', 'second']);
  assert.equal(stub.holdSend, false);
  assert.deepEqual(left.count, { passes: 2, of: 2, reds: [{ pass: 1, id: 'first', fails: ['threw: no message'], page: { atTheWait: { box: 'mine' } } }], over: true });
  assert.equal(out.at(-1), 'Behaviour: 1 of 4 rules fail');
});

test('in the harness a red outside the rule\'s own checks, or in the setup, ends the run red and stands in the count', async () => {
  const src = readFileSync(path('scripts', 'behaviour.mjs'), 'utf8');
  const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return src.slice(i, j); };
  const go = async (setup, rule) => {
    const left = {}, flags = { passes: '1', tally: 'count' };
    let code = null;
    await runInNewContext(`(async () => {
      let ended = false;
      ${cut('const seen = new Set()', 'const freePort =')}
      ${cut('let failed = 0, ran = 0;', 'const mouse =')}
      ${setup}
      if (want('only-one')) await retry(async () => { check('it holds', true); ${rule} });
    })()`, { stub: { heldSends: [] }, reds: new Set(), strict: new Set(['only-one']), only: new Set(['only-one']), opt: (k) => flags[k] ?? null, ev: async () => ({}), page: { send: async () => {} }, hands: () => ({ showing: async () => ({ box: '' }) }),
      repeatRules, writeFileSync: (f, s) => { left[f] = JSON.parse(s); }, console: { log() {}, error() {} }, process: { exit: (c) => { code = c; throw new Error('exit'); } } }).catch((e) => assert.equal(e.message, 'exit'));
    return [code, left.count.reds.map((r) => [r.pass, r.id])];
  };
  assert.deepEqual(await go('', ''), [0, []]);
  assert.deepEqual(await go('', 'failed++;'), [1, [[1, 'only-one']]]);
  assert.deepEqual(await go("check('the setup holds', false);", ''), [1, [[0, 'the setup']]]);
});

test('the keep-words rules can be repeated; one with no call, two calls or a section of its own cannot', () => {
  const src = readFileSync(path('scripts', 'behaviour.mjs'), 'utf8'), can = ['words-reload', 'waiting-reload', 'keep-words', 'busy-keeps-words', 'keep-words-same', 'keep-words-focus'];
  assert.deepEqual(notRepeatable([...can, 'no-such-rule', 'create-once', 'inline:bounded-reads'], src), ['no-such-rule', 'create-once', 'inline:bounded-reads']);
});

// The real runWorkers, three workers played by a small script: what each leaves in its count, and its exit.
const url = (...p) => JSON.stringify(pathToFileURL(path(...p)).href);
function three(t, ...left) {
  const dir = mkdtempSync(join(tmpdir(), 'barkbot-behaviour-repeat-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'worker.mjs'), `
    import { writeFileSync } from 'node:fs';
    const at = (flag) => process.argv[process.argv.indexOf(flag) + 1], i = Number(process.env.BEHAVIOUR_WORKER[0]) - 1;
    const { code = 0, ...tally } = ${JSON.stringify(left)}[i];
    if (at('--passes') !== '4' || at('--until') !== '99' || !process.argv.includes('--strict')) process.exit(3);
    writeFileSync(at('--tally'), JSON.stringify({ of: 4, reds: [], ...tally }));
    process.exit(code);
  `);
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { runWorkers } from ${url('scripts', 'lib', 'behaviour-workers.mjs')};
    const ids = ['first', 'second'];
    process.exit(await runWorkers({ shards: [0, 1, 2].map(() => ({ ids, seconds: 60 })), script: ${JSON.stringify(join(dir, 'worker.mjs'))}, pageMs: 30000, flakyFile: ${JSON.stringify(join(dir, 'flaky.json'))}, strict: true, repeat: 4, until: 99 }));
  `], { env: { ...process.env, BARKBOT_TEST_CACHE_DIR: dir, GITHUB_ACTIONS: '', GITHUB_STEP_SUMMARY: '' }, encoding: 'utf8', timeout: 40000 });
  assert.ifError(run.error);
  return { code: run.status, out: run.stdout };
}

test('three workers that hold are green, and one that stopped in time says so', (t) => {
  const r = three(t, { passes: 4, over: true }, { passes: 3, over: true }, { passes: 4, over: true });
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^Behaviour repeat \[w2\]: 3 of 4 passes, 0 red, stopped in time$/m);
  assert.match(r.out, /^Behaviour repeat: 11 of 12 passes, 0 red$/m);
});

test('a red in one worker is a red run, with the pass, the rule and the page; a count cut off is no green', (t) => {
  const reds = [{ pass: 2, id: 'second', fails: ['threw: no message'], page: { box: 'words' } }];
  const r = three(t, { passes: 4, over: true, reds, code: 1 }, { passes: 2, over: false }, { passes: 0, over: true });
  assert.equal(r.code, 1);
  assert.match(r.out, /^ {2}\[w1\] pass 2, second: threw: no message\n {4}page: \{"box":"words"\}$/m);
  assert.match(r.out, /^Behaviour repeat \[w2\]: 2 of 4 passes, 0 red, CUT OFF: this is no green$/m);
  assert.match(r.out, /^Behaviour repeat: 6 of 12 passes, 1 red, 2 of 3 workers cut off$/m);
  assert.match(r.out, /3 of 3 workers failed \(w1, w2, w3\)/);
});

test('--repeat runs only when asked for with its rules, and no workflow asks for it', () => {
  // The flags are looked at before the guard against a browser, so nothing starts.
  for (const args of [['--repeat', '2'], ['--repeat', '0', '--only', 'keep-words'], ['--repeat', '51', '--only', 'keep-words'], ['--repeat', '2', '--only', 'keep-words', '--workers', '2'], ['--minutes', '5']]) {
    const r = spawnSync(process.execPath, [path('scripts', 'behaviour.mjs'), ...args], { encoding: 'utf8', timeout: 30000 });
    assert.equal(r.status, 2, `${args.join(' ')}: ${r.stderr}`);
  }
  for (const f of readdirSync(path('.github', 'workflows'))) assert.doesNotMatch(readFileSync(path('.github', 'workflows', f), 'utf8'), /--repeat/);
});
