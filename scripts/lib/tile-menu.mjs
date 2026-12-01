// A right-click on a bot's rail tile opens that bot's own menu beside it (TileMenu.tsx, Rail.tsx
// Tile): Open, Open in new tab, Copy link to this bot and Rename, the focus on its first row. Copy
// link puts the page's /?bot=<id> address for that bot on the clipboard and says Copied; Escape
// closes the menu with the focus back on the tile and the details panel as it was; Rename opens the
// bot with the focus in Bot name, its text selected. Control: a right-click on the transcript opens
// no such menu. Read on the live page with `first` open and `second` on the rail, both { name, id }.
const TILES = '.rail-main .rail-tile, .rail-list .rail-tile';
const ROWS = ['Open', 'Open in new tab', 'Copy link to this bot', 'Rename'];

export async function tileMenu({ check, precondition, ev, open, base, until, wait, page, key, first, second }) {
  const look = () => ev((sel) => {
    const tiles = [...document.querySelectorAll(sel)];
    const name = (t) => t?.getAttribute('aria-label').split(', ')[0] ?? null;
    const f = document.activeElement;
    const menu = document.querySelector('[role=menu]');
    const field = document.querySelector('aside.details .who-name');
    return {
      bot: new URLSearchParams(location.search).get('bot'),
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      menu: menu ? menu.getAttribute('aria-label') : null,
      rows: menu ? [...menu.querySelectorAll('[role=menuitem]')].map((r) => r.textContent.trim()) : [],
      row: f?.getAttribute('role') === 'menuitem' ? f.textContent.trim() : null,
      tile: tiles.includes(f) ? name(f) : null,
      inName: f === field && !!field,
      name: field?.value ?? null,
      selected: f === field && !!field ? field.value.slice(field.selectionStart, field.selectionEnd) : null,
      panel: document.querySelector('.app')?.dataset.panel ?? null,
      tip: document.querySelector('.tip[role=tooltip]')?.textContent ?? null,
      copied: window.__copied ?? null,
    };
  }, TILES);
  const at = (sel, n) => ev(([sel, n]) => {
    const t = n ? [...document.querySelectorAll(sel)].find((x) => x.getAttribute('aria-label').split(', ')[0] === n) : document.querySelector(sel);
    if (!t) return null;
    t.scrollIntoView({ block: 'nearest' });
    const r = t.getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  }, [sel, n]);
  const rightClick = async (xy) => {
    if (!xy) return;
    const [x, y] = xy;
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'right', clickCount: 1 });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'right', clickCount: 1 });
    await wait(200);
  };
  const onTile = async () => { await rightClick(await at(TILES, second.name)); return look(); };

  await open(`${base}/?bot=${first.id}`);
  await until(async () => { const l = await look(); return l.header === first.name && !!(await at(TILES, second.name)); }, 15000, `${first.name}'s page`).catch(() => {});
  await wait(300);
  // A stub clipboard that records what is written to it.
  await ev(() => {
    window.__copied = null;
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: (t) => { window.__copied = t; return Promise.resolve(); },
      write: () => Promise.reject(new Error('text only')),
    } });
  });
  const start = await look();
  precondition(`the live page is on ${first.name}, ${second.name}'s tile on the rail, and no menu open`, start.bot === first.id && start.header === first.name && start.menu === null, start);

  const opened = await onTile();
  check(`a right-click on ${second.name}'s tile opens a menu with ${ROWS.join(', ')}, the focus on Open`,
    opened.menu !== null && JSON.stringify(opened.rows) === JSON.stringify(ROWS) && opened.row === 'Open', opened);

  await key('ArrowDown'); await key('ArrowDown'); await wait(100);
  const onCopy = await look();
  await key('Enter');
  await until(async () => (await look()).copied !== null, 3000, 'the copy').catch(() => {});
  await wait(200);
  const copied = await look();
  const want = await ev((id) => new URL(`/?bot=${encodeURIComponent(id)}`, location.href).href, second.id);
  check(`Down twice reaches Copy link to this bot; Enter puts ${second.name}'s ?bot= address on the clipboard, says Copied, closes the menu and leaves ${first.name} open`,
    onCopy.row === 'Copy link to this bot' && copied.copied === want && URL.parse(copied.copied)?.searchParams.get('bot') === second.id && copied.tip === 'Copied' && copied.menu === null && copied.bot === first.id && copied.header === first.name, { onCopy, copied, want });

  const again = await onTile();
  await key('Escape'); await wait(200);
  const shut = await look();
  check(`Escape closes ${second.name}'s menu, the focus is back on ${second.name}'s tile, the details panel stays ${again.panel} and ${first.name} stays open`,
    again.menu !== null && shut.menu === null && shut.tile === second.name && shut.panel === again.panel && shut.bot === first.id, { again, shut });

  await onTile();
  await key('End'); await wait(100);
  const onRename = await look();
  await key('Enter');
  await until(async () => { const l = await look(); return l.bot === second.id && l.inName; }, 15000, `${second.name} open with the focus in Bot name`).catch(() => {});
  await wait(300);
  const renamed = await look();
  check(`End reaches Rename; Enter opens ${second.name} with the focus in Bot name, its text "${second.name}" selected, the panel open`,
    onRename.row === 'Rename' && renamed.bot === second.id && renamed.header === second.name && renamed.inName && renamed.name === second.name && renamed.selected === second.name && renamed.panel === 'open' && renamed.menu === null, { onRename, renamed });

  // Control: a right-click on the transcript opens no menu.
  await key('Escape'); await wait(200);
  await rightClick(await at('[role=log][aria-label="Conversation transcript"]'));
  const control = await look();
  check('control: a right-click on the transcript opens no such menu', control.menu === null && control.rows.length === 0, control);
}
