// May a push to main lean on the merge train that just ran, instead of running the full gate again? gate.yml's trust job
// asks, on Linux, before a Mac is taken. Yes only when all of this is so; anything else runs everything:
//   - exactly one merged pull request made this commit, from a train/* branch of this repository to main;
//   - the files are the same: the commit's tree is the tree of that pull request's head;
//   - `check` and `merge-gate` are green on exactly that head. Every run of them that GitHub lists there counts, so a red
//     one that was run again is not green here.
// A lookup that fails, is refused or answers with nothing is a no as well.
//
//   node scripts/main-trusts-train.mjs [--sha <commit>] [--repo <owner/name>]   (else GITHUB_SHA and GITHUB_REPOSITORY)
//
// It reads with `gh api` and writes nothing on GitHub. It prints one line, and on a runner also a notice, the job's
// summary and the output `skip`. It always ends 0: a no is an answer, and an output that is not `true` runs everything.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gateArgs } from './lib/gate-args.mjs';

/** The checks the ruleset on main requires (gate-fast.yml's header). */
export const REQUIRED = Object.freeze(['check', 'merge-gate']);
const ACTIONS_APP = 15368; // GitHub Actions: no other app's check of the same name counts
const SHA = /^[0-9a-f]{40}$/;

/** The answer: { skip, why, pr, head, runs: [{ name, url }] }. `get(path)` gives an API answer or throws. */
export async function decide({ sha, repo, get }) {
  const no = (why) => ({ skip: false, why });
  const read = async (what, path) => { try { return await get(path); } catch (e) { throw new Error(`${what} could not be read (${String(e.message).split('\n')[0].slice(0, 160)})`); } };
  try {
    if (!SHA.test(sha ?? '') || !/^[\w.-]+\/[\w.-]+$/.test(repo ?? '')) return no('no commit or no repository to ask about');
    const treeOf = async (what, s) => { const t = (await read(what, `repos/${repo}/git/commits/${s}`))?.tree?.sha; if (!SHA.test(t ?? '')) throw new Error(`${what} came back empty`); return t; };

    const pulls = await read('the pull request behind the commit', `repos/${repo}/commits/${sha}/pulls?per_page=100`);
    if (!Array.isArray(pulls)) return no('the pull request behind the commit came back empty');
    const made = pulls.filter((p) => p?.merged_at && p.merge_commit_sha === sha);
    if (made.length !== 1) return no(made.length ? `${made.length} merged pull requests claim this commit` : 'no merged pull request made this commit');
    const pr = made[0].number, head = made[0].head?.sha;
    if (made[0].base?.ref !== 'main' || made[0].head?.repo?.full_name !== repo || !/^train\/./.test(made[0].head?.ref ?? '')) return no(`#${pr} is not a train of this repository to main`);
    if (!SHA.test(head ?? '')) return no(`#${pr} has no head commit`);

    const [ours, trains] = [await treeOf("the commit's tree", sha), await treeOf(`the tree of #${pr}'s head`, head)];
    if (ours !== trains) return no(`the files differ from #${pr}'s head ${head.slice(0, 12)}: tree ${ours.slice(0, 12)}, not ${trains.slice(0, 12)}`);

    const runs = [];
    for (const name of REQUIRED) {
      const a = await read(`${name} on #${pr}'s head`, `repos/${repo}/commits/${head}/check-runs?check_name=${name}&app_id=${ACTIONS_APP}&filter=all&per_page=100`);
      const all = a?.check_runs;
      if (!Array.isArray(all) || a.total_count !== all.length) return no(`${name} on #${pr}'s head came back empty or cut short`);
      if (!all.length) return no(`${name} is missing on #${pr}'s head`);
      if (all.some((r) => r?.name !== name || r.head_sha !== head || r.app?.id !== ACTIONS_APP)) return no(`the answer about ${name} is about something else`);
      const said = [...new Set(all.map((r) => (r.status === 'completed' ? r.conclusion ?? 'no result' : 'not finished')))];
      if (said.length > 1) return no(`the runs of ${name} on #${pr}'s head disagree: ${said.join(', ')}`);
      if (said[0] !== 'success') return no(`${name} is not green on #${pr}'s head: ${said[0]}`);
      runs.push({ name, url: all[0].html_url });
    }
    return { skip: true, why: `the same files as #${pr}'s head, and both required checks are green there`, pr, head, runs };
  } catch (e) { return no(e.message); }
}

/** decide(), asked again a few times when it says no: just after a merge GitHub may not tie the commit to its pull request
 *  yet. Only a yes is worth waiting for, and a no that holds costs these seconds. */
export async function decideSoon({ tries = 3, wait = () => new Promise((ok) => setTimeout(ok, 10000)), ...o }) {
  for (let n = 1; ; n++) { const d = await decide(o); if (d.skip || n >= tries) return d; await wait(); }
}

/** The one line the log, the notice and the summary carry. */
export const sentence = (d, repo) => (d.skip
  ? `Not run again: #${d.pr} (https://github.com/${repo}/pull/${d.pr}) ran everything on the same files, at ${d.head}: ${d.runs.map((r) => `${r.name} ${r.url}`).join(', ')}`
  : `Everything runs: ${d.why}`).replace(/[\r\n]+/g, ' ');

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { opt } = gateArgs(process.argv.slice(2), { name: 'node scripts/main-trusts-train.mjs', values: ['sha', 'repo'] });
  const sha = opt('sha') ?? process.env.GITHUB_SHA, repo = opt('repo') ?? process.env.GITHUB_REPOSITORY;
  const get = (path) => JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8', timeout: 30000, maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'] }));
  const d = await decideSoon({ sha, repo, get, ...(process.env.GITHUB_ACTIONS ? {} : { tries: 1 }) });
  const line = sentence(d, repo);
  console.log(line);
  if (process.env.GITHUB_ACTIONS) console.log(`::notice title=${d.skip ? 'Main leans on the train' : 'The full gate runs'}::${line}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## ${d.skip ? 'Main leans on the train' : 'The full gate runs'}\n\n${line}\n`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `skip=${d.skip}\n`);
}
