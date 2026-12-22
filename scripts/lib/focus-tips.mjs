// A rail or composer control's tooltip (tips.tsx useHover with focus) shows while the keyboard has
// it, not only under the pointer: Tab to New Bot shows "New Bot", Tab on hides it. A click that
// focuses brings nothing extra (:focus-visible). Control: a click on Start voice input, then the
// pointer moved away, leaves no tooltip. The page is the oracle scene (/gate/oracle-turn-1040).

const TAB = { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 };

export async function focusTips({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }) {
  const look = () => ev(() => ({
    focused: document.activeElement?.getAttribute('aria-label') ?? null,
    tips: [...document.querySelectorAll('.tip[role=tooltip]')].map((t) => t.textContent.trim()),
  }));
  const tab = async () => { await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...TAB }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...TAB }); await wait(60); };
  const centre = (label) => ev((l) => { const r = document.querySelector(`button[aria-label="${l}"]`)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, label);
  const away = async () => { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 520, y: 380 }); await wait(500); }; // past a hint's 300 ms wait

  await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
  await until(async () => !!(await centre('New Bot')) && !!(await centre('Start voice input')), 15000, 'New Bot and Start voice input').catch(() => {});
  await away();
  await ev(() => document.activeElement?.blur());
  const start = await look();
  precondition('the oracle scene shows New Bot and Start voice input, no tooltip up', !!(await centre('New Bot')) && !!(await centre('Start voice input')) && start.tips.length === 0, start);

  // Tab until New Bot has the focus (the pointer is away the whole time).
  let at = start;
  for (let i = 0; i < 40 && at.focused !== 'New Bot'; i++) { await tab(); at = await look(); }
  const shown = await look();
  check('Tab to New Bot shows a role=tooltip reading New Bot', shown.focused === 'New Bot' && shown.tips.includes('New Bot'), shown);
  await tab();
  const on = await look();
  check('Tab on from New Bot hides its tooltip', shown.focused === 'New Bot' && on.focused !== 'New Bot' && !on.tips.includes('New Bot'), on);

  // Control: a click on Start voice input, then the pointer moved away, shows no tooltip.
  await ev(() => document.activeElement?.blur());
  const voice = await centre('Start voice input');
  if (voice) await click(...voice);
  await away();
  const clicked = await look();
  check('control: a click on Start voice input with the pointer moved away shows no tooltip', !!voice && clicked.tips.length === 0, clicked);
}
