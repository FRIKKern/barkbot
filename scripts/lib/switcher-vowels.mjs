// Start on the Main Bot. The wider match comes first in the rail, second in the search.
export async function switcherVowels({ check, precondition, ev, open, base, until, page, key, stub, main, first, second }) {
  const a = 'barkbot.bot.' + first, b = 'barkbot.bot.' + second;
  const ada = stub.prefs.get(a), bea = stub.prefs.get(b);
  precondition('the Main Bot and both records are present', main && stub.prefs.has('barkbot.bot.' + main) && ada && bea);
  const previous = await ev(() => location.href);
  const state = () => ev(() => {
    const box = document.querySelector('.switcher'), field = box?.querySelector('.switcher-field');
    const rows = [...document.querySelectorAll('.switcher [role=option]')];
    const selected = rows.filter((row) => row.getAttribute('aria-selected') === 'true');
    return {
      bot: new URLSearchParams(location.search).get('bot'),
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim(),
      box: !!box, focused: field === document.activeElement, query: field?.value,
      rows: rows.map((row) => row.textContent),
      at: selected.length === 1 && field?.getAttribute('aria-activedescendant') === selected[0].id ? rows.indexOf(selected[0]) : -1,
    };
  });
  try {
    stub.prefs.set(a, { ...ada, name: 'मीना' });
    stub.prefs.set(b, { ...bea, name: 'मोना' });
    await open(base + '/?bot=' + main);
    await until(async () => {
      const s = await state();
      return s.bot === main && s.header === 'BarkBot' && !s.box;
    }, 15000, 'the Main Bot before ⌘K');
    const k = { key: 'k', code: 'KeyK', windowsVirtualKeyCode: 75 };
    try {
      await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...k, modifiers: 4 });
    } finally {
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...k });
    }
    await until(async () => (await state()).focused, 10000, 'the Go to bot field');
    const empty = await state();
    precondition('the empty box lists BarkBot, मीना then मोना', empty.query === ''
      && empty.rows.length === 3 && empty.rows[0] === 'BarkBot' && empty.rows[1] === 'मीना' && empty.rows[2] === 'मोना', empty);
    await page.send('Input.insertText', { text: 'मोना' });
    await until(async () => {
      const s = await state();
      return s.query === 'मोना' && !s.rows.includes('BarkBot');
    }, 10000, 'मोना in the field and the list filtered');
    const typed = await state();
    precondition('the first match is selected after typing', typed.focused && typed.at === 0, typed);
    check('मोना comes first and मीना is still there, each once', typed.rows.length === 2 && typed.rows[0] === 'मोना' && typed.rows[1] === 'मीना', typed);
    await key('ArrowDown');
    await until(async () => (await state()).at === 1, 10000, 'the second row selected');
    const down = await state();
    check('Down selects मीना for both the field and the list', down.at === 1 && down.rows[down.at] === 'मीना', down);
    await key('ArrowUp');
    await until(async () => (await state()).at === 0, 10000, 'the first row selected again');
    const up = await state();
    precondition('still on the Main Bot before Enter', up.bot === main && up.focused && up.query === 'मोना', up);
    check('Up selects मोना for both the field and the list', up.at === 0 && up.rows[up.at] === 'मोना', up);
    await key('Enter');
    await until(async () => {
      const s = await state();
      return !s.box && (s.bot === first || s.bot === second);
    }, 15000, 'Go to bot closed and the address changed to a listed bot');
    const picked = await state();
    check('Enter opens मोना by id', !picked.box && picked.bot === second, picked);
  } finally {
    stub.prefs.set(a, ada);
    stub.prefs.set(b, bea);
    try {
      if ((await state()).box) {
        await key('Escape');
        await until(async () => !(await state()).box, 10000, 'Go to bot closed');
      }
    } finally {
      await open(previous);
    }
  }
}
