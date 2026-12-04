// The details panel's left edge is a separator (Details.tsx PanelEdge): a drag sets the panel's width
// (280..560), Left and Right step 16, a double-click puts back 320, and the live page keeps the width
// in this browser (Shell.tsx keepWidth) and reads it back on load. Read on the live page at 1280x760,
// where the narrow-window rule leaves the panel its full width (1280 - 88 - 424 = 768).
// Control: a drag on the transcript changes nothing. The kept width is dropped afterwards, so later
// rules on the live page start at 320.
const EDGE = 'aside.details [role=separator]';
const KEY = 'barkbot.details-width';

export async function panelWidth({ check, precondition, ev, open, reload, base, until, wait, key, page, bot }) {
  const button = (type, x, y, clickCount = 1) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount });
  const look = () => ev((sel) => {
    const panel = document.querySelector('aside.details')?.getBoundingClientRect();
    const edge = document.querySelector(sel);
    const r = edge?.getBoundingClientRect();
    const log = document.querySelector('.transcript')?.getBoundingClientRect();
    return {
      panel: document.querySelector('.app')?.dataset.panel ?? null,
      width: panel ? Math.round(panel.width * 10) / 10 : null,
      edge: r ? [r.x + r.width / 2, r.y + r.height / 2] : null,
      now: edge ? Number(edge.getAttribute('aria-valuenow')) : null,
      orientation: edge?.getAttribute('aria-orientation') ?? null,
      log: log ? [log.x + log.width / 2, log.y + log.height / 2] : null,
    };
  }, EDGE);
  const settle = async (width, what) => { await until(async () => { const l = await look(); return l.width === width && l.now === width; }, 5000, what).catch(() => {}); await wait(400); return look(); };
  const drag = async ([x, y], by) => {
    await button('mouseMoved', x, y, 0); await button('mousePressed', x, y);
    for (let i = 1; i <= 10; i++) { await button('mouseMoved', x + (by * i) / 10, y); await wait(16); }
    await button('mouseReleased', x + by, y);
    await wait(100);
  };
  const dblclick = async ([x, y]) => {
    await button('mouseMoved', x, y, 0);
    await button('mousePressed', x, y, 1); await button('mouseReleased', x, y, 1);
    await button('mousePressed', x, y, 2); await button('mouseReleased', x, y, 2);
    await wait(100);
  };

  await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 760, deviceScaleFactor: 0, mobile: false });
  try {
    await ev((k) => { try { localStorage.removeItem(k); } catch {} }, KEY).catch(() => {});
    await open(`${base}/?bot=${bot.id}`);
    const start = await settle(320, `${bot.name}'s page with the panel at 320`);
    precondition(`${bot.name}'s live page at 1280 wide, the details panel open at 320 with a vertical separator on its edge`,
      start.panel === 'open' && start.width === 320 && start.now === 320 && start.orientation === 'vertical' && !!start.edge && !!start.log, start);

    await drag(start.edge, -100);
    const dragged = await settle(420, 'the panel at 420');
    await reload();
    const kept = await settle(420, 'the reloaded panel at 420');
    check('at 1280 wide the panel is 320; dragging its edge 100 to the left makes it 420, and after a reload it is still 420',
      dragged.width === 420 && dragged.now === 420 && kept.width === 420 && kept.now === 420, { dragged, kept });

    await dblclick(kept.edge);
    const reset = await settle(320, 'the panel back at 320');
    await ev((sel) => document.querySelector(sel)?.focus(), EDGE);
    await key('ArrowLeft');
    const stepped = await settle(336, 'the panel at 336');
    check('a double-click on the edge gives 320, and Left on the focused edge 336',
      reset.width === 320 && reset.now === 320 && stepped.width === 336 && stepped.now === 336, { reset, stepped });

    await drag(stepped.log, -100);
    await wait(400);
    const still = await look();
    check('control: a drag on the transcript changes nothing (the panel stays 336)', still.width === 336 && still.now === 336, still);
  } finally {
    await ev((k) => { try { localStorage.removeItem(k); } catch {} }, KEY).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
