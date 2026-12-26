// Unsent words come back after a reload (routes/index.tsx Home's stored words, barkbot.draft.<bot id>):
// words typed in a bot's Prompt and not sent are in its Prompt again after the page reloads, with the
// caret after them. Before this they lived in page state only and a reload lost them.
// Control: once sent, a reload shows an empty box (sending forgets them).
// A draft of 30 lines on a phone stands at its end after a reload, once (Composer.tsx `cameIn`): before, at its first line.
// Read on the live page for `bot` (Ada), with its conversation.
export async function wordsReload({ check, precondition, ev, open, reload, base, until, wait, page, key, stub, bot }) {
  const state = () => ev(() => {
    const p = document.querySelector('.prompt');
    const sel = window.getSelection();
    const end = p ? document.createRange() : null;
    if (end) { end.selectNodeContents(p); end.collapse(false); }
    return {
      bot: new URLSearchParams(location.search).get('bot'),
      // Where the page is, and the address this document was loaded from (a reload loads its own).
      href: location.pathname + location.search,
      loaded: (() => { const n = performance.getEntriesByType('navigation')[0]; return n ? `${n.type} ${new URL(n.name).pathname}${new URL(n.name).search}` : null; })(),
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      prompt: p?.innerText.trim() ?? null,
      focused: !!p && document.activeElement === p,
      caretAtEnd: !!end && !!sel?.rangeCount && sel.isCollapsed && sel.getRangeAt(0).compareBoundaryPoints(Range.START_TO_START, end) === 0,
    };
  });
  const WORDS = 'hello';

  await open(`${base}/?bot=${bot.id}`);
  await until(async () => (await state()).header === bot.name, 15000, `${bot.name}'s page`).catch(() => {});
  await wait(300);
  const start = await state();
  precondition(`the live page is on ${bot.name} and Prompt is empty`, start.bot === bot.id && start.header === bot.name && start.prompt === '', start);

  const s0 = stub.sent.length, to0 = stub.to.length;
  await ev(() => document.querySelector('.prompt')?.focus());
  await page.send('Input.insertText', { text: WORDS });
  await wait(300);
  const typed = await state();
  await reload();
  await until(async () => (await state()).prompt === WORDS, 8000, 'the words back in Prompt').catch(() => {});
  await wait(200);
  const back = await state();
  const sent = stub.sent.slice(s0).map((m) => m.content);
  check(`type ${WORDS} in ${bot.name}'s Prompt, reload: Prompt reads ${WORDS}, the caret after it, and nothing was sent`,
    typed.prompt === WORDS && back.header === bot.name && back.prompt === WORDS && back.focused && back.caretAtEnd && sent.length === 0, { typed, back, sent });

  // Control: send them, reload: the box is empty.
  await ev(() => document.querySelector('.prompt')?.focus());
  await key('Enter');
  await until(() => stub.sent.length > s0, 8000, 'the send').catch(() => {});
  await wait(300);
  const went = stub.sent.slice(s0).map((m) => m.content);
  await reload();
  await until(async () => (await state()).header === bot.name, 15000, `${bot.name}'s page`).catch(() => {});
  await wait(800);
  const after = await state();
  check(`control: send ${WORDS}, reload: ${bot.name}'s Prompt is empty`,
    JSON.stringify(went) === JSON.stringify([WORDS]) && after.header === bot.name && after.prompt === '', { went, after });

  // A long draft on a phone, where a reload gives the box no focus and so no caret to bring into sight.
  const box = () => ev(() => {
    const p = document.querySelector('main .prompt');
    return {
      lines: (p?.innerText ?? '').split('\n').filter((l) => l.trim()).length, at: p?.scrollTop ?? null,
      room: p ? p.scrollHeight - p.clientHeight : 0, toEnd: p ? p.scrollHeight - p.clientHeight - p.scrollTop : null,
      focused: !!p && document.activeElement === p, coarse: matchMedia('(pointer: coarse)').matches,
    };
  });
  const touch = (enabled) => page.send('Emulation.setTouchEmulationEnabled', { enabled, maxTouchPoints: enabled ? 5 : 1 });
  const s1 = stub.sent.length;
  try {
    await touch(true);
    await ev((text) => { // pasted, as in scroll-kept.mjs: a line break sent as typed text is the browser's to read
      const p = document.querySelector('main .prompt'), d = new DataTransfer();
      d.setData('text/plain', text);
      p.focus();
      p.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
    }, Array.from({ length: 30 }, (_, i) => `line ${i + 1} of a made-up draft`).join('\n'));
    await wait(600); // the box is 300 ms on its way (app/src/components/boxMoves.ts)
    await ev(() => document.querySelector('main .prompt')?.blur());
    await wait(200);
    const wrote = await box();
    await reload();
    await until(async () => (await box()).lines === 30, 8000, 'the long draft back in Prompt').catch(() => {});
    await wait(600);
    const long = await box();
    precondition('30 lines are back in Prompt after a reload on a phone, with 100 px or more to scroll and the focus elsewhere',
      wrote.lines === 30 && long.lines === 30 && long.room >= 100 && long.coarse && !long.focused, { wrote, long });
    check('30 lines written on a phone, reload: the box stands at the end of the draft, the last line in sight, without the focus, and nothing was sent',
      long.toEnd <= 4 && !long.focused && stub.sent.length === s1, { wrote, long });

    // Once: whoever scrolls up in it stays there when the box is drawn again.
    await ev(() => { document.querySelector('main .prompt').scrollTop = 40; });
    await wait(200);
    await ev(() => {
      const p = document.querySelector('main .prompt');
      p.append(Object.assign(document.createElement('div'), { textContent: 'one line more' }));
      p.dispatchEvent(new InputEvent('input', { bubbles: true }));
    });
    await wait(600);
    const up = await box();
    check('control: that box scrolled to 40 and drawn again with one line more: it stands at 40', up.lines === 31 && Math.abs(up.at - 40) <= 1, up);
  } finally {
    await touch(false).catch(() => {});
    await ev(() => { const p = document.querySelector('main .prompt'); if (p) { p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); } }).catch(() => {});
    await wait(400);
    stub.sent.splice(s0);
    stub.to.splice(to0);
  }
}
