// ⌘⇧. while words are selected inside one reply sends them to Prompt like the Quote button does
// (app/src/components/QuoteSelection.tsx quoteKey, Composer.tsx take): a '> ' line, then an empty line
// with the caret in it and the focus in Prompt. quote-selection.mjs only presses the button, so a
// broken shortcut shipped unnoticed. Control: nothing selected, or words in your own message, and the
// key leaves Prompt empty. Then the whole way, by the Quote button and by Reply: an answer is written under the quote and sent, and
// the exact words that were sent, the empty line between the two with them, and the exact row in Activity's Turns
// (app/src/chat/turns.ts) are read: the answer alone. Before, the row was the quote. Run inside the stand-in's open conversation (behaviour.mjs).
async function shortcut({ check, precondition, ev, open, base, until, wait, page, stub }, shown, clear, select) {
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'why are there tides' },
    { seq: 2, role: 'assistant', source_markdown: 'The moon pulls the sea.' },
  ];
  await open(`${base}/`);
  await until(shown, 30000, 'the stored message, its reply and Prompt');
  precondition('the live page shows the stored message, its reply and Prompt', await shown(), {});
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
  await until(async () => (await prompt()).text === '> moon', 3000, 'the quote in Prompt');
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
}

export async function quoteKey(ctx) {
  const { check, precondition, ev, open, base, until, page, stub } = ctx;
  const rows = stub.rows;
  const shown = () => ev(() => !!document.querySelector('.bubble[data-role="user"] p') && !!document.querySelector('.bubble[data-role="assistant"] .bubble-text p') && !!document.querySelector('.prompt'));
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
  // What came too late, or never: each wait that runs out is named here, and fails the next check.
  const late = [];
  const till = (fn, ms, what) => until(fn, ms, what).catch((e) => { late.push(e.message); });
  const mouse = (type, [x, y]) => page.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
  // `at`: the middle of the bot's message, of the Quote button and of its Reply, a button only when a press there meets it.
  const look = () => ev(() => {
    const middle = (e) => { const r = e?.getBoundingClientRect(); return r?.width ? [r.x + r.width / 2, r.y + r.height / 2] : null; };
    const met = (e) => { const p = middle(e); return p && document.elementFromPoint(...p) === e ? p : null; };
    const p = document.querySelector('.prompt'), own = [...document.querySelectorAll('.turn-user')];
    const card = [...document.querySelectorAll('aside.details .tabpanel .section')].find((s) => s.querySelector('.section-title span')?.textContent === 'Turns');
    return {
      at: { message: middle(document.querySelector('.bubble[data-role="assistant"]')), Quote: met(document.querySelector('button.quote-selection')), Reply: met(document.querySelector('.turn-assistant .msg-action[data-act="reply"]')) },
      box: p?.innerText.replace(/\n+$/, '') ?? null, focused: !!p && document.activeElement === p,
      own: own.length, taken: !!own.at(-1)?.querySelector('.msg-actions'), // a message on its way has no buttons yet
      rows: card ? [...card.querySelectorAll('button.row.turn')].map((r) => r.querySelector('.turn-words')?.textContent ?? '') : null,
    };
  });
  const ASKED = 'why are there tides', ANSWER = 'Why that one?';
  try {
    await shortcut(ctx, shown, clear, select);
    for (const [by, quote] of [['Quote', '> moon'], ['Reply', '> The moon pulls the sea.\n>\n> It does so twice a day.']]) {
      late.length = 0;
      stub.rows = [
        { seq: 1, role: 'user', source_markdown: ASKED, inserted_at: '2026-11-15T09:00:00Z' },
        { seq: 2, role: 'assistant', source_markdown: 'The moon pulls the sea.\n\nIt does so twice a day.', inserted_at: '2026-11-15T09:01:12Z' },
      ];
      await open(`${base}/`);
      await till(shown, 30000, 'the stored message, its reply and Prompt');
      await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click());
      await till(async () => (await look()).rows?.length === 1, 5000, 'the one row in Turns');
      await clear();
      if (by === 'Quote') await select('moon', 'assistant');
      else await mouse('mouseMoved', (await look()).at.message);
      await till(async () => !!(await look()).at[by], 5000, `the ${by} button under the pointer`);
      const start = await look(), s0 = stub.sent.length;
      precondition(`${by} can be pressed, Prompt is empty, and Turns has the one stored message`,
        !late.length && !!start.at[by] && start.box === '' && start.own === 1 && JSON.stringify(start.rows) === JSON.stringify([ASKED]), { late, start });

      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await mouse(type, start.at[by]);
      await till(async () => { const s = await look(); return s.box === quote && s.focused; }, 5000, 'the quote in Prompt');
      await page.send('Input.insertText', { text: ANSWER });
      await till(async () => (await look()).box === `${quote}\n\n${ANSWER}`, 5000, 'the answer under the quote');
      const written = await look();
      precondition(`control before Enter for ${by}: Prompt holds the quote and answer, nothing is sent and Turns still has only the stored question`,
        !late.length && written.focused && written.box === `${quote}\n\n${ANSWER}` && written.own === 1 && stub.sent.length === s0 &&
        JSON.stringify(written.rows) === JSON.stringify([ASKED]), { late, written, sent: stub.sent.slice(s0) });

      const enter = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 };
      await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...enter, text: '\r' });
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...enter });
      await till(() => stub.sent.length > s0, 10000, 'the message at the stand-in');
      await till(async () => { const s = await look(); return s.own === 2 && s.taken && s.rows?.length === 2; }, 10000, 'the message taken, and its row in Turns');
      const after = await look(), sent = stub.sent.slice(s0).map((m) => m.content);
      check(`${by}, an answer and Enter: one message is sent, the quote, an empty line and the answer, letter by letter`,
        !late.length && JSON.stringify(sent) === JSON.stringify([`${quote}\n\n${ANSWER}`]), { late, sent });
      check(`… and its row in Turns is the answer alone, over the row of the message before`,
        !late.length && JSON.stringify(after.rows) === JSON.stringify([ANSWER, ASKED]), { late, after });
    }
  } finally {
    stub.rows = rows;
    await clear();
  }
}
