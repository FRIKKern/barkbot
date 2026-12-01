// On a phone-width window (under 600) --panel is 0 or less, so the details panel pressed open there
// is drawn as a sheet over the whole window (styles/mobile.css): Activity readable, Close at its top
// right, and Close hides it again.
// Control: at 800 the panel is drawn as captured, 288 wide (oracle-main-800).
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the panel open.
export async function panelPhone({ check, precondition, ev, open, base, wait, until, page }) {
  const size = (width) => page.send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 0, mobile: false });
  const look = () => ev(() => {
    const d = document.querySelector('aside.details');
    const pill = document.querySelector('button[aria-label="View conversation details"]');
    const seen = (e) => {
      if (!e) return false;
      const r = e.getBoundingClientRect();
      if (r.width < 1 || r.height < 1 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5 || r.left < -0.5 || r.top < -0.5) return false;
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return !!top && (top === e || e.contains(top));
    };
    const activity = d && [...d.querySelectorAll('[role=tab]')].find((t) => t.textContent.trim() === 'Activity');
    const r = d?.getBoundingClientRect();
    return {
      width: r ? Math.round(r.width) : null,
      shown: d ? getComputedStyle(d).visibility === 'visible' : null,
      expanded: pill?.getAttribute('aria-expanded') ?? null,
      activity: seen(activity),
      close: seen(d?.querySelector('button[aria-label="Close"]')),
    };
  });
  const settle = async (want) => { await until(async () => want(await look()), 3000, 'the panel').catch(() => {}); await wait(350); return look(); };

  try {
    await size(800);
    await open(`${base}/gate/oracle-turn-1040`);
    await until(async () => (await look()).expanded !== null, 15000, 'the oracle scene').catch(() => {});
    const at800 = await settle((l) => l.width === 288);
    precondition('the oracle scene is up at 800 with the pill', at800.expanded !== null, at800);
    check('control: at 800 the panel is drawn as captured, 288 wide', at800.shown && at800.width === 288 && at800.expanded === 'true', at800);

    await size(390);
    const shut = await settle((l) => l.expanded === 'false');
    check('at 390 the panel starts closed: none visible, the pill says closed', !shut.shown && shut.expanded === 'false', shut);

    await ev(() => document.querySelector('button[aria-label="View conversation details"]')?.click());
    const opened = await settle((l) => l.expanded === 'true' && l.close);
    check('at 390x800 a press on View conversation details shows the panel at least 380 wide, with Activity and Close visible', opened.shown && opened.width >= 380 && opened.expanded === 'true' && opened.activity && opened.close, opened);

    await ev(() => document.querySelector('aside.details button[aria-label="Close"]')?.click());
    const closed = await settle((l) => l.expanded === 'false');
    check('at 390 Close hides the panel again', !closed.shown && closed.expanded === 'false' && !closed.close, closed);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
