// When the night runs (night-when.mjs), and what night.yml may do.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { path } from './lib/data.mjs';
import { VERDICT, earlierNights, osloMinutes, whenToRun } from './night-when.mjs';

const sha = 'a'.repeat(40), old = 'b'.repeat(40);
const y = readFileSync(path('.github', 'workflows', 'night.yml'), 'utf8');
const job = (name) => { const from = y.indexOf(`\n  ${name}:\n`); assert.ok(from > 0, name); const rest = y.slice(from + 1), end = rest.slice(3).search(/\n {2}[\w-]+:\n/); return end < 0 ? rest : rest.slice(0, end + 3); };
const crons = [...y.matchAll(/- cron: '(\d+) (\d+) \* \* \*'/g)].map((m) => [Number(m[2]), Number(m[1])]);
const winter = (h, m = 0) => new Date(Date.UTC(2026, 11, 23, h, m)), summer = (h, m = 0) => new Date(Date.UTC(2026, 6, 1, h, m));
const ask = (o) => whenToRun({ now: winter(3), event: 'schedule', sha, nights: [], ...o });

test('Oslo time, summer and winter', () => {
  assert.deepEqual([osloMinutes(winter(2, 35)), osloMinutes(summer(1, 35)), osloMinutes(winter(23, 5))], [215, 215, 5]);
});

test('the schedule has at least two times that fit the night, all year, with 25 minutes of late to spare', () => {
  assert.equal(crons.length, 4);
  for (const day of [winter, summer]) {
    const fit = crons.filter(([h, m]) => ask({ now: day(h, m) }).run);
    assert.ok(fit.length >= 2, `${fit}`);
    assert.ok(ask({ now: day(fit[0][0], fit[0][1] + 25) }).run);
  }
});

test('a scheduled night starts from 03:30 to 05:00 only; by hand any time but where it could reach 08:45 to 11:00', () => {
  for (const [h, m, scheduled, hand] of [[2, 29, false, true], [2, 30, true, true], [4, 0, true, true], [4, 1, false, true], [6, 15, false, true], [6, 16, false, false], [8, 0, false, false], [9, 59, false, false], [10, 0, false, true], [20, 0, false, true]]) {
    assert.equal(ask({ now: winter(h, m) }).run, scheduled, `schedule ${h}:${m} UTC`);
    assert.equal(ask({ now: winter(h, m), event: 'workflow_dispatch' }).run, hand, `by hand ${h}:${m} UTC`);
  }
  assert.equal(ask({ now: winter(7), event: 'workflow_dispatch', again: true }).run, false, 'again does not open the closed hours');
});

test('a commit with a green night is not run again, unless somebody says so by hand; a red or a quiet one does not count', () => {
  const night = (verdict, o = {}) => [{ sha, event: 'schedule', at: '2026-12-21T03:00:00Z', verdict, ...o }];
  assert.equal(ask({ nights: night('success') }).run, false);
  assert.equal(ask({ nights: night('success'), event: 'workflow_dispatch' }).run, false);
  assert.equal(ask({ nights: night('success'), event: 'workflow_dispatch', again: true }).run, true);
  for (const v of ['failure', 'skipped', 'cancelled', null]) assert.equal(ask({ nights: night(v) }).run, true, String(v));
  assert.equal(ask({ nights: night('success', { sha: old }) }).run, true, 'another commit');
});

test('one night a night: a later time finds it has run, green or red, on this commit or the one before', () => {
  const tonight = (o) => [{ sha: old, event: 'schedule', at: '2026-12-23T02:35:00Z', verdict: 'failure', ...o }];
  assert.equal(ask({ nights: tonight() }).run, false);
  assert.equal(ask({ nights: tonight({ verdict: 'skipped' }) }).run, true, 'a time that did not fit is no night');
  assert.equal(ask({ nights: tonight({ event: 'workflow_dispatch' }) }).run, true, 'nor is one by hand');
  assert.equal(ask({ nights: tonight({ at: '2026-12-22T02:35:00Z' }) }).run, true, 'nor the night before');
});

test('the earlier nights are read by their verdict job, without this run; an answer that is no list throws', async () => {
  const asked = [];
  const get = async (p) => {
    asked.push(p);
    if (p.includes('/jobs')) return { jobs: [{ name: 'when', conclusion: 'success' }, { name: VERDICT, conclusion: p.includes('/runs/1/') ? 'success' : 'skipped' }] };
    return { workflow_runs: [{ id: 1, head_sha: sha, event: 'schedule', created_at: 'x' }, { id: 2, head_sha: old, event: 'schedule', created_at: 'y' }, { id: 9, head_sha: sha, event: 'schedule' }] };
  };
  const o = { repo: 'x/y', sha, now: winter(3), self: '9', get };
  assert.deepEqual((await earlierNights(o)).map((n) => [n.sha, n.verdict]), [[sha, 'success'], [old, 'skipped']]);
  assert.ok(asked.some((p) => p.includes(`head_sha=${sha}`)) && asked.some((p) => p.includes('created=%3E%3D2026-12-22T15%3A00%3A00Z')), asked.join('\n'));
  await assert.rejects(earlierNights({ ...o, get: async () => ({}) }), /no list/);
});

test('night.yml: one name, one at a time, the full gate and two times two rounds', () => {
  assert.match(y, /^name: night\nrun-name: night\n/);
  assert.match(y, /\nconcurrency:\n  group: night\n  cancel-in-progress: false\n/);
  assert.match(job('full'), /\n    uses: \.\/\.github\/workflows\/gate\.yml/);
  assert.equal(job('messages').split('behaviour.mjs --rounds 2').length - 1, 2);
  for (const name of ['full', 'messages']) assert.match(job(name), /\n    if: needs\.when\.outputs\.run == 'true'\n/);
  assert.match(job('verdict'), new RegExp(`\\n    name: ${VERDICT}\\n`));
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
    const r = spawnSync('bash', ['-e', 'run.sh'], { cwd: dir, encoding: 'utf8', env: { PATH: `${dir}:/usr/bin:/bin`, GITHUB_STEP_SUMMARY: join(dir, 'summary'), REPO: 'x/y', COMMIT: sha, RUN: 'https://github.com/x/y/actions/runs/5', WHEN: 'success', FULL: 'success', MESSAGES: 'success', FULL_RED: '', MESSAGES_RED: '', ...env } });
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
