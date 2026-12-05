// A press on Unread below scrolls the nearest unread tile into the list's box, and the pill goes
// once that tile is in sight (components/railEdges.tsx). Pressed from the keyboard, the focus was on
// the pill, so it fell to the page with it. Now the press puts the focus on that bot's tile.
// Control: a pointer click on the pill scrolls the same way and the pill goes.
// Run on the picking-a-bot stand-in (behaviour.mjs): `load(true)` opens the first bot's page with the
// second bot last of twenty bots; it is flipped unread while the window has no focus.

const TAB = { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 };

export async function railEdgeFocus({ check, precondition, ev, until, wait, windowFocus, flip, page, key, click, load, first, last }) {
  const look = () => ev((b) => {
    const name = (t) => t?.getAttribute('aria-label')?.split(', ')[0] ?? null;
    const tiles = [...document.querySelectorAll('.rail-list .rail-tile')];
    const list = document.querySelector('.rail-list'), l = list?.getBoundingClientRect();
    const tile = tiles.find((t) => name(t) === b), r = tile?.getBoundingClientRect();
    const f = document.activeElement;
    const pill = document.querySelector('.rail-edge'), p = pill?.getBoundingClientRect();
    return { h: innerHeight, tiles: document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile').length, label: tile?.getAttribute('aria-label') ?? null,
      list: l ? { top: l.top, bottom: l.bottom } : null, tile: r ? { top: r.top, bottom: r.bottom } : null,
      pills: [...document.querySelectorAll('.rail-edge')].map((x) => x.textContent), pill: p ? [p.x + p.width / 2, p.y + p.height / 2] : null,
      focus: f === document.body ? 'body' : f?.classList.contains('rail-edge') ? `pill ${f.textContent}` : tiles.includes(f) ? `tile ${name(f)}` : f?.tagName ?? null };
  }, last.name);
  const inside = (s) => !!s.tile && !!s.list && s.tile.top >= s.list.top - 0.5 && s.tile.bottom <= s.list.bottom + 0.5;
  const tab = async () => { await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...TAB }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...TAB }); await wait(60); };
  const toTop = async () => {
    await ev(() => { document.querySelector('.rail-list').scrollTop = 0; });
    await until(async () => (await look()).pills.length > 0, 3000, 'the pill again').catch(() => {});
    await wait(200);
  };
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height: 720, deviceScaleFactor: 0, mobile: false });
    await load(true);
    await windowFocus(false);
    flip(last.session, 'working'); await wait(500);
    flip(last.session, 'idle');
    await until(async () => /Unread activity/.test((await look()).label ?? ''), 5000, `${last.name}'s dot`).catch(() => {});
    await windowFocus(true);
    await wait(300);
    const raised = await look();
    precondition(`twenty bots at 1040x720, ${last.name} last, unread, below the list's foot, Unread below up`,
      raised.h === 720 && raised.tiles === 20 && /Unread activity/.test(raised.label ?? '') && !inside(raised) && JSON.stringify(raised.pills) === '["Unread below"]', raised);

    // The open bot's tile is the rail's Tab stop; Tab from it reaches the pill.
    await ev((a) => [...document.querySelectorAll('.rail-list .rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === a)?.focus(), first.name);
    let at = await look();
    for (let i = 0; i < 40 && at.focus !== 'pill Unread below'; i++) { await tab(); at = await look(); }
    precondition(`Tab from ${first.name}'s tile reaches Unread below`, at.focus === 'pill Unread below', at);
    await key('Enter');
    await until(async () => (await look()).pills.length === 0, 3000, 'the pill to go').catch(() => {});
    await wait(200);
    const pressed = await look();
    check(`20 bots with ${last.name} last and unread: Tab to Unread below, Enter: the pill goes and the focus is ${last.name}'s .rail-tile, inside the list's box`,
      pressed.pills.length === 0 && pressed.focus === `tile ${last.name}` && inside(pressed), { at, pressed });

    // Control: a pointer click on the pill scrolls the same way.
    await toTop();
    const again = await look();
    precondition(`scrolled back to the top, Unread below is up again`, JSON.stringify(again.pills) === '["Unread below"]' && !!again.pill && !inside(again), again);
    await click(...again.pill);
    await until(async () => (await look()).pills.length === 0, 3000, 'the pill to go').catch(() => {});
    await wait(200);
    const clicked = await look();
    check(`control: a pointer click on Unread below brings ${last.name}'s tile inside the list's box and the pill goes`,
      inside(clicked) && clicked.pills.length === 0, { again, clicked });
  } finally {
    await windowFocus(true);
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
