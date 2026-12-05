// Activity's Desktop alerts for this bot follows the account-wide switch (BotAlerts.tsx): with
// Settings' Desktop notifications off no alert can come, so the card says Off for every bot in
// Settings and its switch reads off and is disabled; before this it still read on. Settings turned
// back on, the switch reads on with no line. With the browser blocking notifications the card names
// that instead. A stub Notification (granted, then denied) goes in by init script, so the page reads
// it from its first render; barkbot.settings is the stub's, restored after.
const KEY = 'barkbot.settings';
const SWITCH = '.set-switch[aria-label="Desktop alerts for this bot"]';
const LABEL = 'Desktop notifications';
const note = (perm) => `(() => {
  class Note { constructor() {} close() {} }
  Note.permission = '${perm}';
  Note.requestPermission = () => Promise.resolve('${perm}');
  Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Note });
})()`;

export async function botAlertsMaster({ check, precondition, ev, open, base, page, until, wait, live, stub, click, bot }) {
  const card = () => ev((s) => {
    const sw = document.querySelector(s);
    const line = sw?.closest('.card')?.querySelector('[role=status]');
    return sw ? { checked: sw.getAttribute('aria-checked'), disabled: sw.disabled, line: line?.textContent.trim() ?? null } : null;
  }, SWITCH);
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const visit = async (perm) => {
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: note(perm) });
    await open(`${base}/?bot=${bot.id}`);
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    await until(async () => (await live()).header === bot.name, 15000, `${bot.name}'s page`).catch(() => {});
    await until(async () => !!(await card()), 5000, 'the Desktop alerts switch').catch(() => {});
    await wait(300);
  };

  await page.send('Page.enable');
  const kept = stub.prefs.get(KEY);
  const muted = await ev(() => localStorage.getItem('barkbot.mutedBots'));
  await ev(() => localStorage.removeItem('barkbot.mutedBots'));

  // Settings' Desktop notifications off, the browser allowing them: off for every bot.
  stub.prefs.set(KEY, { ...(kept ?? {}), notify: false });
  await visit('granted');
  const off = await card();
  precondition(`${bot.name}'s Activity shows the Desktop alerts for this bot switch`, !!off, { off });
  check(`with Settings' Desktop notifications off, ${bot.name}'s Notifications card says Off for every bot in Settings and its switch reads off and is disabled`,
    off?.checked === 'false' && off?.disabled === true && off?.line === 'Off for every bot in Settings', off);

  // Control: turned back on in Settings > General, the switch reads on with no line.
  await clickOn('button[aria-label^="Open account menu"]');
  await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
  await clickOn('.overlay [data-test-settings]');
  const flipped = await clickOn(`.overlay [role=switch][aria-label="${LABEL}"]`);
  await until(() => stub.prefs.get(KEY)?.notify === true, 5000, 'the switch to be saved').catch(() => {});
  await clickOn('.overlay button[aria-label="Close dialog"]');
  await wait(300);
  const on = { flipped, saved: stub.prefs.get(KEY)?.notify ?? null, ...(await card()) };
  check(`control: Desktop notifications turned back on in Settings, ${bot.name}'s switch reads on, can be pressed, with no line`,
    on.saved === true && on.checked === 'true' && on.disabled === false && on.line === null, on);

  // The browser blocking notifications, Settings on: the card names the browser.
  await visit('denied');
  const blocked = await card();
  check(`with notifications blocked by the browser, ${bot.name}'s switch reads off and is disabled and the card names the browser's site settings`,
    blocked?.checked === 'false' && blocked?.disabled === true && /site settings/.test(blocked?.line ?? ''), blocked);

  if (kept === undefined) stub.prefs.delete(KEY); else stub.prefs.set(KEY, kept);
  await ev((m) => { if (m === null) localStorage.removeItem('barkbot.mutedBots'); else localStorage.setItem('barkbot.mutedBots', m); }, muted);
}
