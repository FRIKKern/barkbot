// A bot can be hidden from the rail (Settings > General > Bots in the rail, RailBots.tsx; kept in this
// browser, chat/hidden.ts): with three bots, Show in rail off for the second removes its tile and ⌘2
// opens the third; a reload keeps it hidden. The Main Bot has no switch. Control: switching it back on
// restores the tile in its place. Before, every bot made stayed in the rail for good.
// `show(n)` loads the live page with n bots: the Main Bot (`main`, its name) first, then "Bot 0" (id `second`), "Bot 1", …
const KEY = 'barkbot.hidden';
const CMD = { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 };
const DIALOG = '.overlay [role=dialog][aria-label="Grok Bot settings"]';

export async function railHide({ check, precondition, ev, wait, until, page, show, main, second }) {
  const look = () => ev(() => ({
    tiles: [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].map((t) => t.getAttribute('aria-label').split(', ')[0]),
    current: document.querySelector('.rail [aria-current="page"]')?.getAttribute('aria-label') ?? null,
    kept: (() => { try { return localStorage.getItem('barkbot.hidden'); } catch { return 'blocked'; } })(),
  }));
  const switches = () => ev((sel) => [...(document.querySelector(sel)?.querySelectorAll('[role=switch][aria-label^="Show "]') ?? [])].map((s) => ({ label: s.getAttribute('aria-label'), on: s.getAttribute('aria-checked') === 'true' })), DIALOG);
  const isOpen = () => ev((sel) => !!document.querySelector(sel), DIALOG);
  const send = (type, k, modifiers) => page.send('Input.dispatchKeyEvent', { type, modifiers, ...k });
  const cmd = async (k) => { await send('keyDown', CMD, 4); await send('rawKeyDown', k, 4); await send('keyUp', k, 4); await send('keyUp', CMD, 0); };
  const openSettings = async () => {
    await ev(() => document.activeElement?.blur?.());
    await cmd({ key: ',', code: 'Comma', windowsVirtualKeyCode: 188 });
    await until(isOpen, 5000, 'Settings to open').catch(() => {});
    await wait(200);
  };
  const flip = async (label) => { await ev((a) => document.querySelector(`[role=switch][aria-label="${a[1]}"]`)?.click(), [DIALOG, label]); await wait(200); };
  const closeSettings = async () => {
    await ev((sel) => document.querySelector(sel)?.querySelector('button[aria-label="Close dialog"]')?.click(), DIALOG);
    await until(async () => !(await isOpen()), 5000, 'Settings to close').catch(() => {});
    await wait(200);
  };

  try {
    await ev((k) => { try { localStorage.removeItem(k); } catch {} }, KEY);
    await show(3);
    const start = await look();
    precondition(`the live rail shows three bots, ${main} first, nothing hidden`, start.tiles.join() === [main, 'Bot 0', 'Bot 1'].join() && start.kept === null, start);

    await openSettings();
    const before = await switches();
    precondition('Settings > General lists Bot 0 and Bot 1, each with Show in rail on', before.length === 2 && before.every((s) => s.on), before);
    check(`the Main Bot (${main}) has no Show in rail switch; Bot 0 and Bot 1 have one each`, before.map((s) => s.label).join() === 'Show Bot 0 in rail,Show Bot 1 in rail', before);

    await flip('Show Bot 0 in rail');
    const off = await switches();
    await closeSettings();
    const hidden = await look();
    check('Show in rail off for Bot 0: its switch reads off, its tile leaves the rail, the others stay in order',
      off.find((s) => s.label === 'Show Bot 0 in rail')?.on === false && hidden.tiles.join() === [main, 'Bot 1'].join() && hidden.kept === JSON.stringify([second]), { off, hidden });

    await cmd({ key: '2', code: 'Digit2', windowsVirtualKeyCode: 50 });
    await until(async () => (await look()).current?.startsWith('Bot 1'), 10000, '⌘2 to pick Bot 1').catch(() => {});
    await wait(300);
    const two = await look();
    check('with Bot 0 hidden, ⌘2 opens Bot 1, the third bot', two.current?.startsWith('Bot 1'), two);

    await show(3);
    const after = await look();
    check('after a reload Bot 0 is still hidden from the rail', after.tiles.join() === [main, 'Bot 1'].join(), after);

    // Control: switched back on, the tile is back in its place and nothing stays kept.
    await openSettings();
    await flip('Show Bot 0 in rail');
    await closeSettings();
    const back = await look();
    check('control: Show in rail back on for Bot 0 restores its tile between the Main Bot and Bot 1, and nothing is left hidden',
      back.tiles.join() === [main, 'Bot 0', 'Bot 1'].join() && back.kept === null, back);
  } finally {
    await ev((k) => { try { localStorage.removeItem(k); } catch {} }, KEY).catch(() => {});
  }
}
