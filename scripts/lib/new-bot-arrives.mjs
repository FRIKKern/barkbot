// New Bot opened while a picked bot's page is on its way stays as it is when that page comes (app/src/components/overlays/index.tsx
// Carried). Before, it was gone with the page before (routes/index.tsx Home key={botId}): the rest of the name went nowhere.
// Read on the live page with two bots, `first` (Ada) and `second` (Bea). Every call of the page that names Bea is held in the page
// itself until the dialog is as it should be, so no wait here is a guess at how long a page takes, and no read on the server
// runs out of time meanwhile. A scene starts from a page loaded anew, with no half-made bot kept (behaviour.mjs open).
export async function newBotArrives({ check, precondition, ev, open, base, until, click, key, page, stub, first, second }) {
  const look = () => ev(() => {
    const all = document.querySelectorAll('.dialog.new-bot'), d = all[0], name = d?.querySelector('.new-bot-name'), a = document.activeElement;
    const overlay = document.querySelector('.overlay'), beside = [...(overlay?.parentElement.children ?? [])].filter((x) => x !== overlay);
    const picked = (what) => d?.querySelector(`${what}[aria-pressed="true"]`)?.getAttribute('aria-label') ?? null;
    return {
      dialogs: all.length, overlay: overlay?.dataset.overlay ?? null, name: name?.value ?? null, marked: name ? [name.selectionStart, name.selectionEnd] : null,
      shape: picked('.shape-btn'), colour: picked('.swatch'),
      focus: a === document.body ? 'page' : `${a.closest('.dialog.new-bot') ? 'New Bot: ' : ''}${a.getAttribute('aria-label') ?? a.tagName}`,
      behind: beside.length > 0 && beside.every((x) => x.hasAttribute('inert')),
      // Whose conversation is drawn, whose name stands over it, and whether the page this scene began on is still there.
      log: document.querySelector('.convo [role=log]')?.dataset.botId ?? null, header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      bot: new URLSearchParams(location.search).get('bot'), before: !!window.__before?.isConnected, panel: document.querySelector('.app')?.dataset.panel ?? null,
    };
  });
  // A wait that runs out ends the run as a red, with what stood there instead.
  const comes = async (seen, what, ms = 15000) => {
    let late = null;
    try { await until(async () => seen(await look()), ms, what); } catch (e) { late = e; }
    precondition(late?.message, !late, late && await look());
    return look();
  };
  // A wait whose end the next check asks for: `late` is its red.
  const sees = async (seen, ms = 5000) => {
    let late = false;
    try { await until(async () => seen(await look()), ms, 'what the next check asks for'); } catch { late = true; }
    return { late, ...await look() };
  };
  const press = async (sel, of) => {
    const at = await ev((sel, of) => {
      const e = [...document.querySelectorAll(sel)].find((x) => !of || x.getAttribute('aria-label').split(', ')[0] === of), r = e?.getBoundingClientRect();
      return r?.width ? [r.x + r.width / 2, r.y + r.height / 2] : null;
    }, sel, of ?? null);
    precondition(`${of ?? sel} is there to press`, !!at, at);
    await click(...at);
  };
  const tile = (bot) => press('.rail-list .rail-tile', bot.name);
  const NEW_BOT = 'button[aria-label="New Bot"]:not(.rail-tile)';
  const here = (bot) => (s) => s.log === bot.id && s.bot === bot.id && s.header === bot.name;
  const waits = (s) => s.log === null && s.header === second.name && s.before;

  // Ada's page, new. Bea is picked, and her page waits while `act` runs; then it comes.
  const arrives = async (act) => {
    await open(`${base}/?bot=${first.id}`);
    await comes(here(first), `${first.name}'s page`);
    await ev((id) => {
      const real = window.fetch;
      let go;
      const gate = new Promise((ok) => { go = ok; }), held = (window.__held = { calls: 0, letGo: () => { window.fetch = real; go(); } });
      window.__before = document.querySelector('.app');
      window.fetch = async (u, init) => {
        if (`${u?.url ?? u}${typeof init?.body === 'string' ? init.body : ''}`.includes(id)) { held.calls++; await gate; }
        return real(u, init);
      };
    }, second.id);
    let before;
    try {
      const start = await look();
      precondition('nothing is open, and the panel is, before the pick', start.overlay === null && start.dialogs === 0 && start.panel === 'open' && start.before, start);
      await tile(second);
      await comes(waits, `${second.name}'s name over an empty conversation`);
      precondition(`the read of ${second.name}'s page is held`, await ev(() => window.__held.calls) > 0, null);
      await act();
      before = await look();
      precondition(`${second.name}'s page has not come yet`, waits(before), before);
    } finally {
      await ev(() => window.__held.letGo());
    }
    const after = await comes(here(second), `${second.name}'s page`);
    precondition(`${second.name}'s page is made anew`, !after.before, after);
    return { before, after };
  };
  const fill = async (last) => {
    await press(NEW_BOT);
    const s = await comes((s) => s.dialogs === 1 && s.focus === 'New Bot: Bot name', 'New Bot with the focus in its name');
    precondition('New Bot opens with no name', s.name === '', s);
    await page.send('Input.insertText', { text: 'Rosalind' });
    await press('.dialog.new-bot .shape-btn', 'star character shape');
    await press('.dialog.new-bot .swatch', 'Red character color');
    if (last === 'the name') await ev(() => { const i = document.querySelector('.new-bot-name'); i.focus(); i.setSelectionRange(4, 8); });
    const now = await look();
    precondition(`New Bot holds the name, the shape and the colour, with the focus on ${last}`, now.dialogs === 1 && now.name === 'Rosalind' && now.shape === 'star character shape' && now.colour === 'Red character color'
      && (last === 'the name' ? now.focus === 'New Bot: Bot name' && String(now.marked) === '4,8' : now.focus === 'New Bot: Red character color'), now);
  };
  const same = (a, b) => ['dialogs', 'overlay', 'name', 'shape', 'colour', 'focus', 'behind'].every((k) => a[k] === b[k]);

  // Controls: what is closed before the page comes, or belongs to the bot that is left, is not there on the page that comes.
  const shut = await arrives(async () => {
    await fill('the colour');
    await key('Escape');
    await comes((s) => s.dialogs === 0, 'New Bot to close');
  });
  check(`control: New Bot closed before ${second.name}'s page comes stays closed on it`, shut.after.dialogs === 0 && shut.after.overlay === null, shut);
  const editor = await arrives(async () => {
    await press('button[aria-label="Edit Bot avatar"]');
    await comes((s) => s.overlay === 'edit-avatar', 'the avatar editor');
  });
  check(`control: the avatar editor opened meanwhile goes as ${second.name}'s page comes`, editor.before.overlay === 'edit-avatar' && editor.after.overlay === null, editor);

  // The focus on the colour just picked. Escape closes New Bot and nothing else, and it does not come back with the next page.
  const looks = await arrives(() => fill('the colour'));
  const stood = same(looks.after, looks.before);
  check(`New Bot opened while ${second.name}'s page is on its way is still open when it comes, alone, with its name, shape and colour, the focus on the colour and the page behind it out of reach`, stood && looks.after.behind, looks);
  if (stood) {
    await key('Escape');
    const closed = await sees((s) => s.dialogs === 0);
    check(`one Escape then closes New Bot alone: the panel stays open, and the focus is on ${second.name}'s own New Bot button`,
      !closed.late && closed.overlay === null && closed.panel === 'open' && closed.focus === 'New Bot' && here(second)(closed), closed);
    await tile(first);
    const next = await comes(here(first), `${first.name}'s page again`);
    check('and it does not open by itself on the next page', next.dialogs === 0 && next.overlay === null, next);
  }

  // The focus in the name, four letters marked: the next letters take their place. Then Create, as in a New Bot opened later.
  const typed = await arrives(() => fill('the name'));
  const kept = same(typed.after, typed.before) && String(typed.after.marked) === String(typed.before.marked);
  check('and with the focus in the name, the same letters are marked there', kept, typed);
  if (kept) {
    await page.send('Input.insertText', { text: 'mary' });
    const wrote = await sees((s) => s.name === 'Rosamary');
    check('the next letters go on where the caret stood', !wrote.late && wrote.focus === 'New Bot: Bot name', wrote);
    const list = stub.prefs.get('barkbot.bots'), had = new Set(stub.prefs.keys());
    const made = () => [...stub.prefs].filter(([k, v]) => k.startsWith('barkbot.bot.') && !had.has(k) && v?.name === 'Rosamary').map(([k]) => k.slice('barkbot.bot.'.length));
    precondition('no such bot is there before Create', made().length === 0, made());
    try {
      await key('Enter');
      const opened = await sees((s) => s.header === 'Rosamary' && s.log !== null && s.log === made()[0] && s.dialogs === 0, 15000);
      const ids = made(), record = stub.prefs.get(`barkbot.bot.${ids[0]}`);
      check('Create in it makes that one bot with its looks, opens it and closes New Bot',
        !opened.late && ids.length === 1 && opened.bot === ids[0] && record.shape === 'star' && record.colour === 'Red' && stub.prefs.get('barkbot.bots').ids.filter((id) => id === ids[0]).length === 1 && opened.overlay === null, { opened, ids, record });
    } finally {
      // Off the page first, so that nothing is written of the bot after it is taken away.
      await open(`${base}/gate/oracle-turn-1040`);
      stub.prefs.set('barkbot.bots', list);
      for (const k of [...stub.prefs.keys()]) if (!had.has(k)) stub.prefs.delete(k);
    }
  }
}
