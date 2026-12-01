// A turn past 10 s shows how long it has run after the working line's words (.work-time: 12s,
// then 1m 05s), its own element, so the label reads as before; under 10 s it shows nothing new,
// and the count goes with the line when the turn ends.
export async function workTime({ check, ev, say, until, wait, line }) {
  const textItem = { native: { params: { item: { type: 'text' } } } };
  const count = () => ev(() => document.querySelector('.working:not(.leaving) .work-time')?.textContent ?? null);
  const row = () => ev(() => ({ row: !!document.querySelector('.working'), time: !!document.querySelector('.work-time') }));
  await until(async () => (await line()) === null, 3000, 'no working line').catch(() => {});
  say('turn_started'); say('item_started', textItem);
  await until(async () => (await line()) !== null, 3000, 'the working line').catch(() => {});
  const early = { label: await line(), time: await count() };
  check('control: a turn 1 s in shows its working line with no running count', early.label !== null && early.time === null, early);
  await wait(11000);
  const late = { label: await line(), time: await count() };
  check('after turn_started with no end for 11 s, the working row shows a .work-time reading 1Ns and the label text is unchanged', /^1\ds$/.test(late.time ?? '') && late.label === early.label, { early, late });
  say('turn_completed');
  await until(async () => !(await row()).row, 3000, 'the line to go').catch(() => {});
  const gone = await row();
  check('after turn_completed the working row and its count are gone', !gone.row && !gone.time, gone);
}
