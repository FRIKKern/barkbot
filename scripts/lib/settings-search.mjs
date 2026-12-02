// Settings' Search settings field (the live page only) lists the rows whose label matches, each with
// its page, and Enter shows that page with the row's control focused. Escape empties the field
// first and keeps Settings; a second Escape closes it. Before this, a row was found only by opening
// each page. Control: a gate scene's Settings has no field (the captured sidebar).
// The live page (/) against the stand-in Barkpark; Settings is opened from the account menu.

export async function settingsSearch({ check, precondition, ev, open, base, click, key, insert, wait, until, stub, host }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const FIELD = '.overlay [role=dialog] input[aria-label="Search settings"]';
  const read = () => ev((field) => {
    const d = document.querySelector('.overlay [role=dialog][aria-label="Grok Bot settings"]');
    const f = document.activeElement;
    return {
      open: !!d,
      field: !!document.querySelector(field),
      value: document.querySelector(field)?.value ?? null,
      head: d?.querySelector('.set-head h2')?.textContent ?? null,
      hits: [...(d?.querySelectorAll('[role=listbox][aria-label="Matching settings"] [role=option]') ?? [])].map((o) => o.textContent.trim()),
      focus: f === document.querySelector(field) ? 'field' : f?.getAttribute('aria-label') ?? null,
      marked: d?.querySelector('.set-found')?.textContent.trim().slice(0, 40) ?? null,
    };
  }, FIELD);

  // Control: the gate scene's Settings keeps the captured sidebar, no field.
  await open(`${base}/gate/oracle-settings`);
  await until(async () => (await read()).open, 15000, 'the gate scene Settings').catch(() => {});
  const gate = await read();

  stub.hosts = host(true);
  await open(`${base}/`);
  await until(async () => !!(await ev(() => !!document.querySelector('button[aria-label^="Open account menu"]'))), 30000, 'the live page').catch(() => {});
  await wait(300);
  await clickOn('button[aria-label^="Open account menu"]');
  await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
  await clickOn('.overlay [data-test-settings]');
  await until(async () => (await read()).field, 5000, 'Search settings').catch(() => {});
  await clickOn('.overlay [role=dialog] .set-tab:last-of-type');
  const start = await read();
  precondition('Settings is open on the live page with a Search settings field, Updates shown', start.open && start.field && start.head === 'Updates', start);
  check('control: a gate scene\'s Settings has no Search settings field (the captured sidebar)', gate.open && !gate.field, gate);

  await clickOn(FIELD);
  await insert('SPELL');
  await wait(150);
  const spell = await read();
  check("typing SPELL in Search settings lists exactly 'Check spelling while typing · General' (case ignored)", JSON.stringify(spell.hits) === '["Check spelling while typing · General"]' && spell.focus === 'field', spell);

  await key('Enter');
  await until(async () => (await read()).focus === 'Check spelling while typing', 3000, 'the switch to take focus').catch(() => {});
  const picked = await read();
  check('Enter shows General with the Check spelling while typing switch focused and its row marked, and the field empties', picked.head === 'General' && picked.focus === 'Check spelling while typing' && /^Check spelling/.test(picked.marked ?? '') && picked.value === '' && picked.hits.length === 0, picked);

  await clickOn(FIELD);
  await insert('vérsion');
  await wait(150);
  const version = await read();
  check("typing vérsion lists exactly 'Version · Updates' (accents ignored)", JSON.stringify(version.hits) === '["Version · Updates"]', version);

  await key('Escape');
  await wait(200);
  const cleared = await read();
  check('Escape in Search settings empties the field first and Settings stays open', cleared.open && cleared.value === '' && cleared.hits.length === 0, cleared);
  await key('Escape');
  await until(async () => !(await read()).open, 3000, 'Settings to close').catch(() => {});
  const closed = await read();
  check('a second Escape, on the empty field, closes Settings as today', !closed.open, closed);
}
