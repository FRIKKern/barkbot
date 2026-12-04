// Words selected inside one reply show a Quote button just above them (app/src/components/QuoteSelection.tsx);
// a press puts them in Prompt as '> ' lines with an empty line after, the caret there and the focus in
// Prompt (Composer.tsx). Before this there was no button: a person copied, pasted and typed the marks.
// A selection across two bubbles shows none. Control: a selection back inside the reply shows it again.
// Run inside the stand-in's open conversation (behaviour.mjs, after copyNoNames).
export async function quoteSelection({ check, precondition, ev, open, base, until, wait, click, stub }) {
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'why are there tides' },
    { seq: 2, role: 'assistant', source_markdown: 'The moon pulls the sea.' },
  ];
  await open(`${base}/`);
  const shown = () => ev(() => !!document.querySelector('.bubble[data-role="user"] p') && !!document.querySelector('.bubble[data-role="assistant"] .bubble-text p') && !!document.querySelector('.prompt'));
  await until(shown, 30000, 'the stored message, its reply and Prompt').catch(() => {});
  precondition('the live page shows the stored message, its reply and Prompt', await shown(), {});
  // Prompt emptied (as a person's delete would) and left, so the press must bring the focus back.
  const clear = () => ev(() => {
    const p = document.querySelector('.prompt');
    p.replaceChildren();
    p.dispatchEvent(new InputEvent('input', { bubbles: true }));
    document.activeElement?.blur?.();
    window.getSelection().removeAllRanges();
  });
  // Selects `word` in the reply, or (across) from the start of the stored message to the end of the reply.
  const select = (word, across) => ev(([w, x]) => {
    const p = document.querySelector('.bubble[data-role="assistant"] .bubble-text p');
    const node = [...p.childNodes].find((n) => n.nodeType === 3 && n.data.includes(w)) ?? p.firstChild;
    const range = document.createRange();
    if (x) {
      const u = document.querySelector('.bubble[data-role="user"] p');
      range.setStart(u.firstChild, 0);
      range.setEnd(node, node.data.length);
    } else {
      const at = node.data.indexOf(w);
      range.setStart(node, at);
      range.setEnd(node, at + w.length);
    }
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    return { text: sel.toString(), top: range.getBoundingClientRect().top };
  }, [word, across]);
  const button = () => ev(() => {
    const b = document.querySelector('button.quote-selection');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { text: b.textContent, x: r.left + r.width / 2, y: r.top + r.height / 2, bottom: r.bottom };
  });
  const prompt = () => ev(() => {
    const p = document.querySelector('.prompt');
    const at = window.getSelection().anchorNode;
    return { text: p.innerText.trim(), focused: document.activeElement === p, caretLast: !!at && !!p.lastElementChild?.contains(at) };
  });

  await clear();
  const picked = await select('moon', false);
  await until(async () => !!(await button()), 3000, 'the Quote button').catch(() => {});
  const over = await button();
  precondition("the word 'moon' is selected in the stored reply", picked.text === 'moon', { picked });
  if (over) await click(over.x, over.y);
  await until(async () => (await prompt()).text === '> moon', 3000, 'the quote in Prompt').catch(() => {});
  const after = await prompt();
  const gone = await button();
  check("selecting 'moon' in a stored reply shows a Quote button just above it; pressing it leaves Prompt reading '> moon' with the focus and caret in Prompt",
    !!over && over.text === 'Quote' && over.bottom <= picked.top + 1 && after.text === '> moon' && after.focused && after.caretLast && !gone, { picked, over, after, gone });

  await clear();
  const across = await select('sea', true);
  await wait(400);
  const none = await button();
  await select('sea', false);
  await until(async () => !!(await button()), 3000, 'the Quote button again').catch(() => {});
  const again = await button();
  check('a selection from the stored message into the reply (two bubbles) shows no Quote button', across.text.includes('tides') && across.text.includes('moon') && none === null, { across, none });
  check('control: a selection back inside the reply shows the Quote button again', !!again, { again });
  await clear();
  stub.rows = [];
}
