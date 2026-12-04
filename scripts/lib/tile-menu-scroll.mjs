// A bot tile's menu with a scrolling rail (app/src/components/TileMenu.tsx). The menu is placed at the
// tile's box from when it opened, so a wheel scroll of the rail's list closes it: before, it stayed
// beside another bot and a pick acted on one no longer next to it. A typed letter moves the focus to
// the next row starting with it, as every other menu's typeahead does: r from Open reaches Rename.
// Control: with no scroll the menu stays open, and x, which no row starts with, moves nothing.
// `show(n)` loads the live page with n bots: the Main Bot first, then "Bot 0", "Bot 1", …
const TILE = 'Bot 2';

export async function tileMenuScroll({ check, precondition, ev, wait, until, page, show }) {
  const size = (height) => page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height, deviceScaleFactor: 0, mobile: false });
  const look = () => ev(() => {
    const list = document.querySelector('.rail-list'), f = document.activeElement;
    return {
      tiles: document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile').length,
      top: list?.scrollTop ?? null, room: list ? list.scrollHeight - list.clientHeight : 0,
      menus: document.querySelectorAll('[role=menu]').length,
      label: document.querySelector('[role=menu]')?.getAttribute('aria-label') ?? null,
      on: f?.getAttribute('role') === 'menuitem' ? f.textContent.trim() : null,
    };
  });
  const tileAt = () => ev((n) => {
    const t = [...document.querySelectorAll('.rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n);
    const r = t?.getBoundingClientRect();
    return r ? [r.x + r.width / 2, r.y + r.height / 2] : null;
  }, TILE);
  const right = async (at) => {
    if (!at) return;
    const m = { x: at[0], y: at[1], button: 'right', clickCount: 1 };
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1] });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...m });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...m });
  };
  const letter = async (c) => {
    const k = { key: c, code: `Key${c.toUpperCase()}`, windowsVirtualKeyCode: c.toUpperCase().charCodeAt(0) };
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...k, text: c });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...k });
    await wait(60);
  };
  const reopen = async () => {
    await ev(() => { document.querySelector('.rail-list').scrollTop = 0; });
    await wait(200);
    await right(await tileAt());
    await until(async () => (await look()).menus === 1, 3000, 'the tile menu').catch(() => {});
    await wait(100);
  };

  try {
    await size(720);
    await show(14);
    await reopen();
    const open = await look();
    precondition(`the live rail shows fourteen bots, its list can scroll by 120, and ${TILE}'s menu is open at the top of the list`,
      open.tiles === 14 && open.room >= 120 && open.top === 0 && open.menus === 1 && open.label === `${TILE} actions` && open.on === 'Open', open);

    // A wheel scroll of 120 over the rail's list.
    const mid = await ev(() => { const r = document.querySelector('.rail-list').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: mid[0], y: mid[1], deltaX: 0, deltaY: 120 });
    await until(async () => (await look()).top > 0, 3000, 'the list to scroll').catch(() => {});
    await wait(300);
    const scrolled = await look();
    check(`in a 14-bot rail, a wheel scroll of 120 over the list moves it and leaves no role=menu: ${TILE}'s menu closes rather than float beside another bot`,
      scrolled.top > 0 && scrolled.menus === 0, scrolled);

    // Reopen, then r: Rename takes the focus.
    await reopen();
    const again = await look();
    await letter('r');
    const r = await look();
    check(`with ${TILE}'s menu reopened on Open, a typed r moves the focus to Rename and the menu stays open`,
      again.menus === 1 && again.on === 'Open' && r.menus === 1 && r.on === 'Rename', { again, r });

    // Control: no scroll keeps the menu; x, which no row starts with, moves nothing.
    await wait(400);
    await letter('x');
    const kept = await look();
    check('control: with no scroll the menu stays open, and x, which no row starts with, leaves the focus on Rename',
      kept.menus === 1 && kept.label === `${TILE} actions` && kept.on === 'Rename' && kept.top === 0, kept);
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await wait(200);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
