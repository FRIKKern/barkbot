// ⌘⇧. while words are selected inside one reply sends them to Prompt like the Quote button does
// (app/src/components/QuoteSelection.tsx quoteKey, Composer.tsx take): a '> ' line, then an empty line
// with the caret in it and the focus in Prompt. quote-selection.mjs only presses the button, so a
// broken shortcut shipped unnoticed. Control: nothing selected, or words in your own message, and the
// key leaves Prompt empty. Run inside the stand-in's open conversation (behaviour.mjs).
export async function quoteKey({ check, precondition, ev, open, base, until, wait, page, stub }) {
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'why are there tides' },
    { seq: 2, role: 'assistant', source_markdown: 'The moon pulls the sea.' },
  ];
  await open(`${base}/`);
  const shown = () => ev(() => !!document.querySelector('.bubble[data-role="user"] p') && !!document.querySelector('.bubble[data-role="assistant"] .bubble-text p') && !!document.querySelector('.prompt'));
  await until(shown, 30000, 'the stored message, its reply and Prompt').catch(() => {});
  precondition('the live page shows the stored message, its reply and Prompt', await shown(), {});
  // Prompt emptied and left, and the selection cleared, so only the key can fill it and focus it.
  const clear = () => ev(() => {
    const p = document.querySelector('.prompt');
    p.replaceChildren();
    p.dispatchEvent(new InputEvent('input', { bubbles: true }));
    document.activeElement?.blur?.();
    window.getSelection().removeAllRanges();
  });
  // Selects `word` in the reply ('assistant') or in your own message ('user').
  const select = (word, role) => ev(([w, r]) => {
    const p = document.querySelector(r === 'user' ? '.bubble[data-role="user"] p' : '.bubble[data-role="assistant"] .bubble-text p');
    const node = [...p.childNodes].find((n) => n.nodeType === 3 && n.data.includes(w));
    if (!node) return '';
    const range = document.createRange();
    range.setStart(node, node.data.indexOf(w));
    range.setEnd(node, node.data.indexOf(w) + w.length);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    return sel.toString();
  }, [word, role]);
  // Command and Shift held, then the period key (modifiers: Meta 4 + Shift 8).
  const press = async () => {
    const dot = { key: '>', code: 'Period', windowsVirtualKeyCode: 190, modifiers: 12 };
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, modifiers: 12 });
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...dot });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...dot });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 0 });
  };
  const prompt = () => ev(() => {
    const p = document.querySelector('.prompt');
    const at = window.getSelection().anchorNode;
    const lines = [...p.children].map((c) => c.innerText.replace(/\n+$/, ''));
    return { text: p.innerText.trim(), lines, focused: document.activeElement === p, caretLast: !!at && !!p.lastElementChild?.contains(at) };
  });

  await clear();
  const picked = await select('moon', 'assistant');
  precondition("the word 'moon' is selected in the stored reply", picked === 'moon', { picked });
  await press();
  await until(async () => (await prompt()).text === '> moon', 3000, 'the quote in Prompt').catch(() => {});
  const after = await prompt();
  check("select 'moon' in a reply, press Command+Shift+period: Prompt holds '> moon' and an empty line, with the focus and the caret on that empty line",
    after.text === '> moon' && after.lines.length === 2 && after.lines[0] === '> moon' && after.lines[1].trim() === '' && after.focused && after.caretLast, { after });

  await clear();
  await press();
  await wait(400);
  const bare = await prompt();
  await clear();
  const mine = await select('tides', 'user');
  await press();
  await wait(400);
  const own = await prompt();
  check('control: with nothing selected, or with words selected in your own message, Command+Shift+period leaves Prompt empty',
    bare.text === '' && mine === 'tides' && own.text === '', { bare, mine, own });
  await clear();
  stub.rows = [];
}
