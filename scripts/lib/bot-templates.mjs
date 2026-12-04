// Bot templates in Connect apps (app/src/components/overlays/ConnectApps.tsx, startDraft in NewBotDialog.tsx):
// the button opens a short list of starting bots; a pick opens Create new Bot in Connect apps' place with the
// template's name and First message filled in, and Create makes the bot and sends those words to it.
// Control: closing the list without a pick (Escape, or the button again) leaves Connect apps open, no dialog.
// Before, the button did nothing. Runs on the live page after create-first, whose Create cleared the draft.
export async function botTemplates({ check, precondition, ev, stub, live, until, wait, key, click, press, dialog }) {
  const tap = async (sel) => {
    const p = await ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel);
    if (p) await click(...p);
    await wait(200);
  };
  const look = () => ev(() => ({
    open: document.querySelector('.overlay')?.getAttribute('data-overlay') ?? null,
    list: [...document.querySelectorAll('.connect-apps [role=menu] [role=menuitem] .ca-tpl-name')].map((n) => n.textContent.trim()),
    expanded: document.querySelector('.connect-apps .ca-templates')?.getAttribute('aria-expanded') ?? null,
    newBot: !!document.querySelector('.dialog.new-bot'),
    name: document.querySelector('.dialog.new-bot .new-bot-name')?.value ?? null,
    first: document.querySelector('.dialog.new-bot .new-bot-first')?.value ?? null,
  }));
  const openList = async () => { await tap('.connect-apps .ca-templates'); await until(async () => (await look()).list.length > 0, 3000, 'the Bot templates list').catch(() => {}); };
  const tpl = await ev(async () => (await import('/src/components/overlays/ConnectApps.tsx')).botTemplates[0]);

  const made0 = stub.made.length, writes0 = stub.writes.length;
  await tap('button[aria-label="Connect apps"]');
  await until(async () => (await look()).open === 'connect-apps', 5000, 'Connect apps').catch(() => {});
  await openList();
  const listed = await look();
  precondition('Bot templates in Connect apps opens a list of four or five templates, the first named as the page\'s own first template',
    listed.open === 'connect-apps' && listed.list.length >= 4 && listed.list.length <= 5 && listed.expanded === 'true' && listed.list[0] === tpl?.name && !!tpl?.first, { listed, tpl });

  // Control: the list closes without a pick, by Escape and by the button again; Connect apps stays.
  await key('Escape'); await wait(300);
  const escaped = await look();
  await openList();
  await tap('.connect-apps .ca-templates');
  const toggled = await look();
  check('control: closing the Bot templates list without a pick (Escape, or the button again) leaves Connect apps open, no Create new Bot, nothing written',
    escaped.open === 'connect-apps' && escaped.list.length === 0 && !escaped.newBot && toggled.open === 'connect-apps' && toggled.list.length === 0 && toggled.expanded === 'false' && !toggled.newBot && stub.writes.length === writes0 && stub.made.length === made0,
    { escaped, toggled, writes: stub.writes.slice(writes0) });

  // A pick: Create new Bot opens in Connect apps' place, filled in, nothing made yet; Create makes it and sends the words once.
  await openList();
  await tap('.connect-apps [role=menuitem]');
  await until(async () => (await look()).newBot, 3000, 'Create new Bot').catch(() => {});
  const filled = { ...(await look()), writes: stub.writes.length - writes0 };
  const sent0 = stub.sent.length;
  await press('Create');
  await until(() => stub.sent.length > sent0, 15000, `${tpl?.name}'s first message`).catch(() => {}); await wait(500);
  const made = { header: (await live()).header, open: await dialog(), sent: stub.sent.slice(sent0).map((m) => m.content), made: stub.made.length - made0 };
  check('press Bot templates, pick the first: Create new Bot shows its name and First message (nothing made yet), and Create makes that bot and sends exactly those words once',
    filled.open === 'new-bot-dialog' && filled.newBot && filled.name === tpl?.name && filled.first === tpl?.first && filled.writes === 0
      && made.header === tpl?.name && !made.open && JSON.stringify(made.sent) === JSON.stringify([tpl?.first]) && made.made === 1,
    { filled, made, tpl });
}
