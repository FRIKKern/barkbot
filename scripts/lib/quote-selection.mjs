// Quote (app/src/components/QuoteSelection.tsx): a word selected in a stored reply shows a Quote
// button just above it; a real press puts '> ' and the word into Prompt with the focus in Prompt
// (Composer.tsx QUOTE_EVENT). A selection from your message into the reply under it shows no button.
// Control: the button is there before the press. Run inside the stand-in's open conversation (behaviour.mjs, after copyNoNames).
export async function quoteSelection({ check, precondition, ev, open, base, until, wait, stub, click }) {
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'why are there tides' },
    { seq: 2, role: 'assistant', source_markdown: 'The moon pulls the sea.' },
  ];
  await open(`${base}/`);
  const shown = () => ev(() => !!document.querySelector('.bubble[data-role="user"]') && !!document.querySelector('.bubble[data-role="assistant"] .bubble-text p'));
  await until(shown, 30000, 'the stored message and its reply').catch(() => {});
  precondition('the live page shows the stored message and its reply', await shown(), {});
  const button = () => ev(() => {
    const b = document.querySelector('.quote-selection');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { text: b.textContent, x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });

  // One word of the reply, selected as a reader's drag leaves it.
  const picked = await ev(() => {
    const p = document.querySelector('.bubble[data-role="assistant"] .bubble-text p');
    const t = [...p.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.data.includes('moon'));
    if (!t) return null;
    const at = t.data.indexOf('moon');
    const range = document.createRange();
    range.setStart(t, at);
    range.setEnd(t, at + 4);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    return sel.toString();
  });
  precondition("the word 'moon' of the reply is selected", picked === 'moon', { picked });
  await until(async () => !!(await button()), 3000, 'the Quote button').catch(() => {});
  const before = await button();
  check('control: a word selected in a stored reply shows a Quote button', before?.text === 'Quote', { before });
  if (before) await click(before.x, before.y);
  const prompt = () => ev(() => {
    const el = document.querySelector('[aria-label="Prompt"]');
    return { text: el?.innerText.replace(/\n+$/, '') ?? null, focused: !!el && document.activeElement === el, button: !!document.querySelector('.quote-selection') };
  });
  await until(async () => (await prompt()).text === '> moon', 3000, 'Prompt to read the quote').catch(() => {});
  const after = await prompt();
  check("pressing Quote leaves Prompt reading '> moon' with the focus in Prompt, and the button goes", after.text === '> moon' && after.focused && !after.button, { after });

  // From your message into the reply under it: two bubbles, no button.
  await ev(() => {
    const el = document.querySelector('[aria-label="Prompt"]');
    el.blur();
    const range = document.createRange();
    range.setStart(document.querySelector('.bubble[data-role="user"] .bubble-text'), 0);
    const end = document.querySelector('.bubble[data-role="assistant"] .bubble-text');
    range.setEnd(end, end.childNodes.length);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  });
  await wait(400);
  const across = await ev(() => ({ selected: window.getSelection().toString(), button: !!document.querySelector('.quote-selection') }));
  check('a selection across two bubbles shows no Quote button', across.selected.includes('tides') && across.selected.includes('moon') && !across.button, { across });
  await ev(() => {
    window.getSelection().removeAllRanges();
    const el = document.querySelector('[aria-label="Prompt"]');
    el.replaceChildren();
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  stub.rows = [];
}
