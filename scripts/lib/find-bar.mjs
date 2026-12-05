// Command+F (Ctrl+F off a Mac) opens the find bar over the conversation (app/src/components/FindBar.tsx):
// typing marks every match in the bubbles, case-insensitive, with '1 of 3' beside the field; Enter
// steps to the next match and brings it into view, Shift+Enter to the one before, wrapping; Escape
// closes the bar, clears the marks and is taken, so the details panel stays open. Control: with no
// bar, Escape closes the panel as before (Shell.tsx). Run on the live page against the stand-in.
export async function findBar({ check, precondition, ev, open, base, until, stub, key, page }) {
  const filler = Array.from({ length: 40 }, (_, i) => `Line ${i + 1} of the long answer.`).join('\n\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'Is Oak hard?' },
    { seq: 2, role: 'assistant', source_markdown: `${filler}\n\nSo yes, an oak floor lasts.` },
    { seq: 3, role: 'user', source_markdown: 'and OAK stairs?' },
  ];
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) === 3, 30000, 'the three stored rows').catch(() => {});
  await ev(() => { if (document.querySelector('.app')?.getAttribute('data-panel') !== 'open') document.querySelector('button.bot-pill')?.click(); });
  await until(async () => (await ev(() => document.querySelector('.app')?.getAttribute('data-panel'))) === 'open', 3000, 'the details panel open').catch(() => {});
  precondition('the live page shows the three stored rows with the details panel open, and no find bar',
    await ev(() => document.querySelectorAll('.bubble').length === 3 && document.querySelector('.app')?.getAttribute('data-panel') === 'open' && !document.querySelector('.find-bar')), {});

  const mac = await ev(() => /Mac|iPhone|iPad/.test(navigator.platform));
  const modifiers = mac ? 4 : 2;
  const find = async () => {
    await ev(() => { window.__findTaken = []; addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'f') window.__findTaken.push(e.defaultPrevented); }); });
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers });
  };
  const shiftEnter = async () => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers: 8, text: '\r' });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers: 8 });
  };
  // The bar, its count, how many matches are marked, and the current one: which bubble holds it and
  // whether it is inside the transcript's visible box.
  const read = () => ev(() => {
    const reg = globalThis.CSS?.highlights;
    const all = reg ? [...(reg.get('find') ?? [])] : [...document.querySelectorAll('.find-mark')];
    const cur = reg ? [...(reg.get('find-current') ?? [])][0] : document.querySelector('.find-current');
    const host = cur ? (cur instanceof Range ? cur.startContainer.parentElement : cur).closest('.bubble') : null;
    const box = cur?.getBoundingClientRect();
    const view = document.querySelector('.transcript')?.getBoundingClientRect();
    return {
      bar: !!document.querySelector('.find-bar'),
      focused: document.activeElement?.classList.contains('find-field') ?? false,
      count: document.querySelector('.find-count')?.textContent ?? null,
      marked: all.length,
      bubble: host ? [...document.querySelectorAll('.bubble')].indexOf(host) : -1,
      inView: !!box && !!view && box.height > 0 && box.top >= view.top && box.bottom <= view.bottom,
      panel: document.querySelector('.app')?.getAttribute('data-panel') ?? null,
    };
  });

  await ev(() => document.querySelector('.transcript')?.focus());
  await find();
  await until(async () => (await read()).focused, 3000, 'the find field').catch(() => {});
  const opened = await read();
  const taken = await ev(() => window.__findTaken);
  check('Command+F (Ctrl+F off a Mac) opens the find bar with its field focused, and the key is taken from the browser',
    opened.bar && opened.focused && taken?.[0] === true, { opened, taken });

  await page.send('Input.insertText', { text: 'oak' });
  await until(async () => (await read()).count === '1 of 3', 3000, '1 of 3').catch(() => {});
  const first = await read();
  check("typing oak marks its 3 matches (Oak, oak, OAK: any case) and shows '1 of 3', the first in the first bubble and in view",
    first.count === '1 of 3' && first.marked === 3 && first.bubble === 0 && first.inView, { first });

  await key('Enter');
  await until(async () => (await read()).count === '2 of 3', 3000, '2 of 3').catch(() => {});
  await until(async () => (await read()).inView, 2000, 'the second match in view').catch(() => {});
  const second = await read();
  check("Enter moves to '2 of 3', the match at the end of the long reply, scrolled into view",
    second.count === '2 of 3' && second.bubble === 1 && second.inView, { second });

  await shiftEnter();
  await shiftEnter();
  await until(async () => (await read()).count === '3 of 3', 3000, '3 of 3').catch(() => {});
  const wrapped = await read();
  check("Shift+Enter steps back, wrapping from the first match to '3 of 3', the last bubble's",
    wrapped.count === '3 of 3' && wrapped.bubble === 2 && wrapped.inView, { wrapped });

  await key('Escape');
  await until(async () => !(await read()).bar, 3000, 'the bar closed').catch(() => {});
  const closed = await read();
  check('Escape closes the bar and clears every mark, and is taken: the details panel stays open',
    !closed.bar && closed.marked === 0 && closed.panel === 'open', { closed });

  await key('Escape');
  await until(async () => (await read()).panel === 'closed', 3000, 'the panel closed').catch(() => {});
  const control = await read();
  check('control: with the bar closed, Escape closes the details panel as before', control.panel === 'closed', { control });
  stub.rows = [];
}
