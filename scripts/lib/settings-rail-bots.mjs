// Settings opened from the Bot's computer card (Details.tsx, the settings-computer overlay) shows
// General's Bots in the rail group too, its rows in the rail's kept order (chat/railOrder.ts), and
// Search settings finds a bot's row by its name: typing it lists '<name> · General', and Enter shows
// General with that bot's Show in rail switch focused. Before, the card's Settings had no bots (no
// group), the rows came in record order, and the search left them out. Control: Settings from the
// account menu shows the same group. The live page with two made bots, `first` and `second`
// ({name, id}, `first` first in record order); the kept order is set to `second`, `first`, and it
// and the hidden list (localStorage) are restored afterwards. With search open, change the order as
// another tab would, then change the records under the same dialog, including a bot called Theme.
const ORDER = 'barkbot.railOrder';
const HIDDEN = 'barkbot.hiddenBots';
const CARD = 'aside.details button.computer';
const FIELD = '.overlay input[aria-label="Search settings"]';

export async function settingsRailBots({ check, precondition, ev, open, base, click, key, type, until, stub, host, first, second }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    precondition(`a button to click at ${sel}`, !!at, at);
    await click(...at);
  };
  const tab = async (t) => {
    await ev((t) => [...document.querySelectorAll('.overlay .set-tab')].find((b) => b.textContent.trim() === t)?.setAttribute('data-test-tab', t), t);
    await clickOn(`.overlay [data-test-tab="${t}"]`);
    await until(async () => (await read()).head === t, 5000, t);
  };
  const read = () => ev(() => {
    const d = document.querySelector('.overlay [role=dialog][aria-label="BarkBot settings"]');
    const group = [...(d?.querySelectorAll('.set-body section') ?? [])].find((s) => s.querySelector(':scope > .set-group-head h3')?.textContent.trim() === 'Bots in the rail');
    const a = document.activeElement;
    const field = d?.querySelector('input[aria-label="Search settings"]');
    const options = [...(d?.querySelectorAll('[role=listbox][aria-label="Matching settings"] [role=option]') ?? [])];
    const selected = options.filter((o) => o.getAttribute('aria-selected') === 'true');
    const active = field?.getAttribute('aria-activedescendant');
    return {
      open: !!d,
      head: d?.querySelector('.set-head h2')?.textContent ?? null,
      rows: group ? [...group.querySelectorAll('.set-row .set-label span')].map((s) => s.textContent.trim()).filter(Boolean) : null,
      switches: group ? [...group.querySelectorAll('[role=switch]')].map((s) => s.getAttribute('aria-label')) : null,
      hits: options.map((o) => o.textContent.trim()),
      query: field?.value, onField: a === field, active,
      at: active && selected.length === 1 && document.getElementById(active) === selected[0] ? options.indexOf(selected[0]) : -1,
      focus: a?.getAttribute('aria-label') ?? null,
      role: a?.getAttribute('role') ?? null,
      lit: !!a?.closest('.set-found'),
      rail: [...document.querySelectorAll('.rail-list .rail-tile')].map((t) => t.getAttribute('aria-label').split(', ')[0]),
    };
  });
  const order = [second.name, first.name];
  const saved = { hosts: stub.hosts, prefs: stub.prefs };
  let storage;

  try {
    stub.hosts = host(true);
    await open(`${base}/?bot=${first.id}`);
    storage = await ev((keys) => keys.map((key) => [key, localStorage.getItem(key)]), [ORDER, HIDDEN]);
    await ev(([o, h, ids]) => { localStorage.setItem(o, JSON.stringify(ids)); localStorage.removeItem(h); }, [ORDER, HIDDEN, [second.id, first.id]]);
    await open(`${base}/?bot=${first.id}`);
    await until(async () => {
      const { rail } = await read();
      return rail.length === 2 && rail.join() === order.join() && (await ev((c) => !!document.querySelector(c), CARD));
    }, 15000, "two ordered bot tiles and the Bot's computer card");
    const start = await read();
    precondition(`the live rail reads ${order.join(', ')} (the kept order, not record order) with the Bot's computer card on show`,
      start.rail.join() === order.join() && !start.open && (await ev((c) => !!document.querySelector(c), CARD)), start);

    await clickOn(CARD);
    await until(async () => (await read()).head === 'Computer', 5000, 'Settings on Computer');
    await tab('General');
    const card = await read();
    check(`Settings opened from the Bot's computer card, on General, lists Bots in the rail as ${order.join(', ')} in rail order, each with its Show in rail switch`,
      card.open && JSON.stringify(card.rows) === JSON.stringify(order) && JSON.stringify(card.switches) === JSON.stringify(order.map((n) => `Show ${n} in rail`)), card);

    await tab('Updates');
    await ev((f) => { const i = document.querySelector(f); i?.focus(); i?.select(); }, FIELD);
    await type(first.name);
    await until(async () => (await read()).hits.length > 0, 5000, 'the matches');
    const found = await read();
    check(`typing '${first.name}' in Search settings lists exactly '${first.name} · General'`, JSON.stringify(found.hits) === JSON.stringify([`${first.name} · General`]), found);
    await key('Enter');
    await until(async () => (await read()).role === 'switch', 5000, 'the switch');
    const picked = await read();
    check(`Enter on '${first.name} · General' shows General with Show ${first.name} in rail focused and its row lit`,
      picked.head === 'General' && picked.role === 'switch' && picked.focus === `Show ${first.name} in rail` && picked.lit, picked);

    await ev(() => document.querySelector('.overlay [role=dialog] button[aria-label="Close dialog"]')?.click());
    await until(async () => !(await read()).open, 5000, 'Settings to close');
    await clickOn('button[aria-label^="Open account menu"]');
    await until(() => ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].some((r) => r.textContent.trim().startsWith('Settings'))), 5000, 'the Settings menu item');
    await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
    await clickOn('.overlay [data-test-settings]');
    await until(async () => (await read()).open, 5000, 'Settings from the menu');
    await tab('General');
    const menu = await read();
    check(`control: Settings from the account menu, on General, lists the same Bots in the rail group (${order.join(', ')})`,
      menu.open && JSON.stringify(menu.rows) === JSON.stringify(order) && JSON.stringify(menu.rows) === JSON.stringify(card.rows), menu);
    // Re-read the same route without replacing Settings (as in avatar-save.mjs). Wait for the
    // changed rows as well as a fresh list read. Removing an id from ORDER alone only moves it.
    stub.prefs = new Map(saved.prefs);
    const nameBot = (bot, name) => {
      const record = `barkbot.bot.${bot.id}`;
      stub.prefs.set(record, { ...saved.prefs.get(record), name });
    };
    const refresh = async (rows) => {
      const from = stub.readKeys.length;
      await ev(() => history.replaceState(history.state, '', location.href));
      await until(async () => stub.readKeys.slice(from).includes('barkbot.bots') && JSON.stringify((await read()).rows) === JSON.stringify(rows), 15000, `fresh rows: ${rows.join(', ')}`);
    };
    const matches = (s, names) => JSON.stringify(s.hits) === JSON.stringify(names.map((n) => `${n} · General`));
    const search = async (query, names) => {
      await ev((f) => document.querySelector(f).focus(), FIELD);
      const empty = await read();
      precondition('a fresh search in the empty field', empty.onField && empty.query === '' && !empty.active && !empty.hits.length, empty);
      await type(query);
      await until(async () => {
        const s = await read();
        return s.onField && s.query === query && matches(s, names) && s.at === 0;
      }, 5000, `the first of ${names.join(', ')} selected`);
    };
    const down = async (to) => {
      const before = await read();
      precondition('Down starts one row above its destination in Search settings', before.onField && before.at === to - 1, before);
      await key('ArrowDown');
      await until(async () => (await read()).at === to, 5000, `Down to option ${to + 1}`);
      return read();
    };
    const enter = async () => {
      const before = await read();
      precondition('Enter starts in the search field with a selected option', before.onField && before.query && before.at >= 0, before);
      await key('Enter');
      await until(async () => {
        const s = await read();
        return s.head === 'General' && s.query === '' && !s.hits.length && !s.onField && (s.role === 'switch' || s.role === 'combobox');
      }, 5000, 'Enter to clear the search and focus a control');
      return read();
    };

    nameBot(first, 'Team Ada');
    nameBot(second, 'Team Bea');
    await refresh(['Team Bea', 'Team Ada']);
    await search('Team', ['Team Bea', 'Team Ada']);
    const ada = await down(1);
    await ev(([key, ids]) => {
      const oldValue = localStorage.getItem(key), newValue = JSON.stringify(ids);
      localStorage.setItem(key, newValue);
      window.dispatchEvent(new StorageEvent('storage', { key, oldValue, newValue, storageArea: localStorage }));
    }, [ORDER, [first.id, second.id]]);
    await until(async () => matches(await read(), ['Team Ada', 'Team Bea']), 5000, 'Ada moved above Bea');
    const moved = await read(), afterMove = await enter();
    check('Down picks Team Ada, moving her first keeps her selected and Enter focuses her switch',
      ada.at === 1 && moved.at === 0 && moved.active === ada.active && afterMove.role === 'switch' && afterMove.focus === 'Show Team Ada in rail', { ada, moved, afterMove });

    nameBot(first, 'Theme Ada');
    nameBot(second, 'Theme Bea');
    await refresh(['Theme Ada', 'Theme Bea']);
    await search('Theme', ['Theme', 'Theme Ada', 'Theme Bea']);
    await down(1);
    const bea = await down(2);
    nameBot(second, 'Theme');
    await refresh(['Theme Ada', 'Theme']);
    const renamed = await read(), afterRename = await enter();
    check('Bea renamed Theme stays selected and opens her own switch beside the Theme setting',
      matches(renamed, ['Theme', 'Theme Ada', 'Theme']) && renamed.at === 2 && renamed.active === bea.active && afterRename.role === 'switch' && afterRename.focus === 'Show Theme in rail', { bea, renamed, afterRename });

    // Keep two hits after removal so clamping the old index would land on Theme Ada.
    await search('Theme', ['Theme', 'Theme Ada', 'Theme']);
    await down(1);
    await down(2);
    stub.prefs.set('barkbot.bots', { ids: [first.id] });
    await refresh(['Theme Ada']);
    const gone = await read(), afterRemoval = await enter();
    check('when the selected bot disappears the first match is selected and Enter focuses the Theme control',
      matches(gone, ['Theme', 'Theme Ada']) && gone.at === 0 && afterRemoval.role === 'combobox' && afterRemoval.focus === 'Theme', { gone, afterRemoval });
    await key('Escape');
    await until(async () => !(await read()).open, 5000, 'Settings to close');
  } finally {
    Object.assign(stub, saved);
    if (storage) {
      await ev((pairs) => {
        for (const [key, value] of pairs) {
          if (value === null) localStorage.removeItem(key);
          else localStorage.setItem(key, value);
        }
      }, storage);
      // Drop the dialog and the in-memory order and records even when a wait failed.
      await open(`${base}/?bot=${first.id}`);
    }
  }
}
