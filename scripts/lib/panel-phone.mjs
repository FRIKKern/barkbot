// On a phone-width window (under 600) --panel (styles/base.css) is 0 or less, so a press on the pill
// used to flip aria-expanded with nothing drawn. The opened panel is a sheet over the whole
// conversation there (styles/mobile.css): Activity and Close visible, the conversation's column the
// same width behind it, and Close hides it again.
// The keyboard is in the sheet, not under it (Shell.tsx sheet): on its Close as it opens, through all of it with Tab and never on what it
// covers, and on the name again as it closes. Before, it stayed on the covered name, and Tab went on through the covered conversation.
// The list of bots shut over the sheet: its Close has the keyboard. The window made wide with the sheet open and the wide panel closed: the name has it.
// Control: at 800 the panel is drawn beside the conversation, 288 wide (oracle-main-800), and Tab does go through the conversation.
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the panel open.
export async function panelPhone({ check, precondition, ev, open, base, click, wait, until, page }) {
  const size = (width) => page.send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 0, mobile: false });
  const look = () => ev(() => {
    const seen = (el) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return getComputedStyle(el).visibility === 'visible' && r.width > 0 && r.height > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
    };
    const d = document.querySelector('aside.details');
    const pill = document.querySelector('button[aria-label="View conversation details"]');
    const close = d?.querySelector('button[aria-label="Close"]');
    const activity = [...(d?.querySelectorAll('[role=tab]') ?? [])].find((t) => t.textContent.trim() === 'Activity');
    const convo = document.querySelector('main.convo')?.getBoundingClientRect();
    const r = d?.getBoundingClientRect();
    const p = pill?.getBoundingClientRect();
    const c = close?.getBoundingClientRect();
    return { width: r ? Math.round(r.width) : null, shown: d ? getComputedStyle(d).visibility === 'visible' : null, inert: d ? d.inert : null, expanded: pill?.getAttribute('aria-expanded') ?? null, activity: seen(activity), close: seen(close), convo: convo ? Math.round(convo.width) : null, pill: p ? [p.x + p.width / 2, p.y + p.height / 2] : null, closeAt: c ? [c.x + c.width / 2, c.y + c.height / 2] : null };
  });
  const settle = async (want) => { await until(async () => want(await look()), 3000, 'the panel').catch(() => {}); await wait(350); return look(); };
  // Where the keyboard is: in the conversation, in the panel (and on its last stop there), or on neither; and what it is on.
  const stop = () => ev(() => {
    const a = document.activeElement, panel = document.querySelector('aside.details');
    const all = [...panel.querySelectorAll('button, a[href], input, [tabindex]')].filter((x) => x.tabIndex >= 0 && !x.disabled && x.getClientRects().length > 0);
    return { in: a?.closest('main.convo') ? 'conversation' : panel.contains(a) ? 'panel' : 'neither', on: a?.getAttribute('aria-label') ?? a?.textContent?.trim().slice(0, 30) ?? null, last: a === all.at(-1) };
  });
  // Tab pressed `n` times, and where each took the keyboard.
  const tabs = async (n) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
      out.push(await stop());
    }
    return out;
  };

  try {
    await size(800);
    await open(`${base}/gate/oracle-turn-1040`);
    await until(async () => (await look()).pill !== null, 15000, 'the oracle scene').catch(() => {});
    const at800 = await settle((l) => l.width === 288);
    precondition('the oracle scene is up at 800 with the pill', at800.pill !== null, at800);
    check('control: at 800 the panel is drawn beside the conversation, 288 wide (oracle-main-800)', at800.shown && at800.width === 288 && at800.expanded === 'true', at800);
    await ev(() => document.querySelector('button[aria-label="View conversation details"]').focus());
    const beside = await tabs(2);
    check('control: at 800 Tab from the name goes on in the conversation, which nothing covers', beside.every((s) => s.in === 'conversation'), beside);

    await size(390);
    const shut = await settle((l) => l.expanded === 'false');
    precondition('at 390 the panel starts closed and the pill is on the page', shut.expanded === 'false' && shut.pill !== null, shut);

    await click(...shut.pill);
    const opened = await settle((l) => l.expanded === 'true' && l.width >= 380);
    check('at 390x800 a press on View conversation details shows the panel at least 380 wide, open and not inert', opened.shown && opened.width >= 380 && opened.expanded === 'true' && opened.inert === false, opened);
    check('the phone sheet shows its Activity tab and its Close inside the window', opened.activity && opened.close, opened);
    check('the conversation behind the sheet keeps its width', opened.convo === shut.convo, { before: shut.convo, after: opened.convo });

    // As many Tabs as take the keyboard past the sheet's last stop, wherever it began, and three more.
    const first = await stop(), walk = [];
    for (let i = 0; i < 40 && walk.findIndex((s) => s.last) < 0; i++) walk.push(...(await tabs(1)));
    walk.push(...(await tabs(3)));
    check('the sheet open, the keyboard is on its Close, not on the name under it', first.in === 'panel' && first.on === 'Close', first);
    check('Tab goes through the sheet to its last stop and three on, and is never in the conversation it covers',
      walk.some((s) => s.last) && walk.length >= 6 && walk.every((s) => s.in !== 'conversation'), { first, walk });

    if (opened.closeAt) await click(...opened.closeAt);
    const closed = await settle((l) => l.expanded === 'false');
    check('Close hides the phone sheet again', !closed.shown && closed.width === 0 && closed.expanded === 'false', closed);
    const back = await stop();
    check('the sheet closed, the keyboard is on the name that opened it, and Tab goes on in the conversation', back.on === 'View conversation details' && (await tabs(1))[0].in === 'conversation', back);

    // The list opened with Bots, the sheet by Command+\ over it, then Escape, which shuts the list first.
    const press = async (k) => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, ...k }); };
    const list = () => ev(() => document.querySelector('.convo-head button.rail-toggle')?.getAttribute('aria-expanded') ?? null);
    const inList = () => ev(() => !!document.activeElement?.closest('aside.rail'));
    const bots = await ev(() => { const r = document.querySelector('.convo-head button.rail-toggle')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    if (bots) await click(...bots);
    await until(inList, 3000, 'the list of bots').catch(() => {});
    await press({ key: '\\', code: 'Backslash', windowsVirtualKeyCode: 220, modifiers: 4 });
    const both = { ...(await settle((l) => l.expanded === 'true')), list: await list(), inList: await inList() };
    precondition('at 390 the list of bots and the sheet are both open, the keyboard in the list', both.expanded === 'true' && both.list === 'true' && both.inList, both);
    await press({ key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await until(async () => (await list()) === 'false', 3000, 'the list shut').catch(() => {});
    await wait(450); // the list slides out, and is hidden after it
    const over = { list: await list(), sheet: (await look()).expanded, ...(await stop()) };
    check('Escape shuts the list first, and the keyboard is on Close in the sheet still open', over.list === 'false' && over.sheet === 'true' && over.in === 'panel' && over.on === 'Close', over);

    // The wide panel closed by the person, the sheet opened at 390, then the window made wide again.
    await size(800);
    const wide = await settle((l) => l.width === 288);
    if (wide.closeAt) await click(...wide.closeAt);
    const none = await settle((l) => l.expanded === 'false');
    await size(390);
    await settle((l) => l.expanded === 'false');
    const name = (await look()).pill;
    if (name) await click(...name);
    const again = { ...(await settle((l) => l.expanded === 'true')), ...(await stop()) };
    precondition('the wide panel is closed, and the sheet opened at 390 has the keyboard', none.expanded === 'false' && again.expanded === 'true' && again.in === 'panel', { none, again });
    await size(800);
    const wider = { ...(await settle((l) => l.expanded === 'false')), ...(await stop()) };
    check('the window made wide, where the panel is closed: the keyboard is on the name, not nowhere', wider.expanded === 'false' && wider.on === 'View conversation details', wider);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
