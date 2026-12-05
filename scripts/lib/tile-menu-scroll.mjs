// A bot tile's menu (app/src/components/TileMenu.tsx) was placed at the tile's box from when it opened
// and closed only on a press elsewhere or a resize, so a wheel over the rail's list moved the tile and
// left the menu beside another bot. Now a scroll that moves the tile closes it, and a typed letter moves
// to the next row starting with it. Run on the picking-a-bot stand-in (behaviour.mjs): fourteen tiles
// (Main Bot, `first`, eleven stand-in bots, `last`) at 1040x720, `first` open, a right-click on
// `first`'s tile. Control: with no scroll the menu stays, and x (no row starts with it) moves nothing.
// The crowd and the pinned list are put back after.
const TILES = '.rail-main .rail-tile, .rail-list .rail-tile';

export async function tileMenuScroll({ check, precondition, ev, open, base, until, wait, live, key, page, stub, rec, host, crowd, first, last }) {
  const look = () => ev((sel) => {
    const menu = document.querySelector('[role=menu]');
    const f = document.activeElement;
    return {
      h: innerHeight,
      tiles: document.querySelectorAll(sel).length,
      menus: document.querySelectorAll('[role=menu]').length,
      label: menu?.getAttribute('aria-label') ?? null,
      on: f?.getAttribute('role') === 'menuitem' ? f.textContent.trim() : null,
      scrollTop: document.querySelector('.rail-list')?.scrollTop ?? null,
      room: (() => { const l = document.querySelector('.rail-list'); return l ? l.scrollHeight - l.clientHeight : 0; })(),
    };
  }, TILES);
  const tileAt = (n) => ev(([sel, n]) => {
    const t = [...document.querySelectorAll(sel)].find((x) => x.getAttribute('aria-label').split(', ')[0] === n);
    if (!t) return null;
    t.scrollIntoView({ block: 'nearest' });
    const r = t.getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  }, [TILES, n]);
  const right = async (at) => {
    if (!at) return;
    const m = { x: at[0], y: at[1], button: 'right', clickCount: 1 };
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1] });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...m });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...m });
  };
  const letter = async (c) => {
    const code = `Key${c.toUpperCase()}`, vk = c.toUpperCase().charCodeAt(0);
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: c, code, windowsVirtualKeyCode: vk, text: c });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: c, code, windowsVirtualKeyCode: vk });
    await wait(100);
  };
  const menuOn = async () => {
    const at = await tileAt(first.name);
    await wait(300);
    await right(at);
    await until(async () => (await look()).menus === 1, 3000, 'the tile menu').catch(() => {});
    await wait(200);
    return at;
  };

  const kept = stub.prefs.get('barkbot.bots');
  crowd.forEach((id, i) => stub.prefs.set(`barkbot.bot.${id}`, rec(`Bot ${i}`, host, null)));
  stub.prefs.set('barkbot.bots', { ids: [first.id, ...crowd, last.id, ...kept.ids.filter((x) => x !== first.id && x !== last.id)] });
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height: 720, deviceScaleFactor: 0, mobile: false });
    await open(`${base}/?bot=${first.id}`);
    await until(async () => { const l = await live(); return l.header === first.name && l.tiles.some((t) => t.startsWith(last.name)); }, 15000, `${first.name}'s page with ${last.name}'s tile`).catch(() => {});
    await ev(() => { const l = document.querySelector('.rail-list'); if (l) l.scrollTop = 0; });
    await wait(300);
    const start = await look();
    precondition(`fourteen tiles at 1040x720, the list scrolled to its top with at least 120 to scroll, no menu`, start.h === 720 && start.tiles === 14 && start.scrollTop === 0 && start.room >= 120 && start.menus === 0, start);

    // Control: no scroll, the menu stays; x starts no row and moves nothing.
    await menuOn();
    await wait(400);
    const still = await look();
    await letter('x');
    const ex = await look();
    check(`control: ${first.name}'s menu with no scroll stays open on Open, and x moves nothing`,
      still.menus === 1 && still.label === `${first.name} actions` && still.on === 'Open' && ex.menus === 1 && ex.on === 'Open', { still, ex });
    await key('Escape'); await wait(200);

    // A wheel of 120 over the list moves the tile: the menu closes.
    const at = await menuOn();
    const opened = await look();
    await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: at?.[0] ?? 0, y: at?.[1] ?? 0, deltaX: 0, deltaY: 120 });
    await until(async () => (await look()).menus === 0, 3000, 'the menu to close').catch(() => {});
    await wait(200);
    const rolled = await look();
    check(`in a 14-bot rail, ${first.name}'s menu open, a wheel of 120 over the list scrolls it and leaves no role=menu`,
      opened.menus === 1 && opened.label === `${first.name} actions` && rolled.scrollTop > 0 && rolled.menus === 0, { opened, rolled });

    // Reopened, r moves to Rename; o from Rename wraps to Open.
    await menuOn();
    const again = await look();
    await letter('r');
    const r = await look();
    await letter('o');
    const o = await look();
    check(`reopened, r puts the focus on Rename and o then on Open (wrapping), the menu still open`,
      again.menus === 1 && again.on === 'Open' && r.on === 'Rename' && o.on === 'Open' && o.menus === 1, { again, r, o });
    await key('Escape'); await wait(200);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
    crowd.forEach((id) => stub.prefs.delete(`barkbot.bot.${id}`));
    stub.prefs.set('barkbot.bots', kept);
  }
}
