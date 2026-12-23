// Does the night run (.github/workflows/night.yml) run now? A clock of our own starts it with the night's date; somebody may
// also start it by hand, without one. One full run a night, started between 03:30 and 05:00 in Oslo, and nothing that could
// still be going between 08:45 and 11:00.
//
//   node scripts/night-when.mjs             (GITHUB_SHA, GITHUB_REPOSITORY, GITHUB_RUN_ID; DATE=2026-12-24, AGAIN=true)
//   node scripts/night-when.mjs --room <minutes>    a job asks, once it has its Mac: is there room for that many? Exits 1 if not
//
// It reads with `gh api`, prints why, and writes the outputs run, due and why. due with no run: a night that should have run
// and did not. If the earlier nights cannot be read, the night runs.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gateArgs } from './lib/gate-args.mjs';

/** The name of the job that says how a night went (night.yml). It is skipped when no night was due. */
export const VERDICT = 'night verdict';
/** The full run's job and the step it has reached when the night has really run something (gate.yml). */
export const FULL = 'full / gate-a', FIRST_STEP = 'The oracle states (Gate A)';
/** Minutes: gate-a's own limit at night (gate.yml), and the longest wait for a Mac to count with. */
export const LIMIT = 130, WAIT = 45;
const at = (h, m) => h * 60 + m;

/** The date and the minutes past midnight in Oslo. */
export function oslo(now) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Oslo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: at(Number(p.hour), Number(p.minute)), clock: `${p.hour}:${p.minute} in Oslo` };
}

/** Whether a job of `minutes` that starts now is done before 08:45, or starts after 11:00. */
export const room = (now, minutes) => { const t = oslo(now).minutes; return t + minutes <= at(8, 45) || t >= at(11, 0); };

/** { run, due, why }. `date`: the night asked for, or '' by hand. `nights`: the earlier runs, [{ sha, date, verdict, ran }]. */
export function whenToRun({ now, date = '', again = false, sha, nights }) {
  const { date: today, minutes: t, clock } = oslo(now), said = (run, due, why) => ({ run, due, why: `${clock}: ${why}` });
  if (!again && nights.some((n) => n.sha === sha && n.verdict === 'success')) return said(false, false, `${sha.slice(0, 12)} has had a green night`);
  if (date) {
    if (nights.some((n) => n.date === date && n.ran)) return said(false, false, `the night of ${date} has run`);
    if (date !== today) return said(false, true, `the night asked for is ${date.replace(/[^\w-]/g, '').slice(0, 20)}, and today is ${today}`);
    if (t < at(3, 30) || t > at(5, 0)) return said(false, true, 'a night starts between 03:30 and 05:00');
  }
  if (!room(now, WAIT + LIMIT)) return said(false, !!date, 'it could still be going after 08:45, and nothing runs between 08:45 and 11:00');
  return said(true, true, `the night runs on ${sha.slice(0, 12)}`);
}

/** The earlier nights that count: those on this commit, and the newest ones. Throws when an answer is no list. */
export async function earlierNights({ repo, sha, self, get }) {
  const found = new Map();
  for (const q of [`head_sha=${sha}&per_page=20`, 'per_page=10']) {
    const { workflow_runs: runs } = await get(`repos/${repo}/actions/workflows/night.yml/runs?status=completed&${q}`);
    if (!Array.isArray(runs)) throw new Error('no list of runs');
    for (const r of runs) if (String(r.id) !== String(self)) found.set(r.id, r);
  }
  const nights = [];
  for (const r of found.values()) {
    const { jobs } = await get(`repos/${repo}/actions/runs/${r.id}/jobs?per_page=100`);
    if (!Array.isArray(jobs)) throw new Error('no list of jobs');
    // Ran: its full run got as far as its first step, green or red. A night lost to a broken start does not count.
    const first = jobs.find((j) => j.name === FULL)?.steps?.find((s) => s.name === FIRST_STEP);
    nights.push({ sha: r.head_sha, date: /^night (\d{4}-\d\d-\d\d)$/.exec(r.display_title ?? '')?.[1] ?? '', verdict: jobs.find((j) => j.name === VERDICT)?.conclusion ?? null, ran: ['success', 'failure'].includes(first?.conclusion) });
  }
  return nights;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { opt } = gateArgs(process.argv.slice(2), { name: 'node scripts/night-when.mjs', numbers: ['room'] });
  const now = new Date(), actions = process.env.GITHUB_ACTIONS;
  if (opt('room') !== null) {
    const ok = room(now, Number(opt('room'))), line = `${oslo(now).clock}: ${ok ? 'there is' : 'no'} room for ${opt('room')} minutes before 08:45`;
    console.log(ok || !actions ? line : `::error title=Too late for the night::${line}`);
    process.exit(ok ? 0 : 1);
  }
  const { GITHUB_SHA: sha, GITHUB_REPOSITORY: repo, GITHUB_RUN_ID: self, DATE: date = '', AGAIN } = process.env;
  const get = async (p) => JSON.parse(execFileSync('gh', ['api', p], { encoding: 'utf8', timeout: 30000, maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'] }));
  let nights = [];
  try { nights = await earlierNights({ repo, sha, self, get }); } catch (e) { console.log(`The earlier nights could not be read (${String(e.message).split('\n')[0]}), so none counts`); }
  const { run, due, why } = whenToRun({ now, date, again: AGAIN === 'true', sha, nights });
  const title = run ? 'The night runs' : due ? 'The night was due and does not run' : 'No night is due';
  console.log(`${title}. ${why}`);
  if (actions) console.log(`::${!run && due ? 'error' : 'notice'} title=${title}::${why}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## ${title}\n\n${why}\n`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `run=${run}\ndue=${due}\nwhy=${why}\n`);
}
