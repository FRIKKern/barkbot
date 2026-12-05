// The close buttons of Create new Bot (NewBotDialog.tsx: Cancel and Close dialog) and Get mobile
// (GetMobile.tsx: Done and Close dialog). overlay-keys.mjs closes these two with Escape and an outside
// click only, so a dead Cancel or Done passed every gate. Each button is pressed with a real click: the
// dialog closes and the focus goes back to what opened it (overlays/index.tsx), New Bot or the account
// menu's button. Create new Bot keeps a half-typed name for the next open (its draft), so the name typed
// before Cancel is still there after it. Control: a press in the name field leaves the dialog open.
// The page is the oracle scene (/gate/oracle-turn-1040), as overlay-keys.mjs.
export async function dialogButtons({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }) {
  // "<role> <label>" of what has focus, "(overlay)" when it is inside the open overlay, or "body".
  const focused = () => ev(() => {
    const a = document.activeElement;
    if (!a || a === document.body) return 'body';
    const role = a.getAttribute('role') || (a.tagName === 'INPUT' ? 'input' : a.tagName.toLowerCase());
    return `${role} ${a.getAttribute('aria-label') || a.textContent.trim()}${a.closest('.overlay') ? ' (overlay)' : ''}`;
  });
  const shown = () => ev(() => document.querySelector('.overlay')?.getAttribute('data-overlay') ?? null);
  const name = () => ev(() => document.querySelector('.overlay .new-bot-name')?.value ?? null);
  // A real click at the middle of the first element the selector finds (scrolled into view first).
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const fresh = async () => {
    await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
    await until(async () => (await ev(() => !!document.querySelector('button[aria-label="New Bot"]'))), 15000, 'the oracle scene').catch(() => {});
    await ev(() => document.activeElement?.blur?.()); await wait(200);
  };
  const openMobile = async () => {
    await clickOn('button[aria-label^="Open account menu"]');
    await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Get Grok Bot for mobile'))?.setAttribute('data-test-mobile', ''));
    await clickOn('.overlay [data-test-mobile]');
    return shown();
  };

  // Create new Bot: type a name, press in the field (the control), then Cancel; open again, then Close dialog.
  await fresh();
  precondition('the oracle scene is up and no overlay is open', (await shown()) === null && !!(await ev(() => document.querySelector('button[aria-label="New Bot"]'))), { overlay: await shown() });
  await clickOn('button[aria-label="New Bot"]');
  await ev(() => { const f = document.querySelector('.overlay .new-bot-name'); f?.focus(); f?.select(); });
  await page.send('Input.insertText', { text: 'Pip' }); await wait(150);
  const nb = { open: await shown(), typed: await name() };
  nb.field = await clickOn('.overlay .new-bot-name'); nb.afterField = await shown();
  nb.cancel = await clickOn('.overlay .dialog.new-bot .dialog-foot .pill:not(.primary)');
  nb.afterCancel = await shown(); nb.focusCancel = await focused();
  await clickOn('button[aria-label="New Bot"]'); nb.again = await shown(); nb.kept = await name();
  nb.close = await clickOn('.overlay .dialog.new-bot .dialog-close');
  nb.afterClose = await shown(); nb.focusClose = await focused();
  await clickOn('button[aria-label="New Bot"]'); nb.third = await shown(); nb.keptClose = await name();
  check('control: with Pip typed in Create new Bot\'s name, a press in the name field leaves the dialog open',
    nb.open === 'new-bot-dialog' && nb.typed === 'Pip' && nb.field && nb.afterField === 'new-bot-dialog', nb);
  check('Cancel closes Create new Bot with the focus on New Bot, and the next open still holds the typed name, Pip',
    nb.cancel && nb.afterCancel === null && nb.focusCancel === 'button New Bot' && nb.again === 'new-bot-dialog' && nb.kept === 'Pip', nb);
  check('Close dialog closes Create new Bot with the focus on New Bot, and the next open still holds the typed name, Pip',
    nb.close && nb.afterClose === null && nb.focusClose === 'button New Bot' && nb.third === 'new-bot-dialog' && nb.keptClose === 'Pip', nb);

  // Get mobile (account menu > Get Grok Bot for mobile): Done, then open again and Close dialog.
  await fresh();
  const gm = { open: await openMobile() };
  gm.done = await clickOn('.overlay .mobile .mobile-pill.primary');
  gm.afterDone = await shown(); gm.focusDone = await focused();
  gm.again = await openMobile();
  gm.close = await clickOn('.overlay .mobile .mobile-close');
  gm.afterClose = await shown(); gm.focusClose = await focused();
  check('Done closes Get mobile with the focus on the account menu\'s button (control: the dialog was open)',
    gm.open === 'get-mobile' && gm.done && gm.afterDone === null && gm.focusDone.startsWith('button Open account menu'), gm);
  check('Close dialog closes Get mobile with the focus on the account menu\'s button (control: it was open again)',
    gm.again === 'get-mobile' && gm.close && gm.afterClose === null && gm.focusClose.startsWith('button Open account menu'), gm);
}
