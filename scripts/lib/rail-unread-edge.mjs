// An unread bot scrolled out of the rail raises "Unread below" (or "Unread above") at that edge of
// the list (components/railEdges.tsx). Before, the list drew no scrollbar and nothing said a hidden
// tile had an unread dot. With 20 bots at 1040x720 the last one (`name`, session `session`) sits
// below the list; it works, then goes idle while the window has no focus, so it turns unread.
// The pill shows; a press (a script click, which gives the window no focus, so the dot stays)
// brings its tile inside the list box and the pill goes. Control: the same bot turning unread while
// its tile is on screen raises no pill.
// `load()` opens a page whose rail lists 20 bots with `name` last and another bot open.
export async function railUnreadEdge({ check, precondition, ev, wait, until, page, windowFocus, flip, load, name, session }) {
  const look = () => ev((name) => {
    const list = document.querySelector('.rail-list'), l = list?.getBoundingClientRect();
    const t = [...document.querySelectorAll('.rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === name);
    const r = t?.getBoundingClientRect();
    return {
      label: t?.getAttribute('aria-label') ?? null,
      inside: !!r && !!l && r.top >= l.top - 0.5 && r.bottom <= l.bottom + 0.5,
      below: !!r && !!l && r.top >= l.bottom,
      pills: [...document.querySelectorAll('.rail .rail-edge')].map((p) => p.textContent),
      tiles: document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile').length,
      focused: document.hasFocus(),
    };
  }, name);
  const unreadNow = async () => {
    flip(session, 'working');
    await until(async () => /Working/.test((await look()).label ?? ''), 5000, `${name}'s Working`).catch(() => {});
    flip(session, 'idle');
    await until(async () => /Unread activity/.test((await look()).label ?? ''), 5000, `${name}'s dot`).catch(() => {});
    await wait(300);
    return look();
  };

  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height: 720, deviceScaleFactor: 0, mobile: false });
    await load();
    await until(async () => (await look()).tiles === 20, 15000, 'twenty tiles').catch(() => {});
    await wait(300);
    await windowFocus(false);
    const start = await look();
    precondition(`20 bots at 1040x720, ${name}'s tile below the list, no pill, the window without focus`, start.tiles === 20 && start.below && start.pills.length === 0 && !start.focused, start);

    const raised = await unreadNow();
    check(`with 20 bots at 1040x720, ${name} (the last) turning unread while the window has no focus raises one Unread below pill`,
      /Unread activity/.test(raised.label ?? '') && raised.below && JSON.stringify(raised.pills) === JSON.stringify(['Unread below']), raised);

    await ev(() => [...document.querySelectorAll('.rail .rail-edge')].find((p) => p.textContent === 'Unread below')?.click());
    await until(async () => (await look()).inside, 3000, `${name}'s tile in view`).catch(() => {});
    await wait(300);
    const pressed = await look();
    check(`a press on Unread below brings ${name}'s tile inside the list box, the dot stays, and the pill goes`,
      pressed.inside && /Unread activity/.test(pressed.label ?? '') && pressed.pills.length === 0, pressed);

    // Control: the window getting focus clears the dot; the tile now on screen turns unread again.
    await windowFocus(true);
    await windowFocus(false);
    const cleared = await look();
    const shown = await unreadNow();
    check(`control: ${name} turning unread while its tile is on screen raises no pill`,
      !/Unread activity/.test(cleared.label ?? '') && /Unread activity/.test(shown.label ?? '') && shown.inside && shown.pills.length === 0, { cleared, shown });
  } finally {
    await windowFocus(true);
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
