// The fleet stream down (useFleet.ts, Shell.tsx FleetNote). Closed and waiting out its back-off, it kept
// the last states silently, so a tile could read Working, or not, for up to 15 s per try with no sign.
// Now, down 3 s or more, one line above the composer says so, and it goes when a snapshot comes.
// stub.refuseFleet = 3: refused at about 0, 1 and 3 s, opened at about 7 s with a snapshot.
// The control: a healthy load never shows the line.
export async function fleetDownLine({ check, stub, ev, open, base, until, wait, live, bot: { name, id } }) {
  const line = () => ev(() => document.querySelector('.fleet-note')?.textContent ?? null);
  // Polls the line for `ms`: whether it showed, and when it first did (ms after `t0`).
  const watch = async (ms, t0, stopWhen = () => false) => {
    let at = null;
    for (const end = Date.now() + ms; Date.now() < end; await wait(100)) {
      const t = await line();
      if (t !== null && at === null) at = Date.now() - t0;
      if (stopWhen(t)) break;
    }
    return at;
  };
  stub.refuseFleet = 0;
  await open(`${base}/?bot=${id}`);
  await until(async () => (await live()).header === name && stub.fleets.length > 0, 15000, `${name}'s page and its fleet stream`).catch(() => {});
  const healthy = await watch(4000, Date.now());
  stub.refuseFleet = 3; const r0 = stub.fleetRefused, opens0 = stub.fleetOpens;
  await open(`${base}/?bot=${id}`);
  await until(() => stub.fleetRefused > r0, 10000, 'the first refused fleet connect').catch(() => {});
  const t0 = Date.now();
  const shownAt = await watch(5000, t0, (t) => t !== null);
  const words = await line();
  await until(async () => stub.fleetOpens > opens0 && (await line()) === null, 15000, 'a snapshot and the line to go').catch(() => {});
  const after = { refused: stub.fleetRefused - r0, opens: stub.fleetOpens - opens0, line: await line() };
  check('the fleet stream refused 3 times: within 5 s one line says live status is reconnecting, and once it opens with a snapshot the line is gone (control: a healthy load never shows it)',
    healthy === null && shownAt !== null && shownAt <= 5000 && /Live status is reconnecting/.test(words ?? '') && after.refused === 3 && after.opens >= 1 && after.line === null,
    { healthy, shownAt, words, ...after });
  stub.refuseFleet = 0;
}
