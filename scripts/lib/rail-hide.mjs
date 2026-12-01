// A bot switched off in Settings > General > Bots in the rail leaves the rail (RailBots.tsx, chat/hidden.ts):
// its tile goes, ⌘ and a digit skip it, and the choice is kept in this browser across a reload.
// The Main Bot has no switch. Control: switched back on, its tile is back in its place and ⌘2 opens it.
// `show(3)` loads the live page with the Main Bot ('Kept Name'), then "Bot 0" and "Bot 1".
const META = 4;
const CMD = { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 };

export async function railHide({ check, precondition, ev, wait, until, page, key, windowFocus, show }) {
  const look = () => ev(() => {
    const d = document.querySelector('.overlay [role=dialog][aria-label="Grok Bot settings"]');
    const group = d?.querySelector('section[aria-label="Bots in the rail"]');
    return {
      tiles: [...document.querySelectorAll('.rail-list .rail-tile')].map((t) => t.getAttribute('aria-label').split(', ')[0]),
      current: document.querySelector('.rail [aria-current="page"]')?.getAttribute('aria-label') ?? null,
      settings: !!d,
      switches: group ? [...group.querySelectorAll('[role=switch]')].map((s) => `${s.getAttribute('aria-label')}=${s.getAttribute('aria-checked')}`) : [],
    };
  });
  const send = (type, k, modifiers) => page.send('Input.dispatchKeyEvent', { type, modifiers, ...k });
  const cmd = async (k) => { await send('rawKeyDown', CMD, META); await send('rawKeyDown', k, META); await send('keyUp', k, META); await send('keyUp', CMD, 0); };
  const COMMA = { key: ',', code: 'Comma', windowsVirtualKeyCode: 188 };
  const TWO = { key: '2', code: 'Digit2', windowsVirtualKeyCode: 50 };
  // Command+comma opens Settings on General; the switch is pressed; Escape closes it.
  const flip = async (name) => {
    await windowFocus(true);
    await cmd(COMMA);
    await until(async () => (await look()).switches.length > 0, 5000, 'Settings with Bots in the rail').catch(() => {});
    const before = await look();
    await ev((n) => document.querySelector(`.overlay [role=switch][aria-label="Show ${n} in rail"]`)?.click(), name);
    await wait(200);
    const after = await look();
    await key('Escape');
    await until(async () => !(await look()).settings, 3000, 'Settings to close').catch(() => {});
    await wait(200);
    return { before, after };
  };
  const pick2 = async () => {
    await windowFocus(true);
    await cmd(TWO);
    await wait(600);
    return look();
  };

  await ev(() => { try { localStorage.removeItem('barkbot.rail.hidden'); } catch {} });
  await show(3);
  const start = await look();
  precondition('the live rail shows Bot 0 then Bot 1 under the Main Bot, none hidden', JSON.stringify(start.tiles) === '["Bot 0","Bot 1"]', start);

  const off = await flip('Bot 0');
  check('Settings > General lists Bot 0 and Bot 1 with a Show in rail switch each, on, and none for the Main Bot',
    JSON.stringify(off.before.switches) === '["Show Bot 0 in rail=true","Show Bot 1 in rail=true"]' && off.after.switches[0] === 'Show Bot 0 in rail=false', off);
  const gone = await look();
  const went = await pick2();
  check('Show in rail off for Bot 0: its tile leaves the rail, and ⌘2 opens Bot 1',
    JSON.stringify(gone.tiles) === '["Bot 1"]' && !!went.current?.startsWith('Bot 1'), { gone, went });

  await show(3);
  const kept = await look();
  check('after a reload Bot 0 is still hidden from the rail', JSON.stringify(kept.tiles) === '["Bot 1"]', kept);

  // Control: switched back on, the tile is back in its place and ⌘2 opens Bot 0 again.
  const on = await flip('Bot 0');
  const back = await look();
  const again = await pick2();
  check('control: Show in rail on again puts Bot 0 back in its place, before Bot 1, and ⌘2 opens it',
    on.after.switches[0] === 'Show Bot 0 in rail=true' && JSON.stringify(back.tiles) === '["Bot 0","Bot 1"]' && !!again.current?.startsWith('Bot 0'), { on, back, again });
}
