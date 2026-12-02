// Find in the conversation (app/src/components/FindBar.tsx): Command+F (Ctrl+F off a Mac) opens a
// bar over the conversation; typing marks every match (case-insensitive, CSS highlights) and reads
// "1 of 3", the current one in view; Enter steps to the next; Escape closes the bar, clears the marks
// and is taken, so the details panel stays open. Control: no bar before Command+F.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export async function findBar({ check, precondition, ev, open, base, until, wait, stub, page, key }) {
  const oak = { 3: 'Oak', 16: 'oak', 29: 'OAK' };
  stub.rows = Array.from({ length: 30 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user',
    source_markdown: `Stored row ${i + 1}: words enough to wrap the column at least once${oak[i + 1] ? `, and an ${oak[i + 1]} tree here` : ''}, so thirty of them overflow the transcript by far.` }));
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) >= 30, 30000, 'the stored rows').catch(() => {});
  await wait(300);
  const read = () => ev(() => new Promise((ok) => requestAnimationFrame(() => {
    const bar = document.querySelector('.find-bar');
    const field = bar?.querySelector('input');
    const reg = typeof CSS !== 'undefined' ? CSS.highlights : undefined;
    const cur = reg?.get('find-current');
    const range = cur ? [...cur][0] : undefined;
    const box = document.querySelector('.transcript')?.getBoundingClientRect();
    const r = range?.getBoundingClientRect();
    ok({
      bar: !!bar,
      focused: !!field && document.activeElement === field,
      count: bar?.querySelector('.find-count')?.textContent ?? null,
      marks: reg?.get('find-match')?.size ?? 0,
      current: cur?.size ?? 0,
      row: range ? (range.startContainer.textContent.match(/Stored row (\d+)/)?.[1] ?? null) : null,
      word: range ? range.toString() : null,
      inView: !!r && !!box && r.height > 0 && r.top >= box.top && r.bottom <= box.bottom,
      panel: document.querySelector('.app')?.getAttribute('data-panel') ?? null,
    });
  })));
  const start = await read();
  const mac = await ev(() => /Mac|iPhone|iPad|iPod/.test(navigator.platform));
  const rows = await ev(() => document.querySelectorAll('.bubble').length);
  precondition('the live page shows the thirty stored rows', rows >= 30, { rows, start });
  check('control: before Command+F there is no find bar', !start.bar, start);

  // Command+F as the platform sends it (⌘ on a Mac, Ctrl elsewhere), the focus in the transcript.
  await ev(() => document.querySelector('.transcript')?.focus());
  const mod = mac ? { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 4 } : { key: 'Control', code: 'ControlLeft', windowsVirtualKeyCode: 17, modifiers: 2 };
  await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...mod });
  await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers: mod.modifiers });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers: mod.modifiers });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...mod, modifiers: 0 });
  await until(async () => (await read()).focused, 3000, 'the find bar').catch(() => {});
  await page.send('Input.insertText', { text: 'oak' });
  await until(async () => (await read()).count === '1 of 3', 3000, '1 of 3').catch(() => {});
  await wait(200);
  const first = await read();
  check(`Command+F then typing oak (three rows hold Oak, oak, OAK) shows 1 of 3, two marks plus the current one in row 3, in view`,
    first.bar && first.focused && first.count === '1 of 3' && first.marks === 2 && first.current === 1 && first.row === '3' && first.word === 'Oak' && first.inView, first);

  await key('Enter');
  await until(async () => (await read()).count === '2 of 3', 3000, '2 of 3').catch(() => {});
  await wait(200);
  const second = await read();
  check('Enter in the find bar moves to 2 of 3, the current match in row 16 and in view',
    second.count === '2 of 3' && second.row === '16' && second.marks === 2 && second.current === 1 && second.inView, second);

  await key('Escape');
  await until(async () => !(await read()).bar, 3000, 'the bar closed').catch(() => {});
  await wait(300);
  const shut = await read();
  check('Escape closes the find bar and clears its marks, and the details panel stays open',
    start.panel === 'open' && !shut.bar && shut.marks === 0 && shut.current === 0 && shut.panel === 'open', { start, shut });
  stub.rows = [];
}
