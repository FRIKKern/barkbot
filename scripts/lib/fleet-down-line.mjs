// While the fleet stream is closed and waiting to open again (useFleet's back-off), a line above the
// composer says live status is reconnecting; the next snapshot takes it away, and a blip under 3 s
// shows nothing. Before it a closed stream kept the last states with no sign they could be stale.
// Control: a healthy load never shows the line.
export async function fleetDownLine({ check, stub, ev, open, base, until, wait, live, bot: { name, id } }) {
  const line = () => ev(() => document.querySelector('.convo .fleet-note')?.textContent ?? '').catch(() => '');
  const watch = async (ms) => { const end = Date.now() + ms; while (Date.now() < end) { const l = await line(); if (l) return l; await wait(100); } return ''; };
  stub.fleet = 'idle'; stub.stateBy.clear(); stub.refuseFleet = 0;
  // Control: a healthy load, watched past the 3 s mark, never says it.
  const opens0 = stub.fleetOpens;
  await open(`${base}/?bot=${id}`);
  await until(async () => (await live()).header === name && stub.fleets.length > 0, 15000, `${name}'s page and its fleet stream`).catch(() => {});
  const healthy = await watch(4000);
  const healthyOpen = stub.fleetOpens > opens0 && stub.fleets.length > 0;
  // Three refused connects: closed at load, then 1 s, 2 s and 4 s of back-off, so about 7 s down.
  stub.refuseFleet = 3; const refused0 = stub.fleetRefused;
  await open(`${base}/?bot=${id}`);
  const t0 = Date.now();
  const shown = await watch(5000);
  const took = shown ? Date.now() - t0 : null;
  await until(async () => stub.fleetRefused - refused0 === 3 && stub.fleets.length > 0 && !(await line()), 15000, 'the snapshot after three refusals to take the line away').catch(() => {});
  const refused = stub.fleetRefused - refused0, after = await line();
  check(`the fleet stream refused three times: within 5 s of ${name}'s page loading a line says live status is reconnecting, and once a snapshot comes it is gone (control: a healthy load shows no line for 4 s)`,
    healthyOpen && healthy === '' && /Live status is reconnecting/.test(shown) && took !== null && refused === 3 && stub.fleets.length > 0 && after === '',
    { healthyOpen, healthy, shown, took, refused, open: stub.fleets.length, after });
  stub.refuseFleet = 0;
}
