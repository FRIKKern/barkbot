// Connect apps' Bot templates (app/src/components/overlays/ConnectApps.tsx): a press opens a short list
// of starting bots; a pick gives way to Create new Bot filled in with that bot's name and First message,
// and nothing is made until Create, which sends the First message to the new bot (the stand-in).
// Control: the list closed without a pick (Escape, a second press) leaves Connect apps open and no dialog.
// Before, the row had no handler and a press did nothing.
// The live page against the stand-in Barkpark, loaded here so a second run starts the same.
const PLANNER = { name: 'Planner', first: 'Help me plan today. Ask what I have on, then give me a short list in order.' };

export async function botTemplates({ check, precondition, ev, stub, open, base, live, click, until, wait, key, press, dialog }) {
  const look = () => ev(() => ({
    open: document.querySelector('.overlay')?.getAttribute('data-overlay') ?? null,
    list: [...document.querySelectorAll('.ca-templates-menu [role=menuitem] .ca-template-name')].map((n) => n.textContent.trim()),
    name: document.querySelector('.dialog.new-bot .new-bot-name')?.value ?? null,
    first: document.querySelector('.dialog.new-bot .new-bot-first')?.value ?? null,
  }));
  const tap = async (sel) => {
    const at = await ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel);
    if (at) await click(...at);
  };
  const openApps = async () => {
    await tap('button[aria-label="Connect apps"]');
    await until(async () => (await look()).open === 'connect-apps', 5000, 'Connect apps').catch(() => {});
  };
  const openList = async () => {
    await tap('.connect-apps .ca-templates');
    await until(async () => (await look()).list.length > 0, 3000, 'the Bot templates list').catch(() => {});
  };

  stub.opened = []; await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('button[aria-label="Connect apps"]')), 15000, 'the live page').catch(() => {}); await wait(300);
  const writes0 = stub.writes.length, made0 = stub.made.length, sent0 = stub.sent.length;

  // Control: the list opens, and closing it without a pick keeps Connect apps open with no dialog.
  await openApps(); await openList();
  const shown = await look();
  precondition('Connect apps is open and Bot templates shows a short list starting with Planner', shown.open === 'connect-apps' && shown.list[0] === PLANNER.name && shown.list.length >= 4 && shown.list.length <= 5, shown);
  await key('Escape'); await wait(300);
  const escaped = await look();
  await openList(); await tap('.connect-apps .ca-templates'); await wait(300);
  const toggled = await look();
  check('control: closing the Bot templates list without a pick (Escape, a second press) leaves Connect apps open, no dialog, nothing written',
    escaped.open === 'connect-apps' && escaped.list.length === 0 && toggled.open === 'connect-apps' && toggled.list.length === 0 && !(await dialog()) && stub.writes.length === writes0, { escaped, toggled, writes: stub.writes.slice(writes0) });

  // The pick: Create new Bot opens filled in, and nothing is made until Create.
  await openList();
  await tap('.ca-templates-menu [role=menuitem]');
  await until(async () => (await look()).open === 'new-bot-dialog', 5000, 'Create new Bot').catch(() => {}); await wait(200);
  const filled = await look();
  check('picking the first Bot template opens Create new Bot with its name and First message, and makes nothing yet',
    filled.open === 'new-bot-dialog' && filled.name === PLANNER.name && filled.first === PLANNER.first && stub.writes.length === writes0 && stub.made.length === made0, { filled, writes: stub.writes.slice(writes0) });

  await press('Create');
  await until(() => stub.sent.length > sent0, 15000, "Planner's first message").catch(() => {});
  await until(async () => (await live()).header === PLANNER.name, 10000, 'Planner to open').catch(() => {}); await wait(300);
  const made = { header: (await live()).header, open: await dialog(), sent: stub.sent.slice(sent0).map((m) => m.content) };
  check("Create makes the template's bot, opens it, and sends its First message to the stand-in once",
    made.header === PLANNER.name && !made.open && JSON.stringify(made.sent) === JSON.stringify([PLANNER.first]), made);
}
