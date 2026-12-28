// A bot hidden from the rail (Settings > General > Bots in the rail) can still be opened with ⌘K.
// Then its tile stays, labelled "<name>, Hidden", the current tile and the rail's Tab stop, until
// another bot is picked. Before, the tile was left out, no tile was current and the Tab stop fell
// on the Main Bot. Moved with Option+Up and Down, it is said to stand at 1 and 2 of 2; before, at 0. Control: with nothing hidden the rail has one tile per bot. `show(n)` loads the
// live page with n bots: the Main Bot first, then "Bot 0", "Bot 1", …
const META = 4;
const CMD = { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 };

export async function railHiddenOpen({ check, precondition, ev, wait, until, page, show }) {
  const send = (type, k, modifiers) => page.send('Input.dispatchKeyEvent', { type, modifiers, ...k });
  const chord = async (k) => { await send('rawKeyDown', CMD, META); await send('rawKeyDown', k, META); await send('keyUp', k, META); await send('keyUp', CMD, 0); };
  const press = async (key, code, vk) => { await send('rawKeyDown', { key, code, windowsVirtualKeyCode: vk }, 0); await send('keyUp', { key, code, windowsVirtualKeyCode: vk }, 0); };
  const rail = () => ev(() => {
    const tiles = [...document.querySelectorAll('.rail .rail-tile:not(.rail-me)')];
    return {
      tiles: tiles.map((t) => t.getAttribute('aria-label')),
      current: tiles.filter((t) => t.getAttribute('aria-current') === 'page').map((t) => t.getAttribute('aria-label')),
      stops: tiles.filter((t) => t.tabIndex === 0).map((t) => t.getAttribute('aria-label')),
    };
  });
  const settings = () => ev(() => !!document.querySelector('[role=dialog][aria-label="BarkBot settings"]'));
  const switchOf = (name) => ev((n) => document.querySelector(`[role=dialog] [role=switch][aria-label="Show ${n} in rail"]`)?.getAttribute('aria-checked') ?? null, name);
  const flip = (name) => ev((n) => { const b = document.querySelector(`[role=dialog] [role=switch][aria-label="Show ${n} in rail"]`); b?.click(); return !!b; }, name);
  const switcher = () => ev(() => {
    const box = document.querySelector('[role=dialog][aria-label="Go to bot"]');
    return { box: !!box, inBox: !!box && box.contains(document.activeElement), rows: box ? [...box.querySelectorAll('[role=option]')].map((o) => o.textContent.trim()) : [] };
  });

  try {
    await ev(() => localStorage.removeItem('barkbot.hiddenBots'));
    await show(3);
    const plain = await rail();
    check('control: with nothing hidden the rail has one tile per bot (3) and none says Hidden', plain.tiles.length === 3 && !plain.tiles.some((t) => t.includes('Hidden')), plain);

    await ev(() => document.activeElement?.blur());
    await chord({ key: ',', code: 'Comma', windowsVirtualKeyCode: 188 });
    await until(settings, 5000, 'Settings').catch(() => {});
    await wait(150);
    precondition('Settings > General lists Bot 1 with Show in rail on', (await settings()) && (await switchOf('Bot 1')) === 'true', { on: await switchOf('Bot 1') });
    await flip('Bot 1');
    await wait(200);
    await press('Escape', 'Escape', 27);
    await until(async () => !(await settings()), 5000, 'Settings to close').catch(() => {});
    await wait(150);
    const off = await rail();
    precondition('Show in rail off takes Bot 1\'s tile out: the Main Bot and Bot 0 are left', off.tiles.length === 2 && off.tiles[1] === 'Bot 0', off);

    await chord({ key: 'k', code: 'KeyK', windowsVirtualKeyCode: 75 });
    await until(async () => (await switcher()).inBox, 5000, 'the Go to bot field').catch(() => {});
    await page.send('Input.insertText', { text: 'bot 1' });
    await wait(300);
    const box = await switcher();
    precondition('⌘K lists the hidden Bot 1 and typing bot 1 leaves it alone', box.rows.join() === 'Bot 1', box);
    await press('Enter', 'Enter', 13);
    await until(async () => (await rail()).current.length === 1, 10000, 'a current tile').catch(() => {});
    await wait(200);
    const open = await rail();
    check('opened with ⌘K, the hidden Bot 1 has a tile labelled Bot 1, Hidden that is the current tile and the one Tab stop',
      open.tiles.length === 3 && open.current.length === 1 && open.current[0].startsWith('Bot 1, Hidden') && open.stops.length === 1 && open.stops[0] === open.current[0], open);

    // Its place among the two pinned tiles, as a screen reader hears it: up, and down again.
    const alt = async (key, vk) => { await send('rawKeyDown', { key, code: key, windowsVirtualKeyCode: vk }, 1); await send('keyUp', { key, code: key, windowsVirtualKeyCode: vk }, 1); await wait(200); return { ...(await rail()), said: await ev(() => document.querySelector('.rail-said')?.textContent.trim() ?? null) }; };
    await ev(() => document.querySelector('.rail-list .rail-tile[aria-current=page]')?.focus());
    const up = await alt('ArrowUp', 38), down = await alt('ArrowDown', 40);
    check('Option+Up on the hidden Bot 1 says it moved to 1 of 2, above Bot 0, and Option+Down to 2 of 2, below it',
      up.said === 'Bot 1 moved to 1 of 2 in Pinned Bots' && up.tiles[1]?.startsWith('Bot 1') && down.said === 'Bot 1 moved to 2 of 2 in Pinned Bots' && down.tiles[1]?.startsWith('Bot 0'), { up, down });

    await ev(() => [...document.querySelectorAll('.rail-list .rail-tile')].find((t) => t.getAttribute('aria-label').startsWith('Bot 0'))?.click());
    await until(async () => (await rail()).current[0]?.startsWith('Bot 0'), 10000, 'Bot 0 to open').catch(() => {});
    await wait(200);
    const away = await rail();
    check('picking Bot 0 takes the hidden Bot 1\'s tile out again: two tiles, Bot 0 current and the Tab stop',
      away.tiles.length === 2 && !away.tiles.some((t) => t.includes('Hidden')) && away.current[0]?.startsWith('Bot 0') && away.stops[0] === away.current[0], away);
  } finally {
    await ev(() => { localStorage.removeItem('barkbot.hiddenBots'); localStorage.removeItem('barkbot.railOrder'); }).catch(() => {});
  }
}
