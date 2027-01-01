// A bot tile's menu (app/src/components/TileMenu.tsx) was placed at the tile's box from when it opened
// and closed only on a press elsewhere or a resize, so a wheel over the rail's list moved the tile and
// left the menu beside another bot. Now a scroll that moves the tile closes it, and a typed letter moves
// to the next row starting with it. Run on the picking-a-bot stand-in (behaviour.mjs): fourteen tiles
// (Main Bot, `first`, eleven stand-in bots, `last`) at 1040x720, `first` open, a right-click on
// `first`'s tile. Control: with no scroll the menu stays, and x (no row starts with it) moves nothing.
// Another window moves the last bot below the first, then above it. Only the second move should
// close the first bot's menu. The crowd, the pinned list and the kept order are put back after.
const TILES = '.rail-main .rail-tile, .rail-list .rail-tile';
const ORDER = 'barkbot.railOrder';

export async function tileMenuScroll({ check, precondition, ev, open, base, until, wait, live, key, page, stub, rec, host, crowd, first, last }) {
  const look = () => ev((sel) => {
    const menu = document.querySelector('[role=menu]');
    const f = document.activeElement;
    const pinned = [...document.querySelectorAll('.rail-list [data-bot]')];
    return {
      ids: pinned.map((b) => b.dataset.bot),
      tops: pinned.slice(0, 2).map((b) => b.querySelector('.rail-tile').getBoundingClientRect().top),
      focused: f?.closest('[data-bot]')?.dataset.bot,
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
  const showing = (s, row) => s.menus === 1 && s.label === `${first.name} actions` && s.on === row;
  const menuOn = async () => {
    const at = await tileAt(first.name);
    await wait(300);
    const before = await look();
    precondition(`${first.name}'s tile present and no menu before right-click`, at && before.menus === 0, before);
    await right(at);
    await until(async () => showing(await look(), 'Open'), 3000, `${first.name}'s menu focused on Open`);
    return at;
  };

  const kept = stub.prefs.get('barkbot.bots');
  crowd.forEach((id, i) => stub.prefs.set(`barkbot.bot.${id}`, rec(`Bot ${i}`, host, null)));
  stub.prefs.set('barkbot.bots', { ids: [first.id, ...crowd, last.id, ...kept.ids.filter((x) => x !== first.id && x !== last.id)] });
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height: 720, deviceScaleFactor: 0, mobile: false });
    await open(`${base}/?bot=${first.id}`);
    await until(async () => { const l = await live(); return l.header === first.name && l.tiles.some((t) => t.startsWith(last.name)); }, 15000, `${first.name}'s page with ${last.name}'s tile`);
    await ev(() => { const l = document.querySelector('.rail-list'); if (l) l.scrollTop = 0; });
    await wait(300);
    const start = await look();
    precondition(`fourteen tiles at 1040x720, the list scrolled to its top with at least 120 to scroll, no menu`, start.h === 720 && start.tiles === 14 && start.scrollTop === 0 && start.room >= 120 && start.menus === 0, start);

    // Control: no scroll, the menu stays; x starts no row and moves nothing.
    await menuOn();
    await wait(400);
    const still = await look();
    precondition('Open has focus before x', showing(still, 'Open'), still);
    await letter('x');
    const ex = await look();
    check(`control: ${first.name}'s menu with no scroll stays open on Open, and x moves nothing`,
      still.menus === 1 && still.label === `${first.name} actions` && still.on === 'Open' && ex.menus === 1 && ex.on === 'Open', { still, ex });
    precondition('Open still has focus before Escape', showing(ex, 'Open'), ex);
    await key('Escape'); await wait(200);

    // A wheel of 120 over the list moves the tile: the menu closes.
    const at = await menuOn();
    const opened = await look();
    precondition('Open has focus and the list is at the top before the wheel', showing(opened, 'Open') && opened.scrollTop === 0, opened);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: at?.[0] ?? 0, y: at?.[1] ?? 0, deltaX: 0, deltaY: 120 });
    await until(async () => (await look()).menus === 0, 3000, 'the menu to close');
    await wait(200);
    const rolled = await look();
    check(`in a 14-bot rail, ${first.name}'s menu open, a wheel of 120 over the list scrolls it and leaves no role=menu`,
      opened.menus === 1 && opened.label === `${first.name} actions` && rolled.scrollTop > 0 && rolled.menus === 0, { opened, rolled });
    precondition('the first pinned bot has a neighbour below it', rolled.ids[0] === first.id && rolled.ids.length > 1, rolled);
    await key('ArrowDown');
    const next = await look();
    check(`the wheel leaves focus on ${first.name} without reversing the scroll, and Down reaches the next bot`,
      rolled.scrollTop > 0 && rolled.focused === first.id && next.focused === rolled.ids[1], { rolled, next });

    // Reopened, r moves to Rename; o from Rename wraps to Open.
    await menuOn();
    const again = await look();
    precondition('Open has focus before r', showing(again, 'Open'), again);
    await letter('r');
    const r = await look();
    precondition('Rename has focus before o', showing(r, 'Rename'), r);
    await letter('o');
    const o = await look();
    check(`reopened, r puts the focus on Rename and o then on Open (wrapping), the menu still open`,
      again.menus === 1 && again.on === 'Open' && r.on === 'Rename' && o.on === 'Open' && o.menus === 1, { again, r, o });
    precondition('Open has focus before Escape', showing(o, 'Open'), o);
    await key('Escape');
    await until(async () => { const s = await look(); return s.menus === 0 && s.focused === first.id; }, 3000, 'Escape to return focus to the tile');

    // As in rail-order.mjs, write through another window. Wait for each distinct order on this page.
    const saved = await ev((k) => localStorage.getItem(k), ORDER);
    const write = (value, guard = false) => ev(([k, value, guard]) => {
      const other = document.getElementById('menu-order-frame');
      const storage = other.contentWindow.localStorage;
      if (guard) {
        // A scroll anywhere or a resize could close the menu even without the fix.
        other.interrupted = false;
        other.interrupt = () => { other.interrupted = true; };
        document.addEventListener('scroll', other.interrupt, true);
        window.addEventListener('resize', other.interrupt);
      }
      if (value === null) storage.removeItem(k);
      else storage.setItem(k, value);
    }, [ORDER, value, guard]);
    const original = [first.id, ...crowd, last.id];
    const below = [first.id, last.id, ...crowd];
    const above = [last.id, first.id, ...crowd];
    const ordered = (s, ids) => s.ids.join() === ids.join();
    try {
      await ev(() => {
        const other = document.createElement('iframe');
        other.id = 'menu-order-frame';
        other.hidden = true;
        document.body.append(other);
      });
      await menuOn();
      const initial = await look();
      precondition('the first bot has its menu and the last is still last', showing(initial, 'Open') && ordered(initial, original) && initial.scrollTop === 0 && initial.tops[1] > initial.tops[0], initial);
      await write(JSON.stringify(below));
      await until(async () => ordered(await look(), below), 5000, `${last.name} to move just below ${first.name}`);
      const same = await look();
      precondition('the menu is still on Open before Down', showing(same, 'Open') && ordered(same, below), same);
      await key('ArrowDown');
      await until(async () => showing(await look(), 'Open in new tab'), 3000, 'Down to move focus in the same menu');
      const ready = await look();
      check(`control: moving ${last.name} below ${first.name} leaves the tile in place and its menu usable`,
        same.tops[0] === initial.tops[0] && showing(ready, 'Open in new tab'), { initial, same, ready });
      precondition('the menu is open beside the first tile before the swap', showing(ready, 'Open in new tab') && ordered(ready, below) && ready.scrollTop === 0 && ready.tops[1] > ready.tops[0], ready);
      await write(JSON.stringify(above), true);
      await until(async () => ordered(await look(), above), 5000, `${last.name} to move above ${first.name}`);
      await until(async () => (await look()).menus === 0, 3000, `${first.name}'s menu to close after the other window moved its tile`);
      const swapped = await look();
      const interrupted = await ev(() => document.getElementById('menu-order-frame').interrupted);
      check(`moving ${last.name} above ${first.name} in another window swaps their positions without scrolling and closes the menu`,
        interrupted === false && ordered(swapped, above) && swapped.tops[0] === ready.tops[0] && swapped.tops[1] === ready.tops[1] && swapped.scrollTop === 0 && swapped.menus === 0, { ready, swapped, interrupted });
      check(`the closed menu returns focus to ${first.name} at its new position`, swapped.focused === first.id, swapped);
    } finally {
      try {
        await write(saved);
        await until(async () => ordered(await look(), original), 5000, 'the original pinned order to return');
      } finally {
        await ev(() => {
          const other = document.getElementById('menu-order-frame');
          if (other?.interrupt) {
            document.removeEventListener('scroll', other.interrupt, true);
            window.removeEventListener('resize', other.interrupt);
          }
          other?.remove();
        });
        const left = await look();
        if (left.menus === 1 && left.label === `${first.name} actions` && left.on) {
          await key('Escape');
          await until(async () => (await look()).menus === 0, 3000, 'the menu to close during cleanup');
        }
        await ev(() => document.querySelector('.rail-list .rail-tile')?.focus());
      }
    }
  } finally {
    crowd.forEach((id) => stub.prefs.delete(`barkbot.bot.${id}`));
    stub.prefs.set('barkbot.bots', kept);
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
