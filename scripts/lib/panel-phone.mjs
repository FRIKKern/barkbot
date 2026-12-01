// On a phone-width window (390x800) a press on View conversation details opens the details panel as
// a sheet over the whole window, not 0 wide (base.css --panel is 0 or less below about 512): at least
// 380 wide, visible, Activity and Close in view. Close hides it again (styles/mobile.css).
// Control: at 800 the panel is today's, 288 wide (oracle-main-800).
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the panel open.
export async function panelPhone({ check, precondition, ev, open, base, click, wait, until, page }) {
  const size = (width) => page.send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 0, mobile: false });
  const look = () => ev(() => {
    const d = document.querySelector('aside.details');
    const pill = document.querySelector('button[aria-label="View conversation details"]');
    const close = d?.querySelector('button[aria-label="Close"]');
    const tab = [...(d?.querySelectorAll('[role="tab"]') ?? [])].find((t) => t.textContent.trim() === 'Activity');
    const inView = (el) => {
      if (!el) return false;
      const b = el.getBoundingClientRect();
      if (b.width <= 0 || b.height <= 0 || b.right > innerWidth + 0.5 || b.left < -0.5 || b.top < -0.5 || b.bottom > innerHeight + 0.5) return false;
      const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      return !!hit && (hit === el || el.contains(hit));
    };
    const r = d?.getBoundingClientRect();
    const p = pill?.getBoundingClientRect();
    return {
      width: r ? Math.round(r.width) : null, shown: d ? getComputedStyle(d).visibility === 'visible' : null, inert: d ? d.inert : null,
      expanded: pill?.getAttribute('aria-expanded') ?? null, pill: p ? [p.x + p.width / 2, p.y + p.height / 2] : null,
      close: inView(close), closeAt: close ? (({ x, y, width, height }) => [x + width / 2, y + height / 2])(close.getBoundingClientRect()) : null,
      activity: inView(tab),
    };
  });
  const settle = async (want) => { await until(async () => want(await look()), 3000, 'the panel').catch(() => {}); await wait(350); return look(); };

  try {
    await size(800);
    await open(`${base}/gate/oracle-turn-1040`);
    await until(async () => (await look()).pill !== null, 15000, 'the oracle scene').catch(() => {});
    const at800 = await settle((l) => l.width === 288);
    precondition('the oracle scene is up at 800 with the pill', at800.pill !== null, at800);
    check('control: at 800 the panel is today\'s, 288 wide and open (oracle-main-800)', at800.shown && at800.width === 288 && at800.expanded === 'true', at800);

    await size(390);
    const closed = await settle((l) => l.expanded === 'false');
    precondition('at 390 the panel starts closed with the pill in view', closed.expanded === 'false' && closed.pill !== null, closed);

    await click(...closed.pill);
    const opened = await settle((l) => l.expanded === 'true' && l.width >= 380);
    check('at 390x800 a press on View conversation details shows the panel at least 380 wide, not inert, with Activity and Close visible',
      opened.shown && opened.width >= 380 && opened.inert === false && opened.expanded === 'true' && opened.activity && opened.close, opened);

    if (opened.closeAt) await click(...opened.closeAt);
    const shut = await settle((l) => l.expanded === 'false');
    check('at 390 Close hides the panel again: none visible, inert, the pill says it is closed', !shut.shown && shut.inert === true && shut.expanded === 'false', shut);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
