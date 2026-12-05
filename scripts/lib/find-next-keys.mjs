// Command+G and Shift+Command+G (Ctrl off a Mac) step the find bar's matches from anywhere while it is
// open (app/src/components/FindBar.tsx): oak three times, Command+F, type oak, click into the
// transcript, Command+G twice reads '3 of 3' with that match in view, Shift+Command+G reads '2 of 3'.
// Control: with no bar open, Command+G opens none. Run on the live page against the stand-in.
export async function findNextKeys({ check, precondition, ev, open, base, until, stub, page }) {
  const filler = Array.from({ length: 40 }, (_, i) => `Line ${i + 1} of the long answer.`).join('\n\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'Is Oak hard?' },
    { seq: 2, role: 'assistant', source_markdown: `${filler}\n\nSo yes, an oak floor lasts.` },
    { seq: 3, role: 'user', source_markdown: 'and OAK stairs?' },
  ];
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) === 3, 30000, 'the three stored rows').catch(() => {});
  precondition('the live page shows the three stored rows and no find bar',
    await ev(() => document.querySelectorAll('.bubble').length === 3 && !document.querySelector('.find-bar')), {});

  const cmd = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2;
  const press = async (key, code, vk, mods) => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers: mods });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers: mods });
  };
  const next = () => press('g', 'KeyG', 71, cmd);
  const previous = () => press('G', 'KeyG', 71, cmd | 8);
  // The bar, its count, where the focus is, and the current match: its bubble and whether it is inside
  // the transcript's visible box.
  const read = () => ev(() => {
    const reg = globalThis.CSS?.highlights;
    const cur = reg ? [...(reg.get('find-current') ?? [])][0] : document.querySelector('.find-current');
    const host = cur ? (cur instanceof Range ? cur.startContainer.parentElement : cur).closest('.bubble') : null;
    const box = cur?.getBoundingClientRect();
    const view = document.querySelector('.transcript')?.getBoundingClientRect();
    const bar = document.querySelector('.find-bar');
    return {
      bar: !!bar,
      inBar: !!bar && bar.contains(document.activeElement),
      inTranscript: !!document.querySelector('.transcript')?.contains(document.activeElement),
      count: document.querySelector('.find-count')?.textContent ?? null,
      bubble: host ? [...document.querySelectorAll('.bubble')].indexOf(host) : -1,
      inView: !!box && !!view && box.height > 0 && box.top >= view.top && box.bottom <= view.bottom,
    };
  });

  await ev(() => document.querySelector('.transcript')?.focus());
  await press('f', 'KeyF', 70, cmd);
  await until(async () => (await read()).inBar, 3000, 'the find field').catch(() => {});
  await page.send('Input.insertText', { text: 'oak' });
  await until(async () => (await read()).count === '1 of 3', 3000, '1 of 3').catch(() => {});

  // A real click on the first bubble's text: the focus leaves the bar for the transcript.
  const at = await ev(() => {
    const r = document.querySelector('.bubble .bubble-text')?.getBoundingClientRect();
    return r ? { x: r.left + Math.min(20, r.width / 2), y: r.top + r.height / 2 } : null;
  });
  if (at) {
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: at.x, y: at.y, button: 'left', clickCount: 1 });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: at.x, y: at.y, button: 'left', clickCount: 1 });
  }
  await until(async () => !(await read()).inBar, 3000, 'the focus out of the bar').catch(() => {});
  const clicked = await read();
  check("search oak reads '1 of 3', and a click into the transcript takes the focus out of the bar, the bar still open",
    clicked.bar && clicked.count === '1 of 3' && !clicked.inBar && clicked.inTranscript, { clicked });

  await next();
  await until(async () => (await read()).count === '2 of 3', 3000, '2 of 3').catch(() => {});
  await next();
  await until(async () => (await read()).count === '3 of 3', 3000, '3 of 3').catch(() => {});
  await until(async () => (await read()).inView, 2000, 'the third match in view').catch(() => {});
  const third = await read();
  check("with the focus in the transcript, Command+G (Ctrl+G off a Mac) twice reads '3 of 3', the last bubble's match in view",
    third.count === '3 of 3' && third.bubble === 2 && third.inView && !third.inBar, { third });

  await previous();
  await until(async () => (await read()).count === '2 of 3', 3000, '2 of 3 back').catch(() => {});
  await until(async () => (await read()).inView, 2000, 'the second match in view').catch(() => {});
  const back = await read();
  check("… and Shift+Command+G reads '2 of 3', the match at the end of the long reply, in view",
    back.count === '2 of 3' && back.bubble === 1 && back.inView, { back });

  await press('Escape', 'Escape', 27, 0);
  await until(async () => !(await read()).bar, 3000, 'the bar closed').catch(() => {});
  await ev(() => document.querySelector('.transcript')?.focus());
  await next();
  await new Promise((r) => setTimeout(r, 300));
  const control = await read();
  check('control: with no bar open, Command+G opens none', !control.bar && control.count === null, { control });
  stub.rows = [];
}
