// Does the night run (.github/workflows/night.yml) run now? GitHub starts a schedule late and knows no summer time, so the
// workflow asks for several times and this picks: one full run a night, started between 03:30 and 05:00 in Oslo, and never
// one that could still be going between 08:45 and 11:00.
//
//   node scripts/night-when.mjs     (GITHUB_EVENT_NAME, GITHUB_SHA, GITHUB_REPOSITORY, GITHUB_RUN_ID; AGAIN=true by hand)
//
// It reads with `gh api`, prints why, and writes the output `run`. If the earlier nights cannot be read, the night runs.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** The name of the job that says how a night went (night.yml). It is skipped when the night did not run. */
export const VERDICT = 'night verdict';
/** The longest a night may take: gate-a's own limit of 80 minutes, and some to start. */
export const LONGEST = 90;
const at = (h, m) => h * 60 + m;
const TONIGHT_MS = 12 * 3600e3;

/** Minutes past midnight in Oslo. */
export function osloMinutes(now) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Oslo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now).map((x) => [x.type, x.value]));
  return at(Number(p.hour), Number(p.minute));
}

/** { run, why }. `nights`: the earlier runs, [{ sha, event, at, verdict }], verdict as GitHub names a job's conclusion. */
export function whenToRun({ now, event, again = false, sha, nights }) {
  const t = osloMinutes(now), clock = `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')} in Oslo`;
  const no = (why) => ({ run: false, why: `${clock}: ${why}` });
  if (t > at(8, 45) - LONGEST && t < at(11, 0)) return no('it could still be going after 08:45, and nothing runs between 08:45 and 11:00');
  if (event === 'schedule') {
    if (t < at(3, 30) || t > at(5, 0)) return no('the night starts between 03:30 and 05:00');
    if (nights.some((n) => n.event === 'schedule' && now - new Date(n.at) < TONIGHT_MS && ['success', 'failure'].includes(n.verdict))) return no('this night has run');
  }
  if (!again && nights.some((n) => n.sha === sha && n.verdict === 'success')) return no(`${sha.slice(0, 12)} has had a green night`);
  return { run: true, why: `${clock}: the night runs on ${sha.slice(0, 12)}` };
}

/** The earlier nights that count: those on this commit, and tonight's. Throws when an answer is no list. */
export async function earlierNights({ repo, sha, now, self, get }) {
  const base = `repos/${repo}/actions/workflows/night.yml/runs?status=completed`;
  const found = new Map();
  for (const q of [`head_sha=${sha}&per_page=30`, `event=schedule&per_page=10&created=${encodeURIComponent(`>=${new Date(now - TONIGHT_MS).toISOString().slice(0, 19)}Z`)}`]) {
    const { workflow_runs: runs } = await get(`${base}&${q}`);
    if (!Array.isArray(runs)) throw new Error('no list of runs');
    for (const r of runs) if (String(r.id) !== String(self)) found.set(r.id, r);
  }
  const nights = [];
  for (const r of found.values()) {
    const { jobs } = await get(`repos/${repo}/actions/runs/${r.id}/jobs?per_page=100`);
    if (!Array.isArray(jobs)) throw new Error('no list of jobs');
    nights.push({ sha: r.head_sha, event: r.event, at: r.created_at, verdict: jobs.find((j) => j.name === VERDICT)?.conclusion ?? null });
  }
  return nights;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { GITHUB_EVENT_NAME: event, GITHUB_SHA: sha, GITHUB_REPOSITORY: repo, GITHUB_RUN_ID: self, AGAIN } = process.env;
  const get = async (p) => JSON.parse(execFileSync('gh', ['api', p], { encoding: 'utf8', timeout: 30000, maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'] }));
  const now = new Date();
  let nights = [];
  try { nights = await earlierNights({ repo, sha, now, self, get }); } catch (e) { console.log(`The earlier nights could not be read (${String(e.message).split('\n')[0]}), so none counts`); }
  const { run, why } = whenToRun({ now, event, again: AGAIN === 'true', sha, nights });
  console.log(why);
  if (process.env.GITHUB_ACTIONS) console.log(`::notice title=${run ? 'The night runs' : 'No night run now'}::${why}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## ${run ? 'The night runs' : 'No night run now'}\n\n${why}\n`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `run=${run}\n`);
}
