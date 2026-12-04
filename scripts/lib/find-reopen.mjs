// The find bar keeps its last search (app/src/components/FindBar.tsx): search oak, Escape, then
// Command+F (Ctrl+F off a Mac) again opens on oak, all selected, with '1 of 2' and both marks back;
// Enter steps to '2 of 2', and typing p replaces the words. Control: after a reload Command+F opens
// an empty field. Run on the live page against the stand-in.
export async function findReopen({ check, precondition, ev, open, base, until, stub, page, reloadPage }) {
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'Is oak hard?' },
    { seq: 2, role: 'assistant', source_markdown: 'Yes, an oak floor lasts.' },
  ];
  await open(`${base}/`);
  const rows = () => ev(() => document.querySelectorAll('.bubble').length);
  await until(async () => (await rows()) === 2, 30000, 'the two stored rows').catch(() => {});
  precondition('the live page shows the two stored rows, Prompt, and no find bar',
    await ev(() => document.querySelectorAll('.bubble').length === 2 && !!document.querySelector('.prompt') && !document.querySelector('.find-bar')), {});

  const modifiers = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2;
  const press = async (key, code, vk, mods = 0, text) => {
    await page.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers: mods, ...(text ? { text } : {}) });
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
  // Prompt focused, then Command+F: wait for the field to have the focus.
  const find = async () => {
    await ev(() => document.querySelector('.prompt')?.focus());
    await press('f', 'KeyF', 70, modifiers);
    await until(async () => (await read()).focused, 3000, 'the find field').catch(() => {});
    return read();
  };
  const escape = async () => {
    await press('Escape', 'Escape', 27);
    await until(async () => !(await read()).bar, 3000, 'the bar closed').catch(() => {});
    return read();
  };
  const enter = async (want) => {
    await press('Enter', 'Enter', 13, 0, '\r');
    await until(async () => (await read()).count === want, 3000, want).catch(() => {});
    return read();
  };

  // The first search: oak, stepped to its second match, then Escape.
  await find();
  await page.send('Input.insertText', { text: 'oak' });
  await until(async () => (await read()).count === '1 of 2', 3000, '1 of 2').catch(() => {});
  const searched = await enter('2 of 2');
  const closed = await escape();

  const back = await find();
  check("search oak, Escape, Command+F: the field holds oak, all selected, with '1 of 2' and both marks back",
    searched.count === '2 of 2' && !closed.bar && closed.marked === 0 &&
    back.focused && back.value === 'oak' && back.selected?.[0] === 0 && back.selected?.[1] === 3 && back.count === '1 of 2' && back.marked === 2,
    { searched, closed, back });

  const again = await enter('2 of 2');
  check("… and Enter finds it again: '2 of 2'", again.value === 'oak' && again.count === '2 of 2', { again });

  await escape();
  const reopened = await find();
  await press('p', 'KeyP', 80, 0, 'p');
  await until(async () => (await read()).value === 'p', 3000, 'the field holding p').catch(() => {});
  const typed = await read();
  check('… and typing p replaces the selected oak: the field holds p, no matches, no marks',
    reopened.value === 'oak' && typed.value === 'p' && typed.count === 'No matches' && typed.marked === 0, { reopened, typed });
  await escape();

  await reloadPage();
  await until(async () => (await rows()) === 2, 30000, 'the two rows after the reload').catch(() => {});
  const fresh = await find();
  check('control: after a reload Command+F opens an empty field, with no count and no marks',
    fresh.focused && fresh.value === '' && fresh.count === '' && fresh.marked === 0, { fresh });
  await escape();
  stub.rows = [];
}
