// What's new closes on a press anywhere else in Settings, as Escape and a second press on its mark
// do: before this only those two closed it, so the list stayed over the Updates rows being clicked.
// Opened, a click on the Automatic updates row closes the list and Settings stays open on Updates.
// Control: a click inside the list keeps it open.
export async function whatsNewOutside({ check, precondition, ev, open, base, click, wait, until, stub, host }) {
  const at = (sel) => ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
  const clickOn = async (sel) => { const p = await at(sel); if (p) await click(...p); await wait(250); return !!p; };
  const MARK = '.overlay [role=dialog] button.set-notes';
  const read = () => ev(() => {
    const d = document.querySelector('.overlay [role=dialog]');
    return {
      head: d?.querySelector('.set-head h2')?.textContent ?? null,
      mark: !!d?.querySelector('button.set-notes'),
      list: !!d?.querySelector('.set-whatsnew-list'),
      expanded: d?.querySelector('button.set-notes')?.getAttribute('aria-expanded') ?? null,
    };
  });

  stub.hosts = host(true);
  await open(`${base}/`);
  await until(async () => (await ev(() => !!document.querySelector('button[aria-label^="Open account menu"]') && document.querySelector('.computer-state')?.textContent === 'Asleep')), 30000, 'the live page with its computer').catch(() => {});
  await wait(300);
  await clickOn('button[aria-label^="Open account menu"]');
  await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
  await clickOn('.overlay [data-test-settings]');
  await ev(() => [...document.querySelectorAll('.overlay .set-tab')].find((b) => b.textContent.trim() === 'Updates')?.setAttribute('data-test-tab', 'Updates'));
  await clickOn('.overlay [data-test-tab="Updates"]');
  await ev(() => [...document.querySelectorAll('.overlay [role=dialog] .set-drow')].find((r) => r.textContent.includes('Automatic updates'))?.querySelector('.set-label')?.setAttribute('data-test-row', ''));
  const shut = await read();
  precondition('Settings > Updates opened on the live page with its notes mark a button, the list closed', shut.head === 'Updates' && shut.mark && !shut.list, shut);

  await clickOn(MARK);
  const opened = await read();
  await clickOn('.overlay .set-whatsnew-list h3');
  const inside = await read();
  // The row's label is the press: say what is under that point, so a list over it fails here.
  const row = await at('.overlay [data-test-row]');
  const hit = row && await ev(([x, y]) => { const e = document.elementFromPoint(x, y); return { row: !!e?.closest('[data-test-row]'), list: !!e?.closest('.set-whatsnew') }; }, row);
  precondition('What\'s new opened, and the Automatic updates row is under the press, not the list', opened.list && opened.expanded === 'true' && hit?.row && !hit.list, { opened, hit });
  if (row) await click(...row);
  await wait(250);
  const outside = await read();

  check("control: a click inside What's new keeps it open", inside.list && inside.expanded === 'true' && inside.head === 'Updates', inside);
  check("a click on the Automatic updates row closes What's new, and Settings stays open on Updates", !outside.list && outside.expanded === 'false' && outside.head === 'Updates', outside);
}
