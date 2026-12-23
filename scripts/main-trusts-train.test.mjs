// When main leans on the train (main-trusts-train.mjs), and that gate.yml runs everything whenever it does not.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { path } from './lib/data.mjs';
import { decide, decideSoon, sentence } from './main-trusts-train.mjs';

const repo = 'FRIKKern/barkbot';
const [sha, head, tree, other] = ['a', 'b', 'c', 'd'].map((x) => x.repeat(40));
const run = (name, o = {}) => ({ name, head_sha: head, status: 'completed', conclusion: 'success', html_url: `https://github.com/${repo}/actions/runs/1/job/${name}`, app: { id: 15368 }, ...o });
const answer = (...runs) => ({ total_count: runs.length, check_runs: runs });
const pull = (o = {}) => ({ number: 7, merged_at: '2026-12-23T01:42:00Z', merge_commit_sha: sha, base: { ref: 'main' }, head: { ref: 'train/33', sha: head, repo: { full_name: repo } }, ...o });

/** The answers of a good merge; `over` replaces some by key, and an Error is thrown as a refused lookup. */
const github = (over = {}) => async (p) => {
  const all = { pulls: [pull()], tree: { tree: { sha: tree } }, headTree: { tree: { sha: tree } }, check: answer(run('check')), gate: answer(run('merge-gate')), ...over };
  const key = p.includes('/pulls') ? 'pulls' : p.endsWith(`/git/commits/${sha}`) ? 'tree' : p.endsWith(`/git/commits/${head}`) ? 'headTree' : p.includes('check_name=check&') ? 'check' : p.includes('check_name=merge-gate&') ? 'gate' : null;
  assert.ok(key, `asked for ${p}`);
  if (all[key] instanceof Error) throw all[key];
  return all[key];
};
const ask = (over) => decide({ sha, repo, get: github(over) });

test('the same files and a green head: main leans on the train, and says on which', async () => {
  const d = await ask();
  assert.equal(d.skip, true, d.why);
  const line = sentence(d, repo);
  for (const part of ['#7', head, 'https://github.com/FRIKKern/barkbot/pull/7', 'actions/runs/1/job/check', 'actions/runs/1/job/merge-gate']) assert.ok(line.includes(part), `${part} in: ${line}`);
  assert.equal((await ask({ gate: answer(run('merge-gate'), run('merge-gate')) })).skip, true, 'two runs that agree');
});

