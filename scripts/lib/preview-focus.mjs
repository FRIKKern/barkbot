// A bot's rail tile reached from the keyboard shows its chat preview, as the pointer does (tips.tsx
// useHover with focus, Rail.tsx Tile): Tab into the rail lands on Ada's tile and shows her card,
// Down to Bea shows a dialog named "Bea chat preview" with her last line in place of Ada's. Escape
// hides it and is taken: the focus stays on Bea's tile and the details panel stays open.
// Control: a mouse click on Ada's tile with the pointer moved away shows no preview (:focus-visible).
// The pointer is away from the rail the whole time the keys are pressed.
const TAB = { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 };
const TILES = '.rail-main .rail-tile, .rail-list .rail-tile';

export async function previewFocus({ check, precondition, ev, open, base, until, wait, key, click, page, first, second }) {
  const look = () => ev((sel) => {
    const f = document.activeElement;
    const c = document.querySelector('.preview[role=dialog]');
    return {
      focus: [...document.querySelectorAll(sel)].includes(f) ? f.getAttribute('aria-label').split(', ')[0] : null,
      cards: document.querySelectorAll('.preview[role=dialog]').length,
      card: c ? { label: c.getAttribute('aria-label'), name: c.querySelector('.preview-name')?.textContent ?? null, line: c.querySelector('.preview-line')?.textContent ?? null } : null,
      panel: document.querySelector('.app')?.getAttribute('data-panel') ?? null,
    };
  }, TILES);
  const tab = async () => { await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...TAB }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...TAB }); await wait(60); };
  const away = async () => { const at = await ev(() => [innerWidth - 40, innerHeight / 2]); await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1] }); await wait(200); };
  const shows = (l, b) => l.focus === b.name && l.cards === 1 && l.card?.label === `${b.name} chat preview` && l.card?.name === b.name && l.card?.line === b.line;

  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await look()).panel === 'open' && (await ev((sel) => document.querySelectorAll(sel).length, TILES)) === 3, 15000, `${first.name}'s page with three bots and the panel open`).catch(() => {});
  await wait(300);
  await away();
  await ev(() => document.activeElement?.blur());
  const start = await look();
  precondition(`${first.name}'s page is up with the details panel open, no tile focused and no preview`, start.panel === 'open' && start.focus === null && start.cards === 0, start);

  let at = start;
  for (let i = 0; i < 40 && at.focus !== first.name; i++) { await tab(); at = await look(); }
  await until(async () => shows(await look(), first), 3000, `${first.name}'s preview`).catch(() => {});
  const tabbed = await look();
  await key('ArrowDown');
  await until(async () => shows(await look(), second), 3000, `${second.name}'s preview`).catch(() => {});
  const down = await look();
  check(`Tab into the rail shows ${first.name}'s chat preview, and Down to ${second.name} shows a preview named ${second.name} chat preview with ${second.name}'s last line instead`, shows(tabbed, first) && shows(down, second), { tabbed, down });

  await key('Escape'); await wait(300);
  const hidden = await look();
  check(`Escape hides ${second.name}'s preview; the focus stays on ${second.name}'s tile and the panel stays open`, hidden.cards === 0 && hidden.focus === second.name && hidden.panel === 'open', { down, hidden });

  await ev(() => document.activeElement?.blur());
  const ada = await ev(([sel, n]) => { const t = [...document.querySelectorAll(sel)].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, [TILES, first.name]);
  if (ada) await click(...ada);
  await away(); await wait(300);
  const clicked = await look();
  check(`control: a mouse click on ${first.name}'s tile with the pointer moved away shows no preview`, !!ada && clicked.focus === first.name && clicked.cards === 0, clicked);
}
