// A bot tile's own menu (app/src/components/TileMenu.tsx, Rail.tsx Tile). Read on the live page with
// `first` open and `second` on the rail, both { name, id }. A right-click on the second bot's tile
// opens a role=menu beside it, in place of the browser's menu, with Open, Open in new tab, Copy link
// to this bot and Rename, the focus on Open. Copy link puts the page's /?bot=<id> address for that bot
// on a stub clipboard and says Copied; Shift+F10 on the focused tile opens the menu too, and Escape
// closes it with the focus back on the tile and the panel as it was. Rename, with the panel closed,
// opens that bot and its panel with the focus in Bot name, its text selected; Open opens a bot as a
// press does. Control: a right-click on the transcript opens no menu and leaves the browser's own.
// Last, a phone's finger: held it opens the same menu, held and moved it carries the bot in the list and no menu stands, moved or lifted at once
// it does neither, and a bot held by its top edge and moved a little up stays where it is. BARKBOT_SHOTS=<folder> also saves bot-menu-long-press.png and bot-carried-by-finger.png there: this browser with a finger
// played, never an iPhone.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const TILES = '.rail-main .rail-tile, .rail-list .rail-tile';
const ROWS = ['Open', 'Open in new tab', 'Copy link to this bot', 'Turn off desktop alerts', 'Rename'];
const ORDER = 'barkbot.railOrder';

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
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'F10', code: 'F10', windowsVirtualKeyCode: 121, modifiers: 8 });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'F10', code: 'F10', windowsVirtualKeyCode: 121, modifiers: 8 });
  await menuUp();
  const byKey = await look();
  await key('Escape'); await wait(300);
  const shut = await look();
  check(`Shift+F10 on ${second.name}'s focused tile opens the same menu, and Escape closes it with the focus back on the tile, the panel still open and ${first.name} still open`,
    byKey.menus === 1 && byKey.label === `${second.name} actions` && byKey.on === 'Open' && shut.menus === 0 && shut.tile === second.name && shut.panel === 'open' && shut.bot === first.id, { byKey, shut });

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

  // A finger on a phone's bot list, in a browser that sends no contextmenu, as an iPhone's (components/longPress.ts).
  const touch = (type, at) => page.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
  const drawer = async () => {
    await ev(() => { if (!document.querySelector('.app').hasAttribute('data-rail-open')) document.querySelector('.rail-toggle').click(); });
    await wait(500);
  };
  let iphone = null;
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 700, deviceScaleFactor: 0, mobile: false });
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await look()).header === first.name && !!(await tileAt(second.name)), 15000, `${first.name}'s page on a phone`).catch(() => {});
    await wait(300);
    const noMenu = () => ev(() => {
      window.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopImmediatePropagation(); }, true);
      Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 5 });
    });
    await noMenu();
    await drawer();
    const main = await ev(() => { const r = document.querySelector('.rail-main .rail-tile')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await touch('touchStart', main); await wait(800);
    const none = await look();
    await touch('touchCancel'); await wait(200);
    check('control: with no contextmenu, and not an iPhone, a finger held on a bot opens nothing', !!main && none.menus === 0, { main, none });

    // An iPhone from the start: the page listens for the finger's moves as a bot's tile is made.
    await page.send('Page.enable');
    iphone = (await page.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.GestureEvent = class {}' })).identifier;
    await ev((k) => localStorage.removeItem(k), ORDER);
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await look()).header === first.name && !!(await tileAt(second.name)), 15000, `${first.name}'s page again`).catch(() => {});
    await wait(300);
    await noMenu();
    await drawer();
    const at = await tileAt(second.name);
    await touch('touchStart', at); await wait(100); // the menu comes at 500: a slow machine has 400 to spare
    const early = await look();
    await wait(700);
    const held = await look();
    if (process.env.BARKBOT_SHOTS) writeFileSync(join(process.env.BARKBOT_SHOTS, 'bot-menu-long-press.png'), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await touch('touchEnd'); await wait(400);
    const left = await look();
    check(`a finger held on ${second.name}'s tile opens the menu a right-click opens, beside it, and the finger leaving opens no bot`,
      early.menus === 0 && held.menus === 1 && held.label === `${second.name} actions` && JSON.stringify(held.rows) === JSON.stringify(ROWS) && held.beside && left.menus === 1 && left.bot === first.id, { at, early, held, left });
    await key('Escape'); await wait(300);

    // Held and then moved: up to the first bot, where the browser takes the finger; then the same, and let go there.
    const rail = () => ev((sel) => {
      const name = (t) => t?.getAttribute('aria-label')?.split(', ')[0] ?? null;
      const middle = (el) => { const r = el?.getBoundingClientRect(); return r ? Math.round(r.y + r.height / 2) : null; };
      const carried = document.querySelector('.rail-lifted'), line = document.querySelector('.rail-drop-before, .rail-drop-after');
      return { order: [...document.querySelectorAll(sel)].map(name), menus: document.querySelectorAll('[role=menu]').length, cards: document.querySelectorAll('.preview').length,
        carried: name(carried?.querySelector('.rail-tile')), middle: middle(carried), line: line && `${line.className} ${name(line.querySelector('.rail-tile'))}`,
        bot: new URLSearchParams(location.search).get('bot'), said: document.querySelector('.rail-said')?.textContent.trim() ?? null };
    }, TILES);
    const carry = async () => {
      await drawer();
      const a = await tileAt(second.name), to = await tileAt(first.name);
      await touch('touchStart', a); await wait(800);
      const menu = (await look()).menus;
      for (const part of [0.4, 0.7, 1]) await touch('touchMove', a && to && [a[0], a[1] + (to[1] - a[1]) * part]);
      await wait(200);
      return { menu, to: to && Math.round(to[1]), ...(await rail()) };
    };
    const was = await rail();
    const one = await carry();
    await touch('touchCancel'); await wait(300);
    const back = await rail();
    // By its top edge, and 20 up: the finger is over the bot above by then, and the bot it carries has hardly moved.
    await drawer();
    const mid = await tileAt(second.name), edge = mid && [mid[0], mid[1] - 25];
    await touch('touchStart', edge); await wait(800);
    for (const d of [12, 16, 20]) await touch('touchMove', edge && [edge[0], edge[1] - d]);
    await wait(200);
    const little = await rail();
    await touch('touchEnd'); await wait(400);
    const same = await rail();
    check(`held by its top edge and moved 20 up, ${second.name} is carried with no line, and let go there it stands where it stood`,
      !!edge && little.carried === second.name && little.line === null && same.carried === null && same.order.join() === was.order.join(), { edge, was, little, same });
    const on = await carry();
    if (process.env.BARKBOT_SHOTS) writeFileSync(join(process.env.BARKBOT_SHOTS, 'bot-carried-by-finger.png'), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await touch('touchEnd'); await wait(400);
    const landed = await rail();
    const below = was.order.indexOf(second.name) === was.order.indexOf(first.name) + 1;
    check(`a finger held on ${second.name}'s tile and then moved takes the menu away, and ${second.name} follows it up to ${first.name}, the line before ${first.name}, with no card beside it`,
      below && on.menu === 1 && on.menus === 0 && on.cards === 0 && on.carried === second.name && Math.abs(on.middle - on.to) <= 2 && on.line === `rail-drop-before ${first.name}` && on.order.join() === was.order.join(), { was, on });
    check(`let go there, ${second.name} stands before ${first.name}, the page says so, and no bot and no menu opens`,
      below && landed.order.indexOf(second.name) === was.order.indexOf(first.name) && landed.order.indexOf(first.name) === was.order.indexOf(second.name) && landed.said.startsWith(`${second.name} moved to 1 of `)
        && landed.carried === null && landed.line === null && landed.menus === 0 && landed.bot === first.id, { was, landed });
    check('control: taken from the finger on the way, the bot goes back to its place', one.carried === second.name && back.carried === null && back.line === null && back.menus === 0 && back.order.join() === was.order.join(), { one, back });

    await drawer();
    const from = await tileAt(second.name);
    await touch('touchStart', from);
    for (const d of [8, 16, 24, 32]) await touch('touchMove', from && [from[0], from[1] - d]);
    await wait(800);
    const moved = await look();
    await touch('touchEnd'); await wait(300);
    const after = await look();
    const kept = await rail();
    check('a finger that moves at once, as in a scroll, opens no menu and no bot, and moves none', moved.menus === 0 && after.menus === 0 && after.bot === first.id && kept.carried === null && kept.order.join() === landed.order.join(), { moved, after, kept });

    await drawer();
    await touch('touchStart', await tileAt(second.name)); await touch('touchEnd');
    await until(async () => (await look()).header === second.name, 15000, `${second.name}'s page`).catch(() => {});
    await wait(700);
    const tapped = await look();
    check(`a tap opens ${second.name} and no menu`, tapped.menus === 0 && tapped.bot === second.id && tapped.header === second.name, tapped);
  } finally {
    if (iphone) await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: iphone });
    await ev((k) => localStorage.removeItem(k), ORDER).catch(() => {});
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await page.send('Emulation.clearDeviceMetricsOverride');
    await open(`${base}/?bot=${first.id}`);
  }
}
