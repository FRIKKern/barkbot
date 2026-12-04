// A bot tile's menu against a scrolling rail (app/src/components/TileMenu.tsx). The menu is placed at
// the tile's box from when it opened; before, a wheel on the rail's list moved the tile and left the
// menu floating beside another bot. With 14 bots in a 720-tall window the list scrolls: a right-click
// on Bot 1's tile opens its menu, a wheel of 120 on the list closes it. Reopened, a typed r moves the
// focus from Open to Rename, as every other menu's typeahead does. Control: with no scroll the menu
// stays open, and x, which starts no row, moves nothing.
// `show(n)` loads the live page with n bots: the Main Bot first, then "Bot 0", "Bot 1", …
const TILES = '.rail-main .rail-tile, .rail-list .rail-tile';

export async function tileMenuScroll({ check, precondition, ev, wait, until, page, key, show }) {
  const size = (height) => page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height, deviceScaleFactor: 0, mobile: false });
  const look = () => ev(() => {
    const list = document.querySelector('.rail-list');
    const menu = document.querySelector('[role=menu]');
    const f = document.activeElement;
    return {
      tiles: document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile').length,
      top: list?.scrollTop ?? null,
      scrolls: !!list && list.scrollHeight > list.clientHeight,
      menus: document.querySelectorAll('[role=menu]').length,
      label: menu?.getAttribute('aria-label') ?? null,
      on: f?.getAttribute('role') === 'menuitem' ? f.textContent.trim() : null,
    };
  });
  // Bot 1's tile, the list scrolled to its top first and let settle, so no scroll is still due when the menu opens.
  const tileAt = async (n) => {
    await ev(() => { const l = document.querySelector('.rail-list'); if (l) l.scrollTop = 0; });
    await wait(200);
    return ev(([sel, n]) => {
      const t = [...document.querySelectorAll(sel)].find((x) => x.getAttribute('aria-label').split(', ')[0] === n);
      const r = t?.getBoundingClientRect();
      return r ? [r.x + r.width / 2, r.y + r.height / 2] : null;
    }, [TILES, n]);
  };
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
    await wait(100);
  };
  const menuUp = () => until(async () => (await look()).menus === 1, 3000, 'the tile menu').catch(() => {});
  const name = 'Bot 1';

  try {
    await size(720);
    await show(14);
    const at = await tileAt(name);
    const start = await look();
    precondition(`the live rail shows 14 bots in a 720-tall window, its list scrolls and is at its top, ${name}'s tile on it, no menu`,
      start.tiles === 14 && start.scrolls && start.top === 0 && start.menus === 0 && !!at, { start, at });

    // A wheel of 120 on the list, with the menu open beside Bot 1's tile.
    await right(at);
    await menuUp();
    const opened = await look();
    const list = await ev(() => { const r = document.querySelector('.rail-list').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: list[0], y: list[1] });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: list[0], y: list[1], deltaX: 0, deltaY: 120 });
    await until(async () => (await look()).top > 0, 3000, 'the list to scroll').catch(() => {});
    await wait(300);
    const scrolled = await look();
    check(`in a 14-bot rail, ${name}'s menu opened by a right-click is closed by a wheel of 120 on the list: no role=menu is left`,
      opened.menus === 1 && opened.label === `${name} actions` && scrolled.top > 0 && scrolled.menus === 0, { opened, scrolled });

    // Control: reopened with no scroll, the menu stays, and x (no row starts with it) moves nothing.
    await right(await tileAt(name));
    await menuUp();
    await wait(400);
    const stays = await look();
    await letter('x');
    const x = await look();
    check(`control: reopened with no scroll, ${name}'s menu stays open with the focus on Open, and x moves nothing`,
      stays.menus === 1 && stays.label === `${name} actions` && stays.on === 'Open' && x.menus === 1 && x.on === 'Open', { stays, x });

    // r moves the focus to Rename, the menu still open.
    await letter('r');
    const r = await look();
    check(`reopened, r moves the focus from Open to Rename and leaves ${name}'s menu open`, r.menus === 1 && r.on === 'Rename', r);
    await key('Escape');
    await wait(200);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
