// Settings opened from the Bot's computer card (it opens on Computer) shows General's Bots in the rail
// group, one row per made bot in the rail's kept order (chat/railOrder.ts), and Search settings finds
// a bot's row by its name: "Bot 2" lists exactly "Bot 2 · General", Enter shows General with its
// Show Bot 2 in rail switch focused and lit. Control: Settings from the account menu shows the same
// group in the same order. Before, the card's Settings drew no group (its route passed no bots), the
// search left the bot rows out, and the group listed the bots in record order, not the rail's.
// `show(n)` loads the live page with n bots: the Main Bot first, then "Bot 0", "Bot 1", …; `ids`
// are those made bots' ids, in that order. The kept order is cleared before and after.
const ORDER = 'barkbot.railOrder';
const FIELD = '.overlay input[aria-label="Search settings"]';
const CARD = 'aside.details button.computer[data-picker="settings-computer"]';

export async function settingsRailBots({ check, precondition, ev, wait, until, click, key, type, show, ids }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const read = () => ev((f) => {
    const d = document.querySelector('.overlay [role=dialog][aria-label="Grok Bot settings"]');
    const a = document.activeElement;
    const group = [...(d?.querySelectorAll('.set-body section') ?? [])].find((s) => s.querySelector(':scope > .set-group-head h3')?.textContent.trim() === 'Bots in the rail');
    return {
      open: !!d,
      head: d?.querySelector('.set-head h2')?.textContent ?? null,
      rows: group ? [...group.querySelectorAll('.set-row [role=switch]')].map((s) => s.getAttribute('aria-label')) : null,
      hits: [...(d?.querySelectorAll('[role=listbox][aria-label="Matching settings"] [role=option]') ?? [])].map((o) => o.textContent.trim()),
      value: d?.querySelector(f)?.value ?? null,
      focus: a?.getAttribute('aria-label') ?? null,
      role: a?.getAttribute('role') ?? null,
      lit: !!a?.closest('.set-found'),
    };
  }, FIELD);
  const tab = async (name) => {
    await ev((n) => [...document.querySelectorAll('.overlay .set-tab')].find((b) => b.textContent.trim() === n)?.setAttribute('data-test-tab', n), name);
    await clickOn(`.overlay [data-test-tab="${name}"]`);
    await until(async () => (await read()).head === name, 3000, `the ${name} page`).catch(() => {});
    await wait(150);
    return read();
  };
  const close = async () => {
    await key('Escape');
    await until(async () => !(await read()).open, 3000, 'Settings to close').catch(() => {});
    await wait(150);
  };

  try {
    // The rail's kept order: Bot 2, Bot 0, Bot 1 (record order is Bot 0, Bot 1, Bot 2).
    await ev(([k, v]) => { localStorage.setItem(k, v); localStorage.removeItem('barkbot.hiddenBots'); }, [ORDER, JSON.stringify([ids[2], ids[0], ids[1]])]);
    await show(4);
    const tiles = await ev(() => [...document.querySelectorAll('.rail-list .rail-tile')].map((t) => t.getAttribute('aria-label').split(', ')[0]));
    precondition('the live rail shows Bot 2, Bot 0, Bot 1 under the Main Bot, in the kept order', tiles.join() === 'Bot 2,Bot 0,Bot 1', tiles);
    const want = ['Show Bot 2 in rail', 'Show Bot 0 in rail', 'Show Bot 1 in rail'].join();

    if (!(await ev((s) => !!document.querySelector(s), CARD))) {
      await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim().startsWith('Activity'))?.click());
      await wait(200);
    }
    await clickOn(CARD);
    await until(async () => (await read()).open, 5000, 'Settings from the card').catch(() => {});
    await wait(150);
    const fromCard = await read();
    precondition("the Bot's computer card opens Settings on Computer", fromCard.open && fromCard.head === 'Computer', fromCard);

    const general = await tab('General');
    check("Settings opened from the Bot's computer card, on General: Bots in the rail lists the made bots in rail order (Bot 2, Bot 0, Bot 1)", general.rows?.join() === want, general);

    await ev((f) => { const i = document.querySelector(f); i?.focus(); i?.select(); }, FIELD);
    await type('Bot 2');
    await until(async () => (await read()).hits.length > 0, 3000, 'the matches').catch(() => {});
    const found = await read();
    check("typing 'Bot 2' in Search settings lists exactly 'Bot 2 · General'", JSON.stringify(found.hits) === '["Bot 2 · General"]', found);
    // Escape empties the field, so the tabs come back in place of the matches.
    await key('Escape');
    await wait(150);
    await tab('Updates');
    await ev((f) => { const i = document.querySelector(f); i?.focus(); i?.select(); }, FIELD);
    await type('Bot 2');
    await until(async () => (await read()).hits.length > 0, 3000, 'the matches').catch(() => {});
    await key('Enter');
    await until(async () => (await read()).role === 'switch', 3000, "Bot 2's switch").catch(() => {});
    await wait(100);
    const picked = await read();
    check("Enter on 'Bot 2 · General' (from Updates) shows General with the Show Bot 2 in rail switch focused and lit, the field emptied",
      picked.head === 'General' && picked.role === 'switch' && picked.focus === 'Show Bot 2 in rail' && picked.lit && picked.value === '', picked);
    await close();

    await clickOn('button[aria-label^="Open account menu"]');
    await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
    await clickOn('.overlay [data-test-settings]');
    await until(async () => (await read()).open, 5000, 'Settings from the account menu').catch(() => {});
    const menu = await tab('General');
    check('control: Settings from the account menu, on General, shows the same Bots in the rail group in the same order', menu.open && menu.rows?.join() === want && general.rows?.join() === menu.rows?.join(), menu);
    await close();
  } finally {
    await ev((k) => localStorage.removeItem(k), ORDER).catch(() => {});
  }
}
