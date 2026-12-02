// A bot's rail tile reached with the keyboard shows its chat preview, as the pointer does (Rail.tsx
// Tile, useHover with focus): Tab into the rail lands on the open bot's tile, Down moves to the next
// and its preview shows that bot's name and last line. Escape hides it and is taken, so the focus
// stays on the tile and the details panel stays open. Before, the preview came on the pointer only.
// Control: a mouse click on the open bot's tile, the pointer then moved away, shows no preview
// (:focus-visible only). Read on the live page with `first` open and `second` below it ({name, id, line}).
const TAB = { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 };

export async function previewFocus({ check, precondition, ev, open, base, until, wait, key, click, mouse, page, first, second }) {
  const look = () => ev(() => {
    const f = document.activeElement;
    return {
      bot: new URLSearchParams(location.search).get('bot'),
      focus: f?.classList.contains('rail-tile') && !f.classList.contains('rail-me') ? f.getAttribute('aria-label').split(', ')[0] : null,
      previews: [...document.querySelectorAll('.preview[role=dialog]')].map((c) => ({ label: c.getAttribute('aria-label'), name: c.querySelector('.preview-name')?.textContent ?? null, line: c.querySelector('.preview-line')?.textContent ?? null })),
      panel: document.querySelector('.app')?.getAttribute('data-panel') ?? null,
      expanded: document.querySelector('button[aria-label="View conversation details"]')?.getAttribute('aria-expanded') ?? null,
    };
  });
  const isOpen = (l) => l.panel === 'open' && l.expanded === 'true';
  const away = async () => { const at = await ev(() => [innerWidth / 2, innerHeight / 2]); await mouse('mouseMoved', ...at); await wait(200); };
  const tab = async () => { await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...TAB }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...TAB }); await wait(60); };
  const settle = async (want) => { await until(async () => want(await look()), 8000, 'the page').catch(() => {}); await wait(100); return look(); };
  const tileOf = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, n);

  await open(`${base}/?bot=${first.id}`);
  await settle((l) => l.bot === first.id && isOpen(l));
  await away();
  // Tab starts from a mark at the top of the page, so the first Tabs walk into the rail.
  await ev(() => { const m = document.createElement('span'); m.id = 'preview-focus-start'; m.tabIndex = -1; document.body.prepend(m); m.focus(); });
  let at = await look();
  for (let i = 0; i < 20 && !at.focus; i++) { await tab(); at = await look(); }
  await ev(() => document.getElementById('preview-focus-start')?.remove());
  precondition(`Tab reaches ${first.name}'s tile on ${first.name}'s live page, the details panel open`, at.bot === first.id && at.focus === first.name && isOpen(at), at);

  await key('ArrowDown');
  const shown = await settle((l) => l.focus === second.name && l.previews.length === 1 && l.previews[0].line === second.line);
  check(`Tab into the rail and Down to ${second.name} shows one preview named "${second.name} chat preview" with ${second.name}'s last line`,
    shown.focus === second.name && shown.previews.length === 1 && shown.previews[0].label === `${second.name} chat preview` && shown.previews[0].name === second.name && shown.previews[0].line === second.line, shown);

  await key('Escape');
  const hidden = await settle((l) => l.previews.length === 0);
  check(`Escape hides ${second.name}'s preview; the focus stays on ${second.name}'s tile and the details panel stays open`,
    shown.previews.length === 1 && hidden.previews.length === 0 && hidden.focus === second.name && isOpen(hidden) && hidden.bot === first.id, { shown, hidden });

  // Control: a click on the open bot's tile focuses it but brings no preview once the pointer is away.
  const tile = await tileOf(first.name);
  if (tile) await click(...tile);
  await away();
  const clicked = await look();
  check(`control: a mouse click on ${first.name}'s tile, the pointer moved away, shows no preview`, !!tile && clicked.focus === first.name && clicked.previews.length === 0, clicked);
}
