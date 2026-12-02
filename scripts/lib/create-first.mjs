// Create new Bot's First message (app/src/components/overlays/NewBotDialog.tsx): words typed there go
// to the new bot as it opens, as if typed in its Prompt, so its conversation starts at once; with the
// box empty Create sends nothing. Before, a new bot opened empty and the words were typed again.
// Run after newBotDraft, whose Create cleared the draft, so the box opens empty.
export async function createFirst({ check, precondition, ev, stub, page, live, until, wait, key, openDialog, typeName, press, dialog }) {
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
}
