// Settings' Search settings field finds a row on any page: typing "spell" lists exactly
// "Check spelling while typing · General", Enter shows General with that switch focused, "version"
// lists "Version · Updates", and Escape empties the field before a second one closes Settings.
// Command+F inside Settings focuses the field, not the conversation's find bar; under 700 wide, where the field is not
// drawn, the key is left to the browser's own find. Before this, finding
// a row meant opening each page. "size" lists exactly "Text size · General" and Enter focuses its picked
// radio (#650 added the row after the list was written). Every row each page draws (a made bot's
// Bots in the rail row too, by the bot's name) is found under its page by its own label, and every
// match names a row that page draws. The live page (/) against the stand-in Barkpark; Settings is opened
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
    const d = document.querySelector('.overlay [role=dialog][aria-label="BarkBot settings"]');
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
      checked: a?.getAttribute('aria-checked') ?? null,
      group: a?.closest('[role=radiogroup]')?.getAttribute('aria-label') ?? null,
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

  // The last to hear the key says whether anything on the page took it.
  await page.send('Emulation.setDeviceMetricsOverride', { width: 640, height: 760, deviceScaleFactor: 0, mobile: false });
  const inSight = () => ev((f) => document.querySelector(f)?.getClientRects().length > 0, FIELD);
  await until(async () => !(await inSight()), 3000, 'the narrow window').catch(() => {});
  await ev(() => { window.__tookF = null; window.addEventListener('keydown', (e) => { if (e.key === 'f') window.__tookF = e.defaultPrevented; }); });
  await cmdF();
  const narrow = { ...(await read()), drawn: await inSight(), took: await ev(() => window.__tookF) };
  await page.send('Emulation.clearDeviceMetricsOverride');
  await until(inSight, 3000, 'the field again').catch(() => {});
  check("at 640 wide, where Search settings is not drawn, Command+F is left to the browser's own find: nothing on the page takes it and no find bar opens behind Settings",
    narrow.open && !narrow.drawn && narrow.took === false && !narrow.onField && !narrow.findBar, narrow);

  await cmdF();
  const focused = await read();
  check('Command+F inside Settings puts the focus on Search settings and opens no find bar behind it', focused.onField && !focused.findBar && focused.open, focused);

  // In a short window walk every match both ways, then reach the last one by wheel alone.
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 900, height: 400, deviceScaleFactor: 0, mobile: false });
    await type('e');
    const first = 'Theme · General', last = 'Version · Updates';
    await until(async () => (await read()).hits.includes(last), 3000, 'Version among the matches');
    const { hits } = await read();
    const view = () => ev((f) => {
      const list = document.querySelector('.overlay .set-hits'), box = list.getBoundingClientRect();
      const dialog = list.closest('[role=dialog]').getBoundingClientRect();
      const rows = [...list.querySelectorAll('[role=option]')];
      const visible = (row) => {
        const r = row.getBoundingClientRect();
        return r.height > 0 && r.top >= Math.max(box.top, dialog.top) && r.bottom <= Math.min(box.bottom, dialog.bottom);
      };
      return {
        picked: rows.findIndex((r) => r.getAttribute('aria-selected') === 'true' && visible(r)),
        onField: document.activeElement === document.querySelector(f), last: visible(rows.at(-1)),
        x: box.left + box.width / 2, y: box.top + box.height / 2, scroll: list.scrollTop,
      };
    }, FIELD);
    const start = await view();
    precondition('Theme is picked and Version starts out of view at 900 × 400', hits[0] === first && hits.at(-1) === last && start.picked === 0 && !start.last, { hits, start });
    const walk = async (arrow, step) => {
      const missed = [];
      for (let i = step > 0 ? 1 : hits.length - 2; i >= 0 && i < hits.length; i += step) {
        await key(arrow);
        let at = await view();
        if (at.picked !== i) await until(async () => (at = await view()).picked === i, 300, hits[i]).catch(() => {});
        if (at.picked !== i || !at.onField) missed.push({ expected: hits[i], at });
      }
      check(`${arrow} keeps every picked match inside the list and dialog with focus in Search settings`, !missed.length, missed);
    };
    await walk('ArrowDown', 1);
    await walk('ArrowUp', -1);
    const { x, y, last: already } = await view();
    await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: 2000 });
    await until(async () => (await view()).last, 3000, 'Version after a wheel over the matches').catch(() => {});
    const wheel = await view();
    check('the wheel brings Version into view without leaving Search settings', !already && wheel.last && wheel.scroll > 0 && wheel.onField, wheel);
    await key('Escape');
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }

  await type('spell');
  await until(async () => (await read()).hits.length > 0, 3000, 'the matches').catch(() => {});
  const spell = await read();
  check("typing 'spell' in Search settings lists exactly 'Check spelling while typing · General'", JSON.stringify(spell.hits) === '["Check spelling while typing · General"]', spell);

  // Made narrow with the words still in the field: neither it nor its matches are drawn, so the sections must be.
  const tabsDrawn = () => ev(() => [...document.querySelectorAll('.overlay .set-tab')].filter((b) => b.getClientRects().length).length);
  const wideTabs = await tabsDrawn();
  await page.send('Emulation.setDeviceMetricsOverride', { width: 640, height: 760, deviceScaleFactor: 0, mobile: false });
  await until(async () => !(await inSight()), 3000, 'the narrow window').catch(() => {});
  const narrowTabs = await tabsDrawn();
  await page.send('Emulation.clearDeviceMetricsOverride');
  await until(inSight, 3000, 'the field again').catch(() => {});
  check('with words in Search settings the matches stand in the place of the sections, and at 640 wide, where neither the field nor the matches are drawn, every section does',
    wideTabs === 0 && narrowTabs === 6, { wideTabs, narrowTabs });

  // Hidden while the window was narrow, the field lost the focus; wide again it has it back by itself, with its words.
  await until(async () => (await read()).onField, 2000, 'the focus back').catch(() => {});
  const wideAgain = await read();
  check('made wide again, Search settings has its focus and its words back, with nothing pressed', wideAgain.onField && wideAgain.value === 'spell', wideAgain);

  await cmdF();
  await key('Enter');
  await until(async () => (await read()).head === 'General', 3000, 'General').catch(() => {});
  await wait(100);
  const picked = await read();
  check("Enter on 'Check spelling while typing · General' shows General with that switch focused and lit, the field emptied (control: Settings was on Updates)",
    start.head === 'Updates' && picked.head === 'General' && picked.role === 'switch' && picked.focus === 'Check spelling while typing' && picked.lit && picked.value === '' && picked.open, picked);

  // Each page's drawn rows, read by the label rowControl (Settings.tsx) finds them by; the tabs give way
  // to the match list while the field holds words, so every page is read first.
  const tabs = await ev(() => [...document.querySelectorAll('.overlay .set-tab')].map((b) => b.textContent.trim()));
  const drawn = {};
  for (const t of tabs) {
    await ev((t) => [...document.querySelectorAll('.overlay .set-tab')].find((b) => b.textContent.trim() === t)?.click(), t);
    await until(async () => (await read()).head === t, 3000, `the ${t} page`).catch(() => {});
    await wait(150);
    drawn[t] = await ev(() => [...document.querySelectorAll('.overlay .set-body :is(.set-row, .set-drow, .set-prow)')]
      .map((r) => [...r.querySelectorAll('.set-label span, .set-plabel span')].map((s) => s.firstChild?.textContent?.trim() ?? '').find(Boolean))
      .filter(Boolean));
  }
  const unfound = [], stray = [];
  for (const [t, labels] of Object.entries(drawn)) {
    for (const label of labels) {
      await ev((f) => { const i = document.querySelector(f); i?.focus(); i?.select(); }, FIELD);
      await type(label);
      await until(async () => (await read()).hits.length > 0, 2000, `matches for ${label}`).catch(() => {});
      const { hits } = await read();
      if (!hits.includes(`${label} · ${t}`)) unfound.push(`${label} · ${t}`);
      for (const h of hits) { const at = h.lastIndexOf(' · '); if (!(drawn[h.slice(at + 3)] ?? []).includes(h.slice(0, at))) stray.push(h); }
    }
  }
  await ev((f) => { const i = document.querySelector(f); i?.focus(); i?.select(); }, FIELD);
  await key('Escape');
  await wait(150);
  const rows = Object.values(drawn).flat().length;
  check(`every row the Settings pages draw is found by Search settings under its page, and every match is a drawn row (${rows} rows on ${tabs.length} pages, Text size among General's)`,
    rows >= 15 && (drawn.General ?? []).includes('Text size') && unfound.length === 0 && stray.length === 0, { unfound, stray: [...new Set(stray)], drawn });

  await cmdF();
  await type('size');
  await until(async () => (await read()).hits.length > 0, 3000, 'the matches').catch(() => {});
  const size = await read();
  check("typing 'size' in Search settings lists exactly 'Text size · General'", JSON.stringify(size.hits) === '["Text size · General"]', size);
  await key('Enter');
  await until(async () => (await read()).role === 'radio', 3000, 'the Text size radio').catch(() => {});
  await wait(100);
  const sized = await read();
  check("Enter on 'Text size · General' shows General with Text size's picked radio focused and the row lit",
    sized.head === 'General' && sized.role === 'radio' && sized.checked === 'true' && sized.group === 'Text size' && sized.lit && sized.value === '' && sized.open, sized);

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
