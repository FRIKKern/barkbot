// Activity's Suggested card: Create a routine has no page in BarkBot, so a press says so in one polite
// status line under the row and the panel stays (before this a press did nothing). Hide takes away the
// section that holds its own button, so it gives the focus to the Activity tab (before this the focus
// fell to the page and a keyboard user was thrown out of the panel).
// The live page (/) against the stand-in Barkpark, where Hide is wired. Control: before the press
// there is no line, and Tab from the Activity tab lands on Hide.
const TAB = { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 };

export async function suggestedRoutine({ check, precondition, ev, open, base, page, wait, until, key, stub, host, freshStore }) {
  const look = () => ev(() => {
    const aside = document.querySelector('aside.details');
    const sections = [...document.querySelectorAll('aside.details .tabpanel .section')];
    const titles = sections.map((s) => s.querySelector('.section-title span')?.textContent ?? '');
    const row = [...document.querySelectorAll('aside.details .tabpanel .row')].find((b) => b.textContent.trim() === 'Create a routine');
    const note = row?.closest('li')?.querySelector('[role=status]');
    const f = document.activeElement;
    return {
      tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      titles,
      open: !!aside && !aside.hasAttribute('inert'),
      note: note ? { text: note.textContent.trim(), live: note.getAttribute('aria-live') } : null,
      rowName: row ? row.textContent.trim() : null,
      focus: f === document.body ? 'body' : (f?.getAttribute('role') === 'tab' ? `tab ${f.textContent.trim()}` : f?.textContent.trim() ?? null),
      inPanel: !!aside && aside.contains(f),
    };
  });
  const tab = async () => { await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...TAB }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...TAB }); await wait(60); };

  stub.hosts = host(true); stub.sessions = []; stub.rows = []; freshStore();
  await open(`${base}/`);
  await until(async () => (await look()).titles.includes('Suggested'), 30000, 'the live page with its Suggested card').catch(() => {});
  await wait(300);
  const start = await look();
  precondition('the live page is up with Activity open and its Suggested card holding Create a routine', start.tab === 'Activity' && start.open && start.titles.includes('Suggested') && start.rowName === 'Create a routine', start);
  check('control: before any press, Create a routine has no status line under it', start.note === null, start);

  // A press on Create a routine: one polite line says it is not in BarkBot yet; the panel stays.
  await ev(() => [...document.querySelectorAll('aside.details .tabpanel .row')].find((b) => b.textContent.trim() === 'Create a routine')?.click());
  await until(async () => (await look()).note !== null, 3000, 'the line under Create a routine').catch(() => {});
  const pressed = await look();
  check('a press on Create a routine says "Create a routine is not in BarkBot yet" in a polite status under the row, and the panel stays on Activity with the card', pressed.note?.text === 'Create a routine is not in BarkBot yet' && pressed.note?.live === 'polite' && pressed.open && pressed.tab === 'Activity' && pressed.titles.includes('Suggested') && pressed.rowName === 'Create a routine', pressed);

  // Tab from the Activity tab to Hide, Enter: the card goes and the focus is on the Activity tab.
  await ev(() => document.querySelector('aside.details [role=tab][aria-selected=true]')?.focus());
  await tab();
  const onHide = await look();
  check('control: Tab from the Activity tab puts the focus on Hide, in the panel', onHide.focus === 'Hide' && onHide.inPanel, onHide);
  await key('Enter');
  await until(async () => !(await look()).titles.includes('Suggested'), 5000, 'the Suggested card to go').catch(() => {});
  await wait(200);
  const hidden = await look();
  check('Enter on Hide takes the Suggested card away and the focus is on the Activity tab, not the page', !hidden.titles.includes('Suggested') && hidden.focus === 'tab Activity' && hidden.inPanel, hidden);

  freshStore();
}
