// With more bots than the rail shows, an unread bot scrolled out of the list raises an Unread below
// (or Unread above) pill at that edge; a press scrolls its tile into view and the pill goes
// (railEdges.tsx). Before, the list's hidden scrollbar left an unread dot on a hidden tile unseen.
// Control: an unread bot whose tile is already on screen raises no pill.
// Mounts Shell on its own (gate/behaviour.tsx) with twenty bots and drives a turn on one of them
// while the window has no focus, which marks it unread (Shell useUnread).
export async function railUnreadEdge({ check, precondition, ev, wait, until, open, base, windowFocus, page }) {
  const bots = [{ id: 'm', name: 'Main', main: true }, ...Array.from({ length: 19 }, (_, i) => ({ id: `b${i}`, name: `Bot ${i}` }))];
  const mount = async () => {
    await open(`${base}/gate/oracle-turn-1040`);
    await ev(async (scene) => { const m = await import('/src/gate/behaviour.tsx'); document.body.innerHTML = '<div id="t"></div>'; window.__drive = m.mount(document.getElementById('t'), undefined, scene); }, { bots, active: 'b0', previews: {} });
    await wait(300);
  };
  // A turn on `id` ends while the window has no focus: its bot is marked unread.
  const unreadOn = async (id) => { await ev((id) => window.__drive([id]), id); await wait(50); await ev(() => window.__drive([])); await wait(300); };
  const look = (name) => ev((name) => {
    const list = document.querySelector('.rail-list'), l = list?.getBoundingClientRect();
    const t = [...document.querySelectorAll('.rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === name), r = t?.getBoundingClientRect();
    const pill = (side) => { const p = document.querySelector(`.rail-edge-${side}`), b = p?.getBoundingClientRect(); return p ? { text: p.textContent, x: b.x + b.width / 2, y: b.y + b.height / 2 } : null; };
    return { focus: document.hasFocus(), tiles: document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile').length, list: l ? { top: l.top, bottom: l.bottom } : null, scroll: list ? list.scrollTop : null, label: t?.getAttribute('aria-label') ?? null, tile: r ? { top: r.top, bottom: r.bottom } : null, below: pill('below'), above: pill('above') };
  }, name);
  const inside = (s) => !!s.tile && !!s.list && s.tile.top >= s.list.top - 0.5 && s.tile.bottom <= s.list.bottom + 0.5;
  const press = async (x, y) => {
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  };

  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height: 720, deviceScaleFactor: 0, mobile: false });
    await mount();
    await windowFocus(false);
    const before = await look('Bot 18');
    precondition('twenty bots in a 1040x720 window with no focus; the last tile (Bot 18) is below the list and no pill shows', !before.focus && before.tiles === 20 && !inside(before) && !before.below && !before.above, before);
    await unreadOn('b18');
    await until(async () => !!(await look('Bot 18')).below, 3000, 'the Unread below pill').catch(() => {});
    const raised = await look('Bot 18');
    check('with 20 bots at 1040x720, the last bot (Bot 18) flipped unread while unfocused raises an Unread below pill, and no Unread above',
      raised.label === 'Bot 18, Unread activity' && !inside(raised) && raised.below?.text === 'Unread below' && !raised.above, raised);
    if (raised.below) await press(raised.below.x, raised.below.y);
    await until(async () => { const s = await look('Bot 18'); return inside(s) && !s.below; }, 3000, 'Bot 18 in view').catch(() => {});
    await wait(200);
    const pressed = await look('Bot 18');
    check('a press on Unread below brings Bot 18\'s tile inside the list box and the pill goes', inside(pressed) && pressed.scroll > 0 && !pressed.below && !pressed.above, pressed);

    // Control: a fresh rail, an unread bot already on screen (Bot 1).
    await windowFocus(true);
    await mount();
    await windowFocus(false);
    await unreadOn('b1');
    await wait(300);
    const shown = await look('Bot 1');
    check('control: an unread bot whose tile is already on screen (Bot 1) raises no pill',
      shown.label === 'Bot 1, Unread activity' && inside(shown) && !shown.below && !shown.above, shown);
  } finally {
    await windowFocus(true);
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
