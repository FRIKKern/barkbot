// The find bar's Close button (app/src/components/FindBar.tsx): with Prompt focused, Command+F
// (Ctrl+F off a Mac) and a search, pressing Close removes the bar and its marks and gives Prompt the
// focus again; Escape does the same. Control: the button is named Close find and Tab from the field
// reaches it. Run on the live page against the stand-in.
export async function findClose({ check, precondition, ev, open, base, until, stub, page, click }) {
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'Is oak hard?' },
    { seq: 2, role: 'assistant', source_markdown: 'Yes, an oak floor lasts.' },
  ];
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) === 2, 30000, 'the two stored rows').catch(() => {});
  precondition('the live page shows the two stored rows, Prompt, and no find bar',
    await ev(() => document.querySelectorAll('.bubble').length === 2 && !!document.querySelector('.prompt') && !document.querySelector('.find-bar')), {});

  const modifiers = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2;
  const press = async (key, code, vk, mods = 0) => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers: mods });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers: mods });
  };
  const read = () => ev(() => {
    const reg = globalThis.CSS?.highlights;
    const a = document.activeElement;
    return {
      bar: !!document.querySelector('.find-bar'),
      count: document.querySelector('.find-count')?.textContent ?? null,
      marked: reg ? (reg.get('find')?.size ?? 0) : document.querySelectorAll('.find-mark').length,
      prompt: !!a?.classList.contains('prompt'),
      field: !!a?.classList.contains('find-field'),
      name: a?.getAttribute('aria-label') ?? null,
    };
  });
  // Prompt focused, Command+F, then 'oak' in the field: the bar open with its 2 matches marked.
  const search = async () => {
    await ev(() => document.querySelector('.prompt')?.focus());
    await press('f', 'KeyF', 70, modifiers);
    await until(async () => (await read()).field, 3000, 'the find field').catch(() => {});
    await page.send('Input.insertText', { text: 'oak' });
    await until(async () => (await read()).count === '1 of 2', 3000, '1 of 2').catch(() => {});
    return read();
  };
  const shut = async () => {
    await until(async () => !(await read()).bar, 3000, 'the bar closed').catch(() => {});
    return read();
  };

  const s1 = await search();
  const at = await ev(() => { const r = document.querySelector('.find-bar button[aria-label="Close find"]')?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; });
  if (at) await click(at.x, at.y);
  const byButton = await shut();
  check('focus Prompt, Command+F, type oak: pressing Close removes the bar and its marks and Prompt has the focus again',
    s1.bar && s1.marked === 2 && !!at && !byButton.bar && byButton.marked === 0 && byButton.prompt, { s1, at, byButton });

  const s2 = await search();
  await press('Escape', 'Escape', 27);
  const byEscape = await shut();
  check('… and Escape does the same: the bar and its marks gone, Prompt focused again',
    s2.bar && s2.marked === 2 && !byEscape.bar && byEscape.marked === 0 && byEscape.prompt, { s2, byEscape });

  const s3 = await search();
  const names = [];
  for (let i = 0; i < 4 && names.at(-1) !== 'Close find'; i++) {
    await press('Tab', 'Tab', 9);
    names.push((await read()).name);
  }
  check('control: the button is named Close find and Tab from the field reaches it (past Previous and Next)',
    s3.field && names.at(-1) === 'Close find' && names.includes('Next match'), { s3, names });
  await press('Escape', 'Escape', 27);
  await shut();
  stub.rows = [];
}
