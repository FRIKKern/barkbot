// What a person with only the keyboard met in the windows over the page, beside what overlay-keys, modal-tab and
// dialog-buttons hold:
// - Create new Bot: Create is off while it creates, and a button that is off loses the focus. Tab then found nothing (the
//   rest of the window is inert), and a Create that failed left the next Enter without a button. Now Tab goes to the
//   dialog's first control, and a Create that failed has the focus back, so Enter tries again.
// - Keyboard shortcuts: in a window too low for the whole list, Tab went round on Close dialog alone, and no key reached the
//   last rows. Now the list is a Tab stop, and End shows its foot.
// - Connect apps: Bot templates says that it opens a menu and whether it is open, and Down opens it, as it does Language.
// The Shell is mounted on its own (gate/behaviour.tsx) with a Create the rule fails or lands, as in overlay-keys.
// BARKBOT_SHOTS=<folder> saves hold-create-failed.png, hold-shortcuts-foot.png and hold-templates.png.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

export async function overlayHold({ check, precondition, ev, open, base, click, key, wait, until, windowFocus, page }) {
  const shot = async (name) => { if (!process.env.BARKBOT_SHOTS) return; const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(process.env.BARKBOT_SHOTS, `${name}.png`), Buffer.from(data, 'base64')); };
  const focused = () => ev(() => {
    const a = document.activeElement;
    return !a || a === document.body ? 'body' : `${a.getAttribute('role') ?? a.tagName.toLowerCase()} ${a.getAttribute('aria-label') ?? a.textContent.trim()}`;
  });
  const shown = () => ev(() => document.querySelector('.overlay')?.getAttribute('data-overlay') ?? null);
  const clickOn = async (sel) => {
    const at = await ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel);
    if (at) await click(...at);
    await wait(250);
  };
  const press = async (k) => { await key(k); await wait(200); };
  const fresh = async () => {
    await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
    await until(() => ev(() => !!document.querySelector('button[aria-label="New Bot"]')), 15000, 'the oracle scene').catch(() => {});
    await wait(200);
  };

  // Create new Bot: Create pressed by Enter three times: it fails, fails again, then lands.
  await fresh();
  await ev(async () => {
    const m = await import('/src/gate/behaviour.tsx');
    document.body.innerHTML = '<div id="t"></div>'; window.__made = 0;
    m.mount(document.getElementById('t'), undefined, {}, () => new Promise((land, fail) => { window.__made++; window.__land = land; window.__fail = () => fail(new Error('no room')); }));
  });
  await wait(300);
  await clickOn('button[aria-label="New Bot"]');
  await ev(() => document.querySelector('.new-bot-name')?.focus());
  await page.send('Input.insertText', { text: 'Pip' }); await wait(150);
  const onCreate = async () => { await ev(() => document.querySelector('.dialog.new-bot .pill.primary')?.focus()); return focused(); };
  const word = () => ev(() => document.querySelector('.dialog.new-bot .pill.primary')?.textContent.trim() ?? null);
  const fails = async () => { await ev(() => window.__fail?.()); await until(async () => (await word()) === 'Create', 3000, 'the refusal').catch(() => {}); await wait(200); };
  const nb = { before: await onCreate() };
  await press('Enter');
  nb.creating = await word(); nb.off = await focused();
  precondition('Create new Bot reads Creating… after Enter on Create', nb.before === 'button Create' && nb.creating === 'Creating…', nb);
  await press('Tab'); nb.tab = await focused();
  check('Create new Bot: while it creates, Tab goes to Close dialog, not out of the dialog', nb.tab === 'button Close dialog', nb);
  await fails(); nb.stays = await focused();
  check('control: the focus moved to Close dialog while it created stays there when Create fails', nb.stays === 'button Close dialog', nb);

  const again = { before: await onCreate() };
  await press('Enter'); again.creating = await word();
  await fails();
  again.failed = await focused(); again.says = await ev(() => document.querySelector('.dialog.new-bot [role=alert]')?.textContent ?? null);
  await shot('hold-create-failed');
  await press('Enter'); again.made = await ev(() => window.__made); again.word = await word();
  check('Create new Bot: a Create that failed has the focus back, and Enter tries again',
    again.before === 'button Create' && again.creating === 'Creating…' && again.failed === 'button Create' && /no room/.test(again.says ?? '') && again.made === 3 && again.word === 'Creating…', again);
  // Landed, so that no half-made bot is left in the browser for the rules after this one.
  await ev(() => window.__land?.()); await wait(300);
  const landed = { shown: await shown(), focus: await focused() };
  check('control: a Create that lands closes the dialog, the focus on New Bot', landed.shown === null && landed.focus === 'button New Bot', landed);

  // Keyboard shortcuts in a window too low for the whole list.
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height: 520, deviceScaleFactor: 0, mobile: false });
    await fresh();
    for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: '/', code: 'Slash', windowsVirtualKeyCode: 191, modifiers: 4 });
    await until(async () => (await shown()) === 'shortcuts', 3000, 'Keyboard shortcuts').catch(() => {}); await wait(200);
    const list = () => ev(() => { const b = document.querySelector('.shortcuts-body'); return b && { top: Math.round(b.scrollTop), most: b.scrollHeight - b.clientHeight }; });
    const ks = { shown: await shown(), start: await list() };
    precondition('Keyboard shortcuts is open in a window 520 high, its list longer than its room and at its top', ks.shown === 'shortcuts' && ks.start?.top === 0 && ks.start.most > 40, ks);
    await press('Tab'); ks.first = await focused();
    await press('Tab'); ks.second = await focused();
    await press('End');
    await until(async () => { const l = await list(); return l.top >= l.most - 1; }, 2000, 'the foot of the list').catch(() => {});
    ks.end = await list();
    await shot('hold-shortcuts-foot');
    await press('Tab'); ks.round = await focused();
    check('Keyboard shortcuts: Tab goes from Close dialog to the list, End shows its foot, and Tab goes round to Close dialog',
      ks.first === 'button Close dialog' && ks.second === 'region List of shortcuts' && ks.end.top >= ks.end.most - 1 && ks.round === 'button Close dialog', ks);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }

  // Connect apps: Bot templates.
  await fresh();
  await clickOn('button[aria-label="Connect apps"]');
  const says = () => ev(() => { const b = document.querySelector('.ca-templates'); return b && `${b.getAttribute('aria-haspopup')} ${b.getAttribute('aria-expanded')}`; });
  await ev(() => document.querySelector('.ca-templates')?.focus());
  const bt = { shown: await shown(), on: await focused(), shut: await says() };
  await press('ArrowDown'); bt.row = await focused(); bt.open = await says();
  await shot('hold-templates');
  await press('Escape'); bt.back = await focused(); bt.after = await says(); bt.still = await shown();
  check('Connect apps: Bot templates says it opens a menu, Down opens it on its first row and it says so; Escape closes the list only, the focus back on Bot templates',
    bt.shown === 'connect-apps' && bt.on === 'button Bot templates' && bt.shut === 'menu false' && bt.row.startsWith('menuitem Planner') && bt.open === 'menu true'
    && bt.back === 'button Bot templates' && bt.after === 'menu false' && bt.still === 'connect-apps', bt);
}
