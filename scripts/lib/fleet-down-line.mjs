// The fleet stream down (useFleet.ts). Closed and waiting out its back-off it kept the last states with
// no word, so a tile could read Working, or not, for up to 15 s a try. Now, closed 3 s or more, one line
// above the composer (FleetNote.tsx) says live status is reconnecting, and the next snapshot takes it away.
// stub.refuseFleet: that many fleet connects answer 404; refused three times, the page tries at 0, 1 and
// 3 s and opens at 7 s. stub.fleet set: an open fleet stream sends its snapshot.
const LINE = 'Live status is reconnecting, so Working and replies on other bots may show late';
export async function fleetDownLine({ check, stub, ev, open, base, until, wait, live, bot }) {
  const line = () => ev(() => document.querySelector('.fleet-note')?.textContent ?? null);
  const load = async (what) => {
    await open(`${base}/?bot=${bot.id}`);
    await until(async () => (await live()).header === bot.name, 15000, `${bot.name}'s page (${what})`).catch(() => {});
  };
  // Watches the line for `ms`: whether it ever showed.
  const watch = async (ms) => {
    let seen = null;
    for (const end = Date.now() + ms; Date.now() < end; await wait(200)) seen ??= await line();
    return seen;
  };
  // Control: a healthy load never shows it.
  stub.refuseFleet = 0; const o0 = stub.fleetOpens;
  await load('healthy');
  await until(() => stub.fleetOpens > o0, 5000, 'the fleet stream to open').catch(() => {});
  const healthy = { opened: stub.fleetOpens - o0, seen: await watch(4000) };
  check('a healthy fleet stream never shows the reconnecting line (4 s watched after it opened)', healthy.opened >= 1 && healthy.seen === null, healthy);
  // Refused three times: the line within 5 s of the first refusal; the snapshot after takes it away.
  stub.refuseFleet = 3; const r0 = stub.fleetRefused, o1 = stub.fleetOpens;
  await load('refused');
  await until(() => stub.fleetRefused > r0, 5000, 'the first refused fleet connect').catch(() => {});
  const t0 = Date.now();
  const shownMs = await until(async () => (await line()) === LINE, 5000, 'the reconnecting line').then(() => Date.now() - t0, () => null);
  await until(() => stub.fleetOpens > o1, 15000, 'the fleet stream to open after three refusals').catch(() => {});
  const goneMs = await until(async () => (await line()) === null, 3000, 'the reconnecting line to go').then(() => true, () => false);
  const down = { fleet: Boolean(stub.fleet), refused: stub.fleetRefused - r0, opened: stub.fleetOpens - o1, shownMs, gone: goneMs, left: stub.refuseFleet };
  check('the fleet stream refused 3 times: the reconnecting line shows within 5 s, and goes once the stream opens with a snapshot (control: a healthy load never shows it)',
    healthy.seen === null && down.fleet && down.refused === 3 && down.shownMs !== null && down.opened === 1 && down.gone, down);
  stub.refuseFleet = 0;
}
