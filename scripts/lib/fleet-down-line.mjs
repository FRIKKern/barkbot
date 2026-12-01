// The fleet stream down (chat/useFleet.ts): closed and waiting out its back-off, the page kept the last
// states with no sign they were stale. Now, 3 s into a down stream, one line shows above the composer
// (components/FleetNote.tsx) and goes when a snapshot comes. Three refused connects (1 s, 2 s, 4 s
// apart) keep it down about 7 s. Control: a healthy load never shows it.
const LINE = 'Live status is reconnecting, so Working and replies on other bots may show late';

export async function fleetDownLine({ check, stub, ev, open, base, until, wait, live, labels, bot: { name, id }, other: { name: otherName } }) {
  const note = () => ev(() => document.querySelector('.fleet-note')?.textContent ?? null);
  const page = async () => {
    await open(`${base}/?bot=${id}`);
    await until(async () => (await live()).header === name, 15000, `${name}'s page`).catch(() => {});
  };
  stub.fleet = 'idle'; stub.stateBy.clear(); stub.refuseFleet = 0;
  // Control: a healthy load, watched for 4 s after its snapshot: no line.
  await page();
  await until(async () => (await labels()).includes(otherName), 10000, `${otherName} on the rail`).catch(() => {});
  const seenHealthy = [];
  for (let t = Date.now(); Date.now() - t < 4000; await wait(200)) { const n = await note(); if (n !== null) seenHealthy.push(n); }
  const railHealthy = (await labels()).includes(otherName);
  // Three connects refused: the line within 5 s of the first refusal, gone once the fourth brings a snapshot.
  const refused0 = stub.fleetRefused, opens0 = stub.fleetOpens;
  stub.refuseFleet = 3;
  await page();
  await until(() => stub.fleetRefused > refused0, 10000, 'the first refused fleet connect').catch(() => {});
  const t0 = Date.now();
  let shown = null, after = null;
  await until(async () => { shown = await note(); return shown !== null; }, 5000, 'the reconnecting line').catch(() => {});
  const shownIn = shown === null ? null : Date.now() - t0;
  await until(() => stub.fleetOpens > opens0, 15000, 'the fleet stream to open after its refusals').catch(() => {});
  await until(async () => (after = await note()) === null, 3000, 'the reconnecting line to go').catch(() => {});
  const refused = stub.fleetRefused - refused0;
  stub.refuseFleet = 0;
  check(`a healthy load never shows the fleet line; three refused fleet connects show '${LINE}' within 5 s, and the snapshot after them takes it away`,
    railHealthy && seenHealthy.length === 0 && refused === 3 && shown === LINE && after === null,
    { railHealthy, seenHealthy, refused, shown, shownIn, after });
}
