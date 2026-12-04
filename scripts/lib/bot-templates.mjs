// Connect apps' Bot templates (app/src/components/overlays/ConnectApps.tsx): a press opens a short list of
// starting bots; a pick closes Connect apps and opens Create new Bot with the template's name and First
// message, nothing made yet; Create makes it and sends that First message to the stand-in once.
// Control: closing the list without a pick (a second press, or Escape) leaves Connect apps open and no
// dialog. Before, Bot templates had no handler and opened nothing.
// Runs in the live page after createFirst, whose Create cleared the half-made draft.
export async function botTemplates({ check, ev, stub, live, until, wait, key, click, dialog }) {
  const name = 'Planner';
  const first = 'Help me plan my week. Ask what I need to get done, then make a list of steps.';
  const look = () => ev(() => ({
    open: document.querySelector('.overlay')?.getAttribute('data-overlay') ?? null,
    list: [...document.querySelectorAll('.connect-apps .ca-template-name')].map((n) => n.textContent.trim()),
    expanded: document.querySelector('.connect-apps .ca-templates')?.getAttribute('aria-expanded') ?? null,
    bot: document.querySelector('.dialog.new-bot .new-bot-name')?.value ?? null,
    first: document.querySelector('.dialog.new-bot .new-bot-first')?.value ?? null,
  }));
  const press = async (sel, text) => {
    const at = await ev(([s, t]) => { const b = [...document.querySelectorAll(s)].find((x) => !t || x.textContent.includes(t)); const r = b?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, [sel, text]);
    if (at) await click(...at);
    return !!at;
  };
  const openApps = async () => { await press('button[aria-label="Connect apps"]'); await until(async () => (await look()).open === 'connect-apps', 5000, 'Connect apps').catch(() => {}); };

  // Control: the list opens and closes without a pick, Connect apps stays, no dialog.
  const writes0 = stub.writes.length, made0 = stub.made.length, sent0 = stub.sent.length;
  await openApps();
  await press('.connect-apps .ca-templates');
  await until(async () => (await look()).list.length > 0, 3000, 'the template list').catch(() => {});
  const shown = await look();
  check('a press on Bot templates in Connect apps opens a list of four or five starting bots, Planner first',
    shown.open === 'connect-apps' && shown.expanded === 'true' && shown.list.length >= 4 && shown.list.length <= 5 && shown.list[0] === name, shown);
  await press('.connect-apps .ca-templates');
  await until(async () => (await look()).list.length === 0, 3000, 'the list to close').catch(() => {}); await wait(200);
  const again = await look();
  await press('.connect-apps .ca-templates');
  await until(async () => (await look()).list.length > 0, 3000, 'the list again').catch(() => {});
  await key('Escape'); await wait(300);
  const escaped = await look();
  check('control: closing the list without a pick (a second press, or Escape) leaves Connect apps open and no Create new Bot dialog',
    again.open === 'connect-apps' && again.list.length === 0 && again.expanded === 'false' && !(await dialog())
      && escaped.open === 'connect-apps' && escaped.list.length === 0 && !(await dialog()), { again, escaped });

  // A pick: Create new Bot, filled in, nothing written yet.
  await press('.connect-apps .ca-templates');
  await until(async () => (await look()).list.length > 0, 3000, 'the list for a pick').catch(() => {});
  await press('.connect-apps .ca-template', name);
  await until(dialog, 5000, 'Create new Bot').catch(() => {}); await wait(200);
  const picked = await look();
  check('picking Planner closes Connect apps and opens Create new Bot with its name and First message, nothing made yet',
    picked.open === 'new-bot-dialog' && picked.bot === name && picked.first === first && stub.writes.length === writes0 && stub.made.length === made0, picked);

  // Create makes it, opens it, and sends the First message to the stand-in once.
  await press('.dialog.new-bot button', 'Create');
  await until(() => stub.sent.length > sent0, 15000, "Planner's first message").catch(() => {}); await wait(500);
  const made = { header: (await live()).header, open: await dialog(), sent: stub.sent.slice(sent0).map((m) => m.content), made: stub.made.length - made0 };
  check("Create on a template's dialog makes the bot, opens it, and sends the template's First message to the stand-in once",
    made.header === name && !made.open && JSON.stringify(made.sent) === JSON.stringify([first]) && made.made === 1, made);
}
