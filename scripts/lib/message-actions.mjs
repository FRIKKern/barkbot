// A message's actions (app/src/components/MessageActions.tsx): pointing at a message or tabbing into it
// shows Copy, and a reply also Quote. Copy puts the message on the clipboard as written (markdown kept)
// and reads Copied; Quote fills Prompt with the whole reply as '> ' lines. Before this, nothing copied
// one message and Quote took only a hand selection. Control: with no pointer on a message and no focus
// in one, no action button is visible. Run inside the stand-in's open conversation (behaviour.mjs, after quoteSelection).

const TAB = { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 };
const REPLY = ['The **moon** pulls the sea.', '', '- high tide', '- low tide'].join('\n');

export async function messageActions({ check, precondition, ev, open, base, until, wait, key, stub, page, windowFocus }) {
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'why are there *tides*' },
    { seq: 2, role: 'assistant', source_markdown: REPLY },
  ];
  await open(`${base}/`);
  await windowFocus(true);
  const shown = () => ev(() => !!document.querySelector('.bubble[data-role="user"]') && !!document.querySelector('.bubble[data-role="assistant"] .bubble-text li') && !!document.querySelector('.prompt'));
  await until(shown, 30000, 'the stored message, its reply and Prompt').catch(() => {});
  precondition('the live page shows the stored message, its reply and Prompt', await shown(), {});
  const tab = async () => { await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...TAB }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...TAB }); await wait(60); };
  // The pointer over Prompt: on no message.
  const away = async () => {
    const r = await ev(() => { const b = document.querySelector('.prompt').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r[0], y: r[1] });
    await wait(200);
  };
  // Each message's buttons: their words, and whether they can be seen and pressed.
  const look = () => ev(() => {
    const of = (role) => {
      const g = document.querySelector(`.bubble[data-role="${role}"]`)?.closest('.turn')?.querySelector('.msg-actions');
      if (!g) return null;
      const s = getComputedStyle(g);
      return { words: [...g.querySelectorAll('button')].map((b) => b.textContent), visible: s.opacity !== '0' && s.pointerEvents !== 'none' };
    };
    return { user: of('user'), reply: of('assistant'), focused: document.activeElement?.getAttribute('aria-label') ?? null };
  });
  const prompt = () => ev(() => { const p = document.querySelector('.prompt'); return { text: p.innerText.trim(), focused: document.activeElement === p }; });

  await away();
  await ev(() => { document.activeElement?.blur?.(); window.getSelection().removeAllRanges(); });
  const still = await look();
  check('control: with no pointer on a message and no focus in one, no action button is visible (the buttons are there: Copy on the message, Copy and Quote on the reply)',
    JSON.stringify(still.user?.words) === '["Copy"]' && JSON.stringify(still.reply?.words) === '["Copy","Quote"]' && !still.user.visible && !still.reply.visible, still);

  // Pointing at the message shows its Copy, and only its.
  const over = await ev(() => { const b = document.querySelector('.bubble[data-role="user"]').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; });
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: over[0], y: over[1] });
  await wait(200);
  const pointed = await look();
  check('pointing at the stored message shows its Copy; the reply shows none', pointed.user?.visible === true && pointed.reply?.visible === false, pointed);
  await away();

  // Tab into the reply: from the message's Copy, the next Tab lands on the reply's Copy.
  await ev(() => document.querySelector('.bubble[data-role="user"]').closest('.turn').querySelector('.msg-action').focus());
  await tab();
  const tabbed = await look();
  check('Tab into the reply focuses its Copy and shows Copy and Quote, the message above showing none',
    tabbed.focused === 'Copy reply' && tabbed.reply?.visible === true && JSON.stringify(tabbed.reply.words) === '["Copy","Quote"]' && tabbed.user?.visible === false, tabbed);

  // Copy: a stub clipboard records what the page writes.
  await ev(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.__copied.push(t); } } });
  });
  await key('Enter');
  await until(async () => JSON.stringify((await look()).reply?.words) === '["Copied","Quote"]', 3000, 'Copied').catch(() => {});
  const copied = await ev(() => window.__copied);
  const label = await look();
  check("Copy on the reply puts its exact markdown on the clipboard (**moon**, the list's dashes) and reads Copied",
    JSON.stringify(copied) === JSON.stringify([REPLY]) && JSON.stringify(label.reply?.words) === '["Copied","Quote"]', { copied, label });

  // Quote: an empty Prompt, then Tab on to Quote and press it.
  await ev(() => { const p = document.querySelector('.prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); });
  await ev(() => document.querySelector('.bubble[data-role="assistant"]').closest('.turn').querySelector('button[aria-label="Copy reply"]').focus());
  await tab();
  const atQuote = await look();
  await key('Enter');
  const want = ['> The **moon** pulls the sea.', '>', '> - high tide', '> - low tide'].join('\n');
  await until(async () => (await prompt()).text === want, 3000, 'the quote in Prompt').catch(() => {});
  const after = await prompt();
  check("Quote on the reply fills Prompt with the whole reply as '> ' lines, the focus in Prompt",
    atQuote.focused === 'Quote reply' && after.text === want && after.focused, { atQuote, after, want });

  await ev(() => { const p = document.querySelector('.prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); document.activeElement?.blur?.(); });
  stub.rows = [];
}
