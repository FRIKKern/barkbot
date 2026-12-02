// A bot's chat preview stays inside the window (components/tips.tsx Preview): it is centred on its
// tile, but kept 8 inside the window top and bottom, as a tooltip is kept 8 inside it sideways.
// Read on the live page at 1040x560 with eight bots, `last` the eighth (its card has a line).
// Since the rail's list scrolls (36f334d: the foot, New Bot to the account button, stays on screen),
// the eighth tile is laid out under the foot until the list is scrolled to it: a pointer there is on
// the account button, not on the tile. So the tile is first scrolled into view, as a person (or the
// rail, for the open bot) does, and the pointer goes to a point on the tile itself. Its card is then
// inside the window and centred on it. Control: the second tile's card sits where
// oracle-hover-bot-tile-2 has it, 8 right of the tile and centred on it.
// A scrolled-in tile sits above the foot, so no tile on the rail as laid out is near enough the window
// edge for its centred card to pass it: the clamp (tips.tsx Preview, EDGE) went unexercised and a
// Preview with it removed passed. So the rail is then moved (a translateY on .rail, which moves the
// tile, its hit area and the box the card reads) until a tile's middle is 30 from the window's top,
// and then 30 from its bottom. Precondition: a card centred there would pass that edge; check: the
// card is kept exactly 8 inside it.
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
  // Moves the whole rail by dy (0: back as laid out).
  const shift = (dy) => ev((dy) => {
    let st = document.getElementById('preview-edge-shift');
    if (!dy) return void st?.remove();
    if (!st) { st = document.createElement('style'); st.id = 'preview-edge-shift'; document.head.append(st); }
    st.textContent = `.rail { transform: translateY(${dy}px); }`;
  }, dy);
  // Moves the rail so tile n's middle is at y `at`, hovers it, and reads its card against that edge.
  const atEdge = async (n, at) => {
    await shift(0);
    const was = await tileBox(n);
    if (!was) return { tile: null, card: null };
    await shift(at - (was.top + was.bottom) / 2);
    await wait(100);
    const got = await hover(n);
    return got;
  };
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

    // The clamp itself: a tile whose centred card would pass the window's top, then its bottom.
    const top = await atEdge(second, 30);
    const topMid = top.tile ? (top.tile.top + top.tile.bottom) / 2 : null;
    precondition(`${second}'s tile moved to the window top: its middle at 30, under the pointer, and a card centred there would pass the top (its half height more than 22)`,
      !!top.tile && top.tile.on && Math.abs(topMid - 30) <= 1 && !!top.card && top.card.height / 2 > 22 + 0.5, { ...top, topMid });
    check(`hovering ${second} with her tile's middle 30 from the window top: her card is kept 8 inside the top, not centred on the tile`,
      top.card?.name === second && Math.abs(top.card.top - 8) <= 0.5, { ...top, topMid });
    await away();
    const bottom = await atEdge(last, (await ev(() => innerHeight)) - 30);
    const botMid = bottom.tile ? (bottom.tile.top + bottom.tile.bottom) / 2 : null;
    precondition(`${last}'s tile moved to the window bottom: its middle 30 above it, under the pointer, and a card centred there would pass the bottom`,
      !!bottom.tile && bottom.tile.on && Math.abs(botMid - (bottom.card?.innerHeight ?? NaN) + 30) <= 1 && !!bottom.card && bottom.card.height / 2 > 22 + 0.5, { ...bottom, botMid });
    check(`hovering ${last} with her tile's middle 30 from the window bottom: her card is kept 8 inside the bottom, not centred on the tile`,
      bottom.card?.name === last && Math.abs(bottom.card.bottom - (bottom.card.innerHeight - 8)) <= 0.5, { ...bottom, botMid });
    await away();
  } finally {
    await shift(0);
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
