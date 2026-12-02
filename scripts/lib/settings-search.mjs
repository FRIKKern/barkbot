// Settings has a Search settings field over its sections on the live page: typing lists the rows
// whose label matches, each with its page; Enter shows that page with the row's control focused;
// Escape empties the field first and only then closes Settings. Before this, finding a row meant
// opening each page. Control: the oracle scene's Settings (a gate scene) has no field.
// The live page (/) against the stand-in Barkpark; Settings is opened from the account menu.

export async function settingsSearch({ check, precondition, ev, open, base, click, key, type, wait, until, stub, host }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const FIELD = '.overlay [role=dialog] input[aria-label="Search settings"]';
  const read = () => ev((f) => {
    const d = document.querySelector('.overlay [role=dialog][aria-label="Grok Bot settings"]');
    const a = document.activeElement;
    return {
      open: !!d,
      head: d?.querySelector('.set-head h2')?.textContent ?? null,
      field: !!document.querySelector(f),
      value: document.querySelector(f)?.value ?? null,
      hits: [...(d?.querySelectorAll('.set-search-list [role=option]') ?? [])].map((o) => o.textContent),
      focus: a && a !== document.body ? `${a.getAttribute('role') ?? a.tagName.toLowerCase()} ${a.getAttribute('aria-label') ?? ''}`.trim() : null,
    };
  }, FIELD);
  const settle = async (want, what) => { await until(async () => want(await read()), 3000, what).catch(() => {}); await wait(100); return read(); };
  const fresh = async () => {
    await clickOn(FIELD);
    await ev((f) => document.querySelector(f)?.select(), FIELD);
  };

  // Control: a gate scene keeps the captured sidebar, no field.
  await open(`${base}/gate/oracle-settings`);
  await until(async () => (await read()).open, 15000, 'the Settings scene').catch(() => {});
  const gate = await read();
  check('control: the Settings gate scene has no Search settings field (the captured sidebar)', gate.open && !gate.field, gate);

  stub.hosts = host(true);
  await open(`${base}/`);
  await until(async () => !!(await ev(() => !!document.querySelector('button[aria-label^="Open account menu"]'))), 30000, 'the live page').catch(() => {});
  await wait(300);
  await clickOn('button[aria-label^="Open account menu"]');
  await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
  await clickOn('.overlay [data-test-settings]');
  await ev(() => [...document.querySelectorAll('.overlay .set-tab')].find((b) => b.textContent.trim() === 'Updates')?.setAttribute('data-test-tab', ''));
  await clickOn('.overlay [data-test-tab]');
  const start = await settle((r) => r.open && r.field && r.head === 'Updates', 'Settings on Updates with its search field');
  precondition('Settings is open on the live page on Updates with a Search settings field', start.open && start.field && start.head === 'Updates', start);

  await fresh(); await type('spell');
  const spell = await settle((r) => r.hits.length > 0, 'the matches for spell');
  check("typing spell in Search settings lists exactly 'Check spelling while typing · General'", JSON.stringify(spell.hits) === '["Check spelling while typing · General"]', spell);

  await key('Enter');
  const picked = await settle((r) => r.head === 'General' && r.focus === 'switch Check spelling while typing', 'General with the switch focused');
  check('Enter on that match shows General with the Check spelling while typing switch focused, the list gone', picked.head === 'General' && picked.focus === 'switch Check spelling while typing' && picked.hits.length === 0, picked);

  await fresh(); await type('VÉRSION');
  const version = await settle((r) => r.hits.length > 0, 'the matches for version');
  check("typing VÉRSION (case and accent ignored) lists exactly 'Version · Updates'", JSON.stringify(version.hits) === '["Version · Updates"]', version);

  await key('Escape');
  const cleared = await settle((r) => r.value === '', 'the field to empty');
  check('Escape in a Search settings field with words empties it and keeps Settings open', cleared.open && cleared.value === '' && cleared.hits.length === 0, cleared);

  await key('Escape');
  const closed = await settle((r) => !r.open, 'Settings to close');
  check('a second Escape, on the empty field, closes Settings as before', !closed.open, closed);
}