const refused = new Error('gh: Resource not accessible by integration (HTTP 403)');
const NO = {
  'another tree': [{ headTree: { tree: { sha: other } } }, /files differ/],
  'a red check': [{ check: answer(run('check', { conclusion: 'failure' })) }, /check is not green .*failure/],
  'a red merge-gate': [{ gate: answer(run('merge-gate', { conclusion: 'failure' })) }, /merge-gate is not green .*failure/],
  'a skipped merge-gate': [{ gate: answer(run('merge-gate', { conclusion: 'skipped' })) }, /not green .*skipped/],
  'a cancelled check': [{ check: answer(run('check', { conclusion: 'cancelled' })) }, /not green .*cancelled/],
  'a missing check': [{ check: answer() }, /check is missing/],
  'a missing merge-gate': [{ gate: answer() }, /merge-gate is missing/],
  'a merge-gate still going': [{ gate: answer(run('merge-gate', { status: 'in_progress', conclusion: null })) }, /not green .*not finished/],
  'a merge-gate without a result': [{ gate: answer(run('merge-gate', { conclusion: null })) }, /no result/],
  'two runs of one name that disagree': [{ gate: answer(run('merge-gate'), run('merge-gate', { conclusion: 'failure' })) }, /disagree/],
  'a green one beside one still going': [{ check: answer(run('check'), run('check', { status: 'queued', conclusion: null })) }, /disagree/],
  'a list cut short': [{ check: { total_count: 101, check_runs: [run('check')] } }, /cut short/],
  'a check on another commit': [{ check: answer(run('check', { head_sha: other })) }, /something else/],
  "another app's check of that name": [{ check: answer(run('check', { app: { id: 1 } })) }, /something else/],
  'no merged pull request': [{ pulls: [] }, /no merged pull request/],
  'a pull request that is open': [{ pulls: [pull({ merged_at: null })] }, /no merged pull request/],
  'a pull request that only holds the commit': [{ pulls: [pull({ merge_commit_sha: other })] }, /no merged pull request/],
  'two that claim it': [{ pulls: [pull(), pull({ number: 8 })] }, /2 merged pull requests/],
  'a branch that is no train': [{ pulls: [pull({ head: { ref: 'fix', sha: head, repo: { full_name: repo } } })] }, /not a train/],
  "a fork's train/* branch": [{ pulls: [pull({ head: { ref: 'train/33', sha: head, repo: { full_name: 'x/barkbot' } } })] }, /not a train/],
  'a fork that is gone': [{ pulls: [pull({ head: { ref: 'train/33', sha: head, repo: null } })] }, /not a train/],
  'a train to another branch': [{ pulls: [pull({ base: { ref: 'next' } })] }, /not a train/],
  'a head that is missing': [{ pulls: [pull({ head: { ref: 'train/33', repo: { full_name: repo } } })] }, /no head/],
};
for (const key of ['pulls', 'tree', 'headTree', 'check', 'gate']) {
  NO[`a refused lookup (${key})`] = [{ [key]: refused }, /could not be read .*403/];
  for (const [what, empty] of [['null', null], ['{}', {}]]) NO[`an empty answer (${key}: ${what})`] = [{ [key]: empty }, /came back empty/];
}
for (const [what, [over, why]] of Object.entries(NO)) {
  test(`everything runs: ${what}`, async () => {
    const d = await ask(over);
    assert.equal(d.skip, false);
    assert.match(d.why, why);
    assert.match(sentence(d, repo), /^Everything runs: /);
  });
}

test('everything runs when nobody says which commit or repository', async () => {
  for (const o of [{ sha: undefined, repo }, { sha: 'main', repo }, { sha, repo: undefined }, { sha, repo: 'x' }]) assert.equal((await decide({ ...o, get: github() })).skip, false);
});

test('a no is asked again, as GitHub may tie the commit to its pull request a little late; a no that holds stays a no', async () => {
  let n = 0, waits = 0;
  const wait = async () => { waits++; };
  const late = await decideSoon({ sha, repo, wait, get: (p) => github(p.includes('/pulls') && ++n < 3 ? { pulls: [] } : {})(p) });
  assert.deepEqual([late.skip, waits], [true, 2]);
  waits = 0;
  assert.deepEqual([(await decideSoon({ sha, repo, wait, get: github({ pulls: [] }) })).skip, waits], [false, 2]);
});

test('gate.yml: only the answer true spares the push; the judge runs on Linux and may only read', () => {
  const y = readFileSync(path('.github', 'workflows', 'gate.yml'), 'utf8');
  const job = (name) => { const from = y.indexOf(`\n  ${name}:\n`); assert.ok(from > 0, name); const rest = y.slice(from + 1), end = rest.slice(3).search(/\n {2}[\w-]+:\n/); return end < 0 ? rest : rest.slice(0, end + 3); };
  const trust = job('trust'), gate = job('gate-a');
  assert.match(trust, /\n    if: github\.event_name == 'push'\n/);
  assert.match(trust, /\n    runs-on: ubuntu-latest\n/);
  assert.match(trust, /skip: \$\{\{ steps\.trust\.outputs\.skip \}\}/);
  assert.doesNotMatch(y, /: write|secrets\./);
  assert.match(gate, /\n    needs: trust\n/);
  // !cancelled(): a judge that failed or was skipped (then its output is empty) still lets gate-a run.
  assert.match(gate, /if: >-\n      !cancelled\(\) && \(\n      \(github\.event_name == 'push' && needs\.trust\.outputs\.skip != 'true'\) \|\|/);
  assert.equal(y.split('trust.outputs.skip').length - 1, 2, 'read in the two places above only');
});
