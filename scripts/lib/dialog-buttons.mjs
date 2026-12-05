// The close buttons of Create new Bot (NewBotDialog.tsx: Cancel and Close dialog) and Get mobile
// (GetMobile.tsx: Done and Close dialog), each pressed with a real click. overlay-keys.mjs tries
// only Escape and an outside click on these two, so a dead Cancel or Done passed every gate. Each
// press closes its dialog and gives the focus back to its opener (overlays/index.tsx), and Create new
// Bot keeps what was typed for the next open (its draft), as Escape does. The page is the oracle
// scene (/gate/oracle-turn-1040), each dialog opened from its trigger.
export async function dialogButtons({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }) {
  // What has focus: "<role> <label>", with "(overlay)" when it is inside the open overlay, or "body".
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
  // The name field's words replaced by `text`, typed as a real input does.
  const typeName = async (text) => {
    await ev(() => { const f = document.querySelector('.overlay .new-bot-name'); f?.focus(); f?.select(); });
    await page.send('Input.insertText', { text }); await wait(150);
  };
  await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
  await until(async () => (await ev(() => !!document.querySelector('button[aria-label="New Bot"]'))), 15000, 'the oracle scene').catch(() => {});
  await ev(() => document.activeElement?.blur?.()); await wait(200);
  precondition('the oracle scene is up and no overlay is open', (await shown()) === null && (await ev(() => !!document.querySelector('button[aria-label="New Bot"]'))), { overlay: await shown() });

  // Create new Bot: Cancel, then Close dialog; a press in the name field is the control that a click
  // inside the dialog alone does not close it.
  const nb = {};
  await clickOn('button[aria-label="New Bot"]'); nb.open = await shown();
  await typeName('Pip'); nb.typed = await name();
  nb.cancel = await clickOn('.dialog.new-bot .dialog-foot .pill:not(.primary)');
  nb.afterCancel = await shown(); nb.focusCancel = await focused();
  await clickOn('button[aria-label="New Bot"]'); nb.again = await shown(); nb.keptCancel = await name();
  await clickOn('.dialog.new-bot .new-bot-name'); nb.inField = await shown();
  await typeName('Kit');
  nb.close = await clickOn('.dialog.new-bot .dialog-close');
  nb.afterClose = await shown(); nb.focusClose = await focused();
  await clickOn('button[aria-label="New Bot"]'); nb.keptClose = await name();
  check('Cancel closes Create new Bot with the focus on New Bot and the next open still holds the typed name, Pip; Close dialog does the same, holding Kit (control: a press in the name field keeps the dialog open)',
    nb.open === 'new-bot-dialog' && nb.typed === 'Pip' && nb.cancel && nb.afterCancel === null && nb.focusCancel === 'button New Bot' && nb.again === 'new-bot-dialog' && nb.keptCancel === 'Pip' && nb.inField === 'new-bot-dialog' && nb.close && nb.afterClose === null && nb.focusClose === 'button New Bot' && nb.keptClose === 'Kit', nb);
  await clickOn('.dialog.new-bot .dialog-close');

  // Get mobile (account menu > Get Grok Bot for mobile): Done, then Close dialog.
  const openMobile = async () => {
    await clickOn('button[aria-label^="Open account menu"]');
    await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Get Grok Bot for mobile'))?.setAttribute('data-test-mobile', ''));
    await clickOn('.overlay [data-test-mobile]');
    return shown();
  };
  const gm = { open: await openMobile() };
  gm.done = await clickOn('.mobile .mobile-pill.primary');
  gm.afterDone = await shown(); gm.focusDone = await focused();
  gm.again = await openMobile();
  gm.close = await clickOn('.mobile .mobile-close');
  gm.afterClose = await shown(); gm.focusClose = await focused();
  check('Done and Close dialog each close Get mobile with the focus on Open account menu (control: the dialog was open before each press)',
    gm.open === 'get-mobile' && gm.done && gm.afterDone === null && gm.focusDone.startsWith('button Open account menu') && gm.again === 'get-mobile' && gm.close && gm.afterClose === null && gm.focusClose.startsWith('button Open account menu'), gm);
}
