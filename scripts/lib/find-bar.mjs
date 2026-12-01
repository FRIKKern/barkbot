// Find in the conversation (app/src/components/FindBar.tsx): Command+F (Ctrl+F off a Mac) opens a
// bar over the transcript; typing marks every match, the first current and in view, with "1 of 3";
// Enter steps to the next one and scrolls its bubble into view; Escape closes the bar, clears the
// marks and is taken, so the details panel stays open.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export async function findBar({ check, precondition, ev, open, base, until, wait, stub, page, key }) {
  // Long bubbles between the matches, so the second one starts out of view.
  const filler = Array.from({ length: 60 }, (_, i) => `line ${i + 1}`).join('\n\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'is the oak tall?' },
    { seq: 2, role: 'assistant', source_markdown: `${filler}\n\nAn Oak can be.` },
    { seq: 3, role: 'user', source_markdown: filler },
    { seq: 4, role: 'assistant', source_markdown: `${filler}\n\nthe last OAK` },
  ];
  const look = () => ev(() => {
    const log = document.querySelector('[role=log][aria-label="Conversation transcript"]');
    const cur = globalThis.CSS?.highlights?.get('find-current');
    const r = cur ? [...cur][0] : null;
    const turn = r?.startContainer.parentElement?.closest('.turn') ?? null;
    const box = log?.getBoundingClientRect();
    const t = turn?.getBoundingClientRect();
    return {
      bubbles: document.querySelectorAll('.turn .bubble-text').length,
      bar: !!document.querySelector('.find-bar'),
      focused: document.activeElement?.classList.contains('find-field') ?? false,
      count: document.querySelector('.find-count')?.textContent ?? null,
      marks: globalThis.CSS?.highlights?.get('find-match')?.size ?? 0,
      current: r ? r.toString() : null,
      at: turn ? [...log.querySelectorAll('.turn')].indexOf(turn) : -1,
      inView: !!(box && t && t.bottom > box.top && t.top < box.bottom && r.getBoundingClientRect().top >= box.top && r.getBoundingClientRect().bottom <= box.bottom),
      // The second bubble's last line, where its Oak is.
      tail: (() => { const e = log?.querySelectorAll('.turn')[1]?.querySelector('.bubble-text')?.lastElementChild?.getBoundingClientRect(); return !!(box && e && e.top >= box.top && e.bottom <= box.bottom); })(),
      panel: document.querySelector('.app')?.getAttribute('data-panel') ?? null,
      mac: /Mac|iPhone|iPad/.test(navigator.platform),
    };
  });
  // Command+F as the platform sends it: ⌘ (Meta, 4) on a Mac, Ctrl (2) elsewhere.
  const find = async (mac) => {
    const [name, code, vk, m] = mac ? ['Meta', 'MetaLeft', 91, 4] : ['Control', 'ControlLeft', 17, 2];
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: name, code, windowsVirtualKeyCode: vk, modifiers: m });
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers: m });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers: m });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: vk, modifiers: 0 });
    await wait(100);
  };

  await open(`${base}/`);
  await until(async () => (await look()).bubbles === 4, 30000, 'the stored conversation').catch(() => {});
  await wait(300);
  const start = await look();
  precondition('the live page shows the stored conversation (four bubbles), no find bar, the details panel open', start.bubbles === 4 && !start.bar && start.panel === 'open', start);

  await find(start.mac);
  await until(async () => (await look()).focused, 3000, 'the find field').catch(() => {});
  const opened = await look();
  await page.send('Input.insertText', { text: 'oak' }); // into the focused field
  await until(async () => (await look()).count === '1 of 3', 3000, '1 of 3').catch(() => {});
  const first = await look();
  check('Command+F opens the find bar with its field focused; typing oak marks 3 matches, shows 1 of 3, the first (oak, in the first bubble) current and in view',
    opened.bar && opened.focused && first.count === '1 of 3' && first.marks === 3 && first.current === 'oak' && first.at === 0 && first.inView, { opened, first });

  await key('Enter');
  await until(async () => (await look()).count === '2 of 3', 3000, '2 of 3').catch(() => {});
  const second = await look();
  check('Enter in the find field moves to 2 of 3 (Oak, case-insensitive, in the second bubble), scrolled into view (control: it was out of view at 1 of 3)',
    second.count === '2 of 3' && second.current === 'Oak' && second.at === 1 && second.inView && second.tail && !first.tail, { first, second });

  await key('Escape');
  await until(async () => !(await look()).bar, 3000, 'the bar to close').catch(() => {});
  await wait(200);
  const closed = await look();
  check('Escape closes the find bar and clears its marks, and the details panel stays open', !closed.bar && closed.marks === 0 && closed.current === null && closed.panel === 'open', { closed });
  stub.rows = [];
}
