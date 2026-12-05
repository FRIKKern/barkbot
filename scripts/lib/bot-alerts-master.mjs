// Activity's Desktop alerts for this bot follows Settings' Desktop notifications, the master switch
// (BotAlerts.tsx, its `notify` from Details.tsx). Before this the card read only this browser's
// muted list, so with Settings' switch off it still read on though no alert could come.
// The account's barkbot.settings holds notify: false before `bot`'s page loads: the card's switch
// reads off, cannot be pressed, and a line under it says Off for every bot in Settings. Control:
// Settings > General's Desktop notifications pressed on (a stub Notification, granted, goes in first
// so no real prompt shows), dialog closed: the switch reads on again, can be pressed, no line.
const SWITCH = '.set-switch[aria-label="Desktop alerts for this bot"]';
const LABEL = 'Desktop notifications';
const KEY = 'barkbot.settings';
const LINE = 'Off for every bot in Settings';

export async function botAlertsMaster({ check, precondition, ev, open, base, until, wait, live, stub, click, bot }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  // The card as drawn: its switch's position, whether it can be pressed, and the line under it.
  const card = () => ev((s) => {
    const sw = document.querySelector(s);
    const section = sw?.closest('section');
    return { switch: sw?.getAttribute('aria-checked') ?? null, disabled: sw ? sw.disabled : null, line: section?.querySelector('[role=status]')?.textContent.trim() ?? '' };
  }, SWITCH);

  const keptPrefs = stub.prefs.get(KEY);
  stub.prefs.set(KEY, { ...(keptPrefs ?? {}), notify: false });
  await ev(() => localStorage.removeItem('barkbot.mutedBots'));
  await open(`${base}/?bot=${bot.id}`);
  await until(async () => (await live()).header === bot.name, 15000, `${bot.name}'s page`).catch(() => {});
  await until(() => ev((s) => !!document.querySelector(s), SWITCH), 5000, 'the Desktop alerts switch').catch(() => {});
  const off = await card();
  precondition(`${bot.name}'s page shows Activity's Desktop alerts for this bot`, off.switch !== null, off);
  check(`with Settings' Desktop notifications off, ${bot.name}'s Desktop alerts for this bot reads off, cannot be pressed, and says ${LINE}`,
    off.switch === 'false' && off.disabled === true && off.line === LINE, off);

  // Control: the master switch turned back on in Settings > General.
  await ev(() => {
    class Note { constructor() {} close() {} }
    Note.permission = 'granted';
    Note.requestPermission = () => Promise.resolve('granted');
    Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Note });
    window.dispatchEvent(new Event('focus'));
  });
  await clickOn('button[aria-label^="Open account menu"]');
  await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
  await clickOn('.overlay [data-test-settings]');
  const was = await ev((l) => document.querySelector(`.overlay [role=switch][aria-label="${l}"]`)?.getAttribute('aria-checked') ?? null, LABEL);
  precondition('Settings > General shows a Desktop notifications switch, off', was === 'false', { was });
  await clickOn(`.overlay [role=switch][aria-label="${LABEL}"]`);
  await until(() => stub.prefs.get(KEY)?.notify === true, 5000, 'the switch to be saved').catch(() => {});
  await clickOn('.overlay button[aria-label="Close dialog"]');
  await until(async () => (await card()).switch === 'true', 3000, 'the card to read on').catch(() => {});
  const on = { ...(await card()), saved: stub.prefs.get(KEY) ?? null };
  check(`control: Settings' Desktop notifications turned back on, ${bot.name}'s Desktop alerts for this bot reads on, can be pressed, with no line`,
    on.switch === 'true' && on.disabled === false && on.line === '' && on.saved?.notify === true, on);

  if (keptPrefs === undefined) stub.prefs.delete(KEY); else stub.prefs.set(KEY, keptPrefs);
}
