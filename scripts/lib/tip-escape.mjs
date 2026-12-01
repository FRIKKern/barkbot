// Escape hides a tooltip the keyboard focus brought up (tips.tsx useHover with focus) and is taken:
// the focus stays on the control and the details panel stays open. A second Escape, with no
// tooltip up, is the page's as before and closes the panel (Shell.tsx).
// Control: the panel was open and no tooltip was up before the Tab. The page is the oracle scene
// (/gate/oracle-turn-1040), the pointer away the whole time.

const TAB = { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 };

export async function tipEscape({ check, precondition, ev, open, base, wait, until, key, windowFocus, page }) {
  const look = () => ev(() => ({
    focused: document.activeElement?.getAttribute('aria-label') ?? null,
    tips: [...document.querySelectorAll('.tip[role=tooltip]')].map((t) => t.textContent.trim()),
    expanded: document.querySelector('button[aria-label="View conversation details"]')?.getAttribute('aria-expanded') ?? null,
    panel: document.querySelector('.app')?.getAttribute('data-panel') ?? null,
  }));
  const isOpen = (l) => l.expanded === 'true' && l.panel === 'open';
  const isShut = (l) => l.expanded === 'false' && l.panel === 'closed';
  const tab = async () => { await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...TAB }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...TAB }); await wait(60); };

  await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
  await until(async () => isOpen(await look()), 15000, 'the oracle scene with the panel open').catch(() => {});
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 520, y: 380 }); await wait(200);
  await ev(() => document.activeElement?.blur());
  const start = await look();
  precondition('the oracle scene is up with the details panel open and no tooltip', isOpen(start) && start.tips.length === 0, start);

  let at = start;
  for (let i = 0; i < 40 && at.focused !== 'New Bot'; i++) { await tab(); at = await look(); }
  const shown = await look();
  precondition('Tab to New Bot shows its tooltip', shown.focused === 'New Bot' && shown.tips.includes('New Bot') && isOpen(shown), shown);

  await key('Escape'); await wait(200);
  const hidden = await look();
  check('Escape with New Bot\'s focus tooltip up hides it; the focus stays on New Bot and the panel stays open', !hidden.tips.includes('New Bot') && hidden.focused === 'New Bot' && isOpen(hidden), { shown, hidden });

  await key('Escape');
  await until(async () => isShut(await look()), 3000, 'the panel closed').catch(() => {});
  const shut = await look();
  check('a second Escape, no tooltip up, closes the details panel as before', isShut(shut), shut);
}
