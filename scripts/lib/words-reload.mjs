// Unsent words come back after a reload (routes/index.tsx Home's stored words, barkbot.draft.<bot id>):
// words typed in a bot's Prompt and not sent are in its Prompt again after the page reloads, with the
// caret after them. Before this they lived in page state only and a reload lost them.
// Control: once sent, a reload shows an empty box (sending forgets them).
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

  const s0 = stub.sent.length;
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
}
