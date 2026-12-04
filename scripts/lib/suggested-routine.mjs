// Activity's Suggested card, by press and by keyboard. Create a routine has no page in BarkBot: a
// press keeps the panel and says 'Create a routine is not in BarkBot yet' in a polite status under
// the row (as the account menu's dead rows do). Hide takes away the card that holds its own button,
// so the focus moves to the Activity tab and stays in the panel. Before this, the press did nothing
// and Hide by keyboard dropped the focus to the page's body.
// The live page (/) against the stand-in Barkpark. Control: before the press there is no line.
const LINE = 'Create a routine is not in BarkBot yet';

export async function suggestedRoutine({ check, precondition, ev, open, base, page, click, key, wait, until, stub, host, freshStore }) {
  const look = () => ev(() => {
    const panel = document.querySelector('aside.details .tabpanel');
    const titles = [...(panel?.querySelectorAll('.section-title span') ?? [])].map((s) => s.textContent ?? '');
    const row = [...(panel?.querySelectorAll('button.row') ?? [])].find((b) => b.textContent.trim() === 'Create a routine');
    const status = row?.closest('li')?.querySelector('[role=status]');
    const a = document.activeElement;
    return {
      tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      titles,
      row: !!row,
      line: status?.textContent.trim() ?? null,
      live: status?.getAttribute('aria-live') ?? null,
      focus: a === document.body ? 'body' : a?.getAttribute('role') === 'tab' ? `tab ${a.textContent.trim()}` : a?.classList.contains('section-hide') ? 'hide' : a?.tagName ?? null,
      inPanel: !!a?.closest('aside.details'),
    };
  });
  const centre = (sel, text) => ev(([sel, text]) => {
    const b = [...document.querySelectorAll(sel)].find((e) => !text || e.textContent.trim() === text);
    if (!b) return null; const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];
  }, [sel, text]);
  const tab = async () => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await wait(30);
  };

  stub.hosts = host(true); stub.sessions = []; stub.rows = []; freshStore();
  await open(`${base}/`);
  await until(async () => (await look()).titles.includes('Computer'), 30000, 'the live page with its Activity cards').catch(() => {});
  await wait(300);
  const fresh = await look();
  precondition('the live page is up with Activity open and its Suggested card', fresh.tab === 'Activity' && fresh.titles[0] === 'Suggested' && fresh.row, fresh);
  check('control: before the press Create a routine has no not-in-BarkBot-yet line', fresh.line === null, fresh);

  // A press: the line shows in a polite status under the row, and the panel and card stay.
  const at = await centre('aside.details .tabpanel button.row', 'Create a routine');
  if (at) await click(...at);
  await until(async () => (await look()).line === LINE, 5000, 'the not-in-BarkBot-yet line').catch(() => {});
  const pressed = await look();
  check(`a press on Create a routine shows '${LINE}' in a polite status, and the panel and card stay`, pressed.line === LINE && pressed.live === 'polite' && pressed.tab === 'Activity' && pressed.titles[0] === 'Suggested', pressed);

  // Keyboard: from the Activity tab, Tab to Hide and Enter. The card goes; the focus is on the Activity tab.
  await ev(() => document.querySelector('aside.details [role=tab][aria-selected=true]')?.focus());
  for (let i = 0; i < 12 && (await look()).focus !== 'hide'; i++) await tab();
  const before = await look();
  precondition('Tab from the Activity tab reaches Hide on the Suggested card', before.focus === 'hide', before);
  await key('Enter');
  await until(async () => !(await look()).titles.includes('Suggested'), 5000, 'the Suggested card to go').catch(() => {});
  await wait(200);
  const hidden = await look();
  check('Hide by keyboard (Enter) takes the card away and the focus is on the Activity tab, inside the panel (not the page body)', !hidden.titles.includes('Suggested') && hidden.focus === 'tab Activity' && hidden.inPanel, { before, hidden });

  freshStore();
}
