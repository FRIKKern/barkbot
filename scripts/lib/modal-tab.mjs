// Tab and Shift+Tab go round inside an open modal (app/src/components/overlays/index.tsx, onKeyDown):
// the rest of the window is inert, so without the wrap Tab from the last control leaves for the
// browser's own bar. Create new Bot is the case: its first control is Close dialog, its last is
// Create once the bot has a name. Control: Tab in the composer menu still stays on its rows.
// The page is the oracle scene (/gate/oracle-turn-1040), each overlay opened by a real click.
export async function modalTab({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }) {
  const press = async (k, shift = false) => {
    const vk = { Tab: 9, ArrowDown: 40 }[k];
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code: k, windowsVirtualKeyCode: vk, modifiers: shift ? 8 : 0 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: vk, modifiers: shift ? 8 : 0 });
    await wait(120);
  };
  // "<role> <label>", with "(overlay)" when it is inside the open overlay, or "body".
  const focused = () => ev(() => {
    const a = document.activeElement;
    if (!a || a === document.body) return 'body';
    const role = a.getAttribute('role') || (a.tagName === 'INPUT' ? 'input' : a.tagName.toLowerCase());
    const label = a.getAttribute('aria-label') || a.textContent.trim();
    return `${role} ${label}${a.closest('.overlay') ? ' (overlay)' : ''}`;
  });
  const shown = () => ev(() => document.querySelector('.overlay')?.getAttribute('data-overlay') ?? null);
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const fresh = async () => {
    await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
    await until(async () => (await ev(() => !!document.querySelector('button[aria-label="New Bot"]'))), 15000, 'the oracle scene').catch(() => {});
    await ev(() => document.activeElement?.blur?.()); await wait(200);
  };

  // Create new Bot: a name makes Create the last control; Tab from it, then Shift+Tab back.
  await fresh();
  await clickOn('button[aria-label="New Bot"]');
  const nb = { shown: await shown(), open: await focused() };
  await page.send('Input.insertText', { text: 'Pip' }); await wait(150);
  nb.enabled = await ev(() => {
    const b = document.querySelector('.overlay .dialog-foot .pill.primary');
    if (!b || b.disabled) return false;
    b.focus();
    return true;
  });
  nb.create = await focused();
  precondition('Create new Bot is open with a name typed, and Create is enabled and focused',
    nb.shown === 'new-bot-dialog' && nb.open === 'input Bot name (overlay)' && nb.enabled && nb.create === 'button Create (overlay)', nb);
  await press('Tab'); nb.tab = await focused();
  await press('Tab', true); nb.back = await focused(); nb.after = await shown();
  check('Create new Bot: with the focus on Create (enabled after a name), Tab focuses Close dialog, and Shift+Tab from Close dialog focuses Create; the dialog stays open',
    nb.tab === 'button Close dialog (overlay)' && nb.back === 'button Create (overlay)' && nb.after === 'new-bot-dialog', nb);

  // Control: Tab in the composer menu still stays on its rows.
  await fresh();
  await clickOn('button[aria-label="Composer actions"]');
  const cm = { shown: await shown() };
  await press('ArrowDown'); cm.row = await focused();
  await press('Tab'); cm.tab = await focused(); cm.after = await shown();
  check('control: in the composer menu, Tab leaves the focus on a menuitem and the menu open (it opened and ArrowDown focused a row)',
    cm.shown === 'composer-menu' && cm.row.startsWith('menuitem ') && cm.tab.startsWith('menuitem ') && cm.tab.endsWith('(overlay)') && cm.after === 'composer-menu', cm);
}
