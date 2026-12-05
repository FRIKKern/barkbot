// With many bots the rail's list scrolls, so New Bot, Connect apps and the account button stay on
// screen (styles/rail.css .rail-list). Before, the list never scrolled and the foot sat after it:
// fourteen bots in a 720-tall window pushed the foot below the window. ⌘ and a digit bring the
// picked bot's tile into view (Rail.tsx Tile). Control: three bots draw the rail as captured
// (tiles at y 48, 128.5, 190.5; foot slots 34, 34, 62 from the bottom) and the list does not scroll.
// `show(n)` loads the live page with n bots: the Main Bot first, then "Bot 0", "Bot 1", …
export async function railMany({ check, precondition, ev, wait, until, page, show }) {
  const size = (height) => page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height, deviceScaleFactor: 0, mobile: false });
  const look = () => ev(() => {
    const box = (el) => { const r = el?.getBoundingClientRect(); return r ? { top: r.top, bottom: r.bottom } : null; };
    const list = document.querySelector('.rail-list'), tiles = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')];
    return {
      h: innerHeight, tiles: tiles.length, ys: tiles.map((t) => t.getBoundingClientRect().top),
      list: box(list), scroll: list ? { top: list.scrollTop, height: list.scrollHeight, client: list.clientHeight, bar: list.offsetWidth - list.clientWidth, style: getComputedStyle(list).scrollbarWidth } : null,
      newBot: box(document.querySelector('.rail-foot button[aria-label="New Bot"]')),
      connect: box(document.querySelector('.rail-foot button[aria-label="Connect apps"]')),
      account: box(document.querySelector('button[aria-label="Open account menu"]')),
      current: document.querySelector('.rail [aria-current="page"]')?.getAttribute('aria-label') ?? null,
    };
  });
  const inside = (b, top, bottom) => !!b && b.top >= top - 0.5 && b.bottom <= bottom + 0.5;
  const near = (a, b) => Math.abs(a - b) <= 0.5;
  const tileBox = (name) => ev((name) => { const t = [...document.querySelectorAll('.rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === name); const r = t?.getBoundingClientRect(); return r ? { top: r.top, bottom: r.bottom } : null; }, name);
  const cmd9 = async () => {
    const d = { key: '9', code: 'Digit9', windowsVirtualKeyCode: 57 };
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...d, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...d, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 0 });
  };

  try {
    await size(720);
    // Control: three bots draw the rail as captured, and the list has nothing to scroll.
    await show(3);
    const few = await look();
    precondition('the live rail shows three bots in a 720-tall window', few.h === 720 && few.tiles === 3, few);
    check('control: with 3 bots at 1040x720 the rail is drawn as captured (tiles at 48, 128.5, 190.5; New Bot, Connect apps and the account at 130, 96 and 62 from the bottom) and the list does not scroll',
      [48, 128.5, 190.5].every((y, i) => near(few.ys[i], y)) && near(few.newBot?.top, 720 - 130) && near(few.connect?.top, 720 - 96) && near(few.account?.top, 720 - 62) && few.scroll.height <= few.scroll.client, few);

    await show(14);
    const many = await look();
    precondition('the live rail shows fourteen bots in a 720-tall window', many.h === 720 && many.tiles === 14, many);
    check('with 14 bots at 1040x720, New Bot, Connect apps and Open account menu are inside the viewport, where 3 bots put them, and the list scrolls with no scrollbar drawn',
      inside(many.newBot, 0, 720) && inside(many.account, 0, 720) && near(many.newBot.top, few.newBot.top) && near(many.account.top, few.account.top) &&
      many.scroll.height > many.scroll.client && many.scroll.bar === 0 && many.scroll.style === 'none', many);

    const hidden = await tileBox('Bot 12');
    await ev(() => { const l = document.querySelector('.rail-list'); l.scrollTop = l.scrollHeight; });
    await wait(150);
    const last = await tileBox('Bot 12'), after = await look();
    check('the last tile (Bot 12) starts below the list and is reached by scrolling it, above New Bot',
      !inside(hidden, many.list.top, many.list.bottom) && inside(last, after.list.top, after.list.bottom) && last.bottom <= after.newBot.top, { hidden, last, list: after.list, newBot: after.newBot });

    // ⌘9 picks the ninth bot (Bot 7), whose tile is cut off at the list's foot: it is scrolled into view.
    await ev(() => { document.querySelector('.rail-list').scrollTop = 0; });
    await wait(150);
    const before = await tileBox('Bot 7');
    await cmd9();
    await until(async () => (await look()).current?.startsWith('Bot 7'), 10000, '⌘9 to pick Bot 7').catch(() => {});
    await wait(400);
    const picked = await look(), seven = await tileBox('Bot 7');
    check('⌘9 picks Bot 7, whose tile was cut off at the list\'s foot, and its tile is scrolled fully into view',
      !inside(before, picked.list.top, picked.list.bottom) && picked.current?.startsWith('Bot 7') && inside(seven, picked.list.top, picked.list.bottom), { before, seven, list: picked.list, current: picked.current });

    // A layout that lands after the pick: the list is scrolled back to its top and its box shrinks by
    // 2 px. Bot 7 is still the open bot, so its tile is brought fully into view again (gate-a run
    // 47523350074 left it cut off at the foot when the one look at the pick came too early).
    await ev(() => { const l = document.querySelector('.rail-list'); l.scrollTop = 0; l.style.marginBottom = '2px'; });
    await wait(400);
    const late = await look(), lateSeven = await tileBox('Bot 7');
    await ev(() => { document.querySelector('.rail-list').style.marginBottom = ''; });
    check('Bot 7 still open, a later layout (the list back at its top, its box 2 px shorter) brings its tile fully into view again',
      late.current?.startsWith('Bot 7') && late.list.bottom < picked.list.bottom && inside(lateSeven, late.list.top, late.list.bottom), { seven: lateSeven, list: late.list, was: picked.list, current: late.current });
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
