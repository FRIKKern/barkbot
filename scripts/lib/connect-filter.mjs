// Connect apps: the search and the categories narrow the apps shown. A query keeps the apps whose
// name or line holds it (case aside), a category keeps its own apps (This Mac's are Mac), a section
// with none left is not drawn, and with nothing left one line says so. All with an empty query is
// the capture (oracle-connect-apps), so the opening state is the control.
// The page is the oracle scene /gate/oracle-connect-apps: the real view, opened over the main screen.
export async function connectFilter({ check, precondition, ev, open, base, until, key, type }) {
  const look = () => ev(() => {
    const view = document.querySelector('.connect-apps');
    return {
      sections: [...(view?.querySelectorAll('.ca-sections section h3') ?? [])].map((h) => h.textContent.trim()),
      apps: [...(view?.querySelectorAll('.ca-sections .ca-app .ca-name > span:first-child') ?? [])].map((n) => n.textContent.trim()),
      pressed: [...(view?.querySelectorAll('.ca-cats [aria-pressed=true]') ?? [])].map((b) => b.textContent.trim()),
      value: view?.querySelector('input[aria-label="Search across apps and skills"]')?.value ?? null,
      empty: view?.querySelector('.ca-empty')?.textContent ?? null,
    };
  });
  const press = (name) => ev((n) => [...document.querySelectorAll('.connect-apps .ca-cats button')].find((b) => b.textContent.trim() === n)?.click(), name);
  const focusField = () => ev(() => { const f = document.querySelector('.connect-apps input[aria-label="Search across apps and skills"]'); f?.focus(); f?.select(); });
  const settle = (ok, what) => until(async () => ok(await look()), 3000, what).catch(() => {});
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  const all = ['Google Drive', 'Google Calendar', 'Notion', 'Slack', 'Granola', 'Firecrawl', 'Messages', 'Notes', 'Reminders', 'Calendar', 'Location', 'Contacts', '1Password'];
  const mac = ['Messages', 'Notes', 'Reminders', 'Calendar', 'Location', 'Contacts'];

  await open(`${base}/gate/oracle-connect-apps`);
  await settle((l) => l.apps.length > 0, 'the Connect apps scene');
  const start = await look();
  precondition('the Connect apps scene is up with All pressed', same(start.pressed, ['All']), start);
  check('control: All with an empty query shows every app in its three sections, and no empty line', start.value === '' && same(start.apps, all) && same(start.sections, ['Recommended for you', 'This Mac', 'Password managers']) && start.empty === null, start);

  await focusField();
  await type('Cal');
  await settle((l) => l.value === 'Cal' && l.apps.length < all.length, 'the query');
  const cal = await look();
  check('typing Cal leaves the apps whose name holds it, Google Calendar and Calendar, and drops the section left empty', cal.value === 'Cal' && same(cal.apps, ['Google Calendar', 'Calendar']) && same(cal.sections, ['Recommended for you', 'This Mac']), cal);

  await press('Mac');
  await settle((l) => same(l.pressed, ['Mac']) && l.apps.length === 1, 'Mac with Cal');
  const calMac = await look();
  check('pressing Mac with Cal typed leaves Calendar only, under This Mac', same(calMac.pressed, ['Mac']) && same(calMac.apps, ['Calendar']) && same(calMac.sections, ['This Mac']), calMac);

  await focusField();
  await key('Backspace');
  await settle((l) => l.value === '', 'the cleared query');
  const macOnly = await look();
  check('Mac with the query cleared leaves This Mac only, all six of its apps', macOnly.value === '' && same(macOnly.apps, mac) && same(macOnly.sections, ['This Mac']) && macOnly.empty === null, macOnly);

  await type('texts');
  await settle((l) => l.value === 'texts', 'a query on a line');
  const line = await look();
  check('a query matches an app\'s line too: texts leaves Messages (Read and reply to texts)', same(line.apps, ['Messages']), line);

  await focusField();
  await type('zzqx');
  await settle((l) => l.empty !== null, 'the empty line');
  const none = await look();
  check('with nothing left one line says so: No apps match “zzqx”, and no section is drawn', none.value === 'zzqx' && none.apps.length === 0 && none.sections.length === 0 && none.empty === 'No apps match “zzqx”', none);

  await focusField();
  await key('Backspace');
  await press('All');
  await settle((l) => same(l.pressed, ['All']) && l.value === '', 'All again');
  const back = await look();
  check('All with the query cleared shows everything again, as it opened', same(back.apps, start.apps) && same(back.sections, start.sections) && back.empty === null, back);
}
