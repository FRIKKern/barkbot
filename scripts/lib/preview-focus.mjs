// A bot tile the keyboard reaches shows its chat preview, as the pointer on it does (Rail.tsx Tile,
// tips.tsx useHover with focus): Tab into the rail lands on `first`'s tile (the open bot's, the one
// Tab stop), Down moves to `second`'s and shows one preview, `second`'s, with its last line. Escape
// hides it and is taken: the focus stays on `second`'s tile and the details panel stays open.
// Before, a tile's preview stayed on the pointer only. Control: a click on `first`'s tile, the
// pointer then moved away, shows no preview (:focus-visible). Read on the live page, the pointer
// away the whole time; `second` is {name, id, line}.
const TAB = { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 };
const TILES = '.rail-main .rail-tile, .rail-list .rail-tile';

export async function previewFocus({ check, precondition, ev, open, base, until, wait, key, click, page, windowFocus, first, second }) {
  const look = () => ev((sel) => {
    const f = document.activeElement;
    return {
      bot: new URLSearchParams(location.search).get('bot'),
      focus: [...document.querySelectorAll(sel)].includes(f) ? f.getAttribute('aria-label').split(', ')[0] : null,
      previews: [...document.querySelectorAll('.preview[role=dialog]')].map((c) => ({ label: c.getAttribute('aria-label'), name: c.querySelector('.preview-name')?.textContent ?? null, line: c.querySelector('.preview-line')?.textContent ?? null })),
      panel: document.querySelector('.app')?.getAttribute('data-panel') ?? null,
      expanded: document.querySelector('button[aria-label="View conversation details"]')?.getAttribute('aria-expanded') ?? null,
    };
  }, TILES);
  const isOpen = (l) => l.panel === 'open' && l.expanded === 'true';
  const tab = async () => { await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...TAB }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...TAB }); await wait(60); };
  const away = async () => { const at = await ev(() => [innerWidth / 2, innerHeight / 2]); await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1] }); await wait(200); };
  const tileAt = (n) => ev(([sel, n]) => { const t = [...document.querySelectorAll(sel)].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, [TILES, n]);

  await open(`${base}/?bot=${first.id}`); await windowFocus(true);
  await until(async () => { const l = await look(); return l.bot === first.id && isOpen(l) && !!(await tileAt(second.name)); }, 15000, `${first.name}'s page with ${second.name}'s tile`).catch(() => {});
  await wait(300);
  await away();
  await ev(() => document.activeElement?.blur());
  const start = await look();
  precondition(`${first.name}'s live page is up with the details panel open, no preview and no tile focused`, start.bot === first.id && isOpen(start) && start.previews.length === 0 && start.focus === null, start);

  let at = start;
  for (let i = 0; i < 40 && at.focus !== first.name; i++) { await tab(); at = await look(); }
  precondition(`Tab reaches ${first.name}'s tile`, at.focus === first.name, at);
  await key('ArrowDown');
  await until(async () => { const l = await look(); return l.focus === second.name && l.previews.some((c) => c.name === second.name && c.line === second.line); }, 8000, `${second.name}'s preview`).catch(() => {});
  const shown = await look();
  check(`Tab into the rail and Down to ${second.name} shows one preview, "${second.name} chat preview", with ${second.name}'s last line`,
    shown.focus === second.name && shown.previews.length === 1 && shown.previews[0].label === `${second.name} chat preview` && shown.previews[0].name === second.name && shown.previews[0].line === second.line, shown);

  await key('Escape'); await wait(300);
  const hidden = await look();
  check(`Escape hides ${second.name}'s preview; the focus stays on ${second.name}'s tile and the details panel stays open`,
    hidden.previews.length === 0 && hidden.focus === second.name && isOpen(hidden), { shown, hidden });

  // Control: a click that focuses a tile brings nothing extra.
  await ev(() => document.activeElement?.blur());
  const ada = await tileAt(first.name);
  if (ada) await click(...ada);
  await away(); await wait(300);
  const clicked = await look();
  check(`control: a click on ${first.name}'s tile with the pointer moved away shows no preview`, !!ada && clicked.previews.length === 0, clicked);
}
