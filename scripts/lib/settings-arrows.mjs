// Settings' sidebar answers the keys a Mac settings sidebar does: with the focus on General, Down
// shows and focuses Computer with its heading, Up brings General back, End shows Updates and Home
// General. Only the shown section is a Tab stop. Control: Right changes no section.
// The page is the oracle scene (/gate/oracle-turn-1040); Command+comma opens Settings on General.

const META = 4;
const COMMA = { key: ',', code: 'Comma', windowsVirtualKeyCode: 188 };
const CMD = { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 };
const LOG = '[role=log][aria-label="Conversation transcript"]';
const NAV = '.overlay nav[aria-label="Settings sections"]';

export async function settingsArrows({ check, precondition, ev, open, base, until, key, wait, page }) {
  const look = () => ev((nav) => {
    const d = document.querySelector('.overlay [role=dialog][aria-label="BarkBot settings"]');
    const tabs = [...document.querySelectorAll(`${nav} button`)];
    const f = document.activeElement;
    return {
      open: !!d,
      current: tabs.find((t) => t.getAttribute('aria-current') === 'page')?.textContent.trim() ?? null,
      heading: d?.querySelector('.set-head h2')?.textContent.trim() ?? null,
      focus: tabs.includes(f) ? f.textContent.trim() : null,
      stops: tabs.filter((t) => t.tabIndex === 0).map((t) => t.textContent.trim()),
    };
  }, NAV);
  const settle = async (want) => { await until(async () => want(await look()), 3000, 'Settings').catch(() => {}); await wait(100); return look(); };
  const send = (type, k, modifiers) => page.send('Input.dispatchKeyEvent', { type, modifiers, ...k });

  await open(`${base}/gate/oracle-turn-1040`);
  await until(async () => !!(await ev((s) => !!document.querySelector(s), LOG)), 15000, 'the oracle scene').catch(() => {});
  await ev((s) => document.querySelector(s)?.focus(), LOG);
  await send('keyDown', CMD, META); await send('rawKeyDown', COMMA, META); await send('keyUp', COMMA, META); await send('keyUp', CMD, 0);
  await settle((l) => l.open);
  await ev((nav) => [...document.querySelectorAll(`${nav} button`)].find((t) => t.textContent.trim() === 'General')?.focus(), NAV);
  const start = await look();
  precondition('Settings is open on General with the focus on General in its sidebar', start.open && start.current === 'General' && start.focus === 'General', start);
  check('on General only General is a Tab stop in the Settings sidebar', JSON.stringify(start.stops) === '["General"]', start);

  await key('ArrowRight');
  await wait(200);
  const right = await look();
  check('control: Right changes no section and keeps the focus on General', right.current === 'General' && right.focus === 'General', right);

  await key('ArrowDown');
  const down = await settle((l) => l.current === 'Computer');
  check('with the focus on General in Settings, Down shows and focuses Computer with its heading, the only Tab stop',
    down.current === 'Computer' && down.focus === 'Computer' && down.heading === 'Computer' && JSON.stringify(down.stops) === '["Computer"]', down);

  await key('ArrowUp');
  const up = await settle((l) => l.current === 'General');
  check('Up brings General back, shown and focused', up.current === 'General' && up.focus === 'General' && up.heading === 'General', up);

  await key('End');
  const end = await settle((l) => l.current === 'Updates');
  await key('Home');
  const home = await settle((l) => l.current === 'General');
  check('End shows and focuses Updates and Home General',
    end.current === 'Updates' && end.focus === 'Updates' && end.heading === 'Updates' && home.current === 'General' && home.focus === 'General', { end, home });

  // Two long sections on a phone. The second has room to scroll too, so a stale offset can hide its first group.
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 568, deviceScaleFactor: 1, mobile: false });
    const position = () => ev(() => {
      const box = document.querySelector('.settings .view-scroll');
      const title = box.querySelector('.set-group-head h3');
      return { top: box.scrollTop, room: box.scrollHeight - box.clientHeight, first: title.textContent.trim(),
        visible: title.getBoundingClientRect().top >= box.getBoundingClientRect().top && title.getBoundingClientRect().bottom <= box.getBoundingClientRect().bottom };
    });
    await ev(() => { const box = document.querySelector('.settings .view-scroll'); box.scrollTop = box.scrollHeight; });
    const general = await position();
    precondition('General has been scrolled past its first group', general.top > 100 && !general.visible, general);
    await key('ArrowDown');
    const section = await settle((l) => l.current === 'Computer');
    const computer = await position();
    precondition('Computer is open and tall enough to scroll', section.focus === 'Computer' && computer.first === 'Your computer' && computer.room > 100, { section, computer });
    check('after scrolling down General, Computer starts at the top with Your computer in view',
      computer.top === 0 && computer.visible, { general, computer });
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }

  await key('Escape');
  await settle((l) => !l.open);
}
