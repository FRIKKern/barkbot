// A Theme picked in one tab (Settings > General, chat/theme.ts) applies in the other open tabs at
// once: each tab applies barkbot.theme again on the storage event. Two tabs as tabs-mute.mjs opens
// them: this page is A, a second tab B from CDP Target.createTarget on the browser's own connection.
// B is read only once React has hydrated it, so its first applyTheme cannot pass for the follow.
// Control: B has no data-theme=light before A's pick.
const KEY = 'barkbot.theme';
const ROW = '.overlay button[role=combobox][aria-label="Theme"]';
const look = () => ({ theme: document.documentElement.getAttribute('data-theme'), kept: localStorage.getItem('barkbot.theme') });
const hydrated = () => document.readyState === 'complete' && [document.body, ...document.querySelectorAll('button')].some((e) => Object.keys(e).some((k) => k.startsWith('__reactFiber')));

export async function tabsTheme({ check, precondition, connect, port, ev, open, base, click, until, wait, stub, host }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
  };
  stub.hosts = host(true);
  await open(`${base}/`);
  await ev((k) => localStorage.removeItem(k), KEY);
  await open(`${base}/`);
  // Settings > General in A, opened while A is the front tab.
  await clickOn('button[aria-label^="Open account menu"]');
  await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
  await clickOn('.overlay [data-test-settings]');
  await until(async () => !!(await ev((s) => document.querySelector(s), ROW)), 5000, 'Settings > General in A').catch(() => {});
  const browser = await connect({ webSocketDebuggerUrl: (await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl }, port);
  const { targetId } = await browser.send('Target.createTarget', { url: `${base}/` });
  const t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.id === targetId);
  const b = await connect(t, port);
  const inB = () => b.evaluate(look).catch(() => null);
  try {
    await until(async () => (await b.evaluate(hydrated).catch(() => false)) === true, 20000, 'tab B hydrated').catch(() => {});
    await wait(300);
    const before = { a: await ev(look), row: await ev((s) => !!document.querySelector(s), ROW), b: await inB(), bReady: await b.evaluate(hydrated).catch(() => false) };
    precondition('the app is open in two tabs, Settings > General open in A, B hydrated, nothing kept', before.row && before.bReady === true && before.a?.kept === null && before.b !== null, before);
    // A picks Light from the Theme list (the row and the option answer a click).
    await ev((s) => document.querySelector(s)?.click(), ROW);
    await wait(200);
    await ev(() => [...document.querySelectorAll('.overlay [role=listbox][aria-label="Theme"] [role=option]')].find((o) => o.textContent.trim() === 'Light')?.click());
    await until(async () => (await inB())?.theme === 'light', 3000, "B's html to turn light").catch(() => {});
    const after = { a: await ev(look), b: await inB() };
    check("tab A picks Light: tab B's html element gets data-theme=light without a reload (control: B had no data-theme=light before)",
      before.b?.theme !== 'light' && after.a?.theme === 'light' && after.a?.kept === 'light' && after.b?.theme === 'light', { before, after });
  } finally {
    await ev((k) => localStorage.removeItem(k), KEY).catch(() => {});
    await wait(200);
    await browser.send('Target.closeTarget', { targetId }).catch(() => {});
    b.close(); browser.close();
  }
}
