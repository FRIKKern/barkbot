// The close buttons of Create new Bot and Get mobile, pressed with a real click. overlay-keys.mjs
// drives only Escape and an outside click on these two; nothing pressed Cancel or Close dialog
// (NewBotDialog.tsx) or Done and Close dialog (GetMobile.tsx), so a dead one would ship unnoticed.
// Each closes the dialog and gives focus back to what opened it (overlays/index.tsx: close(true)).
// Create new Bot keeps a half-made bot for the page's life (NewBotDialog.tsx draft), so the next
// open still holds the typed name. Controls: a press inside each dialog (the name field, Get
// mobile's heading) leaves it open.
// The page is the oracle scene (/gate/oracle-turn-1040), as overlay-keys.mjs: the real Shell,
// overlays opened from their triggers, nothing held open by the scene.
export async function dialogButtons({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }) {
  // What has focus: "<role> <label>", with "(overlay)" when it is inside the open overlay, or "body".
  const focused = () => ev(() => {
    const a = document.activeElement;
    if (!a || a === document.body) return 'body';
    const role = a.getAttribute('role') || (a.tagName === 'INPUT' ? 'input' : a.tagName.toLowerCase());
    return `${role} ${a.getAttribute('aria-label') || a.textContent.trim()}${a.closest('.overlay') ? ' (overlay)' : ''}`;
  });
  const shown = () => ev(() => document.querySelector('.overlay')?.getAttribute('data-overlay') ?? null);
  const nameIn = () => ev(() => document.querySelector('.overlay .new-bot-name')?.value ?? null);
  // A real click at the middle of the first element the selector finds.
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
  const newBot = async () => { await clickOn('button[aria-label="New Bot"]'); return { shown: await shown(), name: await nameIn() }; };
  const getMobile = async () => {
    await clickOn('button[aria-label^="Open account menu"]');
    await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Get Grok Bot for mobile'))?.setAttribute('data-test-mobile', ''));
    await clickOn('.overlay [data-test-mobile]');
    return shown();
  };

  // Create new Bot: type a name, a press in the name field (control), then Cancel; open again, then Close dialog.
  await fresh();
  precondition('the oracle scene is up, no overlay is open and nothing has focus', (await shown()) === null && (await focused()) === 'body', { overlay: await shown(), focus: await focused() });
  const nb = { open: await newBot() };
  await ev(() => document.querySelector('.overlay .new-bot-name')?.focus());
  await page.send('Input.insertText', { text: 'Pip' }); await wait(150);
  nb.typed = await nameIn();
  await clickOn('.overlay .new-bot-name'); nb.press = await shown();
  nb.cancel = await clickOn('.dialog.new-bot .dialog-foot .pill:not(.primary)');
  nb.afterCancel = await shown(); nb.focusCancel = await focused();
  nb.again = await newBot();
  nb.close = await clickOn('.dialog.new-bot .dialog-close');
  nb.afterClose = await shown(); nb.focusClose = await focused();
  nb.third = await newBot();
  check('Create new Bot: Cancel closes it with the focus on New Bot and the next open still holds the typed name; Close dialog does the same (control: a press in the name field kept it open)',
    nb.open.shown === 'new-bot-dialog' && nb.open.name === '' && nb.typed === 'Pip' && nb.press === 'new-bot-dialog'
    && nb.cancel && nb.afterCancel === null && nb.focusCancel === 'button New Bot'
    && nb.again.shown === 'new-bot-dialog' && nb.again.name === 'Pip'
    && nb.close && nb.afterClose === null && nb.focusClose === 'button New Bot'
    && nb.third.shown === 'new-bot-dialog' && nb.third.name === 'Pip', nb);

  // Get mobile (account menu > Get Grok Bot for mobile): a press on its heading (control), then Done;
  // open again, then Close dialog. Focus goes back to the account menu's button, as on Escape.
  await fresh();
  const gm = { open: await getMobile() };
  await clickOn('.overlay .mobile h2'); gm.press = await shown();
  gm.done = await clickOn('.overlay .mobile-pill.primary');
  gm.afterDone = await shown(); gm.focusDone = await focused();
  gm.again = await getMobile();
  gm.close = await clickOn('.overlay .mobile-close');
  gm.afterClose = await shown(); gm.focusClose = await focused();
  check('Get mobile: Done closes it with the focus on Open account menu; Close dialog does the same (control: a press on its heading kept it open)',
    gm.open === 'get-mobile' && gm.press === 'get-mobile'
    && gm.done && gm.afterDone === null && gm.focusDone.startsWith('button Open account menu')
    && gm.again === 'get-mobile'
    && gm.close && gm.afterClose === null && gm.focusClose.startsWith('button Open account menu'), gm);
}
