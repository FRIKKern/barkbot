// When the night runs (night-when.mjs), and what night.yml may do.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { path } from './lib/data.mjs';
import { FIRST_STEP, FULL, LIMIT, VERDICT, WAIT, earlierNights, oslo, room, whenToRun } from './night-when.mjs';

const sha = 'a'.repeat(40), old = 'b'.repeat(40), date = '2026-12-23';
const workflow = (name) => readFileSync(path('.github', 'workflows', `${name}.yml`), 'utf8');
const y = workflow('night'), gate = workflow('gate');
const job = (name) => { const from = y.indexOf(`\n  ${name}:\n`); assert.ok(from > 0, name); const rest = y.slice(from + 1), end = rest.slice(3).search(/\n {2}[\w-]+:\n/); return end < 0 ? rest : rest.slice(0, end + 3); };
const winter = (h, m = 0) => new Date(Date.UTC(2026, 11, 23, h, m)), summer = (h, m = 0) => new Date(Date.UTC(2026, 6, 1, h, m));
/** Whether it runs, and whether a night was due: 'runs', 'due' (and does not run) or 'not due'. */
const ask = (o) => { const d = whenToRun({ now: winter(2, 35), date, sha, nights: [], ...o }); return d.run ? 'runs' : d.due ? 'due' : 'not due'; };

test('Oslo time, summer and winter', () => {
  assert.deepEqual([oslo(winter(2, 35)).minutes, oslo(summer(1, 35)).minutes, oslo(winter(23, 5)).minutes], [215, 215, 5]);
  assert.deepEqual([oslo(winter(22, 59)).date, oslo(winter(23, 5)).date], ['2026-12-23', '2026-12-24']);
});

test('a night with its date starts from 03:30 to 05:00, summer and winter; one that comes at another hour or day was due and does not run', () => {
  for (const [h, m, said] of [[2, 29, 'due'], [2, 30, 'runs'], [2, 35, 'runs'], [4, 0, 'runs'], [4, 1, 'due'], [8, 0, 'due'], [20, 0, 'due']]) assert.equal(ask({ now: winter(h, m) }), said, `${h}:${m} UTC`);
  assert.equal(ask({ now: summer(1, 35), date: '2026-07-01' }), 'runs');
  assert.equal(ask({ now: summer(3, 5), date: '2026-07-01' }), 'due');
  for (const d of ['2026-12-22', '2026-12-24', 'tonight', '$(date)']) assert.equal(ask({ date: d }), 'due', d);
});

test('by hand, any time with room for the wait for a Mac and the whole job before 08:45', () => {
  for (const [h, m, said] of [[23, 30, 'runs'], [4, 50, 'runs'], [4, 51, 'not due'], [7, 0, 'not due'], [9, 59, 'not due'], [10, 0, 'runs'], [20, 0, 'runs']]) assert.equal(ask({ now: winter(h, m), date: '' }), said, `${h}:${m} UTC`);
  assert.equal(ask({ now: winter(7), date: '', again: true }), 'not due', 'again does not open the closed hours');
  assert.equal(WAIT, 45);
});

test('once it has its Mac, each job asks for its own limit, which is what the workflow gives it', () => {
  assert.deepEqual([room(winter(5, 35), 130), room(winter(5, 36), 130), room(winter(9, 59), 1), room(winter(10), 130)], [true, false, false, true]);
  assert.match(gate, new RegExp(`\\n    timeout-minutes: \\$\\{\\{ github\\.event_name == 'workflow_dispatch' && ${LIMIT} \\|\\| 80 \\}\\}\\n`));
  assert.match(gate, new RegExp(`if: github\\.event_name == 'workflow_dispatch'\\n        run: node scripts/night-when\\.mjs --room ${LIMIT}\\n`));
  const own = /timeout-minutes: (\d+)/.exec(job('messages'))[1];
  assert.ok(job('messages').includes(`run: node scripts/night-when.mjs --room ${own}\n`) && Number(own) <= LIMIT);
});

test('a commit with a green night is not run again, unless somebody says so; a red or a quiet one does not count', () => {
  const night = (verdict, o = {}) => [{ sha, date: '2026-12-21', verdict, ran: true, ...o }];
  for (const d of [date, '']) {
    assert.equal(ask({ nights: night('success'), date: d }), 'not due');
    assert.equal(ask({ nights: night('success'), date: d, again: true }), 'runs');
    for (const v of ['failure', 'skipped', 'cancelled', null]) assert.equal(ask({ nights: night(v), date: d }), 'runs', String(v));
    assert.equal(ask({ nights: night('success', { sha: old }), date: d }), 'runs', 'another commit');
  }
});

