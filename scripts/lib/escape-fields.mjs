// Escape in a field outside the away card or the find bar does only that field's work
// (components/takeEscape.ts). Before, both took every Escape in a window capture listener and the
// field's own handler still ran: one Escape in the Library search closed the search and the card, or
// the search and the bar. Now: with While you were away up, Escape in the Library search closes the
// search and the card stays; with the find bar open, the same Escape keeps the bar.
// Controls: Escape on the card's Dismiss still closes the card; Escape in the find field still closes
// the bar; Escape in Prompt (which takes none) still closes the bar, and the details panel stays.
// The card comes up as in away-card.mjs (document.hasFocus stubbed, Date.now skewed by 130 s);
// `first` is open. It leaves the page's clock as found.
export async function escapeFields({ check, precondition, ev, open, base, until, wait, live, flip, page, key, first, second }) {
  const read = () => ev(() => {
    const a = document.activeElement;
    return {
      card: !!document.querySelector('.away'),
      bar: !!document.querySelector('.find-bar'),
      search: !!document.querySelector('aside.details .details-head input[aria-label="Search"]'),
      panel: document.querySelector('.app')?.getAttribute('data-panel') ?? null,
      focus: a && a !== document.body ? `${a.tagName.toLowerCase()} ${a.getAttribute('aria-label') ?? a.className}`.trim() : null,
    };
  });
  const settle = async (ok, what) => { await until(async () => ok(await read()), 3000, what).catch(() => {}); await wait(150); return read(); };
  const escape = async () => { await key('Escape'); await wait(200); };
  // Library's Search pressed and zz typed: the field open with the focus in it.
  const search = async () => {
    if ((await read()).panel !== 'open') await ev(() => document.querySelector('button[aria-label="View conversation details"]')?.click());
    await until(async () => (await read()).panel === 'open', 3000, 'the details panel').catch(() => {});
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
    await until(async () => (await ev(() => !!document.querySelector('aside.details .details-head button[aria-label="Search"]'))), 3000, "Library's Search").catch(() => {});
    await ev(() => document.querySelector('aside.details .details-head button[aria-label="Search"]')?.click());
    await settle((r) => r.focus === 'input Search', 'the search field focused');
    await page.send('Input.insertText', { text: 'zz' });
    await wait(30);
    return read();
  };
  const modifiers = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2;
  const findBar = async () => {
    await ev(() => document.querySelector('.prompt')?.focus());
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers });
    return settle((r) => r.bar && r.focus === 'input Find in conversation', 'the find bar');
  };
  // Away 2 min while the second bot ends a turn: the card comes up naming it.
  const cardUp = async () => {
    await ev(() => { window.__focused = false; window.dispatchEvent(new Event('blur')); });
    flip(second.session, 'working');
    await until(async () => (await live()).tiles.includes(`${second.name}, Working`), 5000, `${second.name}'s Working`).catch(() => {});
    flip(second.session, 'idle');
    await until(async () => !(await live()).tiles.includes(`${second.name}, Working`), 5000, `${second.name}'s turn to end`).catch(() => {});
    await wait(300);
    await ev(() => { window.__skew += 130000; window.__focused = true; window.dispatchEvent(new Event('focus')); });
    return settle((r) => r.card, 'the away card');
  };
  try {
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
    await wait(1000);
    precondition(`${first.name}'s page is open`, (await live()).header === first.name, { header: (await live()).header });
    await ev(() => {
      window.__focused = true;
      document.hasFocus = () => window.__focused;
      if (!window.__realNow) { window.__realNow = Date.now.bind(Date); Date.now = () => window.__realNow() + (window.__skew ?? 0); }
      window.__skew = 0;
      window.dispatchEvent(new Event('focus'));
    });

    const up = await cardUp();
    precondition(`away 2 min while ${second.name} ends a turn, While you were away is up`, up.card, up);
    const typed = await search();
    await escape();
    const afterSearch = await settle((r) => !r.search, 'the search to close');
    check('with While you were away up, Escape in the Library search (zz typed) closes the search and the card stays',
      typed.card && typed.search && typed.focus === 'input Search' && !afterSearch.search && afterSearch.card, { typed, afterSearch });
    await ev(() => document.querySelector('.away-dismiss')?.focus());
    const onDismiss = await read();
    await escape();
    const dismissed = await settle((r) => !r.card, 'the card to go');
    check("control: Escape with the focus on the card's Dismiss still closes the card",
      onDismiss.card && onDismiss.focus === 'button away-dismiss' && !dismissed.card, { onDismiss, dismissed });

    const opened = await findBar();
    precondition('Command+F from Prompt opens the find bar with the focus in its field', opened.bar, opened);
    const typedBar = await search();
    await escape();
    const keptBar = await settle((r) => !r.search, 'the search to close');
    check('with the find bar open, Escape in the Library search (zz typed) closes the search and the bar stays',
      typedBar.bar && typedBar.search && typedBar.focus === 'input Search' && !keptBar.search && keptBar.bar, { typedBar, keptBar });
    await ev(() => document.querySelector('.find-field')?.focus());
    await escape();
    const byField = await settle((r) => !r.bar, 'the bar to close');
    check('control: Escape in the find field still closes the bar', keptBar.bar && !byField.bar, { byField });

    await findBar();
    await ev(() => document.querySelector('.prompt')?.focus());
    const inPrompt = await read();
    await escape();
    const byPrompt = await settle((r) => !r.bar, 'the bar to close');
    check('control: with the find bar open, Escape in Prompt (which takes none) still closes the bar, and the details panel stays open',
      inPrompt.bar && inPrompt.panel === 'open' && !byPrompt.bar && byPrompt.panel === 'open', { inPrompt, byPrompt });
  } catch (e) {
    check('the escape-fields checks ran to their end', false, String(e));
  } finally {
    await ev(() => { if (window.__realNow) Date.now = window.__realNow; delete window.__realNow; delete document.hasFocus; }).catch(() => {});
  }
}
