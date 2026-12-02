// Create new Bot's First message (app/src/components/overlays/NewBotDialog.tsx): words typed there go
// to the new bot as it opens, as if typed in its Prompt, so its conversation starts at once; with the
// box empty Create sends nothing. Before, a new bot opened empty and the words were typed again.
// Run after newBotDraft, whose Create cleared the draft, so the box opens empty.
// Sent, the words are gone from the new bot's Prompt, and a reload does not bring them back.
// Before, StrictMode's second run of Prompt's start put them back in the box after they went.
export async function createFirst({ check, precondition, ev, stub, page, live, until, wait, key, openDialog, typeName, press, dialog, reload }) {
  const box = () => ev(() => { const a = document.querySelector('.dialog.new-bot .new-bot-first'); return a ? { tag: a.tagName, value: a.value } : null; });
  const typeFirst = async (t) => { await ev(() => { const a = document.querySelector('.new-bot-first'); a.focus(); a.select(); }); await page.send('Input.insertText', { text: t }); await wait(30); };
  const prompt = () => ev(() => document.querySelector('.prompt')?.innerText.trim() ?? null);

  // Empty: Create opens the new bot as before, and nothing is sent or opened on the computer.
  let sent0 = stub.sent.length, made0 = stub.made.length;
  await openDialog();
  const opened = await box();
  precondition('Create new Bot shows an empty First message box', opened?.tag === 'TEXTAREA' && opened.value === '', { opened });
  await typeName('Wisp'); await press('Create');
  await until(async () => (await live()).header === 'Wisp', 10000, 'Wisp to open').catch(() => {}); await wait(1500);
  const empty = { header: (await live()).header, open: await dialog(), sent: stub.sent.slice(sent0).map((m) => m.content), made: stub.made.length - made0, prompt: await prompt() };
  check('Create with the First message box empty opens the new bot and sends nothing', empty.header === 'Wisp' && !empty.open && empty.sent.length === 0 && empty.made === 0 && empty.prompt === '', empty);

  // Words: kept with the half-made bot after Escape; Create makes the bot, opens it, and they go once.
  sent0 = stub.sent.length; made0 = stub.made.length; const to0 = stub.to.length;
  await openDialog(); await typeName('Lark'); await typeFirst('hello lark');
  await key('Escape'); await wait(200);
  await openDialog();
  const kept = await box();
  await press('Create');
  await until(() => stub.sent.length > sent0, 15000, "Lark's first message").catch(() => {}); await wait(500);
  const id = await ev(() => new URLSearchParams(location.search).get('bot'));
  const made = stub.made.slice(made0);
  const words = { kept: kept?.value ?? null, header: (await live()).header, open: await dialog(), sent: stub.sent.slice(sent0).map((m) => m.content), to: stub.to.slice(to0), made, record: stub.prefs.get(`barkbot.bot.${id}`)?.session_id ?? null, prompt: await prompt() };
  check('Create with a First message makes the bot, opens it, and sends exactly those words once, to its new conversation (kept in the half-made draft after Escape)',
    words.kept === 'hello lark' && words.header === 'Lark' && !words.open && JSON.stringify(words.sent) === '["hello lark"]' && made.length === 1 && words.to.join() === made[0] && words.record === made[0] && words.prompt === '', words);

  // A reload: Lark's Prompt is still empty, and the words were not sent again. Control: words typed by
  // hand in Lark's Prompt and not sent come back after a reload (so the reload reads kept words at all).
  const settled = async (want) => { await until(async () => (await live()).header === 'Lark' && (await prompt()) === want, 8000, `Lark's Prompt to read "${want}"`).catch(() => {}); await wait(300); };
  const sent1 = stub.sent.length;
  await reload(); await settled('');
  const after = { header: (await live()).header, prompt: await prompt(), sent: stub.sent.slice(sent1).map((m) => m.content) };
  await ev(() => document.querySelector('.prompt')?.focus()); await page.send('Input.insertText', { text: 'by hand' }); await wait(300);
  const typed = await prompt();
  await reload(); await settled('by hand');
  const hand = { typed, header: (await live()).header, prompt: await prompt(), sent: stub.sent.slice(sent1).map((m) => m.content) };
  check("after a reload the new bot's Prompt is still empty and its First message is not sent again (control: words typed by hand in its Prompt, not sent, come back after a reload)",
    words.prompt === '' && after.header === 'Lark' && after.prompt === '' && hand.typed === 'by hand' && hand.header === 'Lark' && hand.prompt === 'by hand' && after.sent.length === 0 && hand.sent.length === 0, { after, hand });
  // The hand-typed words go, so a later rule finds no words kept for Lark.
  await ev(() => { const p = document.querySelector('.prompt'); p?.focus(); if (p) window.getSelection()?.selectAllChildren(p); }); await key('Backspace'); await wait(300);
}
