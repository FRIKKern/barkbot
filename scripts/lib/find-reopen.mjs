// The find bar reopens on the last search (app/src/components/FindBar.tsx): search oak, Escape,
// Command+F (Ctrl+F off a Mac) again: the field holds oak, all of it selected, with '1 of 2' and both
// marks back; Enter steps to '2 of 2'; typing p replaces oak (the field reads p, not oakp). Control:
// after a reload Command+F opens empty. Run on the live page against the stand-in.
export async function findReopen({ check, precondition, ev, open, base, until, stub, key, page, reload }) {
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'Is oak hard?' },
    { seq: 2, role: 'assistant', source_markdown: 'Yes, an oak floor lasts.' },
  ];
  const rows = () => until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) === 2, 30000, 'the two stored rows').catch(() => {});
  await open(`${base}/`);
  await rows();
  precondition('the live page shows the two stored rows, Prompt, and no find bar',
    await ev(() => document.querySelectorAll('.bubble').length === 2 && !!document.querySelector('.prompt') && !document.querySelector('.find-bar')), {});

  const modifiers = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2;
  const press = async (k, code, vk, mods = 0) => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code, windowsVirtualKeyCode: vk, modifiers: mods });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, modifiers: mods });
  };
  const read = () => ev(() => {
    const reg = globalThis.CSS?.highlights;
    const f = document.querySelector('.find-field');
    return {
      bar: !!document.querySelector('.find-bar'),
      focused: document.activeElement === f && !!f,
      value: f?.value ?? null,
      sel: f ? [f.selectionStart, f.selectionEnd] : null,
      count: document.querySelector('.find-count')?.textContent ?? null,
      marked: reg ? (reg.get('find')?.size ?? 0) : document.querySelectorAll('.find-mark').length,
    };
  });
  const find = async () => {
    await ev(() => document.querySelector('.prompt')?.focus());
    await press('f', 'KeyF', 70, modifiers);
    await until(async () => (await read()).focused, 3000, 'the find field').catch(() => {});
  };
  const shut = async () => {
    await press('Escape', 'Escape', 27);
    await until(async () => !(await read()).bar, 3000, 'the bar closed').catch(() => {});
    return read();
  };

  await find();
  await page.send('Input.insertText', { text: 'oak' });
  await until(async () => (await read()).count === '1 of 2', 3000, '1 of 2').catch(() => {});
  const first = await read();
  const closed = await shut();
  precondition("Command+F, type oak: '1 of 2' with 2 marks; Escape closes the bar and its marks",
    first.value === 'oak' && first.count === '1 of 2' && first.marked === 2 && !closed.bar && closed.marked === 0, { first, closed });

  await find();
  await until(async () => (await read()).marked === 2, 3000, 'the marks back').catch(() => {});
  const back = await read();
  check("search oak, Escape, Command+F: the field holds oak all selected, with '1 of 2' and both marks back",
    back.focused && back.value === 'oak' && back.sel?.[0] === 0 && back.sel?.[1] === 3 && back.count === '1 of 2' && back.marked === 2, { back });

  await key('Enter');
  await until(async () => (await read()).count === '2 of 2', 3000, '2 of 2').catch(() => {});
  const again = await read();
  check("… Enter finds it again: '2 of 2'", again.count === '2 of 2' && again.value === 'oak', { again });

  await page.send('Input.insertText', { text: 'p' });
  await until(async () => (await read()).value !== 'oak', 3000, 'the field changed').catch(() => {});
  const typed = await read();
  check('… typing p replaces it: the field reads p (not oakp), no marks left',
    typed.value === 'p' && typed.marked === 0, { typed });
  await shut();

  await reload();
  await rows();
  await find();
  const fresh = await read();
  check('control: after a reload Command+F opens the bar empty, with no count and no marks',
    fresh.bar && fresh.focused && fresh.value === '' && fresh.count === '' && fresh.marked === 0, { fresh });
  await shut();
  stub.rows = [];
}
