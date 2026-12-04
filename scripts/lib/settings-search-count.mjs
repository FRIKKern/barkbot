// Search settings tells a screen reader how many settings match: a hidden polite status (.set-count)
// says '1 setting' for "spell" and 'No settings match' for "zzz" about 400 ms after the last letter, so
// each letter is not read. Before this, the list and its No settings match line said nothing. Control:
// when Settings opens the status is there, polite, and empty, so nothing is said. The live page (/)
// against the stand-in Barkpark; Settings is opened from the account menu (a gate scene has no field).

const FIELD = '.overlay input[aria-label="Search settings"]';

export async function settingsSearchCount({ check, precondition, ev, open, base, click, type, wait, until, stub, host }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const look = () => ev((f) => {
    const d = document.querySelector('.overlay [role=dialog][aria-label="Grok Bot settings"]');
    const status = d?.querySelector('.set-count');
    return {
      open: !!d,
      value: d?.querySelector(f)?.value ?? null,
      hits: [...(d?.querySelectorAll('[role=listbox][aria-label="Matching settings"] [role=option]') ?? [])].map((o) => o.textContent.trim()),
      none: !!d?.querySelector('.set-nohits'),
      status: status ? status.textContent : null,
      role: status?.getAttribute('role') ?? null,
      live: status?.getAttribute('aria-live') ?? null,
    };
  }, FIELD);
  const focusField = () => ev((f) => { const i = document.querySelector(f); i?.focus(); i?.select(); }, FIELD);
  const settle = (ok, what) => until(async () => ok(await look()), 3000, what).catch(() => {});

  stub.hosts = host(true);
  await open(`${base}/`);
  await until(async () => (await ev(() => !!document.querySelector('button[aria-label^="Open account menu"]'))), 30000, 'the live page').catch(() => {});
  await wait(300);
  await clickOn('button[aria-label^="Open account menu"]');
  await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
  await clickOn('.overlay [data-test-settings]');
  await wait(600);
  const start = await look();
  precondition('Settings is open on the live page with an empty Search settings field', start.open && start.value === '', start);
  check('control: when Settings opens its search status is there, polite, and empty', start.role === 'status' && start.live === 'polite' && start.status === '', start);

  await focusField();
  await type('spell');
  await settle((l) => l.value === 'spell' && l.status === '1 setting', 'the spell count');
  const spell = await look();
  check("typing 'spell' in Search settings puts '1 setting' in its status once typing settles", spell.value === 'spell' && spell.hits.length === 1 && spell.status === '1 setting', spell);

  await focusField();
  await type('zzz');
  await settle((l) => l.value === 'zzz' && l.status === 'No settings match', 'the zzz count');
  const none = await look();
  check("typing 'zzz' in Search settings puts 'No settings match' in its status once typing settles", none.value === 'zzz' && none.hits.length === 0 && none.none && none.status === 'No settings match', none);
}
