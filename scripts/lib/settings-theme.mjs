// Settings > General's Theme on the live page (chat/theme.ts, styles/light.css): the row opens a list
// of Dark, Light and Follow system; Light turns the app light, kept in this browser (barkbot.theme)
// and put on <html data-theme> before the first paint, so a reload does not flash dark. Before this
// the row was a combobox that opened nothing and the app was dark only.
// The control: a fresh browser (nothing kept) stays dark, rgb(18 18 18), with no data-theme.
// The gate scene (/gate/oracle-settings) keeps the captured Follow system row, opening nothing.
const KEY = 'barkbot.theme';
const DARK = 'rgb(18, 18, 18)';
const WHITE = 'rgb(255, 255, 255)';
const ROW = '.overlay button[role=combobox][aria-label="Theme"]';
// Put in before the page's own scripts: what <html data-theme> holds at the first frame.
const FIRST = `window.__firstFrame = null; requestAnimationFrame(() => { window.__firstFrame = document.documentElement.getAttribute('data-theme'); });`;

export async function settingsTheme({ check, precondition, ev, open, base, page, click, wait, until, key, stub, host }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const settings = async () => {
    await clickOn('button[aria-label^="Open account menu"]');
    await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
    await clickOn('.overlay [data-test-settings]');
    await until(async () => !!(await ev((s) => document.querySelector(s), ROW)), 5000, 'Settings > General').catch(() => {});
  };
  const read = () => ev((s) => {
    const row = document.querySelector(s);
    return {
      theme: document.documentElement.getAttribute('data-theme'),
      bg: getComputedStyle(document.body).backgroundColor,
      kept: localStorage.getItem('barkbot.theme'),
      dialog: !!document.querySelector('.overlay [role=dialog]'),
      row: row?.textContent.trim() ?? null,
      expanded: row?.getAttribute('aria-expanded') ?? null,
      options: [...document.querySelectorAll('.overlay [role=listbox][aria-label="Theme"] [role=option]')].map((o) => o.textContent.trim()),
    };
  }, ROW);
  const pick = async (name) => {
    await clickOn(ROW);
    await ev((n) => [...document.querySelectorAll('.overlay [role=listbox][aria-label="Theme"] [role=option]')].find((o) => o.textContent.trim() === n)?.setAttribute('data-test-pick', ''), name);
    await clickOn('.overlay [data-test-pick]');
    await wait(200);
    return read();
  };
  const media = (value) => page.send('Emulation.setEmulatedMedia', { media: '', features: [{ name: 'prefers-color-scheme', value }] });

  // A fresh browser: nothing kept, the app dark as before.
  stub.hosts = host(true);
  await ev((k) => localStorage.removeItem(k), KEY).catch(() => {});
  await open(`${base}/`);
  const fresh = await read();
  check(`control: a fresh browser (no ${KEY}) stays dark: no data-theme and the body is ${DARK}`, fresh.theme === null && fresh.bg === DARK && fresh.kept === null, fresh);

  await settings();
  const closed = await read();
  precondition('Settings > General is open on the live page with the Theme row', closed.dialog && closed.row !== null, closed);
  await clickOn(ROW);
  const listed = await read();
  check('the Theme row opens a list of Dark, Light and Follow system (aria-expanded true), with nothing picked reading Dark', listed.expanded === 'true' && JSON.stringify(listed.options) === JSON.stringify(['Dark', 'Light', 'Follow system']) && closed.row === 'Dark', { closed, listed });
  await key('Escape');
  await wait(200);
  const escaped = await read();
  check('Escape on the open Theme list closes the list only: Settings stays open', escaped.dialog && escaped.options.length === 0 && escaped.expanded === 'false', escaped);

  // A second press on the row closes its list. Safari gives a pressed button no focus: the window takes it at the press. Played here by
  // hand (Chrome focuses the button): the press, the focus to the window, the click. It closed at the first and opened at the last.
  await clickOn(ROW);
  const opened = await read();
  await clickOn(ROW);
  const again = await read();
  await clickOn(ROW);
  const asSafari = await ev((s) => {
    const row = document.querySelector(s), dialog = row.closest('[role=dialog]');
    row.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, detail: 1 }));
    dialog.focus();
    return document.activeElement === dialog;
  }, ROW);
  await wait(100); // the page has drawn what the press did, as it has by the time a hand lets go
  await ev((s) => document.querySelector(s).click(), ROW);
  await wait(200);
  const shut = await read();
  precondition('the Theme list was open before the second press, and the window took the focus in the one played as Safari', opened.expanded === 'true' && asSafari, { opened, asSafari });
  check('a second press on the Theme row closes its list, also where a pressed button takes no focus (Safari)', again.expanded === 'false' && again.options.length === 0 && shut.expanded === 'false' && shut.options.length === 0 && shut.dialog, { again, shut });

  const light = await pick('Light');
  check(`picking Light sets data-theme=light, keeps it in this browser and the body turns ${WHITE}; the list closes and Settings stays open`, light.theme === 'light' && light.kept === 'light' && light.bg === WHITE && light.row === 'Light' && light.options.length === 0 && light.dialog, light);

  // A reload keeps it, on <html> before the first frame. Page.enable first: without it the script never runs on
  // the new page when no earlier rule in this run enabled the Page domain (gate-fast's --only subsets; turn-live.mjs).
  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: FIRST });
  await open(`${base}/`);
  const reloaded = { ...(await read()), first: await ev(() => window.__firstFrame) };
  await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  check('after a reload the app is still light, and <html data-theme> was light at the first frame (no dark flash)', reloaded.first === 'light' && reloaded.theme === 'light' && reloaded.bg === WHITE, reloaded);

  // Follow system follows the computer's mode, and its changes.
  await media('dark');
  await settings();
  const sysDark = await pick('Follow system');
  await media('light');
  await wait(300);
  const sysLight = await read();
  await page.send('Emulation.setEmulatedMedia', { media: '', features: [] });
  check('Follow system is kept and follows the computer: dark mode gives data-theme=dark, a change to light mode turns the app light', sysDark.kept === 'system' && sysDark.theme === 'dark' && sysDark.bg === DARK && sysLight.theme === 'light' && sysLight.bg === WHITE, { sysDark, sysLight });

  const dark = await pick('Dark');
  await open(`${base}/`);
  const darkAgain = await read();
  check(`picking Dark puts ${DARK} back, and a reload keeps it dark`, dark.theme === 'dark' && dark.bg === DARK && dark.kept === 'dark' && darkAgain.theme === 'dark' && darkAgain.bg === DARK, { dark, darkAgain });

  // The gate scene keeps the captured row: Follow system, opening nothing.
  await ev((k) => localStorage.removeItem(k), KEY);
  await open(`${base}/gate/oracle-settings`);
  await clickOn(ROW);
  const gate = await read();
  check('control: the gate scene keeps the captured Theme row (Follow system) and it opens no list', gate.row === 'Follow system' && gate.options.length === 0 && gate.theme === null, gate);
}
