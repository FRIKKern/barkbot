// Settings > General's Theme row opens Dark, Light and Follow system (app/src/theme.ts). Before
// this the row was a combobox that opened nothing and the app was dark only. The pick is kept in
// this browser (barkbot.theme) and the head's script sets <html data-theme> before the first paint.
// The live page (/) against the stand-in Barkpark: only there does the row open. The control first:
// a browser with nothing kept is dark, as today. A gate scene stays dark whatever is kept (Gate A).
const SID = '00000000-0000-4000-8000-0000000007e3';
const KEY = 'barkbot.theme';
const DARK = 'rgb(18, 18, 18)';
const THEME = '.overlay [role=combobox][aria-label="Theme"]';
const LIST = '.overlay [role=listbox][aria-label="Theme"]';
// rgb(a, b, c) with every channel over 200: a light page.
const light = (bg) => { const n = (bg ?? '').match(/\d+/g)?.map(Number) ?? []; return n.length >= 3 && n.slice(0, 3).every((c) => c > 200); };
// Read in the first animation frame, which runs before the first paint: what a reload shows first.
const FIRST = 'requestAnimationFrame(() => { window.__themeFirstFrame = document.documentElement.dataset.theme ?? null; });';

export async function settingsTheme({ check, precondition, ev, open, base, page, click, wait, until, stub, key, host, session, freshStore }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const openSettings = async () => {
    await clickOn('button[aria-label^="Open account menu"]');
    await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
    await clickOn('.overlay [data-test-settings]');
    await until(async () => !!(await ev((s) => document.querySelector(s), THEME)), 5000, 'Settings').catch(() => {});
  };
  const closeSettings = () => clickOn('.overlay button[aria-label="Close dialog"]');
  const look = () => ev(({ t, l }) => ({
    theme: document.documentElement.dataset.theme ?? null,
    bg: getComputedStyle(document.body).backgroundColor,
    row: document.querySelector(t)?.textContent.trim() ?? null,
    expanded: document.querySelector(t)?.getAttribute('aria-expanded') ?? null,
    options: [...document.querySelectorAll(`${l} [role=option]`)].map((o) => o.textContent.trim()),
    settings: !!document.querySelector('.overlay [role=dialog][aria-label="Grok Bot settings"]'),
    kept: localStorage.getItem('barkbot.theme'),
  }), { t: THEME, l: LIST });
  const pick = async (label) => {
    if (!(await ev((l) => !!document.querySelector(l), LIST))) await clickOn(THEME);
    await ev(({ l, label }) => [...document.querySelectorAll(`${l} [role=option]`)].find((o) => o.textContent.trim() === label)?.setAttribute('data-test-pick', ''), { l: LIST, label });
    await clickOn(`${LIST} [data-test-pick]`);
    await wait(150);
    return look();
  };
  const load = async () => {
    stub.opened = [];
    await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {}); await wait(500);
  };

  stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear();
  await load();
  await ev((k) => localStorage.removeItem(k), KEY);
  await load();

  // Control: nothing kept, the app is dark as today and the row reads the captured Follow system.
  await openSettings();
  const fresh = await look();
  precondition('Settings > General is open on the live page with a Theme row', fresh.settings && fresh.row !== null, fresh);
  check(`control: a browser with nothing kept is dark (no data-theme, the body ${DARK}) and Theme reads Follow system`, fresh.theme === null && fresh.bg === DARK && fresh.kept === null && fresh.row === 'Follow system', fresh);

  // The row opens its list; Escape shuts the list only.
  await clickOn(THEME);
  const listed = await look();
  check('a click on Theme opens a list of Dark, Light and Follow system (aria-expanded true)', JSON.stringify(listed.options) === JSON.stringify(['Dark', 'Light', 'Follow system']) && listed.expanded === 'true', listed);
  await key('Escape'); await wait(200);
  const escaped = await look();
  check('Escape shuts the Theme list and leaves Settings open', escaped.options.length === 0 && escaped.settings && escaped.expanded === 'false', escaped);

  // Light turns the app light and is kept.
  const lit = await pick('Light');
  check('picking Light sets data-theme=light, the body turns light, the row reads Light and the list shuts', lit.theme === 'light' && light(lit.bg) && lit.row === 'Light' && lit.options.length === 0 && lit.settings && lit.kept === 'light', lit);
  await closeSettings();

  // A reload keeps it, from the first frame.
  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: FIRST });
  try {
    await load();
    const first = await ev(() => window.__themeFirstFrame);
    await openSettings();
    const reloaded = { first, ...(await look()) };
    check('a reload keeps Light before the first paint (data-theme=light in the first frame) and the row reads Light', first === 'light' && reloaded.theme === 'light' && light(reloaded.bg) && reloaded.row === 'Light', reloaded);

    // Dark puts the captured background back.
    const dark = await pick('Dark');
    check(`picking Dark puts ${DARK} back on the body (data-theme=dark)`, dark.theme === 'dark' && dark.bg === DARK && dark.row === 'Dark' && dark.kept === 'dark', dark);

    // Follow system follows the computer's light or dark mode, as it changes.
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
    const sysLight = await pick('Follow system');
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
    await wait(200);
    const sysDark = await look();
    check('Follow system is light on a light computer and turns dark when the computer does', sysLight.theme === 'light' && light(sysLight.bg) && sysLight.kept === 'system' && sysDark.theme === 'dark' && sysDark.bg === DARK, { sysLight, sysDark });
    await closeSettings();

    // A gate scene is the oracle's captured look: dark even with Light kept.
    await ev((k) => localStorage.setItem(k, 'light'), KEY);
    await open(`${base}/gate/oracle-turn-1040`);
    const gate = await look();
    check(`a gate scene stays dark with Light kept (no data-theme, the body ${DARK})`, gate.theme === null && gate.bg === DARK, gate);
  } finally {
    await page.send('Emulation.setEmulatedMedia', { features: [] }).catch(() => {});
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier }).catch(() => {});
    await ev((k) => localStorage.removeItem(k), KEY).catch(() => {});
  }
}
