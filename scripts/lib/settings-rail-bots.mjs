// Settings opened from the Bot's computer card (Details.tsx, the settings-computer overlay) shows
// General's Bots in the rail group too, its rows in the rail's kept order (chat/railOrder.ts), and
// Search settings finds a bot's row by its name: typing it lists '<name> · General', and Enter shows
// General with that bot's Show in rail switch focused. Before, the card's Settings had no bots (no
// group), the rows came in record order, and the search left them out. Control: Settings from the
// account menu shows the same group. The live page with two made bots, `first` and `second`
// ({name, id}, `first` first in record order); the kept order is set to `second`, `first`, and it
// and the hidden list (localStorage) are cleared before and after.
const ORDER = 'barkbot.railOrder';
const HIDDEN = 'barkbot.hiddenBots';
const CARD = 'aside.details button.computer';
const FIELD = '.overlay input[aria-label="Search settings"]';

export async function settingsRailBots({ check, precondition, ev, open, base, click, key, type, wait, until, stub, host, first, second }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const tab = async (t) => {
    await ev((t) => [...document.querySelectorAll('.overlay .set-tab')].find((b) => b.textContent.trim() === t)?.setAttribute('data-test-tab', t), t);
    await clickOn(`.overlay [data-test-tab="${t}"]`);
  };
  const read = () => ev(() => {
    const d = document.querySelector('.overlay [role=dialog][aria-label="Grok Bot settings"]');
    const group = [...(d?.querySelectorAll('.set-body section') ?? [])].find((s) => s.querySelector(':scope > .set-group-head h3')?.textContent.trim() === 'Bots in the rail');
    const a = document.activeElement;
    return {
      open: !!d,
      head: d?.querySelector('.set-head h2')?.textContent ?? null,
      rows: group ? [...group.querySelectorAll('.set-row .set-label span')].map((s) => s.textContent.trim()).filter(Boolean) : null,
      switches: group ? [...group.querySelectorAll('[role=switch]')].map((s) => s.getAttribute('aria-label')) : null,
      hits: [...(d?.querySelectorAll('[role=listbox][aria-label="Matching settings"] [role=option]') ?? [])].map((o) => o.textContent.trim()),
      focus: a?.getAttribute('aria-label') ?? null,
      role: a?.getAttribute('role') ?? null,
      lit: !!a?.closest('.set-found'),
      rail: [...document.querySelectorAll('.rail-list .rail-tile')].map((t) => t.getAttribute('aria-label').split(', ')[0]),
    };
  });
  const order = [second.name, first.name];

  try {
    stub.hosts = host(true);
    await open(`${base}/?bot=${first.id}`);
    await ev(([o, h, ids]) => { localStorage.setItem(o, JSON.stringify(ids)); localStorage.removeItem(h); }, [ORDER, HIDDEN, [second.id, first.id]]);
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await read()).rail.length === 2 && (await ev((c) => !!document.querySelector(c), CARD)), 15000, "two bot tiles and the Bot's computer card").catch(() => {});
    await wait(300);
    const start = await read();
    precondition(`the live rail reads ${order.join(', ')} (the kept order, not record order) with the Bot's computer card on show`,
      start.rail.join() === order.join() && !start.open && (await ev((c) => !!document.querySelector(c), CARD)), start);

    await clickOn(CARD);
    await until(async () => (await read()).head === 'Computer', 3000, 'Settings on Computer').catch(() => {});
    await tab('General');
    await until(async () => (await read()).head === 'General', 3000, 'General').catch(() => {});
    const card = await read();
    check(`Settings opened from the Bot's computer card, on General, lists Bots in the rail as ${order.join(', ')} in rail order, each with its Show in rail switch`,
      card.open && JSON.stringify(card.rows) === JSON.stringify(order) && JSON.stringify(card.switches) === JSON.stringify(order.map((n) => `Show ${n} in rail`)), card);

    await tab('Updates');
    await ev((f) => { const i = document.querySelector(f); i?.focus(); i?.select(); }, FIELD);
    await type(first.name);
    await until(async () => (await read()).hits.length > 0, 3000, 'the matches').catch(() => {});
    const found = await read();
    check(`typing '${first.name}' in Search settings lists exactly '${first.name} · General'`, JSON.stringify(found.hits) === JSON.stringify([`${first.name} · General`]), found);
    await key('Enter');
    await until(async () => (await read()).role === 'switch', 3000, 'the switch').catch(() => {});
    await wait(100);
    const picked = await read();
    check(`Enter on '${first.name} · General' shows General with Show ${first.name} in rail focused and its row lit`,
      picked.head === 'General' && picked.role === 'switch' && picked.focus === `Show ${first.name} in rail` && picked.lit, picked);

    await ev(() => document.querySelector('.overlay [role=dialog] button[aria-label="Close dialog"]')?.click());
    await until(async () => !(await read()).open, 3000, 'Settings to close').catch(() => {});
    await clickOn('button[aria-label^="Open account menu"]');
    await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
    await clickOn('.overlay [data-test-settings]');
    await tab('General');
    await until(async () => (await read()).head === 'General', 3000, 'General').catch(() => {});
    const menu = await read();
    check(`control: Settings from the account menu, on General, lists the same Bots in the rail group (${order.join(', ')})`,
      menu.open && JSON.stringify(menu.rows) === JSON.stringify(order) && JSON.stringify(menu.rows) === JSON.stringify(card.rows), menu);
    await key('Escape');
    await wait(200);
  } finally {
    await ev(([o, h]) => { localStorage.removeItem(o); localStorage.removeItem(h); }, [ORDER, HIDDEN]).catch(() => {});
  }
}
