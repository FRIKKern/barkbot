// A turn past 10 s shows how long it has run after the working line's words ('12s', '1m 05s'):
// its own .work-time, so the label's text is unchanged; a turn under 10 s shows none; it goes with the line.
export async function workTime({ check, ev, say, until, wait, line }) {
  const gone = () => until(async () => !(await ev(() => !!document.querySelector('.working'))), 3000, 'the line to go').catch(() => {});
  const time = () => ev(() => document.querySelector('.working:not(.leaving) .work-time')?.textContent ?? null);
  await gone();
  say('turn_started');
  say('status', { native: { kind: 'status', label: 'Reading the tide tables' } });
  await until(async () => (await line()) === 'Reading the tide tables', 3000, 'the label').catch(() => {});
  await wait(2000);
  const early = { label: await line(), time: await time() };
  await wait(9000);
  const late = { label: await line(), time: await time(), hidden: await ev(() => !!document.querySelector('.working[aria-hidden="true"] .work-time')) };
  say('turn_completed');
  await gone();
  const after = { row: await ev(() => !!document.querySelector('.working')), time: await ev(() => !!document.querySelector('.work-time')) };
  check('after turn_started with no end for 11 s, the working row shows a .work-time reading 1Ns and the label text is unchanged; after turn_completed the row and its count are gone (control: at 2 s there is no count)',
    early.label === 'Reading the tide tables' && early.time === null && late.label === 'Reading the tide tables' && /^1\ds$/.test(late.time ?? '') && late.hidden && !after.row && !after.time, { early, late, after });
}
