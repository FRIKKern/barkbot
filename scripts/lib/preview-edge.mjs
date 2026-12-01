// A bot's chat preview stays inside the window (components/tips.tsx Preview): it is centred on its
// tile, but kept 8 inside the window top and bottom, as a tooltip is kept 8 inside it sideways.
// Read on the live page at 1040x560 with eight bots, `last` the eighth (its card has a line).
// Since the rail's list scrolls (36f334d: the foot, New Bot to the account button, stays on screen),
// the eighth tile is laid out under the foot until the list is scrolled to it: a pointer there is on
// the account button, not on the tile. So the tile is first scrolled into view, as a person (or the
// rail, for the open bot) does, and the pointer goes to a point on the tile itself. Its card is then
// inside the window and centred on it. Control: the second tile's card sits where
// oracle-hover-bot-tile-2 has it, 8 right of the tile and centred on it.
export async function previewEdge({ check, precondition, ev, mouse, wait, until, page, second, last }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  // The tile by name, scrolled into the list's view first, and whether its middle is on the tile itself.
  const tileBox = (n) => ev((n) => {
    const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n);
    if (!t) return null;
    t.scrollIntoView({ block: 'nearest' });
    const r = t.getBoundingClientRect();
    const list = document.querySelector('.rail-list')?.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, on: t.contains(document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2)), list: list ? { top: list.top, bottom: list.bottom } : null };
  }, n);
  const card = () => ev(() => {
    const c = document.querySelector('.preview');
    const r = c?.getBoundingClientRect();
    return r ? { name: c.querySelector('.preview-name')?.textContent ?? null, line: c.querySelector('.preview-line')?.textContent ?? '', left: r.left, top: r.top, bottom: r.bottom, height: r.height, innerHeight } : null;
  });
  const away = async () => { await mouse('mouseMoved', 1000, 300); await wait(200); };
  const hover = async (n) => {
    const tile = await tileBox(n);
    if (!tile) return { tile: null, card: null };
    await mouse('mouseMoved', (tile.left + tile.right) / 2, (tile.top + tile.bottom) / 2);
    await until(async () => { const c = await card(); return c?.name === n && !!c.line; }, 8000, `${n}'s preview card`).catch(() => {});
    await wait(300);
    return { tile, card: await card() };
  };

  try {
    await size(1040, 560);
    await wait(300);
    await away();
    const tiles = await ev(() => document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile').length);
    const low = await tileBox(last);
    precondition(`eight bots on the rail at 1040x560, ${last}'s tile last, scrolled into the list's view and under the pointer at its middle`, tiles === 8 && !!low?.list && low.on && low.top >= low.list.top - 0.5 && low.bottom <= low.list.bottom + 0.5, { tiles, low });

    const got = await hover(last);
    const mid = got.tile ? (got.tile.top + got.tile.bottom) / 2 : null;
    check(`hovering ${last}, the last of 8 bots at 1040x560 scrolled into view, shows her card inside the window (bottom at most innerHeight-8, top at least 8) and centred on her tile`,
      got.card?.name === last && !!got.card.line && got.card.bottom <= got.card.innerHeight - 8 + 0.5 && got.card.top >= 8 - 0.5 && Math.abs((got.card.top + got.card.bottom) / 2 - mid) <= 0.5, { ...got, mid });
    await away();

    const two = await hover(second);
    const tileMid = two.tile ? (two.tile.top + two.tile.bottom) / 2 : null;
    check(`control: ${second}'s card, on the second tile, sits 8 right of it and centred on it (oracle-hover-bot-tile-2)`, two.card?.name === second && Math.abs(two.card.left - (two.tile.right + 8)) <= 0.5 && Math.abs((two.card.top + two.card.bottom) / 2 - tileMid) <= 0.5, { ...two, tileMid });
    await away();
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
