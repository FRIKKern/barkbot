// Settings > General > Bots in the rail: a bot's Show in rail switch off takes its tile out of the
// rail and ⌘ and a digit skip it; the choice is kept in this browser (chat/hidden.ts) through a
// reload. Control: the switch back on puts the tile back in its place. Before, the group did not
// exist and every bot had a tile. `show(n)` loads the live page with n bots: the Main Bot first,
// then "Bot 0", "Bot 1", …
// A bot hidden in another window (a frame of the same address writes the list; the browser tells this page) goes from this
// rail too, with no reload, and a bot hidden here then is kept beside it. Before, this page wrote its old list over the other's.
// The keyboard on the tile that goes is then on the open bot's (components/railEdges.tsx).
const KEY = 'barkbot.hiddenBots';
const META = 4;
const CMD = { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 };

export async function railHide({ check, precondition, ev, wait, until, page, show }) {
  const send = (type, k, modifiers) => page.send('Input.dispatchKeyEvent', { type, modifiers, ...k });
  const chord = async (k) => { await send('rawKeyDown', CMD, META); await send('rawKeyDown', k, META); await send('keyUp', k, META); await send('keyUp', CMD, 0); };
  const kept = () => ev((k) => JSON.parse(localStorage.getItem(k) ?? '[]'), KEY);
  const tiles = () => ev(() => [...document.querySelectorAll('.rail-list .rail-tile')].map((t) => t.getAttribute('aria-label').split(', ')[0]));
  const current = () => ev(() => document.querySelector('.rail [aria-current="page"]')?.getAttribute('aria-label') ?? null);
  const settings = () => ev(() => !!document.querySelector('[role=dialog][aria-label="BarkBot settings"]'));
  const switchOf = (name) => ev((n) => document.querySelector(`[role=dialog] [role=switch][aria-label="Show ${n} in rail"]`)?.getAttribute('aria-checked') ?? null, name);
  const flip = (name) => ev((n) => { const b = document.querySelector(`[role=dialog] [role=switch][aria-label="Show ${n} in rail"]`); b?.click(); return !!b; }, name);
  const openSettings = async () => {
    await ev(() => document.activeElement?.blur());
    await chord({ key: ',', code: 'Comma', windowsVirtualKeyCode: 188 });
    await until(settings, 5000, 'Settings').catch(() => {});
    await wait(150);
  };
  const closeSettings = async () => {
    await send('rawKeyDown', { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }, 0);
    await send('keyUp', { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }, 0);
    await until(async () => !(await settings()), 5000, 'Settings to close').catch(() => {});
    await wait(150);
  };

  try {
    await ev(() => localStorage.removeItem('barkbot.hiddenBots'));
    await show(3);
    const before = await tiles();
    precondition('the live rail shows Bot 0 and Bot 1 under the Main Bot', before.join() === 'Bot 0,Bot 1', before);

    await openSettings();
    const row = { open: await settings(), bot0: await switchOf('Bot 0'), main: await ev(() => !!document.querySelector('[role=dialog] [role=switch][aria-label$=" in rail"][aria-label*="Main"]')) };
    precondition('Settings > General lists Bot 0 with Show in rail on', row.open && row.bot0 === 'true', row);
    const flipped = await flip('Bot 0');
    await wait(200);
    const off = await switchOf('Bot 0');
    await closeSettings();
    const after = await tiles();
    check('Show in rail off for Bot 0 takes its tile out of the rail and leaves Bot 1', flipped && off === 'false' && after.join() === 'Bot 1', { off, after });

    await chord({ key: '2', code: 'Digit2', windowsVirtualKeyCode: 50 });
    await until(async () => (await current())?.startsWith('Bot 1'), 5000, '⌘2 to pick Bot 1').catch(() => {});
    const picked = await current();
    check('⌘2 then opens the third bot, Bot 1, skipping the hidden one', !!picked?.startsWith('Bot 1'), { picked });

    await show(3);
    const reloaded = await tiles();
    check('after a reload Bot 0 is still out of the rail', reloaded.join() === 'Bot 1', { reloaded });

    await openSettings();
    await flip('Bot 0');
    await wait(200);
    await closeSettings();
    const back = await tiles();
    check('control: Show in rail on again puts Bot 0\'s tile back in its place, above Bot 1', back.join() === 'Bot 0,Bot 1', { back });

    // Another window hides Bot 0, while the keyboard is on its tile here: Tab stop, then Down. The page counts what the browser
    // tells it: a reload would lose the count.
    const stands = () => ev(() => { const a = document.activeElement; return { name: a?.getAttribute('aria-label')?.split(', ')[0] ?? null, ring: !!a?.matches('.rail-tile:focus-visible'), open: !!a?.matches('.rail-tile[aria-current="page"]'), nowhere: a === document.body }; });
    await ev(() => document.querySelector('.rail .rail-tile[aria-current="page"]')?.focus());
    const down = async () => {
      for (const type of ['rawKeyDown', 'keyUp']) await send(type, { key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 }, 0);
    };
    await down();
    await wait(100);
    const was = await stands();
    const ids = await ev(() => [...document.querySelectorAll('.rail-list [data-bot]')].map((d) => d.dataset.bot));
    await ev(([k, list]) => {
      window.__hiddenHeard = 0;
      window.addEventListener('storage', (e) => { if (e.key === k) window.__hiddenHeard++; });
      const other = document.createElement('iframe');
      other.hidden = true;
      document.body.append(other);
      other.contentWindow.localStorage.setItem(k, JSON.stringify(list));
      window.__hiddenOther = other;
    }, [KEY, ids.slice(0, 1)]);
    await until(async () => (await ev(() => window.__hiddenHeard)) > 0, 3000, 'the storage event').catch(() => {});
    await wait(200);
    const heard = { ids, times: await ev(() => window.__hiddenHeard ?? null), kept: await kept() };
    precondition('the browser told this page once that another window hid Bot 0', ids.length === 2 && heard.times === 1 && heard.kept.join() === ids[0], heard);
    const told = await tiles();
    check('Bot 0 hidden in another window goes from the rail here too, at once, and Bot 1 stays', told.join() === 'Bot 1', { told });
    const after0 = await stands();
    check('the keyboard, which was on Bot 0, is then on the open bot\'s tile, not lost to the page', was.name === 'Bot 0' && was.ring && after0.open && !after0.nowhere, { was, after0 });
    await openSettings();
    const there = await switchOf('Bot 0');
    await flip('Bot 1');
    await wait(200);
    await closeSettings();
    const both = { there, tiles: await tiles(), kept: await kept(), times: await ev(() => window.__hiddenHeard ?? null) };
    check('Settings here then shows Bot 0 off, and Bot 1 hidden here is kept beside Bot 0: neither choice is lost',
      there === 'false' && both.tiles.length === 0 && both.kept.join() === ids.join() && both.times === 1, both);
    // Restore both, then hide Bot 0 with the keyboard one step further into its menu.
    await ev((k) => window.__hiddenOther.contentWindow.localStorage.removeItem(k), KEY);
    await until(async () => (await tiles()).join() === 'Bot 0,Bot 1', 3000, 'both tiles back');
    await ev(() => document.querySelector('.rail-main .rail-tile')?.focus());
    await down();
    for (const type of ['keyDown', 'keyUp']) await send(type, { key: 'F10', code: 'F10', windowsVirtualKeyCode: 121 }, 8);
    const menu = () => ev(() => document.activeElement?.closest('.tile-menu')?.getAttribute('aria-label') ?? null);
    await until(async () => (await menu()) === 'Bot 0 actions', 3000, 'focus inside Bot 0’s menu');
    precondition('Bot 0’s menu has focus while the Main Bot is open', (await menu()) === 'Bot 0 actions' && (await current())?.includes('Main Bot'));
    await ev(([k, id]) => window.__hiddenOther.contentWindow.localStorage.setItem(k, JSON.stringify([id])), [KEY, ids[0]]);
    await until(async () => (await tiles()).join() === 'Bot 1', 3000, 'Bot 0 to leave the rail');
    const returned = await stands();
    const closed = await ev(() => !document.querySelector('.tile-menu'));
    await down();
    const next = await stands();
    check('hiding Bot 0 closes its menu, returns focus to the open bot and lets Down reach Bot 1',
      closed && returned.open && next.name === 'Bot 1' && !next.open, { closed, returned, next });
  } finally {
    await ev(() => { window.__hiddenOther?.remove(); localStorage.removeItem('barkbot.hiddenBots'); }).catch(() => {});
  }
}
