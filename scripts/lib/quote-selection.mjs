// Words selected inside one reply show a Quote button just above them (app/src/components/QuoteSelection.tsx);
// a press puts them in Prompt as '> ' lines with an empty line after, the caret there and the focus in
// Prompt (Composer.tsx). Before this there was no button: a person copied, pasted and typed the marks.
// A selection across two bubbles shows none. Control: a selection back inside the reply shows it again.
// Nor does one that has been scrolled away: before, its button lay over the message box, or over the name and Share.
// Run inside the stand-in's open conversation (behaviour.mjs, after copyNoNames).
export async function quoteSelection({ check, precondition, ev, open, base, until, wait, click, stub }) {
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'why are there tides' },
    { seq: 2, role: 'assistant', source_markdown: 'The moon pulls the sea.' },
    { seq: 3, role: 'user', source_markdown: 'and when' },
    { seq: 4, role: 'assistant', source_markdown: Array.from({ length: 80 }, (_, i) => `High water number ${i + 1}.`).join('\n\n') },
  ];
  await open(`${base}/`);
  const shown = () => ev(() => !!document.querySelector('.bubble[data-role="user"] p') && !!document.querySelector('.bubble[data-role="assistant"] .bubble-text p') && !!document.querySelector('.prompt'));
  await until(shown, 30000, 'the stored message, its reply and Prompt').catch(() => {});
  precondition('the live page shows the stored message, its reply and Prompt', await shown(), {});
  // It opens at its end. The first reply is brought into sight: asked for till it stays, as the page may still be going to its end.
  const atTop = () => ev(() => {
    const box = document.querySelector('.transcript'), r = document.querySelector('.bubble[data-role="assistant"] .bubble-text p').getBoundingClientRect(), v = box.getBoundingClientRect();
    const there = box.scrollTop === 0 && r.top > v.top && r.bottom < v.bottom;
    box.scrollTop = 0;
    return there;
  });
  await until(async () => { if (!(await atTop())) return false; await wait(150); return atTop(); }, 5000, 'the first reply in sight').catch(() => {});
  precondition('the conversation is at its top, the first reply in sight', await atTop(), {});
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

  // Words in the middle of the long reply, and the conversation scrolled so that they stand in its middle, 40 under its foot,
  // 40 over its top, or with their foot 50 under its top, where the head's fade lies over them and they can still be read.
  await clear();
  await ev(() => {
    const p = [...document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text')].at(-1).querySelectorAll('p')[39], range = document.createRange();
    range.selectNodeContents(p);
    window.getSelection().addRange(range);
  });
  const put = async (where) => {
    await ev((w) => {
      const box = document.querySelector('.transcript'), v = box.getBoundingClientRect(), r = window.getSelection().getRangeAt(0).getBoundingClientRect();
      box.scrollTop += r.top - (w === 'under' ? v.bottom + 40 : w === 'over' ? v.top - 40 - r.height : w === 'fade' ? v.top + 50 - r.height : v.top + v.height / 2);
    }, where);
    await ev(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
  };
  const stands = () => ev(() => {
    const sel = window.getSelection(), v = document.querySelector('.transcript').getBoundingClientRect(), b = document.querySelector('button.quote-selection');
    const r = sel.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : null, at = b?.getBoundingClientRect();
    return { words: sel.toString().trim(), above: !!r && Math.round(v.top - r.bottom), below: !!r && Math.round(r.top - v.bottom), button: at ? Math.round(r.top - at.bottom) : null, focused: !!b && document.activeElement === b };
  });
  const is = async (there) => { await until(async () => ((await stands()).button !== null) === there, 3000, there ? 'the Quote button' : 'no Quote button').catch(() => {}); return stands(); };
  const WORDS = 'High water number 40.';
  const near = (s) => s.words === WORDS && s.above < 0 && s.below < 0 && s.button !== null && s.button >= 0 && s.button <= 12;
  await put('middle');
  const mid = await is(true);
  await put('under');
  const under = await is(false);
  await put('middle');
  const mid2 = await is(true);
  await put('over');
  const above = await is(false);
  check('words scrolled out under the conversation, and out over its top, take their Quote button with them (control: in the middle it stands just above them, and is back there between the two)',
    near(mid) && near(mid2) && under.words === WORDS && under.below > 20 && under.button === null && above.words === WORDS && above.above > 20 && above.button === null, { mid, under, mid2, above });
  await put('fade');
  const fade = await is(true);
  check('words near the top, behind the fade under the name, still have their Quote button (control: over the top, just before, they had none)',
    above.button === null && fade.words === WORDS && fade.above <= -45 && fade.above >= -55 && fade.button !== null, { above, fade });
  // Reached by Tab, it keeps the focus while the conversation moves under it.
  await put('middle'); await is(true);
  await ev(() => document.querySelector('button.quote-selection')?.focus());
  await put('under');
  await until(async () => { const s = await stands(); return s.button !== null && s.button >= 0 && s.button <= 12; }, 3000, 'the button moved with its words').catch(() => {});
  const held = await stands();
  check('a Quote button with the focus is not taken from under it when its words are scrolled away', held.below > 20 && held.button !== null && held.button >= 0 && held.button <= 12 && held.focused, { held });
  await clear();
  // Left at its end, so the next rule's page does not open where this one was scrolled to.
  await ev(() => { const box = document.querySelector('.transcript'); box.scrollTop = box.scrollHeight; });
  await until(async () => !(await ev(() => !!document.querySelector('.jump-latest'))), 3000, 'the end').catch(() => {});
  stub.rows = [];
}
