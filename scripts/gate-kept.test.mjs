// Gate A's list of reasons (scripts/lib/gate-kept.mjs), with no browser: the recorded runs in parity/gate-a against it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { KEPT, KINDS, keptProblems, reason, sameOff, strayStates } from './lib/gate-kept.mjs';
import { path, readJSON } from './lib/data.mjs';

const runs = readdirSync(path('parity', 'gate-a')).filter((f) => f.endsWith('.json')).map((f) => readJSON('parity', 'gate-a', f));
const one = (key, why, id = 'oracle-x') => [{ id, results: [{ key, pass: why === undefined, why }] }];
const line = { states: ['x'], check: 'span:A', kind: 'on purpose', off: 'box off by 0,0,12.3,0', why: 'a reason long enough to read' };

test('every recorded ✗ has its reason, and every reason its ✗', () => {
  assert.ok(runs.length > 50 && runs.some((r) => r.results.some((c) => !c.pass)));
  assert.deepEqual(keptProblems(runs), []);
});

test('each line names captured states, one kind and a reason; no ✗ is explained twice', () => {
  const seen = new Set();
  for (const k of KEPT) {
    assert.ok(KINDS.includes(k.kind), k.check);
    assert.ok(k.why.length > 20 && k.off && k.states.length, k.check);
    for (const s of k.states) {
      assert.ok(existsSync(path('fixtures', 'states', `oracle-${s}.json`)), s);
      assert.ok(!seen.has(`${s} ${k.check}`), `${s} ${k.check}`);
      seen.add(`${s} ${k.check}`);
    }
  }
});

test('a ✗ with no line fails, and so does a line whose check passes or is gone', () => {
  assert.match(keptProblems(one('span:B', 'missing'), [line]).join(), /span:B: "missing" has no reason/);
  assert.match(keptProblems(one('span:A'), [line]).join(), /passes now/);
  assert.match(keptProblems(one('span:B'), [line]).join(), /no longer checked/);
  assert.deepEqual(keptProblems(one('span:A', 'box off by 0,0,12.3,0'), [line]), []);
  assert.deepEqual(keptProblems(one('span:A', 'missing', 'oracle-y'), []).length, 1); // a state run alone is judged alone
});

test('a failure names the line in the file and says what to do with it', () => {
  const source = readFileSync(path('scripts', 'lib', 'gate-kept.mjs'), 'utf8').split('\n');
  const told = (id, key, why) => keptProblems(one(key, why, id)).find((p) => p.startsWith(`${id} ${key}:`));
  for (const k of KEPT) {
    const said = told(`oracle-${k.states[0]}`, k.check), n = Number(/gate-kept\.mjs:(\d+): /.exec(said)?.[1]);
    assert.ok(source[n - 1].startsWith('  { states: ') && [`check: '${k.check}'`, `check: "${k.check}"`].some((c) => source[n - 1].includes(c)), said);
    assert.match(said, k.states.length === 1 ? /take the line out$/ : new RegExp(`take '${k.states[0]}' out of its states$`));
  }
  assert.match(told('oracle-settings', 'control:Send with ⌘↵', 'missing'), /gate-kept\.mjs:\d+: off: 'missing'$/);
  assert.match(told('oracle-file-sent', 'time', 'missing'), /take 'file-sent' out of its states and give it a line of its own with off: 'missing'$/);
  assert.match(told('oracle-library', 'span:New', 'missing'), /add to KEPT in .*\n\s+\{ states: \['library'\], check: 'span:New', .* off: 'missing', why: '…' \},$/);
});

test('a state nobody captured is told, and the gate asks both questions before it can pass', () => {
  assert.match(strayStates(['oracle-y'], [line]).join(), /oracle-x is no captured state/);
  assert.deepEqual(strayStates(readdirSync(path('fixtures', 'states')).map((f) => f.replace('.json', ''))), []);
  const gate = readFileSync(path('scripts', 'gate.mjs'), 'utf8');
  assert.match(gate, /stray = strayStates\(everyState[^\n]*\nif \(stray\.length\) \{[^\n]*gate-kept\.mjs does not hold[^\n]*process\.exit\(1\); \}/);
  assert.match(gate, /const unexplained = keptProblems\(report\.states[^\n]*\n(if \(unexplained\.length\) \{[^\n]*process\.exit\(1\); \})/);
  assert.ok(gate.indexOf('if (unexplained.length)') < gate.indexOf('if (CI) {\n  if (unrecorded'));
});

test('one line explains one ✗, not two under the same name', () => {
  const twice = [{ id: 'oracle-x', results: [1, 2].map(() => ({ key: 'span:A', pass: false, why: 'box off by 0,0,12.3,0' })) }];
  assert.match(keptProblems(twice, [line]).join(), /2 ✗ under one name/);
});

test('a reason holds for its own difference only: 1 pt of place, and nothing of a colour', () => {
  assert.equal(sameOff('box off by 0,0,12.3,0', 'box off by 0,0,13.1,0'), true);
  assert.equal(sameOff('box off by 0,0,12.3,0', 'box off by 0,0,14,0'), false);
  assert.equal(sameOff('box off by 0,0,12.3,0', 'box off by 0,0,12.3,0; color red ≠ blue'), false);
  assert.equal(sameOff('background-color rgba(1, 1, 1, 0.35) ≠ rgba(1, 1, 1, 0.04)', 'background-color rgba(1, 1, 1, 0.3) ≠ rgba(1, 1, 1, 0.04)'), false);
  const both = 'box off by 0,0,12.3,0; background-color rgba(1, 1, 1, 0.35) ≠ rgba(1, 1, 1, 0.04)';
  assert.equal(sameOff(both, both.replace('12.3', '13')), true); // room for the place
  assert.equal(sameOff(both, both.replace('0.35', '0.3')), false); // and none for the colour beside it
  assert.equal(sameOff('x off by -2.1; width off by 4.1', 'x off by -2.4; width off by 4.7'), true);
  assert.equal(sameOff('x off by -2.1', 'width off by -2.1'), false); // the words around the number, too
  assert.match(keptProblems(one('span:A', 'box off by 0,0,20,0'), [line]).join(), /its line says/);
  assert.equal(reason('oracle-x', { key: 'span:A', why: 'box off by 0,0,20,0' }, [line]), null);
  assert.equal(reason('oracle-x', { key: 'span:A', why: 'box off by 0,0,12.3,0' }, [line]), 'on purpose: a reason long enough to read');
});
