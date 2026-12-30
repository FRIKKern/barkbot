// Connect apps' Bot templates (app/src/components/overlays/ConnectApps.tsx): a press opens a short list
// of starting bots; a pick gives way to Create new Bot filled in with that bot's name, and nothing is
// made until Create; then the bot's opening words lie unsent in its Prompt, and Enter sends them once (the stand-in).
// Control: the list closed without a pick (Escape, a second press) leaves Connect apps open and no dialog.
// Holding Enter on Planner repeats in Bot name. Only a fresh press there should create a bot.
// The live page against the stand-in Barkpark, loaded here so a second run starts the same.
const PLANNER = { name: 'Planner', first: 'Help me plan today. Ask what I have on, then give me a short list in order.' };

export async function botTemplates({ check, precondition, ev, stub, page, open, base, live, click, until, wait, key, press, dialog }) {
  const look = () => ev(() => ({
    open: document.querySelector('.overlay')?.getAttribute('data-overlay') ?? null,
    list: [...document.querySelectorAll('.ca-templates-menu [role=menuitem] .ca-template-name')].map((n) => n.textContent.trim()),
    row: document.querySelector('.ca-templates-menu [role=menuitem]:focus .ca-template-name')?.textContent.trim(),
    name: document.querySelector('.dialog.new-bot .new-bot-name')?.value ?? null,
    focused: !!document.querySelector('.dialog.new-bot .new-bot-name:focus'),
    create: document.querySelector('.dialog.new-bot .pill.primary:enabled')?.textContent.trim(),
    boxes: document.querySelectorAll('.dialog.new-bot :is(textarea, input)').length,
    prompt: document.querySelector('.prompt')?.innerText.trim() ?? null,
    bot: new URLSearchParams(location.search).get('bot'),
  }));
  const ready = (s) => s.open === 'new-bot-dialog' && s.name === PLANNER.name && s.boxes === 1 && s.focused && s.create === 'Create';
  const ids = () => stub.prefs.get('barkbot.bots')?.ids ?? [];
  // Both picks name a Planner. Wait for a new id and its own opening words each time.
  const opened = (before) => until(async () => {
    const s = await look();
    return s.bot && !before.includes(s.bot) && !s.open && s.prompt === PLANNER.first && (await live()).header === PLANNER.name;
  }, 15000, 'a new Planner to open with its words');
  const onePlanner = (before, writes, id) => {
    const [put, add] = writes;
    return !!id && !before.includes(id) && ids().length === before.length + 1 && ids().includes(id)
      && writes.length === 2 && put.method === 'PUT' && put.key === 'barkbot.bot.' + id && stub.prefs.get(put.key)?.name === PLANNER.name
      && add.method === 'PATCH' && add.key === 'barkbot.bots' && add.body.op === 'add' && add.body.item === id;
  };
  const tap = async (sel) => {
    const at = await ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r?.width && r.height ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel);
    precondition('visible before the click: ' + sel, !!at, { at });
    await click(...at);
  };
  const openApps = async () => {
    const before = await look();
    precondition('no overlay before Connect apps', !before.open, before);
    await tap('button[aria-label="Connect apps"]');
    await until(async () => (await look()).open === 'connect-apps', 5000, 'Connect apps');
  };
  const openList = async () => {
    const before = await look();
    precondition('Connect apps with the menu closed', before.open === 'connect-apps' && !before.list.length, before);
    await tap('.connect-apps .ca-templates');
    await until(async () => (await look()).row === PLANNER.name, 3000, 'Planner to have focus in Bot templates');
    const menu = await look();
    precondition('Planner is the focused first row with no Create dialog', menu.open === 'connect-apps' && menu.list[0] === PLANNER.name && menu.row === PLANNER.name && !menu.boxes, menu);
  };

  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('button[aria-label="Connect apps"]')), 15000, 'the live page');
  const writes0 = stub.writes.length, made0 = stub.made.length, sent0 = stub.sent.length;

  // Control: the list opens, and closing it without a pick keeps Connect apps open with no dialog.
  await openApps(); await openList();
  const shown = await look();
  precondition('Connect apps is open and Bot templates shows a short list starting with Planner', shown.open === 'connect-apps' && shown.list[0] === PLANNER.name && shown.list.length >= 4 && shown.list.length <= 5, shown);
  await key('Escape');
  await until(async () => !(await look()).list.length, 3000, 'Escape to close the menu');
  const escaped = await look();
  await openList(); await tap('.connect-apps .ca-templates');
  await until(async () => !(await look()).list.length, 3000, 'a second click to close the menu');
  const toggled = await look();
  check('control: closing the Bot templates list without a pick (Escape, a second press) leaves Connect apps open, no dialog, nothing written',
    escaped.open === 'connect-apps' && escaped.list.length === 0 && toggled.open === 'connect-apps' && toggled.list.length === 0 && !(await dialog()) && stub.writes.length === writes0, { escaped, toggled, writes: stub.writes.slice(writes0) });

  // The pick: Create new Bot opens filled in, and nothing is made until Create.
  await openList();
  await tap('.ca-templates-menu [role=menuitem]');
  await until(async () => ready(await look()), 5000, 'Create new Bot');
  const filled = await look();
  check('picking the first Bot template opens Create new Bot with its name, the name its only box, and makes nothing yet',
    filled.open === 'new-bot-dialog' && filled.name === PLANNER.name && filled.boxes === 1 && stub.writes.length === writes0 && stub.made.length === made0, { filled, writes: stub.writes.slice(writes0) });

  precondition('Create is on for Planner, no opening words in Prompt yet', ready(filled) && filled.prompt !== PLANNER.first && stub.writes.length === writes0, filled);
  const firstIds = [...ids()];
  await press('Create');
  await opened(firstIds); await wait(1500);
  const made = { header: (await live()).header, open: await dialog(), prompt: (await look()).prompt, sent: stub.sent.slice(sent0).map((m) => m.content) };
  check("Create makes the template's bot, opens it, and its opening words lie in Prompt, unsent",
    made.header === PLANNER.name && !made.open && made.prompt === PLANNER.first && made.sent.length === 0, made);
  check('control: a click on Create wrote one Planner and listed it once', onePlanner(firstIds, stub.writes.slice(writes0), (await look()).bot), stub.writes.slice(writes0));

  const prompt = await ev(() => { document.querySelector('.prompt')?.focus(); return document.querySelector('.prompt:focus')?.innerText.trim(); });
  precondition("Planner's words have focus and have not been sent", prompt === PLANNER.first && stub.sent.length === sent0 && stub.made.length === made0, { prompt, made });
  await key('Enter');
  await until(async () => stub.sent.length > sent0 && (await look()).prompt === '', 15000, "Planner's first message"); await wait(500);
  const gone = { prompt: (await look()).prompt, sent: stub.sent.slice(sent0).map((m) => m.content) };
  check('Enter then sends exactly those words, once', gone.prompt === '' && JSON.stringify(gone.sent) === JSON.stringify([PLANNER.first]), gone);

  // A keyboard pick. Keep Enter down across the change of focus and observe the repeat before keyup.
  await openApps(); await openList();
  const before = await look(), prior = [...ids()], w = stub.writes.length, m = stub.made.length, sent = stub.sent.length;
  const quiet = () => stub.writes.length === w && stub.made.length === m && stub.sent.length === sent;
  precondition("Planner has focus and the previous bot's Prompt is empty", before.row === PLANNER.name && before.prompt === '' && prior.includes(before.bot) && sent === sent0 + 1, before);
  const enter = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 };
  try {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...enter, text: '\r' });
    await until(async () => ready(await look()), 5000, 'Planner in the focused name field');
    const picked = await look();
    precondition('the pick alone filled Bot name, ready to create, nothing written', ready(picked) && quiet(), picked);
    await ev(() => {
      window.__templateEnter = (e) => {
        window.__templateEnter.seen = e.isTrusted && e.key === 'Enter' && e.repeat && e.defaultPrevented && e.target.matches('.new-bot-name:focus');
      };
      window.addEventListener('keydown', window.__templateEnter, { once: true });
    });
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...enter, text: '\r', autoRepeat: true });
    const consumed = await ev(() => new Promise((done) => requestAnimationFrame(() => done(window.__templateEnter.seen === true))));
    const held = await look();
    const kept = consumed && ready(held) && quiet();
    check('Enter held on Planner repeats in Bot name and leaves Create ready, with no writes',
      kept, { consumed, held, writes: stub.writes.slice(w) });
    if (!kept) return;
  } finally {
    try {
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...enter });
    } finally {
      await ev(() => {
        window.removeEventListener('keydown', window.__templateEnter);
        delete window.__templateEnter;
      });
    }
  }
  const released = await look();
  precondition('after release Planner is still ready, the old bot still open, nothing written',
    ready(released) && released.bot === before.bot && released.prompt === '' && quiet(), released);
  await key('Enter');
  await opened(prior);
  const fresh = await look(), writes = stub.writes.slice(w);
  check('one fresh Enter in Bot name creates one new Planner and leaves its words unsent',
    onePlanner(prior, writes, fresh.bot) && fresh.prompt === PLANNER.first && stub.made.length === m && stub.sent.length === sent, { fresh, writes });
}
