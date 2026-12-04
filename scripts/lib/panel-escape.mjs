// Escape closes the details panel as a press on the bot's name pill does (Grok 1.0.3, kept in
// parity/items/C1.json), with the focus in the transcript, in Prompt or in the panel; the pill opens
// it again (Shell.tsx). An Escape something already took (here the Library search) or an input
// method's Escape (isComposing) closes nothing more.
// Control: Escape with the Library search open closes only the search, the panel stays open.
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the panel open.
export async function panelEscape({ check, precondition, ev, open, base, until, key, wait }) {
  const look = () => ev(() => ({
    expanded: document.querySelector('button[aria-label="View conversation details"]')?.getAttribute('aria-expanded') ?? null,
    panel: document.querySelector('.app')?.getAttribute('data-panel') ?? null,
    field: !!document.querySelector('aside.details .details-head input[aria-label="Search"]'),
    focus: (() => { const f = document.activeElement; return f && f !== document.body ? `${f.tagName.toLowerCase()} ${f.getAttribute('aria-label') ?? f.className}`.trim() : null; })(),
  }));
  const isOpen = (l) => l.expanded === 'true' && l.panel === 'open';
  const isShut = (l) => l.expanded === 'false' && l.panel === 'closed';
  const settle = async (want) => { await until(async () => want(await look()), 3000, 'the panel').catch(() => {}); await wait(100); return look(); };
  const pill = () => ev(() => document.querySelector('button[aria-label="View conversation details"]')?.click());
  const focus = (sel) => ev((s) => { const e = document.querySelector(s); e?.focus(); return !!e && document.activeElement === e; }, sel);

  await open(`${base}/gate/oracle-turn-1040`);
  await until(async () => isOpen(await look()), 15000, 'the oracle scene').catch(() => {});
  const start = await look();
  precondition('the oracle scene is up with the details panel open', isOpen(start), start);

  // Control: the Library search takes its Escape; the panel stays open.
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
  await until(async () => (await ev(() => !!document.querySelector('aside.details .details-head button[aria-label="Search"]'))), 3000, 'Library\'s Search').catch(() => {});
  await ev(() => document.querySelector('aside.details .details-head button[aria-label="Search"]')?.click());
  const searching = await settle((l) => l.field);
  await key('Escape');
  const searched = await settle((l) => !l.field);
  check('control: Escape with the Library search open closes only the search; the panel stays open (the field was open and focused before)', searching.field && searching.focus === 'input Search' && !searched.field && isOpen(searched), { searching, searched });

  // An input method's Escape closes nothing (CDP cannot set isComposing; built in the page).
  await focus('.prompt');
  await ev(() => document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', isComposing: true, bubbles: true, cancelable: true })));
  await wait(300);
  const composing = await look();
  check('an Escape that ends an input method\'s word in Prompt leaves the panel open', isOpen(composing), composing);

  // Escape from each place the focus may be: Prompt, the transcript, the panel. The pill reopens it.
  for (const [where, sel] of [['Prompt', '.prompt'], ['the transcript', '[role=log][aria-label="Conversation transcript"]'], ['the panel', 'aside.details button[aria-label="Close"]']]) {
    const before = await look();
    const focused = await focus(sel);
    await key('Escape');
    const shut = await settle(isShut);
    check(`Escape with the focus in ${where} closes the details panel, as a press on the pill does (control: it was open and ${where} had the focus)`, isOpen(before) && focused && isShut(shut), { before, focused, shut });
    await pill();
    const back = await settle(isOpen);
    check(`after Escape from ${where} a press on the pill opens the panel again`, isOpen(back), back);
  }
}
