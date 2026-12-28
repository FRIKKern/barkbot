// The rail's list draws no scrollbar (styles/rail.css), so a bot's unread dot on a tile scrolled out
// of sight was never seen. Now an unread tile below the list's foot raises an Unread below pill at
// that edge (components/railEdges.tsx); a press scrolls the tile into the list's box and the pill goes.
// Control: with the unread bot's tile already on screen, no pill. Run on the picking-a-bot stand-in
// (behaviour.mjs): `load(crowd)` opens the first bot's page with the second bot last of twenty bots
// (crowd true) or with the list as it was (false). The press is a DOM click, so the window keeps no
// focus and the dot stays: the pill goes because the tile is in sight, not because it was read.
export async function railUnreadEdge({ check, precondition, ev, until, wait, windowFocus, flip, page, load, first, last }) {
  const look = () => ev((name) => {
    const list = document.querySelector('.rail-list'), l = list?.getBoundingClientRect();
    const tile = [...document.querySelectorAll('.rail-list .rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === name);
    const r = tile?.getBoundingClientRect();
    const pills = [...document.querySelectorAll('.rail-edge')].map((p) => p.textContent);
    return { h: innerHeight, tiles: document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile').length, label: tile?.getAttribute('aria-label') ?? null,
      list: l ? { top: l.top, bottom: l.bottom } : null, tile: r ? { top: r.top, bottom: r.bottom } : null, pills, focus: document.hasFocus() };
  }, last.name);
  const inside = (s) => !!s.tile && !!s.list && s.tile.top >= s.list.top - 0.5 && s.tile.bottom <= s.list.bottom + 0.5;
  const unread = async () => {
    await windowFocus(false);
    flip(last.session, 'working');
    await until(async () => (await look()).label === last.name + ', Working', 5000, last.name + ' working before the reply');
    flip(last.session, 'idle');
    await until(async () => (await look()).label === last.name + ', Unread activity', 5000, `${last.name}'s dot`);
    await until(async () => { const l = await look(); return inside(l) || l.pills.includes('Unread below'); }, 5000, 'a visible unread tile or its pill');
    return look();
  };
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height: 720, deviceScaleFactor: 0, mobile: false });
    // Control: a few bots, the unread one on screen.
    await load(false);
    const few = await unread();
    precondition(`${first.name}'s page with ${last.name}'s tile on screen, unread, the window unfocused`, few.h === 720 && inside(few) && !few.focus, few);
    check(`control: ${last.name} unread with its tile on screen raises no Unread above or Unread below`, /Unread activity/.test(few.label ?? '') && few.pills.length === 0, few);
    await windowFocus(true);

    await load(true);
    const quiet = await look();
    precondition(`twenty bots at 1040x720, ${last.name} last, below the list's foot`, quiet.h === 720 && quiet.tiles === 20 && !inside(quiet) && quiet.tile.top >= quiet.list.bottom, quiet);
    check(`control: with twenty bots and nothing unread, no pill`, quiet.pills.length === 0, quiet);
    const raised = await unread();
    check(`with 20 bots at 1040x720, ${last.name} (the last bot) flipped unread while the window has no focus raises Unread below, and only that`,
      /Unread activity/.test(raised.label ?? '') && !inside(raised) && JSON.stringify(raised.pills) === '["Unread below"]', raised);
    await ev(() => document.querySelector('.rail-edge')?.click());
    await until(async () => (await look()).pills.length === 0, 3000, 'the pill to go');
    await wait(200);
    const pressed = await look();
    check(`a press on Unread below brings ${last.name}'s tile inside the list's box, still unread, and the pill goes`,
      inside(pressed) && /Unread activity/.test(pressed.label ?? '') && !pressed.focus && pressed.pills.length === 0, { raised, pressed });
    await ev(() => { document.querySelector('.rail-list').scrollTop = 0; });
    await until(async () => (await look()).pills.length > 0, 3000, 'the pill again');
    const back = await look();
    check(`scrolled back to the top with ${last.name} still unread, Unread below comes back`, JSON.stringify(back.pills) === '["Unread below"]' && !inside(back), back);

    // At both heights the list is one tile and its gap. Resizing the drawer alone must
    // not move Unread below away from that list (styles/phone.css).
    for (const height of [190, 250]) {
      await page.send('Emulation.setDeviceMetricsOverride', { width: 320, height, deviceScaleFactor: 0, mobile: false });
      await until(() => ev((h) => innerWidth === 320 && innerHeight === h && document.querySelector('.rail').clientHeight === h, height), 5000, 'the short drawer size');
      if (height === 190) {
        await until(() => ev(() => getComputedStyle(document.querySelector('.rail')).visibility === 'hidden'), 5000, 'the rail to close');
        await ev(() => document.querySelector('.convo-head .rail-toggle').click());
      }
      await until(() => ev(() => document.querySelector('.app[data-rail-open] .rail')?.getBoundingClientRect().left === 0
        && document.querySelector('.rail-edge')?.textContent === 'Unread below'), 5000, 'the open drawer with Unread below');
      const edge = await ev(() => {
        const list = document.querySelector('.rail-list').getBoundingClientRect(), pill = document.querySelector('.rail-edge'), r = pill.getBoundingClientRect();
        return { inside: r.top >= list.top, gap: list.bottom - r.bottom, hit: pill.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) };
      });
      check(`Unread below stays at the list's foot at 320 x ${height}`, edge.inside && Math.abs(edge.gap - 6) <= 1 && edge.hit, edge);
    }
  } finally {
    flip(last.session, 'idle');
    try { await windowFocus(true); } finally { await page.send('Emulation.clearDeviceMetricsOverride'); }
  }
}
