// Connect apps' Bot templates (app/src/components/overlays/BotTemplates.tsx): the button opens a short
// list of starting bots; a pick opens Create new Bot with the template's name and First message, and
// Create there makes the bot and sends those words to it. Before, the button had no handler.
// Control: Escape in the list closes the list only; Connect apps stays open and no dialog opens.
// The live page against the stand-in, run after createFirst, whose Create cleared the draft.
const FIRST = { name: 'Day planner', first: 'Help me plan today. Ask me what I have on first, then give me a short plan in order.' };

export async function botTemplates({ check, precondition, ev, stub, live, until, wait, key, click, press, dialog }) {
  const look = () => ev(() => {
    const view = document.querySelector('.connect-apps');
    const button = view?.querySelector('.ca-templates');
    const list = view?.querySelector('[role=menu][aria-label="Bot templates"]');
    return {
      overlay: document.querySelector('.overlay')?.getAttribute('data-overlay') ?? null,
      apps: !!view,
      expanded: button?.getAttribute('aria-expanded') ?? null,
      rows: [...(list?.querySelectorAll('[role=menuitem] .ca-tpl-name') ?? [])].map((n) => n.textContent.trim()),
      inList: !!list && list.contains(document.activeElement),
    };
  });
  const at = (sel) => ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel);
  const pressAt = async (sel) => { const p = await at(sel); if (p) await click(...p); return !!p; };
  const openApps = async () => { await pressAt('button[aria-label="Connect apps"]'); await until(async () => (await look()).apps, 5000, 'Connect apps').catch(() => {}); };
  const openList = async () => { await pressAt('.connect-apps .ca-templates'); await until(async () => (await look()).rows.length > 0, 3000, 'the Bot templates list').catch(() => {}); };

  // Control: the list opens, and Escape there closes it only.
  await openApps();
  const closed = await look();
  precondition('Connect apps is open from the rail, its Bot templates list shut', closed.overlay === 'connect-apps' && closed.expanded === 'false' && closed.rows.length === 0, closed);
  await openList();
  const listed = await look();
  check('a press on Bot templates opens a list of four or five starting bots, the focus in it', listed.expanded === 'true' && listed.rows.length >= 4 && listed.rows.length <= 5 && listed.rows[0] === FIRST.name && listed.inList, listed);
  await key('Escape'); await wait(200);
  const shut = { ...(await look()), dialog: await dialog() };
  check('control: Escape in the list closes it and leaves Connect apps open, with no Create new Bot', shut.overlay === 'connect-apps' && shut.rows.length === 0 && shut.expanded === 'false' && !shut.dialog, shut);

  // A pick: Create new Bot in Connect apps' place, filled in; nothing made until Create.
  const sent0 = stub.sent.length, made0 = stub.made.length, w0 = stub.writes.length;
  await openList();
  await pressAt('.connect-apps [role=menuitem]');
  await until(dialog, 5000, 'Create new Bot').catch(() => {});
  await wait(200);
  const filled = await ev(() => ({
    overlay: document.querySelector('.overlay')?.getAttribute('data-overlay') ?? null,
    name: document.querySelector('.dialog.new-bot .new-bot-name')?.value ?? null,
    first: document.querySelector('.dialog.new-bot .new-bot-first')?.value ?? null,
  }));
  const before = { writes: stub.writes.length - w0, made: stub.made.length - made0 };
  check("a pick on the first template opens Create new Bot showing its name and First message, and makes nothing yet",
    filled.overlay === 'new-bot-dialog' && filled.name === FIRST.name && filled.first === FIRST.first && before.writes === 0 && before.made === 0, { filled, before });

  await press('Create');
  await until(() => stub.sent.length > sent0, 15000, "the template bot's first message").catch(() => {}); await wait(500);
  const made = { header: (await live()).header, open: await dialog(), sent: stub.sent.slice(sent0).map((m) => m.content), made: stub.made.length - made0 };
  check("Create makes the template's bot, opens it, and sends its First message once to the stand-in",
    made.header === FIRST.name && !made.open && JSON.stringify(made.sent) === JSON.stringify([FIRST.first]) && made.made === 1, made);
}