test('one night a night, green or red; one lost to a broken start does not count, nor does one by hand', () => {
  const tonight = (o) => [{ sha: old, date, verdict: 'failure', ran: true, ...o }];
  assert.equal(ask({ nights: tonight() }), 'not due');
  assert.equal(ask({ nights: tonight({ ran: false }) }), 'runs', 'nothing was tried');
  assert.equal(ask({ nights: tonight({ date: '' }) }), 'runs', 'by hand');
  assert.equal(ask({ nights: tonight({ date: '2026-12-22' }) }), 'runs', 'the night before');
});

test('the earlier nights are read by their jobs, without this run; an answer that is no list throws', async () => {
  const jobs = (verdict, first) => ({ jobs: [{ name: 'when', conclusion: 'success' }, { name: FULL, steps: [{ name: 'Set up job', conclusion: 'success' }, { name: FIRST_STEP, conclusion: first }] }, { name: VERDICT, conclusion: verdict }] });
  const get = async (p) => {
    if (p.includes('/runs/1/')) return jobs('success', 'success');
    if (p.includes('/runs/2/')) return jobs('failure', 'skipped');
    if (p.includes('/runs/3/')) return { jobs: [{ name: 'when', conclusion: 'failure' }, { name: VERDICT, conclusion: 'failure' }] };
    assert.ok(!p.includes('/runs/9/'), 'this run itself');
    return { workflow_runs: [{ id: 1, head_sha: sha, display_title: 'night 2026-12-22' }, { id: 2, head_sha: old, display_title: 'night 2026-12-23' }, { id: 3, head_sha: old, display_title: 'night by hand' }, { id: 9, head_sha: sha, display_title: 'night 2026-12-23' }] };
  };
  const o = { repo: 'x/y', sha, self: '9', get };
  assert.deepEqual(await earlierNights(o), [{ sha, date: '2026-12-22', verdict: 'success', ran: true }, { sha: old, date, verdict: 'failure', ran: false }, { sha: old, date: '', verdict: 'failure', ran: false }]);
  await assert.rejects(earlierNights({ ...o, get: async () => ({}) }), /no list/);
  // The names it looks for are the workflow's own.
  assert.ok(gate.includes(`        name: ${FIRST_STEP}\n`) && gate.includes('\n  gate-a:\n') && y.includes('\n  full:\n') && FULL === 'full / gate-a');
});

test('the full run at night is in one row, and on main in three', () => {
  assert.match(gate, /--workers \$\{\{ github\.event_name == 'workflow_dispatch' && 1 \|\| 3 \}\}\n        timeout-minutes: \$\{\{ github\.event_name == 'workflow_dispatch' && 90 \|\| 60 \}\}/);
});

test('night.yml: started from outside only, named by its date, one at a time, the full gate and two times two rounds', () => {
  assert.match(y, /^name: night\nrun-name: night \$\{\{ inputs\.date \|\| 'by hand' \}\}\n/);
  assert.match(y, /\non:\n  workflow_dispatch:\n/);
  assert.doesNotMatch(y, /\n  schedule:|cron:/);
  assert.match(y, /\nconcurrency:\n  group: night\n  cancel-in-progress: false\n/);
  assert.match(job('full'), /\n    uses: \.\/\.github\/workflows\/gate\.yml/);
  assert.equal(job('messages').split('behaviour.mjs --rounds 2').length - 1, 2);
  for (const name of ['full', 'messages']) assert.match(job(name), /\n    if: needs\.when\.outputs\.run == 'true'\n/);
  assert.match(job('verdict'), new RegExp(`\\n    name: ${VERDICT}\\n`));
  assert.match(job('verdict'), /\n    if: always\(\) && \(needs\.when\.outputs\.run != 'false' \|\| needs\.when\.outputs\.due == 'true'\)\n/);
});

