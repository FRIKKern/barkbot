// Settings' Search settings field finds a row on any page: typing "spell" lists exactly
// "Check spelling while typing · General", Enter shows General with that switch focused, "version"
// lists "Version · Updates", and Escape empties the field before a second one closes Settings.
// Command+F inside Settings focuses the field, not the conversation's find bar. Before this, finding
// a row meant opening each page. The live page (/) against the stand-in Barkpark; Settings is opened
// from the account menu (a gate scene keeps the captured sidebar, with no field).

const META = 4;
const CMD = { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 };
const F = { key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70 };
const FIELD = '.overlay input[aria-label="Search settings"]';

export async function settingsSearch({ check, precondition, ev, open, base, click, key, type, wait, until, stub, host, page }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const read = () => ev((f) => {
    const d = document.querySelector('.overlay [role=dialog][aria-label="Grok Bot settings"]');
    const a = document.activeElement;
    return {
      open: !!d,
      head: d?.querySelector('.set-head h2')?.textContent ?? null,
      field: !!d?.querySelector(f),
      value: d?.querySelector(f)?.value ?? null,
      onField: a === d?.querySelector(f),
      hits: [...(d?.querySelectorAll('[role=listbox][aria-label="Matching settings"] [role=option]') ?? [])].map((o) => o.textContent.trim()),
      focus: a?.getAttribute('aria-label') ?? null,
      role: a?.getAttribute('role') ?? null,
      lit: !!a?.closest('.set-found'),
      findBar: !!document.querySelector('.find-bar'),
    };
  }, FIELD);
  const cmdF = async () => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', modifiers: META, ...CMD });
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', modifiers: META, ...F });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', modifiers: META, ...F });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', modifiers: 0, ...CMD });
    await wait(150);
  };

  stub.hosts = host(true);
  await open(`${base}/`);
  await until(async () => (await ev(() => !!document.querySelector('button[aria-label^="Open account menu"]'))), 30000, 'the live page').catch(() => {});
  await wait(300);
  await clickOn('button[aria-label^="Open account menu"]');
  await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
  await clickOn('.overlay [data-test-settings]');
  // Start on Updates, so Enter on a General row has a page to change.
  await ev(() => [...document.querySelectorAll('.overlay .set-tab')].find((b) => b.textContent.trim() === 'Updates')?.setAttribute('data-test-tab', ''));
  await clickOn('.overlay [data-test-tab]');
  const start = await read();
  precondition('Settings is open on the live page, on Updates, with a Search settings field', start.open && start.head === 'Updates' && start.field && !start.onField, start);

  await cmdF();
  const focused = await read();
  check('Command+F inside Settings puts the focus on Search settings and opens no find bar behind it', focused.onField && !focused.findBar && focused.open, focused);

  await type('spell');
  await until(async () => (await read()).hits.length > 0, 3000, 'the matches').catch(() => {});
  const spell = await read();
  check("typing 'spell' in Search settings lists exactly 'Check spelling while typing · General'", JSON.stringify(spell.hits) === '["Check spelling while typing · General"]', spell);

  await key('Enter');
  await until(async () => (await read()).head === 'General', 3000, 'General').catch(() => {});
  await wait(100);
  const picked = await read();
  check("Enter on 'Check spelling while typing · General' shows General with that switch focused and lit, the field emptied (control: Settings was on Updates)",
    start.head === 'Updates' && picked.head === 'General' && picked.role === 'switch' && picked.focus === 'Check spelling while typing' && picked.lit && picked.value === '' && picked.open, picked);

  await cmdF();
  await type('VERSION');
  await until(async () => (await read()).hits.length > 0, 3000, 'the matches').catch(() => {});
  const version = await read();
  check("typing 'VERSION' (case ignored) lists exactly 'Version · Updates'", JSON.stringify(version.hits) === '["Version · Updates"]', version);

  await key('Escape');
  await wait(200);
  const cleared = await read();
  check('Escape in Search settings with words empties the field and its list and keeps Settings open', cleared.open && cleared.value === '' && cleared.hits.length === 0 && cleared.onField, cleared);

  await key('Escape');
  await until(async () => !(await read()).open, 3000, 'Settings to close').catch(() => {});
  const closed = await read();
  check('a second Escape on the empty field closes Settings, as before (control: the first one did not)', !closed.open && cleared.open, closed);
}
