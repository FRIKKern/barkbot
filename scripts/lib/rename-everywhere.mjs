// A rename reaches the overlays at once (app/src/routes/index.tsx, the scene's bots): after the open
// bot is renamed to Scout in the Bot name field, Settings > General > Bots in the rail names it Scout
// (row and switch), and typing scout in Create new Bot shows 'You already have a bot named Scout'.
// Before, the overlays read the bots as the page was loaded, so they still said the old name until a
// reload. Control: before the rename the row says the old name. The page is opened again after.
export async function renameEverywhere({ check, precondition, ev, open, live, until, wait, stub, base, nameIn, freshStore, host, rec, HOST_ID, click, key, page }) {
  const PIA = '0b1c2d3e-4f5a-4b6c-8d7e-8f9a0b1c2d3e', QUIN = '1c2d3e4f-5a6b-4c7d-9e8f-9a0b1c2d3e4f';
  stub.hosts = host(true); stub.sessions = []; freshStore(); stub.prefs.set('barkbot.bots', { ids: [PIA, QUIN] });
  stub.prefs.set(`barkbot.bot.${PIA}`, rec('Pia', HOST_ID, null)); stub.prefs.set(`barkbot.bot.${QUIN}`, rec('Quin', HOST_ID, null));
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  // Settings from the account menu, on General: the Bots in the rail rows and their switches.
  const railRows = async () => {
    await clickOn('button[aria-label^="Open account menu"]');
    await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
    await clickOn('.overlay [data-test-settings]');
    await ev(() => [...document.querySelectorAll('.overlay .set-tab')].find((b) => b.textContent.trim() === 'General')?.setAttribute('data-test-tab', 'General'));
    await clickOn('.overlay [data-test-tab="General"]');
    const read = () => ev(() => {
      const d = document.querySelector('.overlay [role=dialog][aria-label="BarkBot settings"]');
      const group = [...(d?.querySelectorAll('.set-body section') ?? [])].find((s) => s.querySelector(':scope > .set-group-head h3')?.textContent.trim() === 'Bots in the rail');
      return {
        open: !!d,
        rows: group ? [...group.querySelectorAll('.set-row .set-label span')].map((s) => s.textContent.trim()).filter(Boolean) : null,
        switches: group ? [...group.querySelectorAll('[role=switch]')].map((s) => s.getAttribute('aria-label')) : null,
      };
    });
    await until(async () => (await read()).rows !== null, 3000, 'Bots in the rail').catch(() => {});
    const got = await read();
    await ev(() => document.querySelector('.overlay [role=dialog] button[aria-label="Close dialog"]')?.click());
    await until(async () => !(await read()).open, 3000, 'Settings to close').catch(() => {});
    return got;
  };

  await open(`${base}/?bot=${PIA}`); await until(async () => (await live()).header === 'Pia', 15000, "Pia's page").catch(() => {}); await wait(500);
  const before = await railRows();
  precondition("Pia's page is open and Settings' Bots in the rail lists Pia and Quin", before.open && !!before.rows?.includes('Quin'), before);
  check("control: before the rename, Settings' Bots in the rail names the open bot Pia",
    !!before.rows?.includes('Pia') && !before.rows.includes('Scout') && !!before.switches?.includes('Show Pia in rail'), before);

  // Rename Pia to Scout in the details panel's Bot name field, as a person does.
  const w0 = stub.writes.length;
  const at = await ev(() => { const r = document.querySelector('.who-name').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await click(...at); await ev(() => document.querySelector('.who-name').select()); await key('Backspace'); await page.send('Input.insertText', { text: 'Scout' }); await wait(100); await key('Enter');
  await until(() => stub.writes.slice(w0).some((w) => nameIn(w) === 'Scout'), 5000, 'the rename').catch(() => {}); await wait(300);
  const header = (await live()).header;

  const after = await railRows();
  check("after renaming the open bot to Scout, Settings' Bots in the rail says Scout, row and switch, without a reload (control: the header says Scout)",
    header === 'Scout' && !!after.rows?.includes('Scout') && !after.rows.includes('Pia') && !!after.switches?.includes('Show Scout in rail') && !after.switches.includes('Show Pia in rail'), { header, after });

  await clickOn('button[aria-label="New Bot"]');
  await until(() => ev(() => !!document.querySelector('.dialog.new-bot')), 5000, 'the New Bot dialog').catch(() => {});
  await ev(() => { const i = document.querySelector('.new-bot-name'); i?.focus(); i?.select(); });
  await page.send('Input.insertText', { text: 'scout' }); await wait(150);
  const dialog = await ev(() => ({
    open: !!document.querySelector('.dialog.new-bot'),
    line: document.querySelector('.dialog.new-bot .new-bot-same')?.textContent.trim() ?? null,
  }));
  check("after the rename, typing scout in Create new Bot shows 'You already have a bot named Scout'",
    dialog.open && dialog.line === 'You already have a bot named Scout', dialog);
  await key('Escape'); await wait(200);

  // A later read can bring this tab's own save back, or a newer one from another tab.
  const record = `barkbot.bot.${PIA}`;
  const shown = async () => ({ header: (await live()).header, title: await ev(() => document.title) });
  const named = (v, name) => v.header === name && v.title === `${name} · BarkBot`;
  const pick = async (names, want) => {
    const clicked = await clickOn(names.map((n) => `:is(.rail-main, .rail-list) .rail-tile[aria-label^="${n}"]`).join(', '));
    await until(async () => named(await shown(), want), 10000, `${want}'s heading and tab title`).catch(() => {});
    return { clicked, ...await shown() };
  };
  await clickOn('.who-name'); await ev(() => document.querySelector('.who-name').select());
  await key('Backspace'); await page.send('Input.insertText', { text: 'Birch' }); await key('Enter');
  await until(async () => stub.prefs.get(record)?.name === 'Birch' && named(await shown(), 'Birch'), 5000, 'Birch saved here').catch(() => {});
  const here = await shown();
  precondition('Birch was saved here and appears in the heading and tab title', stub.prefs.get(record)?.name === 'Birch' && named(here, 'Birch'), here);
  for (const want of ['Birch', 'Pine']) {
    if (want === 'Pine') stub.prefs.set(record, { ...stub.prefs.get(record), name: 'Pine' });
    const away = await pick(['Quin'], 'Quin');
    // A cached list may still say Birch when the tile is pressed.
    const back = await pick(['Birch', 'Pine'], want);
    check(want === 'Birch' ? 'returning from Quin keeps the name saved here in the heading and title' : 'returning from Quin shows Pine, saved in another tab after Birch, in the heading and title',
      away.clicked && named(away, 'Quin') && back.clicked && named(back, want), { away, back });
  }
  await open(`${base}/?bot=${PIA}`);
}
