// The find bar keeps its last search (app/src/components/FindBar.tsx): search oak, Escape, Command+F
// (Ctrl+F off a Mac) again: the field holds oak, all of it selected, with '1 of 2' and its marks back;
// typing p replaces it, and in no drawing does p stand beside oak's count (the page's own word of it, read as the key's event
// ends: a look from outside comes too late to see it, but for now and then). Control: after a reload, Command+F opens empty. Run on the live page against
// the stand-in.
export async function findReopen({ check, precondition, ev, open, base, until, stub, page, reloadPage }) {
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'Is oak hard?' },
    { seq: 2, role: 'assistant', source_markdown: 'Yes, an oak floor lasts. Pine is soft.' },
  ];
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) === 2, 30000, 'the two stored rows').catch(() => {});
  precondition('the live page shows the two stored rows and no find bar',
    await ev(() => document.querySelectorAll('.bubble').length === 2 && !document.querySelector('.find-bar')), {});

  const modifiers = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2;
  const press = async (key, code, vk, mods = 0) => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers: mods });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers: mods });
  };
  const read = () => ev(() => {
    const reg = globalThis.CSS?.highlights;
    const f = document.querySelector('.find-field');
    return {
      bar: !!document.querySelector('.find-bar'),
      focused: !!f && document.activeElement === f,
      value: f?.value ?? null,
      selected: f ? [f.selectionStart, f.selectionEnd] : null,
      count: document.querySelector('.find-count')?.textContent ?? null,
      marked: reg ? (reg.get('find')?.size ?? 0) : document.querySelectorAll('.find-mark').length,
    };
  });
  const find = async () => {
    await ev(() => document.querySelector('.transcript')?.focus());
    await press('f', 'KeyF', 70, modifiers);
    await until(async () => (await read()).focused, 3000, 'the find field').catch(() => {});
  };
  const escape = async () => {
    await press('Escape', 'Escape', 27);
    await until(async () => !(await read()).bar, 3000, 'the bar closed').catch(() => {});
    return read();
  };

  await find();
  await page.send('Input.insertText', { text: 'oak' });
  await until(async () => (await read()).count === '1 of 2', 3000, '1 of 2').catch(() => {});
  const first = await read();
  const closed = await escape();

  await find();
  await until(async () => (await read()).count === '1 of 2', 3000, '1 of 2 again').catch(() => {});
  const back = await read();
  check("search oak, Escape, Command+F: the field holds oak, all of it selected, with '1 of 2' and its 2 marks back",
    first.count === '1 of 2' && !closed.bar && closed.marked === 0
      && back.focused && back.value === 'oak' && back.selected?.[0] === 0 && back.selected?.[1] === 3 && back.count === '1 of 2' && back.marked === 2,
    { first, closed, back });

  // The page has drawn the letter by the time its event reaches the window, and may not have searched for it yet. Before the mend
  // p stood beside '1 of 2' just then: tried with the real FindBar and React 19.3 on a stand-in page in Node, not in a browser.
  await ev(() => { window.__typed = []; window.addEventListener('input', () => window.__typed.push([document.querySelector('.find-field')?.value, document.querySelector('.find-count')?.textContent])); });
  await page.send('Input.insertText', { text: 'p' });
  await until(async () => (await read()).count === '1 of 1', 3000, "p's own count").catch(() => {});
  const typed = await read(), atOnce = await ev(() => window.__typed);
  check("… and typing p replaces it: the field holds p alone, its count is its own, and it never stood beside oak's",
    typed.value === 'p' && typed.count === '1 of 1' && typed.marked === 1 && atOnce.length === 1 && atOnce[0][0] === 'p' && atOnce[0][1] !== '1 of 2', { typed, atOnce });
  await escape();

  await reloadPage();
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) === 2, 30000, 'the rows after the reload').catch(() => {});
  await find();
  const fresh = await read();
  check('control: after a reload, Command+F opens the bar empty, with no count and no marks',
    fresh.bar && fresh.focused && fresh.value === '' && fresh.count === '' && fresh.marked === 0, { fresh });
  await escape();
  stub.rows = [];
}
