// `node scripts/behaviour.mjs --repeat <n> --only <ids>`: a few rules, over and over, to see how often one is red. Three workers
// side by side, each at most `n` passes over the same rules in file order, as in a whole round. No pass begins that is not expected to
// be over in time (`--minutes`), so the count is printed before the job is cut off. It goes on after a red, and ends red if there was any. It proves nothing of the other rules, so no gate asks for it, and it stands in for no round.

/** The passes of one worker. `rules`: [{id, run}] in order. `one(run, id)`: runs it once, {fails, checked}. `saw()`: the page at a red.
 *  `before`: how many were red in the setup that always runs: they count, as pass 0.
 *  `until`: when the last pass must be over; the longest one so far, and a little more, tells whether one more will be.
 *  `write`: keeps the count after every red and every pass, so a run that is cut off has it still. */
export async function repeatRules({ rules, passes, one, saw, write, before: setup = 0, until = Infinity, log = console.log, now = Date.now }) {
  const reds = setup ? [{ pass: 0, id: 'the setup', fails: [`${setup} red before the passes: the ✗ lines above`], page: null }] : [], held = new Map(); // held: how much a rule checked the first time it held
  let done = 0, longest = 0, over = false; // over: it came to its own end
  const tally = () => write({ passes: done, of: passes, reds, over });
  tally();
  for (let n = 1; n <= passes; n++) {
    const from = now(), before = reds.length;
    if (from + longest * 1.15 > until) { log(`  No time for pass ${n}: ${done} of ${passes} passes done`); break; }
    for (const { id, run } of rules) {
      log(`  Pass ${n} of ${passes}: ${id}`);
      const { fails, checked } = await one(run, id);
      // One that checks nothing, or less than when it held, is no pass.
      if (!fails.length && checked < Math.max(1, held.get(id) ?? 1)) fails.push(`checked ${checked} of ${held.get(id) ?? 'at least 1'}`);
      if (!fails.length) { if (!held.has(id)) held.set(id, checked); continue; }
      // Counted first: the page may be gone.
      const red = { pass: n, id, fails, page: null };
      reds.push(red);
      tally();
      red.page = await saw();
      tally();
      log(`  ! pass ${n}, ${id} is red; going on, so a red right after may be its doing`);
    }
    done = n;
    longest = Math.max(longest, now() - from);
    tally();
    log(`  Pass ${n} of ${passes} over in ${Math.round((now() - from) / 1000)} s: ${reds.length - before} red, ${reds.length} so far`);
  }
  over = true;
  tally();
  return { passes: done, reds };
}

/** The ids that cannot be repeated: only a rule called in one place in behaviour.mjs (`src`), through retry, can, for the passes run that call again. */
export function notRepeatable(ids, src) {
  const times = (s) => src.split(s).length - 1;
  return ids.filter((id) => times(`want('${id}')`) !== 1 || times(`want('${id}')) await retry(`) !== 1);
}

/** What the run with workers says at its end, from each worker's count (null: it left none). `short`: the workers that were cut off,
 *  or did no pass at all. */
export function sayRepeat(tallies, passes) {
  const lines = [], short = [];
  let done = 0, red = 0;
  tallies.forEach((t, i) => {
    const got = t?.passes ?? 0, reds = t?.reds ?? [], ended = !!t?.over && got > 0;
    done += got; red += reds.length;
    if (!ended) short.push(i);
    lines.push(`Behaviour repeat [w${i + 1}]: ${got} of ${passes} passes, ${reds.length} red${!ended ? ', CUT OFF: this is no green' : got < passes ? ', stopped in time' : ''}`);
    for (const r of reds) lines.push(`  [w${i + 1}] pass ${r.pass}, ${r.id}: ${r.fails.join('; ')}`, `    page: ${JSON.stringify(r.page)}`);
  });
  lines.push(`Behaviour repeat: ${done} of ${passes * tallies.length} passes, ${red} red${short.length ? `, ${short.length} of ${tallies.length} workers cut off` : ''}`);
  return { lines, short, red };
}
