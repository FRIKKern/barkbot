// A bot stopped on a question (the fleet stream says blocked) marks its tile with .rail-waiting, never an
// unread dot, so scrolled out of the rail's list nothing at the edge said so. Now a waiting tile past the
// list's foot raises a Waiting below pill (components/railEdges.tsx), which outranks Unread; a press
// scrolls that tile fully into the list's box and the pill goes. Pressed with Enter, held down, the focus is then on that
// tile, and the bot open stays open; before, the focus was on the page's body. Control: the same last bot idle raises
// no pill. Run on the picking-a-bot stand-in (behaviour.mjs): fourteen tiles (Main Bot, `first`, eleven
// stand-in bots, `last`) at 1040x720, `first` open; the crowd and the pinned list are put back after.
export async function railWaitingEdge({ check, precondition, ev, open, base, until, wait, live, flip, page, stub, rec, host, crowd, first, last }) {
  const look = () => ev((name) => {
    const list = document.querySelector('.rail-list'), l = list?.getBoundingClientRect();
    const tile = [...document.querySelectorAll('.rail-list .rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === name);
    const r = tile?.getBoundingClientRect();
    return { h: innerHeight, tiles: document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile').length, label: tile?.getAttribute('aria-label') ?? null,
      list: l ? { top: l.top, bottom: l.bottom } : null, tile: r ? { top: r.top, bottom: r.bottom } : null, pills: [...document.querySelectorAll('.rail-edge')].map((p) => p.textContent),
      bot: new URLSearchParams(location.search).get('bot'), onPill: !!document.activeElement?.matches('.rail-edge:focus-visible'), onTile: !!tile && document.activeElement === tile, nowhere: document.activeElement === document.body };
  }, last.name);
  const inside = (s) => !!s.tile && !!s.list && s.tile.top >= s.list.top - 0.5 && s.tile.bottom <= s.list.bottom + 0.5;
  const kept = stub.prefs.get('barkbot.bots');
  crowd.forEach((id, i) => stub.prefs.set(`barkbot.bot.${id}`, rec(`Bot ${i}`, host, null)));
  stub.prefs.set('barkbot.bots', { ids: [first.id, ...crowd, last.id, ...kept.ids.filter((x) => x !== first.id && x !== last.id)] });
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height: 720, deviceScaleFactor: 0, mobile: false });
    flip(last.session, 'idle');
    await open(`${base}/?bot=${first.id}`);
    await until(async () => { const l = await live(); return l.header === first.name && l.tiles.some((t) => t.startsWith(last.name)); }, 15000, `${first.name}'s page with ${last.name}'s tile`).catch(() => {});
    await wait(300);
    const quiet = await look();
    precondition(`fourteen tiles at 1040x720, ${last.name} last, below the list's foot`, quiet.h === 720 && quiet.tiles === 14 && !inside(quiet) && quiet.tile.top >= quiet.list.bottom, quiet);
    check(`control: with 14 bots and ${last.name}, the last, idle, no pill`, quiet.label === last.name && quiet.pills.length === 0, quiet);

    flip(last.session, 'blocked');
    await until(async () => /Waiting for you/.test((await look()).label ?? ''), 5000, `${last.name}'s Waiting for you`).catch(() => {});
    await until(async () => (await look()).pills.length > 0, 3000, 'the pill').catch(() => {});
    const raised = await look();
    check(`with 14 bots at 1040x720, ${last.name} (the last bot) flipped to blocked raises Waiting below, and only that`,
      /Waiting for you/.test(raised.label ?? '') && !inside(raised) && JSON.stringify(raised.pills) === '["Waiting below"]', raised);
    await ev(() => document.querySelector('.rail-edge')?.click());
    await until(async () => (await look()).pills.length === 0, 3000, 'the pill to go').catch(() => {});
    await wait(200);
    const pressed = await look();
    check(`a press on Waiting below brings ${last.name}'s tile fully inside the list's box, still waiting, and the pill goes`,
      inside(pressed) && /Waiting for you/.test(pressed.label ?? '') && pressed.pills.length === 0, { raised, pressed });

    // The same with the keyboard: the list back at its top, the focus on the pill, Enter held down for two repeats.
    await ev(() => { document.activeElement?.blur?.(); document.querySelector('.rail-list').scrollTop = 0; });
    await until(async () => (await look()).pills.length > 0, 3000, 'the pill again').catch(() => {});
    await ev(() => document.querySelector('.rail-edge')?.focus());
    const on = await look();
    precondition(`Waiting below is back with the keyboard's focus on it, ${last.name}'s tile out of sight`, on.pills.join() === 'Waiting below' && on.onPill && !inside(on) && on.bot === first.id, on);
    const enter = (type, more) => page.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...more });
    await enter('keyDown', { text: '\r' });
    await until(async () => (await look()).pills.length === 0, 3000, 'the pill to go').catch(() => {});
    for (let i = 0; i < 2; i++) await enter('keyDown', { text: '\r', autoRepeat: true });
    await enter('keyUp');
    await wait(400); // a bot opened by a repeat has its address by now
    const keyed = await look();
    check(`Enter held down on Waiting below brings ${last.name}'s tile inside the list's box and puts the focus on it; ${first.name} stays open`,
      keyed.pills.length === 0 && inside(keyed) && keyed.onTile && !keyed.nowhere && keyed.bot === first.id, { on, keyed });
  } finally {
    flip(last.session, 'idle');
    await page.send('Emulation.clearDeviceMetricsOverride');
    crowd.forEach((id) => stub.prefs.delete(`barkbot.bot.${id}`));
    stub.prefs.set('barkbot.bots', kept);
  }
}
