// Unread below or Waiting below pressed from the keyboard puts the focus on that bot's tile
// (components/railEdges.tsx go): the pill goes once the tile is in sight, so the focus that was on it
// fell to the page. Control: a press with the focus elsewhere scrolls the same way. Run on the
// picking-a-bot stand-in (behaviour.mjs), like rail-unread-edge.mjs: `load()` opens the first bot's
// page with the second bot last of twenty bots. The control's press is a DOM click, so the window
// keeps no focus and the dot stays for the keyboard press after it.
export async function railEdgeFocus({ check, precondition, ev, until, wait, windowFocus, flip, page, key, load, first, last }) {
  const look = () => ev((name) => {
    const list = document.querySelector('.rail-list'), l = list?.getBoundingClientRect();
    const tile = [...document.querySelectorAll('.rail-list .rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === name);
    const r = tile?.getBoundingClientRect();
    const f = document.activeElement;
    return { tiles: document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile').length, label: tile?.getAttribute('aria-label') ?? null,
      list: l ? { top: l.top, bottom: l.bottom } : null, tile: r ? { top: r.top, bottom: r.bottom } : null,
      pills: [...document.querySelectorAll('.rail-edge')].map((p) => p.textContent),
      focus: f === tile && tile ? 'tile' : f?.classList.contains('rail-edge') ? 'pill' : f?.tagName ?? null };
  }, last.name);
  const inside = (s) => !!s.tile && !!s.list && s.tile.top >= s.list.top - 0.5 && s.tile.bottom <= s.list.bottom + 0.5;
  const gone = async () => {
    await until(async () => (await look()).pills.length === 0, 3000, 'the pill to go').catch(() => {});
    await wait(200);
    return look();
  };
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height: 720, deviceScaleFactor: 0, mobile: false });
    await load();
    await windowFocus(false);
    flip(last.session, 'working'); await wait(500);
    flip(last.session, 'idle');
    await until(async () => JSON.stringify((await look()).pills) === '["Unread below"]', 5000, 'Unread below').catch(() => {});
    await wait(300);
    const raised = await look();
    precondition(`${first.name}'s page, twenty bots at 1040x720, ${last.name} last and unread below the list's foot: Unread below`,
      raised.tiles === 20 && /Unread activity/.test(raised.label ?? '') && !inside(raised) && JSON.stringify(raised.pills) === '["Unread below"]', raised);

    // Control: a press with the focus elsewhere scrolls the tile into view, as before.
    await ev(() => document.querySelector('.rail-edge')?.click());
    const clicked = await gone();
    check(`control: a press on Unread below brings ${last.name}'s tile inside the list's box and the pill goes`, inside(clicked) && clicked.pills.length === 0, { raised, clicked });

    await ev(() => { document.querySelector('.rail-list').scrollTop = 0; });
    await until(async () => (await look()).pills.length > 0, 3000, 'the pill again').catch(() => {});
    await ev(() => document.querySelector('.rail-edge')?.focus());
    const back = await look();
    precondition(`scrolled back to the top, Unread below is back with the focus on it`, JSON.stringify(back.pills) === '["Unread below"]' && !inside(back) && back.focus === 'pill', back);
    await key('Enter');
    const pressed = await gone();
    check(`20 bots with ${last.name} (the last) unread, Enter on Unread below: the pill goes, ${last.name}'s tile is inside the list's box and the focus is on that .rail-tile`,
      inside(pressed) && pressed.pills.length === 0 && pressed.focus === 'tile', { back, pressed });
  } finally {
    await windowFocus(true);
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
