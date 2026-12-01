// On a phone-width window (under 600) --panel (styles/base.css) is 0 or less, so the panel pressed
// open there was drawn 0 wide: aria-expanded said open and nothing showed. It opens as a sheet over
// the whole window instead (styles/mobile.css), Activity readable and Close at its top right; Close
// shuts it. Control: at 800 the panel is drawn as today, 288 wide.
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the panel open.
export async function panelPhone({ check, precondition, ev, open, base, click, wait, until, page }) {
  const size = (width) => page.send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 0, mobile: false });
  const look = () => ev(() => {
    const seen = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.right <= innerWidth + 1 && r.left >= -1 && getComputedStyle(e).visibility === 'visible'; };
    const d = document.querySelector('aside.details');
    const pill = document.querySelector('button[aria-label="View conversation details"]');
    const close = d?.querySelector('.details-head button[aria-label="Close"]');
    const tab = d ? [...d.querySelectorAll('[role=tab]')].find((t) => t.textContent.trim() === 'Activity') : null;
    const r = d?.getBoundingClientRect();
    const p = pill?.getBoundingClientRect();
    const c = close?.getBoundingClientRect();
    return { width: r ? Math.round(r.width) : null, shown: d ? getComputedStyle(d).visibility === 'visible' : null, expanded: pill?.getAttribute('aria-expanded') ?? null, activity: seen(tab), close: seen(close), closeAt: c ? [c.x + c.width / 2, c.y + c.height / 2] : null, pill: p ? [p.x + p.width / 2, p.y + p.height / 2] : null };
  });
  const settle = async (want) => { await until(async () => want(await look()), 3000, 'the panel').catch(() => {}); await wait(350); return look(); };

  try {
    await size(800);
    await open(`${base}/gate/oracle-turn-1040`);
    await until(async () => (await look()).pill !== null, 15000, 'the oracle scene').catch(() => {});
    const at800 = await settle((l) => l.width === 288);
    precondition('the oracle scene is up at 800 with the pill', at800.pill !== null, at800);
    check('control: at 800 the panel is drawn as today, 288 wide (oracle-main-800)', at800.shown && at800.width === 288 && at800.expanded === 'true', at800);

    await size(390);
    const shut = await settle((l) => l.expanded === 'false');
    precondition('at 390 the panel starts closed with the pill on screen', shut.expanded === 'false' && shut.pill !== null, shut);

    await click(...shut.pill);
    const opened = await settle((l) => l.expanded === 'true' && l.width >= 380);
    check('at 390x800 a press on View conversation details shows the panel at least 380 wide, Activity and Close visible', opened.shown && opened.expanded === 'true' && opened.width >= 380 && opened.activity && opened.close, opened);

    if (opened.closeAt) await click(...opened.closeAt);
    const closed = await settle((l) => l.expanded === 'false');
    check('at 390 Close hides the panel again', !closed.shown && closed.expanded === 'false', closed);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
