// A bot with unread activity whose tile is scrolled out of the rail list raises Unread below (or
// Unread above) at that edge of the list; a press scrolls its tile into view and the pill goes
// (components/railEdges.tsx). Before, the list drew no scrollbar and nothing showed the hidden dot.
// Control first: the open bot (`first`, the first pinned tile, on screen) turning unread raises no pill.
// `show()` loads `first`'s page with `last` at the end of twenty bots. Unread is the oracle's rule
// (Shell.tsx useUnread): a turn that ends while the window has no focus.
export async function railUnreadEdge({ check, precondition, ev, wait, until, page, windowFocus, flip, show, first, last }) {
  const size = (height) => page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height, deviceScaleFactor: 0, mobile: false });
  const look = () => ev((n) => {
    const box = (el) => { const r = el?.getBoundingClientRect(); return r ? { top: r.top, bottom: r.bottom } : null; };
    const tiles = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')];
    return {
      tiles: tiles.length, list: box(document.querySelector('.rail-list')),
      last: box(tiles.find((t) => t.getAttribute('aria-label').split(', ')[0] === n)),
      labels: tiles.map((t) => t.getAttribute('aria-label')),
      pills: [...document.querySelectorAll('.rail-edge')].map((p) => p.textContent),
    };
  }, last.name);
  const inside = (b, l) => !!b && !!l && b.top >= l.top - 0.5 && b.bottom <= l.bottom + 0.5;
  const unread = (s, n) => s.labels.some((l) => l.startsWith(`${n}, Unread activity`));
  const turn = async (sid, name) => {
    flip(sid, 'working'); await wait(300);
    flip(sid, 'idle');
    await until(async () => unread(await look(), name), 5000, `${name}'s dot`).catch(() => {});
    await wait(400);
  };

  try {
    await size(720);
    await show();
    await windowFocus(false);
    const start = await look();
    precondition(`twenty bots at 1040x720 with ${first.name} open, ${last.name}'s tile below the list, no dot and no pill, and the window without focus`,
      start.tiles === 20 && !inside(start.last, start.list) && !start.labels.some((l) => /Unread/.test(l)) && start.pills.length === 0 && !(await ev(() => document.hasFocus())), start);

    // Control: an unread bot whose tile is on screen raises no pill.
    await turn(first.session, first.name);
    const seen = await look();
    check(`control: ${first.name}, on screen, turning unread raises no Unread above or Unread below`, unread(seen, first.name) && seen.pills.length === 0, seen);

    await turn(last.session, last.name);
    const away = await look();
    check(`with 20 bots at 1040x720, ${last.name} turning unread while scrolled out of the list raises Unread below, and no Unread above`,
      unread(away, last.name) && !inside(away.last, away.list) && JSON.stringify(away.pills) === '["Unread below"]', away);

    await ev(() => [...document.querySelectorAll('.rail-edge')].find((p) => p.textContent === 'Unread below')?.click());
    await until(async () => inside((await look()).last, (await look()).list), 3000, `${last.name}'s tile in view`).catch(() => {});
    await wait(400);
    const pressed = await look();
    check(`a press on Unread below brings ${last.name}'s tile inside the list box, and the pill goes`,
      inside(pressed.last, pressed.list) && pressed.pills.length === 0 && unread(pressed, last.name), pressed);
  } finally {
    await windowFocus(true);
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
