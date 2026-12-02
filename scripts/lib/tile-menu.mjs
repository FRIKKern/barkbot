// A right-click on a bot's rail tile opens that tile's own menu (TileMenu.tsx): Open, Open in new
// tab, Copy link to this bot and Rename, the focus on its first row. Copy link puts the page's
// /?bot=<id> address for that bot on the clipboard (a stub that records what the page writes) and
// the row reads Copied; Escape closes the menu and gives the focus back to the tile, the open bot
// unchanged. Rename, reached with Down and Enter, opens that bot with the focus in Bot name, its
// text selected. Control: a right-click on the transcript opens no such menu.
// Read on the live page with `first` open and `second` on the rail, both { name, id }.
const TILES = '.rail-main .rail-tile, .rail-list .rail-tile';

export async function tileMenu({ check, precondition, ev, open, base, until, wait, key, page, first, second }) {
  const state = () => ev((sel) => {
    const menu = document.querySelector('[role=menu]');
    const f = document.activeElement;
    return {
      bot: new URLSearchParams(location.search).get('bot'),
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      menu: menu ? [...menu.querySelectorAll('[role=menuitem]')].map((r) => r.textContent.trim()) : null,
      focusRow: f?.getAttribute('role') === 'menuitem' ? f.textContent.trim() : null,
      focusTile: [...document.querySelectorAll(sel)].includes(f) ? f.getAttribute('aria-label').split(', ')[0] : null,
      field: f?.matches('.who-name') ? { value: f.value, from: f.selectionStart, to: f.selectionEnd } : null,
      copied: window.__copied ?? null,
    };
  }, TILES);
  const centre = (sel, n) => ev(([sel, n]) => {
    const t = n ? [...document.querySelectorAll(sel)].find((x) => x.getAttribute('aria-label').split(', ')[0] === n) : document.querySelector(sel);
    if (!t) return null;
    t.scrollIntoView({ block: 'nearest' });
    const r = t.getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  }, [sel, n]);
  const press = async (at, button) => {
    const m = { x: at[0], y: at[1], button, clickCount: 1 };
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1] });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...m });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...m });
    await wait(200);
  };
  const row = (label) => ev((label) => {
    const r = [...document.querySelectorAll('[role=menu] [role=menuitem]')].find((x) => x.textContent.trim() === label)?.getBoundingClientRect();
    return r ? [r.x + r.width / 2, r.y + r.height / 2] : null;
  }, label);
  const ROWS = ['Open', 'Open in new tab', 'Copy link to this bot', 'Rename'];

  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await state()).header === first.name && !!(await centre(TILES, second.name)), 15000, `${first.name}'s page`).catch(() => {});
  // A stub clipboard: what the page writes lands in window.__copied.
  await ev(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { window.__copied.push(t); return Promise.resolve(); } } });
  });
  await wait(300);
  const start = await state();
  precondition(`the live page is on ${first.name}, ${second.name}'s tile on the rail, no menu open`, start.bot === first.id && start.menu === null && !!(await centre(TILES, second.name)), start);

  // Control first: a right-click on the transcript opens no menu of ours.
  await press(await centre('.transcript'), 'right');
  const plain = await state();
  check('control: a right-click on the transcript opens no menu', plain.menu === null, plain);

  await press(await centre(TILES, second.name), 'right');
  await until(async () => !!(await state()).menu, 3000, 'the tile menu').catch(() => {});
  const opened = await state();
  check(`a right-click on ${second.name}'s tile opens a menu with Open, Open in new tab, Copy link to this bot and Rename, the focus on Open, and ${first.name} stays open`,
    JSON.stringify(opened.menu) === JSON.stringify(ROWS) && opened.focusRow === 'Open' && opened.bot === first.id, opened);

  const at = await row('Copy link to this bot');
  if (at) await press(at, 'left');
  await until(async () => ((await state()).copied ?? []).length > 0, 3000, 'the copy').catch(() => {});
  const origin = await ev(() => location.origin);
  const copied = await state();
  check(`Copy link to this bot puts ${second.name}'s address (/?bot=<${second.name}>) on the clipboard and the row reads Copied`,
    JSON.stringify(copied.copied) === JSON.stringify([`${origin}/?bot=${second.id}`]) && copied.menu?.[2] === 'Copied', copied);

  await key('Escape'); await wait(200);
  const shut = await state();
  check(`Escape closes the menu and the focus is on ${second.name}'s tile; ${first.name} is still open`,
    shut.menu === null && shut.focusTile === second.name && shut.bot === first.id && shut.header === first.name, shut);

  // Again from the keyboard's side: Down three times to Rename, then Enter.
  await press(await centre(TILES, second.name), 'right');
  await until(async () => !!(await state()).menu, 3000, 'the tile menu again').catch(() => {});
  for (let i = 0; i < 3; i++) await key('ArrowDown');
  const onRename = await state();
  await key('Enter');
  await until(async () => { const s = await state(); return s.bot === second.id && !!s.field; }, 15000, `${second.name} open with the focus in Bot name`).catch(() => {});
  await wait(300);
  const renamed = await state();
  check(`Rename (Down three times, Enter) opens ${second.name} with the focus in Bot name and its whole name selected, the menu gone`,
    onRename.focusRow === 'Rename' && renamed.bot === second.id && renamed.header === second.name && renamed.menu === null &&
    renamed.field?.value === second.name && renamed.field.from === 0 && renamed.field.to === second.name.length, { onRename, renamed });
}
