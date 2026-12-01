// On a phone-width window (under 600) the panel's own width rule (--panel, base.css) is 0 or less, so a
// press on View conversation details opens the panel as a sheet over the whole page (styles/mobile.css):
// at 390x800 it is at least 380 wide with Activity and Close visible, and Close hides it again.
// Control: at 800 it is the 288 panel (oracle-main-800).
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the panel open.
export async function panelPhone({ check, precondition, ev, open, base, click, wait, until, page }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  const look = () => ev(() => {
    const d = document.querySelector('aside.details');
    const pill = document.querySelector('button[aria-label="View conversation details"]');
    const seen = (el) => {
      if (!el || !d) return false;
      const r = el.getBoundingClientRect();
      const x = r.x + r.width / 2, y = r.y + r.height / 2;
      return r.width > 0 && r.height > 0 && x >= 0 && x <= innerWidth && y >= 0 && y <= innerHeight && d.contains(document.elementFromPoint(x, y));
    };
    const r = d?.getBoundingClientRect();
    const p = pill?.getBoundingClientRect();
    const activity = [...(d?.querySelectorAll('[role=tab]') ?? [])].find((t) => t.textContent.trim() === 'Activity');
    const close = d?.querySelector('button[aria-label="Close"]');
    return { width: r ? Math.round(r.width) : null, shown: d ? getComputedStyle(d).visibility === 'visible' : null, activity: seen(activity), closeSeen: seen(close), close: close && seen(close) ? (() => { const c = close.getBoundingClientRect(); return [c.x + c.width / 2, c.y + c.height / 2]; })() : null, expanded: pill?.getAttribute('aria-expanded') ?? null, pill: p ? [p.x + p.width / 2, p.y + p.height / 2] : null };
  });
  const settle = async (want) => { await until(async () => want(await look()), 3000, 'the panel').catch(() => {}); await wait(350); return look(); };

  try {
    await size(800, 760);
    await open(`${base}/gate/oracle-turn-1040`);
    await until(async () => (await look()).pill !== null, 15000, 'the oracle scene').catch(() => {});
    const at800 = await settle((l) => l.width === 288);
    precondition('the oracle scene is up at 800 with the pill', at800.pill !== null, at800);
    check('control: at 800 the panel is 288 wide, not a sheet (oracle-main-800)', at800.shown && at800.width === 288 && at800.expanded === 'true', at800);

    await size(390, 800);
    const closed = await settle((l) => l.expanded === 'false');
    precondition('at 390 the panel starts closed with the pill on screen', closed.expanded === 'false' && closed.pill !== null, closed);

    await click(...closed.pill);
    const opened = await settle((l) => l.expanded === 'true' && l.closeSeen);
    check('at 390x800 a press on View conversation details shows the panel at least 380 wide with Activity and Close visible', opened.shown && opened.width >= 380 && opened.activity && opened.closeSeen && opened.expanded === 'true', opened);

    if (opened.close) await click(...opened.close);
    const shut = await settle((l) => l.expanded === 'false');
    check('at 390 Close hides the panel again', !shut.shown && shut.expanded === 'false', shut);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
