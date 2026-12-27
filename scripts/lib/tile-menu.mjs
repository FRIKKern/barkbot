// A bot tile's own menu (app/src/components/TileMenu.tsx, Rail.tsx Tile). Read on the live page with
// `first` open and `second` on the rail, both { name, id }. A right-click on the second bot's tile
// opens a role=menu beside it, in place of the browser's menu, with Open, Open in new tab, Copy link
// to this bot and Rename, the focus on Open. Copy link puts the page's /?bot=<id> address for that bot
// on a stub clipboard and says Copied; Shift+F10 on the focused tile opens the menu too, and Escape
// closes it with the focus back on the tile and the panel as it was. Over a mouse that lies still where the menu comes up the
// focus stays on Open; before, it went to the row under the mouse, and Enter picked that. Rename, with the panel closed,
// opens that bot and its panel with the focus in Bot name, its text selected; Open opens a bot as a
// press does. Control: a right-click on the transcript opens no menu and leaves the browser's own.
const TILES = '.rail-main .rail-tile, .rail-list .rail-tile';
const ALERTS = 'Turn off desktop alerts';
const ROWS = ['Open', 'Open in new tab', 'Copy link to this bot', ALERTS, 'Rename'];

export async function tileMenu({ check, precondition, ev, open, base, until, wait, page, key, first, second }) {
  const look = () => ev((sel) => {
    const name = (t) => t?.getAttribute('aria-label')?.split(', ')[0] ?? null;
    const tiles = [...document.querySelectorAll(sel)];
    const menu = document.querySelector('[role=menu]');
    const owner = menu && tiles.find((t) => `${name(t)} actions` === menu.getAttribute('aria-label'));
    const f = document.activeElement;
    const field = document.querySelector('aside.details .who-name');
    return {
      bot: new URLSearchParams(location.search).get('bot'),
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      panel: document.querySelector('.app')?.getAttribute('data-panel') ?? null,
      menus: document.querySelectorAll('[role=menu]').length,
      label: menu?.getAttribute('aria-label') ?? null,
      rows: menu ? [...menu.querySelectorAll('[role=menuitem]')].map((r) => r.textContent.trim()) : [],
      beside: !!owner && menu.getBoundingClientRect().left >= owner.getBoundingClientRect().right,
      on: f?.getAttribute('role') === 'menuitem' ? f.textContent.trim() : null,
      tile: tiles.includes(f) ? name(f) : null,
      field: f && f === field ? { value: field.value, from: field.selectionStart, to: field.selectionEnd } : null,
      said: [...document.querySelectorAll('.rail [role=status]')].map((s) => s.textContent).filter(Boolean),
      copied: window.__copied ?? null,
      ctx: window.__ctx ?? null,
    };
  }, TILES);
  const tileAt = (n) => ev(([sel, n]) => {
    const t = [...document.querySelectorAll(sel)].find((x) => x.getAttribute('aria-label').split(', ')[0] === n);
    if (!t) return null;
    t.scrollIntoView({ block: 'nearest' });
    const r = t.getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  }, [TILES, n]);
  const right = async (at) => {
    if (!at) return;
    const m = { x: at[0], y: at[1], button: 'right', clickCount: 1 };
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1] });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...m });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...m });
  };
  /** The alerts row's middle, and whether the page says the mouse is on it. */
  const alerts = () => ev((n) => {
    const o = [...document.querySelectorAll('[role=menu] [role=menuitem]')].find((x) => x.textContent.trim() === n), r = o?.getBoundingClientRect();
    return r ? { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), under: o.matches(':hover') } : null;
  }, ALERTS);
  const menuUp = () => until(async () => (await look()).menus === 1, 3000, 'the tile menu').catch(() => {});

  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await look()).header === first.name && !!(await tileAt(second.name)), 15000, `${first.name}'s page`).catch(() => {});
  await wait(300);
  // A stub clipboard, and every contextmenu event with whether something took it (once per page).
  const watch = () => ev(() => {
    if (window.__ctx) return;
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.__copied.push(t); } } });
    window.__ctx = [];
    window.addEventListener('contextmenu', (e) => window.__ctx.push({ on: e.target.closest?.('.rail-tile') ? 'tile' : e.target.closest?.('.transcript') ? 'transcript' : 'other', taken: e.defaultPrevented }));
  });
  await watch();
  const start = await look();
  precondition(`the live page is on ${first.name}, ${second.name}'s tile on the rail, the panel open and no menu`, start.bot === first.id && start.panel === 'open' && start.menus === 0 && !!(await tileAt(second.name)), start);

  // A right-click on the second bot's tile.
  await right(await tileAt(second.name));
  await menuUp();
  const shown = await look();
  check(`a right-click on ${second.name}'s tile opens one menu beside it, '${second.name} actions', with ${ROWS.join(', ')}, the focus on Open, the browser's menu taken, and ${first.name} still open`,
    shown.menus === 1 && shown.label === `${second.name} actions` && JSON.stringify(shown.rows) === JSON.stringify(ROWS) && shown.beside && shown.on === 'Open'
      && shown.ctx?.length === 1 && shown.ctx[0].on === 'tile' && shown.ctx[0].taken && shown.bot === first.id && shown.header === first.name, shown);

  // Down twice to Copy link to this bot, Enter.
  await key('ArrowDown'); await key('ArrowDown'); await wait(100);
  const at = (await look()).on;
  await key('Enter');
  await until(async () => (await look()).copied?.length > 0, 3000, 'the copy').catch(() => {});
  await wait(200);
  const copied = await look();
  const want = await ev((id) => `${location.origin}/?bot=${id}`, second.id);
  check(`Down twice reaches Copy link to this bot, and Enter puts ${second.name}'s address (${want}) on the clipboard, says Copied, closes the menu and gives the focus back to ${second.name}'s tile; ${first.name} stays open`,
    at === 'Copy link to this bot' && JSON.stringify(copied.copied) === JSON.stringify([want]) && copied.said.includes('Copied') && copied.menus === 0 && copied.tile === second.name && copied.bot === first.id, { at, copied, want });

  // Shift+F10 on the focused tile opens it too; Escape closes it, the focus back on the tile, the panel open.
  const f10 = async () => {
    for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'F10', code: 'F10', windowsVirtualKeyCode: 121, modifiers: 8 });
    await menuUp();
  };
  await f10();
  const byKey = await look();
  const spot = await alerts();
  await key('Escape'); await wait(300);
  const shut = await look();
  check(`Shift+F10 on ${second.name}'s focused tile opens the same menu, and Escape closes it with the focus back on the tile, the panel still open and ${first.name} still open`,
    byKey.menus === 1 && byKey.label === `${second.name} actions` && byKey.on === 'Open' && shut.menus === 0 && shut.tile === second.name && shut.panel === 'open' && shut.bot === first.id, { byKey, shut });

  // The same key over a mouse left where the alerts row comes up. The page says itself that the row is under the mouse and that
  // the browser told it so ("entered"), or the check would pass with no mouse there at all.
  const mouse = (x, y) => page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await mouse((spot?.x ?? 0) + 40, spot?.y ?? 0); await mouse(spot?.x ?? 0, spot?.y ?? 0); await wait(100);
  await ev((n) => { window.__entered = 0; document.addEventListener('mouseover', (e) => { if (e.target.closest?.('[role=menuitem]')?.textContent.trim() === n) window.__entered++; }, true); }, ALERTS);
  await f10();
  await until(async () => (await alerts())?.under, 3000, 'the alerts row under the mouse').catch(() => {});
  await wait(100);
  const still = { ...(await look()), row: await alerts(), entered: await ev(() => window.__entered) };
  precondition(`the menu is open with '${ALERTS}' under the mouse, and the browser told the row so`, still.menus === 1 && still.row?.under === true && still.entered > 0, { spot, still });
  check(`Shift+F10 over a mouse that lies still on '${ALERTS}' keeps the focus on Open`, still.on === 'Open', still);
  await mouse((spot?.x ?? 0) + 3, spot?.y ?? 0); await wait(100);
  const moved = await look();
  check(`control: the mouse moved by hand on '${ALERTS}' puts the focus there`, moved.on === ALERTS && moved.menus === 1, moved);
  await key('Escape'); await wait(300);

  // Rename with the panel closed: Up from Open wraps to Rename.
  await ev(() => document.querySelector('button[aria-label="View conversation details"]')?.click());
  await until(async () => (await look()).panel === 'closed', 3000, 'the panel to close').catch(() => {});
  await wait(400);
  await right(await tileAt(second.name));
  await menuUp();
  await key('ArrowUp'); await wait(100);
  const up = (await look()).on;
  await key('Enter');
  await until(async () => { const l = await look(); return l.header === second.name && !!l.field; }, 15000, `${second.name}'s Bot name to take the focus`).catch(() => {});
  await wait(300);
  const named = await look();
  check(`Rename (Up from Open wraps to it) opens ${second.name}, opens the closed panel and puts the focus in Bot name with '${second.name}' selected`,
    up === 'Rename' && named.bot === second.id && named.header === second.name && named.panel === 'open' && named.menus === 0
      && named.field?.value === second.name && named.field.from === 0 && named.field.to === second.name.length, { up, named });

  // Open, from the second bot's page, on the first bot's tile.
  await right(await tileAt(first.name));
  await menuUp();
  await key('Enter');
  await until(async () => (await look()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
  await wait(300);
  const opened = await look();
  check(`Open on ${first.name}'s tile menu opens ${first.name} as a press does (its ?bot= and header), and the menu closes`,
    opened.bot === first.id && opened.header === first.name && opened.menus === 0, opened);

  // Control: a right-click on the transcript opens no menu, and the browser's own is left to it.
  await watch();
  const ctx0 = (await look()).ctx?.length ?? 0;
  const mid = await ev(() => { const r = document.querySelector('.transcript')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  await right(mid);
  await wait(400);
  const plain = await look();
  check('control: a right-click on the transcript opens no menu, and nothing takes the browser\'s own',
    !!mid && plain.menus === 0 && plain.ctx?.length === ctx0 + 1 && plain.ctx.at(-1).on === 'transcript' && !plain.ctx.at(-1).taken, { mid, plain });
}
