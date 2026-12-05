// The details panel's left edge is a separator from 280 to 560 (Details.tsx PanelEdge); with the
// focus on it, End makes the panel its widest (560) and Home its narrowest (280), as the separator
// pattern's ends do, and the width is kept like any other (Shell.tsx keepWidth): a reload reads it
// back. Read on the live page at 1280x760, where the panel has its full width. Control: Left still
// steps 16. The kept width is dropped afterwards, so later rules on the live page start at 320.
const EDGE = 'aside.details [role=separator]';
const KEY = 'barkbot.details-width';

export async function panelEdgeEnds({ check, precondition, ev, open, reload, base, until, wait, key, page, bot }) {
  const look = () => ev((sel) => {
    const panel = document.querySelector('aside.details')?.getBoundingClientRect();
    const edge = document.querySelector(sel);
    return {
      panel: document.querySelector('.app')?.dataset.panel ?? null,
      width: panel ? Math.round(panel.width * 10) / 10 : null,
      now: edge ? Number(edge.getAttribute('aria-valuenow')) : null,
      min: edge ? Number(edge.getAttribute('aria-valuemin')) : null,
      max: edge ? Number(edge.getAttribute('aria-valuemax')) : null,
      focused: !!edge && document.activeElement === edge,
    };
  }, EDGE);
  const settle = async (width, what) => { await until(async () => { const l = await look(); return l.width === width && l.now === width; }, 5000, what).catch(() => {}); await wait(400); return look(); };
  const focus = () => ev((sel) => document.querySelector(sel)?.focus(), EDGE);

  await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 760, deviceScaleFactor: 0, mobile: false });
  try {
    await ev((k) => { try { localStorage.removeItem(k); } catch {} }, KEY).catch(() => {});
    await open(`${base}/?bot=${bot.id}`);
    await settle(320, `${bot.name}'s page with the panel at 320`);
    await focus();
    const start = await look();
    precondition(`${bot.name}'s live page at 1280 wide, the details panel open at 320 with the focus on its edge (280..560)`,
      start.panel === 'open' && start.width === 320 && start.now === 320 && start.min === 280 && start.max === 560 && start.focused, start);

    await key('End');
    const end = await settle(560, 'the panel at 560');
    check('End on the focused edge makes the panel 560 wide, with aria-valuenow 560', end.width === 560 && end.now === 560, end);

    await key('Home');
    const home = await settle(280, 'the panel at 280');
    await reload();
    const kept = await settle(280, 'the reloaded panel at 280');
    check('Home makes it 280 wide (aria-valuenow 280), and after a reload it is still 280',
      home.width === 280 && home.now === 280 && kept.width === 280 && kept.now === 280, { home, kept });

    await focus();
    await key('ArrowLeft');
    const stepped = await settle(296, 'the panel at 296');
    check('control: Left on the focused edge still steps 16 (280 to 296)', stepped.width === 296 && stepped.now === 296, stepped);
  } finally {
    await ev((k) => { try { localStorage.removeItem(k); } catch {} }, KEY).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