test('night.yml: only the verdict may write, issues alone, and it runs none of the repository\'s code; no secrets', () => {
  assert.doesNotMatch(y, /secrets\.\w|secrets:/);
  assert.equal(y.split(': write').length - 1, 1);
  const v = job('verdict');
  assert.match(v, /\n    permissions:\n      issues: write\n    steps:/);
  assert.doesNotMatch(v, /uses:|node |npm |scripts\//);
  // What the other jobs said reaches the script as words in its environment, never as script.
  assert.doesNotMatch(v.slice(v.indexOf('run: |')), /\$\{\{/);
  assert.match(v, /-f name=night-red/);
});

/** The verdict's own script, run here with a `gh` that only writes down what it was asked. `open`: the open issue's number. */
function verdict({ open = '', ...env }) {
  const dir = mkdtempSync(join(tmpdir(), 'night-'));
  try {
    const v = job('verdict'), script = v.slice(v.indexOf('run: |\n') + 7).split('\n').map((l) => l.replace(/^ {10}/, '')).join('\n');
    writeFileSync(join(dir, 'gh'), `#!/bin/bash\nprintf '%s\\n' "$*" >> asked\ncase "$*" in *state=open*) echo "${open}";; esac\n`, { mode: 0o755 });
    writeFileSync(join(dir, 'run.sh'), script);
    const r = spawnSync('bash', ['-e', 'run.sh'], { cwd: dir, encoding: 'utf8', env: { PATH: `${dir}:/usr/bin:/bin`, GITHUB_STEP_SUMMARY: join(dir, 'summary'), REPO: 'x/y', COMMIT: sha, RUN: 'https://github.com/x/y/actions/runs/5', WHEN: 'success', REF: 'refs/heads/main', STARTED: 'true', WHY: '', FULL: 'success', MESSAGES: 'success', FULL_RED: '', MESSAGES_RED: '', ...env } });
    const read = (f) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), 'utf8') : '');
    return { code: r.status, err: r.stderr, asked: read('asked'), body: read('body.md') };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('the verdict: a green night writes nothing', () => {
  const r = verdict({});
  assert.deepEqual([r.code, r.asked, r.body], [0, '', ''], r.err);
});

test('the verdict: a red night opens one issue with the commit, the rule and the link', () => {
  const r = verdict({ MESSAGES: 'failure', MESSAGES_RED: 'keep-words-same,inline:a-send-that-is-safe-to-send-again' });
  assert.equal(r.code, 1, r.err);
  assert.match(r.asked, /-X POST repos\/x\/y\/issues -f title=The night run on main is red .*labels\[\]=night-red/);
  assert.doesNotMatch(r.asked, /comments/);
  assert.equal(r.body, `The night run on main is red.\n\nCommit: ${sha}\nRun: https://github.com/x/y/actions/runs/5\n\n- The message rules, run again: keep-words-same, inline:a-send-that-is-safe-to-send-again\n`);
});

test('the verdict: an open issue gets a comment, not a second issue', () => {
  const r = verdict({ open: '12', FULL: 'failure', FULL_RED: 'rename' });
  assert.equal(r.code, 1, r.err);
  assert.match(r.asked, /-X POST repos\/x\/y\/issues\/12\/comments/);
  assert.doesNotMatch(r.asked, /title=/);
});

test('the verdict: a part that was stopped, and a night that never started, are red too', () => {
  const stopped = verdict({ FULL: 'cancelled' });
  assert.equal(stopped.code, 1);
  assert.match(stopped.body, /- The full run: no result to name \(cancelled\)/);
  const never = verdict({ WHEN: 'failure', FULL: 'skipped', MESSAGES: 'skipped' });
  assert.equal(never.code, 1);
  assert.match(never.body, /- The night did not start \(failure\)\n$/);
});

test('the verdict: a name is printed as plain words, whatever it holds', () => {
  const r = verdict({ FULL: 'failure', FULL_RED: '$(touch x) `y` @someone #1 <b> [a](http://z)' });
  assert.equal(r.code, 1, r.err);
  assert.match(r.body, /- The full run: touch x y someone 1 b ahttp:z\n$/);
});

test('the verdict: a night that was due and did not start says why; a run on another branch is red and opens nothing', () => {
  const due = verdict({ STARTED: 'false', WHY: '05:40 in Oslo: a night starts between 03:30 and 05:00', FULL: 'skipped', MESSAGES: 'skipped' });
  assert.equal(due.code, 1, due.err);
  assert.match(due.body, /- The night was due and did not start: 05:40 in Oslo: a night starts between 03:30 and 05:00\n$/);
  assert.match(due.asked, /-X POST repos\/x\/y\/issues /);
  const branch = verdict({ REF: 'refs/heads/try', FULL: 'failure', FULL_RED: 'rename' });
  assert.deepEqual([branch.code, branch.asked], [1, ''], branch.err);
});
