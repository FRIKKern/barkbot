// The fleet stream in several tabs (fleet-share.ts). Each tab opened its own, and with the
// conversation's stream that is two long connections a tab: on the local app's HTTP/1.1 the fourth tab
// hit the browser's six-per-host limit. Now the tab holding the fleet's Web Lock opens the one stream
// and posts its frames to the others; closing that tab hands the stream to the next within a second.
// Tabs are opened with CDP Target.createTarget on the browser's own connection.
const TILES = () => [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].map((t) => t.getAttribute('aria-label'));

export async function fleetTabs({ check, precondition, stub, connect, port, page, ev, open, base, until, wait, flip, bot: { name, id }, other: { name: otherName, sid: otherSid } }) {
  const url = `${base}/?bot=${id}`;
  const browser = await connect({ webSocketDebuggerUrl: (await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl }, port);
  const tab = async () => {
    const { targetId } = await browser.send('Target.createTarget', { url });
    const t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.id === targetId);
    const c = await connect(t, port);
    await until(async () => (await c.evaluate(TILES).catch(() => [])).includes(name), 20000, `${name}'s page in a new tab`).catch(() => {});
    return { targetId, c, tiles: () => c.evaluate(TILES).catch(() => []) };
  };
  // The first new tab takes the lock: this page leaves the app first, and comes back as a follower.
  await page.send('Page.navigate', { url: 'about:blank' });
  await until(() => stub.fleets.length === 0, 5000, 'no fleet stream').catch(() => {});
  const opens0 = stub.fleetOpens;
  const a = await tab();
  await until(() => stub.fleets.length === 1, 5000, "the first tab's fleet stream").catch(() => {});
  await open(url);
  const b = await tab();
  await wait(2000);
  const tiles = [() => ev(TILES), a.tiles, b.tiles];
  const held = { opens: stub.fleetOpens - opens0, open: stub.fleets.length, names: await Promise.all(tiles.map((f) => f())) };
  precondition(`three tabs show ${name}'s rail with ${otherName}`, held.names.every((n) => n.includes(name) && n.some((l) => l.startsWith(otherName))), held);
  flip(otherSid, 'working');
  const all = async () => (await Promise.all(tiles.map((f) => f()))).map((n) => n.includes(`${otherName}, Working`));
  await until(async () => (await all()).every(Boolean), 5000, `${otherName}'s Working in three tabs`).catch(() => {});
  const working = await all();
  check(`with the app open in three tabs the stand-in holds one fleet connection, and a state flip shows ${otherName} Working in all three (control: today each tab opens its own)`, held.opens === 1 && held.open === 1 && working.every(Boolean), { ...held, working });
  // Closing the tab that holds the lock: one new connection within 2 s, and the flips still reach both tabs left.
  const before = stub.fleetOpens, closedAt = Date.now();
  await browser.send('Target.closeTarget', { targetId: a.targetId });
  await until(() => stub.fleetOpens - before >= 1 && stub.fleets.length === 1, 5000, 'the fleet stream handed on').catch(() => {});
  const ms = Date.now() - closedAt;
  await wait(500);
  const handed = { ms, opens: stub.fleetOpens - before, open: stub.fleets.length };
  flip(otherSid, 'idle');
  const left = [tiles[0], tiles[2]];
  await until(async () => (await Promise.all(left.map((f) => f()))).every((n) => !n.includes(`${otherName}, Working`)), 5000, `${otherName}'s Working to go`).catch(() => {});
  const idle = (await Promise.all(left.map((f) => f()))).map((n) => !n.includes(`${otherName}, Working`) && n.some((l) => l.startsWith(otherName)));
  check(`closing the tab that holds the fleet stream brings one new connection within 2 s, and a flip back to idle reaches both tabs left (control: ${otherName} was Working)`, handed.ms < 2000 && handed.opens === 1 && handed.open === 1 && idle.every(Boolean), { ...handed, idle });
  await browser.send('Target.closeTarget', { targetId: b.targetId }).catch(() => {});
  b.c.close(); browser.close();
  await until(() => stub.fleets.length === 1, 5000, "this page's fleet stream").catch(() => {});
}
