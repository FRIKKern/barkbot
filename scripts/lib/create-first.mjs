// Create new Bot and the words that go with a half-made bot (app/src/components/overlays/NewBotDialog.tsx, chat/new-bot-draft.ts):
// the dialog has no box for them, as Grok 1.11.1 has none, so the words of a First message kept from when it had one lie unsent in
// the new bot's Prompt after Create, also after a reload, until its person presses Enter; with none, Prompt is empty.
// Run after newBotDraft, whose Create cleared the draft.
// Before, the dialog had the box, and Create sent what was in it as the new bot opened.
export async function createFirst({ check, precondition, ev, stub, page, live, until, wait, key, openDialog, typeName, press, dialog, reload }) {
  const KEPT = 'barkbot.draft.:new-bot';
  const prompt = () => ev(() => document.querySelector('.prompt')?.innerText.trim() ?? null);
  const settled = async (name, want) => { await until(async () => (await live()).header === name && (await prompt()) === want, 12000, `${name}'s Prompt to read "${want}"`).catch(() => {}); };

  // No words: Create opens the new bot, and nothing is sent or opened on the computer.
  let sent0 = stub.sent.length, made0 = stub.made.length;
  await openDialog();
  const fields = await ev(() => [...document.querySelectorAll('.dialog.new-bot :is(input, textarea)')].map((x) => x.getAttribute('aria-label')));
  await typeName('Wisp'); await press('Create');
  await until(async () => (await live()).header === 'Wisp', 10000, 'Wisp to open').catch(() => {}); await wait(1500);
  const empty = { fields, header: (await live()).header, open: await dialog(), sent: stub.sent.slice(sent0).map((m) => m.content), made: stub.made.length - made0, prompt: await prompt() };
  check('Create new Bot has one box, the name; Create opens the new bot with an empty Prompt and sends nothing', fields.join() === 'Bot name' && empty.header === 'Wisp' && !empty.open && empty.sent.length === 0 && empty.made === 0 && empty.prompt === '', empty);

  // A half-made bot kept with words from before: Create opens it, and they lie in its Prompt.
  sent0 = stub.sent.length; made0 = stub.made.length; const to0 = stub.to.length;
  await openDialog(); await typeName('Lark'); await key('Escape'); await wait(200);
  const kept = await ev((k) => { const d = JSON.parse(localStorage.getItem(k) ?? 'null'); if (d) localStorage.setItem(k, JSON.stringify({ ...d, first: 'hello lark' })); return d; }, KEPT);
  precondition('the half-made Lark is kept in the browser', kept?.name === 'Lark' && kept.first === '', { kept });
  await reload(); await wait(300);
  await openDialog(); await press('Create');
  await settled('Lark', 'hello lark'); await wait(1500);
  const lies = { header: (await live()).header, open: await dialog(), prompt: await prompt(), sent: stub.sent.length - sent0, made: stub.made.length - made0, kept: await ev((k) => localStorage.getItem(k), KEPT) };
  await reload(); await settled('Lark', 'hello lark'); await wait(500);
  const again = { header: (await live()).header, prompt: await prompt(), sent: stub.sent.length - sent0 };
  check('the words kept with a half-made bot lie unsent in the new bot\'s Prompt after Create, and after a reload; the next New Bot has none of them',
    lies.header === 'Lark' && !lies.open && lies.prompt === 'hello lark' && lies.sent === 0 && lies.made === 0 && lies.kept === null && again.header === 'Lark' && again.prompt === 'hello lark' && again.sent === 0, { lies, again });

  await ev(() => document.querySelector('.prompt')?.focus()); await key('Enter');
  await until(() => stub.sent.length > sent0, 15000, "Lark's first message").catch(() => {}); await wait(500);
  const id = await ev(() => new URLSearchParams(location.search).get('bot'));
  const made = stub.made.slice(made0);
  const words = { sent: stub.sent.slice(sent0).map((m) => m.content), to: stub.to.slice(to0), made, record: stub.prefs.get(`barkbot.bot.${id}`)?.session_id ?? null, prompt: await prompt() };
  check('Enter sends exactly those words once, to the new bot\'s new conversation',
    JSON.stringify(words.sent) === '["hello lark"]' && made.length === 1 && words.to.join() === made[0] && words.record === made[0] && words.prompt === '', words);

  // A reload: Lark's Prompt is still empty, and the words were not sent again. Control: words typed by
  // hand in Lark's Prompt and not sent come back after a reload (so the reload reads kept words at all).
  const sent1 = stub.sent.length;
  await reload(); await settled('Lark', ''); await wait(300);
  const after = { header: (await live()).header, prompt: await prompt(), sent: stub.sent.slice(sent1).map((m) => m.content) };
  await ev(() => document.querySelector('.prompt')?.focus()); await page.send('Input.insertText', { text: 'by hand' }); await wait(300);
  const typed = await prompt();
  await reload(); await settled('Lark', 'by hand'); await wait(300);
  const hand = { typed, header: (await live()).header, prompt: await prompt(), sent: stub.sent.slice(sent1).map((m) => m.content) };
  check("once sent, a reload leaves the new bot's Prompt empty and sends nothing again (control: words typed by hand in its Prompt, not sent, come back after a reload)",
    words.prompt === '' && after.header === 'Lark' && after.prompt === '' && hand.typed === 'by hand' && hand.header === 'Lark' && hand.prompt === 'by hand' && after.sent.length === 0 && hand.sent.length === 0, { after, hand });
  // The hand-typed words go, so a later rule finds no words kept for Lark.
  await ev(() => { const p = document.querySelector('.prompt'); p?.focus(); if (p) window.getSelection()?.selectAllChildren(p); }); await key('Backspace'); await wait(300);
}
