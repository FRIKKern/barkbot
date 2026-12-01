// Find in the conversation (app/src/components/FindBar.tsx): Command+F (Ctrl+F off a Mac) opens the
// find bar; typing marks every match, case-insensitive, "1 of 3"; Enter steps to the next with its
// bubble scrolled into view; Escape closes the bar, clears the marks and is taken, so the details
// panel stays open. Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export async function findBar({ check, precondition, ev, open, base, until, key, page, wait, stub }) {
  // The three matches sit far apart, so the second is out of view until a step brings it.
  const filler = Array.from({ length: 40 }, () => 'The river runs on past the hill.').join('\n\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'tell me about the oak' },
    { seq: 2, role: 'assistant', source_markdown: `Slowly.\n\n${filler}` },
    { seq: 3, role: 'user', source_markdown: 'and the Oak leaves?' },
    { seq: 4, role: 'assistant', source_markdown: `${filler}\n\nOAK leaves fall in autumn.` },
  ];
  await open(`${base}/`);
  const look = () => ev(() => {
    const log = document.querySelector('main.convo > [role=log]');
    const turns = [...document.querySelectorAll('main.convo .turn')];
    const hl = typeof CSS !== 'undefined' && CSS.highlights;
    const cur = hl?.get('find-current');
    const range = cur ? [...cur][0] : null;
    const turn = range?.startContainer.parentElement?.closest('.turn');
    const seen = (el) => { if (!el || !log) return false; const a = el.getBoundingClientRect(), b = log.getBoundingClientRect(); return a.bottom > b.top && a.top < b.bottom; };
    const field = document.querySelector('.find-bar input[aria-label="Find in conversation"]');
    return {
      bubbles: document.querySelectorAll('.bubble').length,
      bar: !!document.querySelector('.find-bar'),
      focused: !!field && document.activeElement === field,
      count: document.querySelector('.find-bar .find-count')?.textContent ?? null,
      marks: hl?.get('find-match')?.size ?? null,
      current: range ? range.toString() : null,
      currentTurn: turn ? turns.indexOf(turn) : -1,
      currentSeen: seen(turn),
      thirdSeen: seen(turns[2]),
      panel: document.querySelector('.app')?.getAttribute('data-panel') ?? null,
    };
  });
  await until(async () => (await look()).bubbles === 4, 30000, 'the stored conversation').catch(() => {});
  if ((await look()).panel !== 'open') await ev(() => document.querySelector('button[aria-label="View conversation details"]')?.click());
  await until(async () => (await look()).panel === 'open', 3000, 'the details panel').catch(() => {});
  const start = await look();
  precondition('the live page shows the four stored messages with the details panel open and no find bar', start.bubbles === 4 && start.panel === 'open' && !start.bar, start);

  // Command+F as the keyboard gives it: Meta on a Mac, Ctrl elsewhere (CDP modifiers 4 and 2).
  const mac = await ev(() => /Mac|iPhone|iPad/.test(navigator.platform));
  await ev(() => document.querySelector('main.convo > [role=log]')?.focus());
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers: mac ? 4 : 2 });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers: mac ? 4 : 2 });
  await until(async () => (await look()).focused, 3000, 'the find field').catch(() => {});
  const opened = await look();
  await page.send('Input.insertText', { text: 'oak' });
  await until(async () => (await look()).count === '1 of 3', 3000, '1 of 3').catch(() => {});
  const typed = await look();
  check('Command+F opens the find bar with the focus in its field; typing oak over a conversation holding oak, Oak and OAK shows 1 of 3, marks all three and makes the first current',
    opened.bar && opened.focused && typed.count === '1 of 3' && typed.marks === 3 && typed.current === 'oak' && typed.currentTurn === 0 && typed.currentSeen && !typed.thirdSeen, { opened, typed });

  await key('Enter');
  await until(async () => (await look()).count === '2 of 3', 3000, '2 of 3').catch(() => {});
  await wait(100);
  const stepped = await look();
  check('Enter steps to 2 of 3 and scrolls that bubble into view (control: it was out of view at 1 of 3)',
    stepped.count === '2 of 3' && stepped.current === 'Oak' && stepped.currentTurn === 2 && stepped.currentSeen && !typed.thirdSeen, { typed, stepped });

  await key('Escape');
  await until(async () => !(await look()).bar, 3000, 'the bar to close').catch(() => {});
  await wait(300);
  const closed = await look();
  check('Escape in the find bar closes it and clears the marks; the details panel stays open',
    !closed.bar && !closed.marks && closed.panel === 'open', { closed });
  stub.rows = [];
}
