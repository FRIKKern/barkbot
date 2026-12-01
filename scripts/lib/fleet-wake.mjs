// The fleet stream waking (useFleet.ts). Closed and waiting out its back-off (1 s up to 15 s), it only
// waited its timer, so after a laptop woke the rail could show stale Working tiles for up to 15 s.
// Now an 'online' event, or the tab being shown, opens it again at once and the back-off starts over;
// an open stream is not opened a second time.
// stub.refuseFleet: that many fleet connects answer 404; stub.fleetRefused and stub.fleetOpens count them.
export async function fleetWake({ check, stub, ev, open, base, until, wait }) {
  // Refused four times: the page waits 1, 2 and 4 s between them, then 8 s after the fourth.
  const refusedFour = async (what) => {
    stub.refuseFleet = 4; const r0 = stub.fleetRefused;
    await open(`${base}/`);
    await until(() => stub.fleetRefused - r0 >= 4, 15000, `the fourth refused fleet connect (${what})`).catch(() => {}); await wait(300);
    return { refused: stub.fleetRefused - r0, opens0: stub.fleetOpens };
  };
  const woken = async (what, fire) => {
    const before = await refusedFour(what);
    const idle = stub.fleetOpens - before.opens0;
    await ev(fire);
    await wait(500);
    return { refused: before.refused, idle, opens: stub.fleetOpens - before.opens0, left: stub.refuseFleet };
  };
  const online = await woken('online', () => window.dispatchEvent(new Event('online')));
  check('the fleet stream refused 4 times and waiting its back-off: an online event opens it again within 500 ms (control: four refusals, nothing opened before the event)', online.refused === 4 && online.idle === 0 && online.opens === 1 && online.left === 0, online);
  const shown = await woken('shown', () => document.dispatchEvent(new Event('visibilitychange')));
  check('the fleet stream refused 4 times and waiting its back-off: the tab shown (visibilitychange, visible) opens it again within 500 ms (control: four refusals, nothing opened before the event)', shown.refused === 4 && shown.idle === 0 && shown.opens === 1 && shown.left === 0, { ...shown, visible: await ev(() => document.visibilityState) });
  // Open now: neither event opens it a second time.
  const o0 = stub.fleetOpens, live0 = stub.fleets.length;
  await ev(() => { window.dispatchEvent(new Event('online')); document.dispatchEvent(new Event('visibilitychange')); });
  await wait(1000);
  check('an open fleet stream is not opened twice by an online event or the tab shown (control: one stream was open before)', live0 === 1 && stub.fleetOpens === o0 && stub.fleets.length === 1, { live0, opens: stub.fleetOpens - o0, open: stub.fleets.length });
  stub.refuseFleet = 0;
}
