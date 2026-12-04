// A turn past 10 s shows its running time after the working line's words ('12s', then '1m 05s'), in
// its own .work-time, never in .work-label; it goes with the line when the turn ends.
export async function workTime({ check, ev, say, until, wait, line }) {
  const textItem = { native: { params: { item: { type: 'text' } } } };
  const read = () => ev(() => { const r = document.querySelector('.working:not(.leaving)'); return r ? { label: r.querySelector('.work-label')?.textContent ?? null, time: r.querySelector('.work-time')?.textContent ?? null, hidden: r.querySelector('.work-time')?.closest('[aria-hidden="true"]') !== null } : null; });
  await until(async () => (await line()) === null, 3000, 'the line to go').catch(() => {});
  say('turn_started'); say('item_started', textItem); say('text_delta', { native: { delta: 'still at it' } });
  await until(async () => (await line()) !== null, 3000, 'the working line').catch(() => {});
  await wait(2000);
  const early = await read();
  check('control: 2 s into a turn the working row shows and has no .work-time', !!early && early.time === null, { early });
  await wait(9000);
  const late = await read();
  check('after turn_started with no end for 11 s, the working row shows a .work-time reading 1Ns and the label text is unchanged',
    !!late && /^1\ds$/.test(late.time ?? '') && late.label === early?.label && late.hidden, { early, late });
  say('turn_completed');
  await until(async () => (await line()) === null, 3000, 'the line to go').catch(() => {});
  await wait(300); // the 140 ms exit
  const after = await ev(() => ({ row: !!document.querySelector('.working'), time: !!document.querySelector('.work-time') }));
  check('after turn_completed the working row and its count are gone', !after.row && !after.time, after);
}
