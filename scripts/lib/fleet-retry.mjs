// The fleet stream dropped mid-way (routes/api/chat.events.ts). EventSource reconnects on its own after
// a drop, but after its default wait, about 3 s in Chrome, and a turn that ended meanwhile stayed
// Working on the rail. The route now sends 'retry: 1000' first, so the page connects again in about 1 s.
// The control that fails before: the reconnect came about 3 s after the drop.
export async function fleetRetry({ check, stub, open, base, until, wait, live, labels, bot: { name, id }, other: { name: otherName, sid: otherSid } }) {
  stub.fleet = 'idle'; stub.stateBy.clear();
  await open(`${base}/?bot=${id}`);
  await until(async () => (await live()).header === name && stub.fleets.length > 0 && (await labels()).includes(otherName), 15000, `${name}'s page and its fleet stream`).catch(() => {}); await wait(500);
  const before = await labels();
  // Bea's turn starts while the stream is down: no flip goes out, only the next snapshot carries it.
  stub.stateBy.set(otherSid, 'working');
  const opens0 = stub.fleetOpens, live0 = stub.fleets.length, t0 = Date.now();
  [...stub.fleets].forEach((res) => res.destroy());
  let took = null;
  while (Date.now() - t0 < 6000) { if (stub.fleetOpens > opens0) { took = Date.now() - t0; break; } await wait(50); }
  await until(async () => (await labels()).includes(`${otherName}, Working`), 3000, `${otherName}'s Working from the next snapshot`).catch(() => {});
  const after = await labels();
  check(`the fleet stream's upstream socket destroyed by the stand-in: the page connects again within 1.6 s and its next snapshot marks ${otherName}'s tile Working (control: one stream open and ${otherName} not Working before the drop)`, live0 === 1 && !before.includes(`${otherName}, Working`) && took !== null && took <= 1600 && after.includes(`${otherName}, Working`), { live0, took, before, after });
  stub.stateBy.delete(otherSid);
  stub.fleets.forEach((res) => res.write(`event: state\ndata: ${JSON.stringify({ session_id: otherSid, agent_state: 'idle' })}\n\n`));
  await until(async () => !(await labels()).includes(`${otherName}, Working`), 5000, `${otherName}'s Working to go`).catch(() => {});
}
