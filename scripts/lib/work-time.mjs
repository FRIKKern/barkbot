// A turn past 10 s shows its running time after the working line's words ('12s', then '1m 05s'), in
// its own .work-time, never in .work-label; it goes with the line when the turn ends.
export async function workTime({ check, ev, say, until, line }) {
  const textItem = { native: { params: { item: { type: 'text' } } } };
  const read = () => ev(() => {
    const r = document.querySelector('.working:not(.leaving)'), t = r?.querySelector('.work-time');
    return r ? { label: r.querySelector('.work-label')?.textContent, time: t?.textContent ?? null,
      visible: t?.checkVisibility({ opacityProperty: true, visibilityProperty: true }), hidden: t?.getAttribute('aria-hidden') === 'true' } : null;
  });
  const gone = () => ev(() => !!document.querySelector('[data-transcript]') && !document.querySelector('.working, .work-time'));
  const reached = async (fn, what) => {
    try { await until(fn, 10000, what); return true; }
    catch (e) { check(`work-time: ${what}`, false, e.message); return false; }
  };
  if (!(await reached(gone, 'the previous row to finish leaving'))) return;
  try {
    // Fix the start before sending anything. Keep the real interval and wait for each display change.
    await ev(() => { window.__workClock = { now: Date.now, start: Date.now() }; Date.now = () => window.__workClock.start; });
    say('turn_started'); say('item_started', textItem); say('text_delta', { native: { delta: 'still at it' } });
    if (!(await reached(async () => (await line()) === 'Typing…', 'this turn’s Typing… label'))) return;
    let previous = null;
    // Step back to 2 s from a visible count so a missing tick cannot pass the hidden check.
    for (const [ms, expected] of [[11000, '11s'], [2000, null], [12000, '12s'], [65000, '1m 05s'],
      [3_599_999, '59m 59s'], [3_600_000, '1h 00m'], [11_225_000, '3h 07m'], [86_700_000, '24h 05m']]) {
      await ev((ms) => { Date.now = () => window.__workClock.start + ms; }, ms);
      let row;
      if (!(await reached(async () => (row = await read()) && row.time !== previous, `the working time to change at ${ms} ms`))) return;
      check(`at ${ms} ms Typing… stays and the separate count is ${expected ?? 'absent'}`,
        row.label === 'Typing…' && row.time === expected && (expected === null || (row.visible && row.hidden)), row);
      previous = row.time;
    }
  } finally {
    await ev(() => { if (window.__workClock) { Date.now = window.__workClock.now; delete window.__workClock; } });
    say('turn_completed');
  }
  if (!(await reached(gone, 'the row and its count to finish leaving'))) return;
  const after = await ev(() => ({ row: !!document.querySelector('.working'), time: !!document.querySelector('.work-time') }));
  check('after turn_completed the working row and its count are gone', !after.row && !after.time, after);
}
