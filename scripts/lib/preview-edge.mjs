// A bot's chat preview stays inside the window (components/tips.tsx Preview): it is centred on its
// tile, but kept 8 inside the window top and bottom, as a tooltip is kept 8 inside it sideways.
// Before, a low tile in a short window drew half its card below the window's edge. Read on the
// live page at 1040x560 with eight bots, `last` the eighth (its card has a line, 60 tall): its tile
// is centred at 527.5, so a centred card would end at 557.5. Control: the second tile's card sits
// where oracle-hover-bot-tile-2 has it, 8 right of the tile and centred on it.
export async function previewEdge({ check, precondition, ev, mouse, wait, until, page, second, last }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  const tileBox = (n) => ev((n) => {
    const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n);
    const r = t?.getBoundingClientRect();
    return r ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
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
    precondition(`eight bots on the rail at 1040x560, ${last}'s tile last and low enough that a centred card would pass the bottom edge`, tiles === 8 && !!low && (low.top + low.bottom) / 2 + 30 > 560 - 8 && low.bottom <= 560, { tiles, low });

    const got = await hover(last);
    check(`hovering ${last}, the last of 8 bots at 1040x560, shows a card whose bottom is at most innerHeight-8 and top at least 8`, got.card?.name === last && !!got.card.line && got.card.bottom <= got.card.innerHeight - 8 + 0.5 && got.card.top >= 8 - 0.5, got);
    await away();

    const two = await hover(second);
    const tileMid = two.tile ? (two.tile.top + two.tile.bottom) / 2 : null;
    check(`control: ${second}'s card, on the second tile, sits 8 right of it and centred on it (oracle-hover-bot-tile-2)`, two.card?.name === second && Math.abs(two.card.left - (two.tile.right + 8)) <= 0.5 && Math.abs((two.card.top + two.card.bottom) / 2 - tileMid) <= 0.5, { ...two, tileMid });
    await away();
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
