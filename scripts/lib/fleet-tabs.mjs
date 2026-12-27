// The fleet stream in several tabs (fleet-share.ts). Each tab opened its own, and with the
// conversation's stream that is two long connections a tab: on the local app's HTTP/1.1 the fourth tab
// hit the browser's six-per-host limit. Now the tab holding the fleet's Web Lock opens the one stream
// and posts its frames to the others; closing that tab hands the stream to the next within a second.
// Tabs are opened with CDP Target.createTarget on the browser's own connection.
const TILES = () => [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].map((t) => t.getAttribute('aria-label'));

export async function fleetTabs({ check, precondition, stub, connect, chromeJson, page, leave, ev, open, base, until, wait, flip, bot: { name, id }, other: { name: otherName, sid: otherSid } }) {
  const url = `${base}/?bot=${id}`;
  const browser = await connect(await chromeJson('version'));
  const tab = async () => {
    const { targetId } = await browser.send('Target.createTarget', { url });
    const t = (await chromeJson('list')).find((x) => x.id === targetId);
    const c = await connect(t);
    await until(async () => (await c.evaluate(TILES).catch(() => [])).includes(name), 20000, `${name}'s page in a new tab`).catch(() => {});
    return { targetId, c, tiles: () => c.evaluate(TILES).catch(() => []) };
  };
  // The first new tab takes the lock: this page leaves the app first, and comes back as a follower.
  await leave(() => page.send('Page.navigate', { url: 'about:blank' }));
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
  // End the handover absence. A stays on Ada. Only B changes bots.
  const summary = () => ev(() => ({
    rows: [...document.querySelectorAll('.away-bot')].map((r) => [r.querySelector('.away-name').textContent, r.querySelector('.away-did').textContent]),
    said: document.querySelector('.away-said')?.textContent,
    saved: JSON.parse(sessionStorage.getItem('barkbot.away') ?? '{}'),
  }));
  const empty = (s) => !s.rows.length && s.said === '' && !Object.keys(s.saved).length;
  const pick = async (who) => {
    await b.c.evaluate((n) => [...document.querySelectorAll('.rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n).click(), who);
    await until(() => b.c.evaluate((n) => document.querySelector('.convo-head [role=heading]')?.textContent.trim() === n &&
      document.querySelector('.convo .prompt')?.dataset.bot === new URLSearchParams(location.search).get('bot') && !!document.querySelector('.convo [role=log]'), who), 10000, `${who} open in B`);
    const shown = await b.c.evaluate(() => new URLSearchParams(location.search).get('bot'));
    precondition('B picked the expected bot', !!shown && (who === name ? shown === id : shown !== id), { who, shown });
    await until(() => b.c.evaluate(async (bot) => document.hasFocus() && !document.hidden &&
      (await navigator.locks.query()).held.some((l) => l.name.startsWith('barkbot.front ') && l.name.endsWith(' ' + bot)), shown), 5000, `B focused with ${who}'s front lock`);
  };
  const begin = async () => {
    await ev(() => {
      window.__tabHere = true;
      window.dispatchEvent(new Event('focus'));
      document.querySelector('.away-dismiss')?.click();
    });
    await until(async () => empty(await summary()) && (await ev(TILES)).includes(otherName), 5000, 'A clear before leaving');
    const behind = await ev(() => {
      window.__tabHere = false;
      window.dispatchEvent(new Event('blur'));
      return !document.hasFocus() && document.querySelector('.convo .prompt')?.dataset.bot;
    });
    precondition('A blurred on Ada with one shared stream', behind === id && stub.fleets.length === 1, { behind, streams: stub.fleets.length });
  };
  const turn = async (waiting = false) => {
    if (!waiting) {
      flip(otherSid, 'working');
      await until(async () => (await ev(TILES)).some((n) => n.split(', ')[0] === otherName && n.endsWith(', Working')), 5000, 'Working witnessed by A');
    }
    flip(otherSid, waiting ? 'blocked' : 'idle');
    await until(async () => (await ev(TILES)).includes(`${otherName}, ${waiting ? 'Waiting for you' : 'Unread activity'}`), 5000, 'the flip witnessed by A');
  };
  const holdFront = () => ev(() => {
    const locks = navigator.locks;
    window.__releaseFront = null;
    locks.query = async () => {
      delete locks.query;
      const snapshot = await locks.query();
      return new Promise((ok) => { window.__releaseFront = () => ok(snapshot); });
    };
  });
  const heldFront = () => until(() => ev(() => !!window.__releaseFront), 3000, 'the real front lock snapshot held');
  const releaseFront = async () => {
    await ev(() => window.__releaseFront());
    await wait(250);
    return summary();
  };
  const back = async (ms = 130000) => {
    await ev((elapsed) => {
      window.__tabTime += elapsed;
      window.__tabHere = true;
      window.dispatchEvent(new Event('focus'));
    }, ms);
    await wait(350);
    return summary();
  };
  const once = (s, status = 'replied') => s.rows.length === 1 && s.rows[0][0] === otherName && s.rows[0][1] === status &&
    s.said === `While you were away: ${otherName} ${status}` && Object.values(s.saved).length === 1 && Object.values(s.saved)[0] === (status === 'replied' ? status : 'waiting');
  let closed = false;
  try {
    await ev(() => {
      const now = Date.now, focus = Object.getOwnPropertyDescriptor(document, 'hasFocus');
      window.__tabTime = 0;
      Date.now = () => now() + window.__tabTime;
      document.hasFocus = () => window.__tabHere;
      window.__restoreTab = () => {
        Date.now = now;
        if (focus) Object.defineProperty(document, 'hasFocus', focus); else delete document.hasFocus;
        delete navigator.locks.query;
        window.dispatchEvent(new Event(document.hasFocus() ? 'focus' : 'blur'));
      };
    });
    await b.c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await b.c.evaluate(() => window.dispatchEvent(new Event('focus')));
    await pick(otherName);
    await begin();
    await turn();
    const shared = await back();
    check('Bea in front in B at the reply leaves no row, announcement or saved reply in A', empty(shared), shared);

    await begin();
    await turn(true);
    const waiting = await back();
    check('a question still needs an answer even with Bea in front in B', once(waiting, 'is waiting for you'), waiting);
    flip(otherSid, 'idle');
    await begin();
    await holdFront();
    await turn();
    await heldFront();
    await pick(name);
    await turn();
    const elsewhere = await back();
    check('with Ada in front in B, A lists Bea once', once(elsewhere), elsewhere);
    const late = await releaseFront();
    check('the delayed front check for the earlier reply cannot erase the next one', once(late), late);

    await browser.send('Target.closeTarget', { targetId: b.targetId });
    closed = true;
    await until(() => stub.fleets.length === 1, 5000, "this page's fleet stream");
    await begin();
    await until(() => ev(async () => !(await navigator.locks.query()).held.some((l) => l.name.startsWith('barkbot.front '))), 5000, 'all front locks released');
    await turn();
    const alone = await back();
    check('after B closes, A still lists Bea once', once(alone), alone);
    // Keep that card up, then dismiss it before the next reply's lock check settles.
    await ev(() => { window.__tabHere = false; window.dispatchEvent(new Event('blur')); });
    await holdFront();
    await turn();
    await heldFront();
    await back();
    await ev(() => document.querySelector('.away-dismiss').click());
    const dismissed = await releaseFront();
    check('a late negative lock answer cannot restore the dismissed card', empty(dismissed), dismissed);
    await begin();
    await turn();
    const brief = await back(60000);
    check('a short absence keeps no reply', empty(brief), brief);
    await begin();
    await ev(() => { navigator.locks.query = async () => { throw new DOMException('Refused', 'SecurityError'); }; });
    await turn();
    const denied = await back();
    check('a refused front check keeps the reply', once(denied), denied);
  } finally {
    flip(otherSid, 'idle');
    if (!closed) await browser.send('Target.closeTarget', { targetId: b.targetId }).catch(() => {});
    b.c.close(); browser.close();
    await ev(() => { document.querySelector('.away-dismiss')?.click(); window.__releaseFront?.(); window.__restoreTab?.(); }).catch(() => {});
  }
}
