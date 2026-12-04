// Command-click or a middle click on a bot's tile opens that bot's page (/?bot=<id>) in a new tab,
// as a link would, and this tab stays on the bot it shows (Rail.tsx Tile). Read on the live page
// with `first` open and `second` on the rail, both { name, id }. New tabs are watched as the browser
// makes them (Target.targetCreated, then targetInfoChanged for the address they settle on), and
// each one is closed after it is counted. Control: a plain click picks `second` here, no new tab.
// On a Mac a Ctrl-click is the secondary click (the browser sends contextmenu and no click), as on a
// link: it opens no tab and picks nothing. Gate A's runner is a Mac, so there the Ctrl-click rule
// reads that; elsewhere it reads a new tab, as Command does on a Mac.
export async function railNewTab({ check, precondition, ev, open, base, until, wait, page, first, second }) {
  const state = () => ev(() => ({
    bot: new URLSearchParams(location.search).get('bot'),
    header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
    current: document.querySelector('.rail [aria-current="page"]')?.getAttribute('aria-label') ?? null,
  }));
  const tileAt = (n) => ev((n) => {
    const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n);
    if (!t) return null;
    t.scrollIntoView({ block: 'nearest' });
    const r = t.getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  }, n);

  // Every page target the browser makes from here on, by id, with the address it last had.
  const made = new Map(), before = new Set([page.target.id]);
  const seen = (info) => { if (info.type === 'page' && !before.has(info.targetId)) made.set(info.targetId, info.url); };
  page.on('Target.targetCreated', ({ targetInfo }) => seen(targetInfo));
  page.on('Target.targetInfoChanged', ({ targetInfo }) => { if (made.has(targetInfo.targetId)) seen(targetInfo); });
  await page.send('Target.setDiscoverTargets', { discover: true });
  await wait(300);
  const shut = async () => { for (const id of made.keys()) await page.send('Target.closeTarget', { targetId: id }).catch(() => {}); await wait(300); made.clear(); };
  // The tabs already there, announced when discovery began, are not this rule's: left alone.
  for (const id of made.keys()) before.add(id);
  made.clear();
  const tabs = () => [...made.values()];
  const want = `bot=${second.id}`;

  const press = async (at, button, modifiers) => {
    const m = { x: at[0], y: at[1], button, clickCount: 1, modifiers };
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1], modifiers });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...m });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...m });
  };

  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await state()).header === first.name && !!(await tileAt(second.name)), 15000, `${first.name}'s page`).catch(() => {});
  await wait(300);
  const start = await state();
  precondition(`the live page is on ${first.name}, its tile current, ${second.name}'s tile on the rail, and no other tab`, start.bot === first.id && start.current?.startsWith(first.name) && !!(await tileAt(second.name)) && made.size === 0, { start, made: tabs() });

  // ⌘ (Meta, modifiers 4), Ctrl (2) and a click, then a middle click, on the second bot's tile.
  const mac = await ev(() => /^Mac/.test(navigator.platform));
  for (const [what, button, modifiers] of [['a Command-click', 'left', 4], ['a Ctrl-click', 'left', 2], ['a middle click', 'middle', 0]]) {
    await press(await tileAt(second.name), button, modifiers);
    await until(async () => tabs().some((u) => u.includes(want)), 5000, `${what} to open a tab`).catch(() => {});
    await wait(500);
    const here = await state(), got = tabs();
    if (mac && modifiers === 2) {
      check(`on a Mac ${what} on ${second.name}'s tile is the secondary click, as on a link: it opens no tab, and ${first.name} stays open here (?bot=, header, current tile)`,
        got.length === 0 && here.bot === first.id && here.header === first.name && here.current === start.current, { got, here, mac });
      await shut();
      continue;
    }
    check(`${what} on ${second.name}'s tile from ${first.name}'s page opens one new tab for /?bot=<${second.name}>, and ${first.name} stays open here (?bot=, header, current tile)`,
      got.length === 1 && URL.parse(got[0])?.pathname === '/' && URL.parse(got[0])?.searchParams.get('bot') === second.id && here.bot === first.id && here.header === first.name && here.current === start.current, { got, here });
    await shut();
  }

  // Control: a plain click picks the second bot in this tab, and opens none.
  await press(await tileAt(second.name), 'left', 0);
  await until(async () => (await state()).bot === second.id, 10000, `a plain click to pick ${second.name}`).catch(() => {});
  await wait(500);
  const went = await state();
  check(`control: a plain click picks ${second.name} in this tab (its ?bot=, header and current tile), and no tab opens`,
    went.bot === second.id && went.header === second.name && went.current?.startsWith(second.name) && made.size === 0, { went, made: tabs() });
  await page.send('Target.setDiscoverTargets', { discover: false }).catch(() => {});
}
