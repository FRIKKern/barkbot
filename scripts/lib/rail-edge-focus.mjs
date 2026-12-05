// Unread below (or Waiting below) pressed from the keyboard puts the focus on the tile it scrolls to
// (components/railEdges.tsx go): the pill unmounts once that tile is in sight, and the focus on it fell
// to the page, leaving a keyboard user nowhere. Control: a pointer press scrolls the same way. Run on the
// picking-a-bot stand-in (behaviour.mjs): twenty tiles (Main Bot, `first`, seventeen stand-in bots,
// `last`) at 1040x720, `first` open; the crowd and the pinned list are put back after.
const TAB = { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 };
export async function railEdgeFocus({ check, precondition, ev, open, base, until, wait, live, flip, page, stub, rec, host, crowd, windowFocus, key, click, first, last }) {
  const look = () => ev((name) => {
    const list = document.querySelector('.rail-list'), l = list?.getBoundingClientRect();
    const tile = [...document.querySelectorAll('.rail-list .rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === name);
    const r = tile?.getBoundingClientRect();
    const f = document.activeElement;
    const pill = document.querySelector('.rail-edge');
    const p = pill?.getBoundingClientRect();
    return { h: innerHeight, tiles: document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile').length, label: tile?.getAttribute('aria-label') ?? null,
      list: l ? { top: l.top, bottom: l.bottom } : null, tile: r ? { top: r.top, bottom: r.bottom } : null, pills: [...document.querySelectorAll('.rail-edge')].map((x) => x.textContent),
      pill: p ? { x: p.left + p.width / 2, y: p.top + p.height / 2 } : null,
      focus: f === tile && tile ? 'tile' : f?.classList.contains('rail-edge') ? 'pill' : f?.classList.contains('rail-tile') ? `tile ${f.getAttribute('aria-label')}` : f?.tagName ?? null };
  }, last.name);
  const inside = (s) => !!s.tile && !!s.list && s.tile.top >= s.list.top - 0.5 && s.tile.bottom <= s.list.bottom + 0.5;
  const settled = async () => {
    await until(async () => (await look()).pills.length === 0, 3000, 'the pill to go').catch(() => {});
    await wait(200);
    return look();
  };
  const toTop = async () => {
    await ev(() => { document.activeElement?.blur(); document.querySelector('.rail-list').scrollTop = 0; });
    await until(async () => (await look()).pills.length > 0, 3000, 'the pill').catch(() => {});
    return look();
  };
  const kept = stub.prefs.get('barkbot.bots');
  crowd.forEach((id, i) => stub.prefs.set(`barkbot.bot.${id}`, rec(`Bot ${i}`, host, null)));
  stub.prefs.set('barkbot.bots', { ids: [first.id, ...crowd, last.id, ...kept.ids.filter((x) => x !== first.id && x !== last.id)] });
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height: 720, deviceScaleFactor: 0, mobile: false });
    flip(last.session, 'idle');
    await open(`${base}/?bot=${first.id}`);
    await until(async () => { const l = await live(); return l.header === first.name && l.tiles.some((t) => t.startsWith(last.name)); }, 15000, `${first.name}'s page with ${last.name}'s tile`).catch(() => {});
    await wait(300);
    // The last bot's reply while the window has no focus leaves its dot; the window then gets its focus back.
    await windowFocus(false);
    flip(last.session, 'working'); await wait(500);
    flip(last.session, 'idle');
    await until(async () => /Unread activity/.test((await look()).label ?? ''), 5000, `${last.name}'s dot`).catch(() => {});
    await windowFocus(true);
    await until(async () => (await look()).pills.length > 0, 3000, 'the pill').catch(() => {});

    // The keyboard: from the open bot's tile (the rail's Tab stop), Tab along to Unread below, then Enter.
    await ev((name) => [...document.querySelectorAll('.rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === name)?.focus(), first.name);
    for (let i = 0; i < 6 && (await look()).focus !== 'pill'; i++) {
      await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...TAB });
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...TAB });
      await wait(60);
    }
    const up = await look();
    precondition(`twenty tiles at 1040x720, ${last.name} last and unread below the list's foot, the focus on Unread below`,
      up.h === 720 && up.tiles === 20 && !inside(up) && /Unread activity/.test(up.label ?? '') && JSON.stringify(up.pills) === '["Unread below"]' && up.focus === 'pill', up);
    await key('Enter');
    const after = await settled();
    check(`20 bots with ${last.name}, the last, unread: Tab to Unread below and Enter: the pill goes and the focus is ${last.name}'s .rail-tile`,
      inside(after) && after.pills.length === 0 && after.focus === 'tile' && /Unread activity/.test(after.label ?? ''), { up, after });

    // Control: a pointer press on the pill scrolls the same way.
    const again = await toTop();
    precondition(`scrolled back to the top with ${last.name} still unread, Unread below is back`, !inside(again) && JSON.stringify(again.pills) === '["Unread below"]' && !!again.pill, again);
    if (again.pill) await click(again.pill.x, again.pill.y);
    const clicked = await settled();
    check(`control: a pointer press on Unread below also brings ${last.name}'s tile inside the list's box, and the pill goes`,
      inside(clicked) && clicked.pills.length === 0, { again, clicked });
  } finally {
    await windowFocus(true);
    flip(last.session, 'idle');
    await page.send('Emulation.clearDeviceMetricsOverride');
    crowd.forEach((id) => stub.prefs.delete(`barkbot.bot.${id}`));
    stub.prefs.set('barkbot.bots', kept);
  }
}
