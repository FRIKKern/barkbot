// The details panel's left edge is a separator (Details PanelEdge): dragging it sets the panel's
// width (280..560), Left on it widens it by 16, a double-click puts back 320, and the width is kept
// in this browser (Shell keepWidth, barkbot.panelWidth) and read back after a reload.
// Read on the live page at 1280 wide, where the narrow-window rule leaves the width alone.
// Control: a drag over the transcript leaves the panel at 320.
const KEY = 'barkbot.panelWidth';

export async function panelWidth({ check, precondition, ev, open, reload, base, until, wait, page, key, bot }) {
  const look = () => ev(() => {
    const d = document.querySelector('aside.details');
    const e = d?.querySelector('[role=separator]');
    const r = d?.getBoundingClientRect(), s = e?.getBoundingClientRect();
    return {
      width: r ? Math.round(r.width) : null, panel: document.querySelector('.app')?.dataset.panel ?? null,
      edge: s ? [s.x + s.width / 2, s.y + s.height / 2] : null, now: e ? Number(e.getAttribute('aria-valuenow')) : null,
      orientation: e?.getAttribute('aria-orientation') ?? null,
    };
  });
  const settle = async (want, what) => { await until(async () => want(await look()), 3000, what).catch(() => {}); await wait(400); return look(); };
  const at = (w) => (l) => l.width === w && l.now === w;
  const press = (type, x, y, clickCount = 1) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount });
  const drag = async ([x, y], by) => {
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 });
    await press('mousePressed', x, y);
    for (let i = 1; i <= 5; i++) { await press('mouseMoved', x + (by * i) / 5, y); await wait(20); }
    await press('mouseReleased', x + by, y);
    await wait(60);
  };
  const forget = () => ev((k) => { try { localStorage.removeItem(k); } catch {} }, KEY).catch(() => {});

  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 0, mobile: false });
    await open(`${base}/?bot=${bot.id}`);
    await forget();
    await reload();
    const start = await settle((l) => at(320)(l) && l.panel === 'open', 'the panel at 320');
    precondition(`${bot.name}'s live page is up at 1280 with the panel open at 320 and its edge a vertical separator`, at(320)(start) && start.panel === 'open' && !!start.edge && start.orientation === 'vertical', start);

    await drag([640, 400], -100);
    const still = await settle(at(320), 'the panel to stay');
    check('control: a drag over the transcript 100 to the left leaves the panel at 320', at(320)(still), still);

    await drag(start.edge, -100);
    const wide = await settle(at(420), 'the panel at 420');
    await reload();
    const back = await settle(at(420), 'the reloaded panel at 420');
    check('at 1280 dragging the panel\'s edge 100 to the left makes it 420 (aria-valuenow 420), and after a reload it is still 420', at(420)(wide) && at(420)(back), { wide, back });

    const [x, y] = back.edge ?? [0, 0];
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 });
    await press('mousePressed', x, y, 1); await press('mouseReleased', x, y, 1);
    await press('mousePressed', x, y, 2); await press('mouseReleased', x, y, 2);
    const reset = await settle(at(320), 'the panel back at 320');
    check('a double-click on the edge puts the panel back to 320', at(320)(reset), reset);

    await ev(() => document.querySelector('aside.details [role=separator]')?.focus());
    await key('ArrowLeft');
    const left = await settle(at(336), 'the panel at 336');
    check('Left on the focused edge makes the panel 336', at(336)(left), left);
  } finally {
    await forget();
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
