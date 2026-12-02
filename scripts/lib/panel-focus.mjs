// Closing the details panel from inside it puts the focus on the bot's name pill (Shell.tsx
// closePanel), where the panel opens again; without it the panel turns inert and the focus falls to
// the body, so the next Tab starts at the rail. An Escape with the focus outside the panel leaves it.
// Control: Escape from the transcript closes the panel and the focus stays on the transcript.
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the panel open.
export async function panelFocus({ check, precondition, ev, open, base, until, key, wait }) {
  const PILL = 'button[aria-label="View conversation details"]';
  const look = () => ev((pill) => ({
    expanded: document.querySelector(pill)?.getAttribute('aria-expanded') ?? null,
    panel: document.querySelector('.app')?.getAttribute('data-panel') ?? null,
    onPill: document.activeElement === document.querySelector(pill),
    onLog: document.activeElement?.matches('[role=log][aria-label="Conversation transcript"]') ?? false,
    focus: (() => { const f = document.activeElement; return f && f !== document.body ? `${f.tagName.toLowerCase()} ${f.getAttribute('aria-label') ?? f.textContent.trim().slice(0, 20)}`.trim() : null; })(),
  }), PILL);
  const isOpen = (l) => l.expanded === 'true' && l.panel === 'open';
  const isShut = (l) => l.expanded === 'false' && l.panel === 'closed';
  const settle = async (want) => { await until(async () => want(await look()), 3000, 'the panel').catch(() => {}); await wait(100); return look(); };
  const reopen = async () => { await ev((p) => document.querySelector(p)?.click(), PILL); return settle(isOpen); };
  const focus = (sel) => ev((s) => { const e = document.querySelector(s); e?.focus(); return !!e && document.activeElement === e; }, sel);
  const focusTab = (name) => ev((n) => { const t = [...document.querySelectorAll('aside.details [role=tab]')].find((x) => x.textContent.trim() === n); t?.focus(); return !!t && document.activeElement === t; }, name);

  await open(`${base}/gate/oracle-turn-1040`);
  await until(async () => isOpen(await look()), 15000, 'the oracle scene').catch(() => {});
  const start = await look();
  precondition('the oracle scene is up with the details panel open', isOpen(start), start);

  // Escape with the focus on the Library tab.
  const onTab = await focusTab('Library');
  await key('Escape');
  const tabShut = await settle((l) => isShut(l) && l.onPill);
  check('with the focus on the Library tab, Escape closes the panel and the focus is on View conversation details (control: the tab had the focus)', onTab && isShut(tabShut) && tabShut.onPill, { onTab, tabShut });

  // Close pressed from the keyboard (Enter on it).
  await reopen();
  const onClose = await focus('aside.details button[aria-label="Close"]');
  await key('Enter');
  const closeShut = await settle((l) => isShut(l) && l.onPill);
  check('Close pressed from the keyboard closes the panel and the focus is on View conversation details (control: Close had the focus)', onClose && isShut(closeShut) && closeShut.onPill, { onClose, closeShut });

  // Control: Escape from the transcript leaves the focus on the transcript.
  const again = await reopen();
  const onLog = await focus('[role=log][aria-label="Conversation transcript"]');
  await key('Escape');
  const logShut = await settle(isShut);
  check('control: Escape from the transcript closes the panel and leaves the focus on the transcript', isOpen(again) && onLog && isShut(logShut) && logShut.onLog && !logShut.onPill, { again, onLog, logShut });
}
