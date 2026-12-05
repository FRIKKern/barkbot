// Connect apps: a search that leaves nothing in the picked category says how many match in All, with a
// button in the empty line that picks All. With Developer tools pressed, 'calendar' leaves no app there,
// yet Google Calendar and This Mac's Calendar match in All: the line reads Show 2 in All, and its press
// shows both with All pressed and the focus on All. Control: in All, 'calendar' lists them, no such line.
// The page is the oracle scene /gate/oracle-connect-apps: the real view, opened over the main screen.
export async function connectElsewhere({ check, precondition, ev, open, base, until, type }) {
  const look = () => ev(() => {
    const view = document.querySelector('.connect-apps');
    return {
      apps: [...(view?.querySelectorAll('.ca-sections .ca-app .ca-name > span:first-child') ?? [])].map((n) => n.textContent.trim()),
      pressed: [...(view?.querySelectorAll('.ca-cats [aria-pressed=true]') ?? [])].map((b) => b.textContent.trim()),
      value: view?.querySelector('input[aria-label="Search across apps and skills"]')?.value ?? null,
      empty: view?.querySelector('.ca-empty')?.textContent ?? null,
      button: view?.querySelector('.ca-empty button')?.textContent.trim() ?? null,
      focused: document.activeElement?.closest('.ca-cats') ? document.activeElement.textContent.trim() : null,
    };
  });
  const press = (name) => ev((n) => [...document.querySelectorAll('.connect-apps .ca-cats button')].find((b) => b.textContent.trim() === n)?.click(), name);
  const focusField = () => ev(() => { const f = document.querySelector('.connect-apps input[aria-label="Search across apps and skills"]'); f?.focus(); f?.select(); });
  const settle = (ok, what) => until(async () => ok(await look()), 3000, what).catch(() => {});
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const both = ['Google Calendar', 'Calendar'];

  await open(`${base}/gate/oracle-connect-apps`);
  await settle((l) => l.apps.length > 0, 'the Connect apps scene');
  const start = await look();
  precondition('the Connect apps scene is up with All pressed and an empty search', same(start.pressed, ['All']) && start.value === '' && start.apps.length > 0, start);

  await focusField();
  await type('calendar');
  await settle((l) => l.value === 'calendar' && same(l.apps, both), 'calendar in All');
  const inAll = await look();
  check('control: in All, calendar lists Google Calendar and Calendar, with no empty line and no Show button', inAll.value === 'calendar' && same(inAll.apps, both) && inAll.empty === null && inAll.button === null, inAll);

  await press('Developer tools');
  await settle((l) => same(l.pressed, ['Developer tools']) && l.button !== null, 'the empty line in Developer tools');
  const dev = await look();
  check('with Developer tools pressed, calendar leaves no app and the empty line offers Show 2 in All', same(dev.pressed, ['Developer tools']) && dev.apps.length === 0 && dev.button === 'Show 2 in All' && dev.empty?.startsWith('No apps match “calendar”'), dev);

  await ev(() => document.querySelector('.connect-apps .ca-empty button')?.click());
  await settle((l) => same(l.pressed, ['All']) && l.apps.length > 0, 'All after Show');
  const shown = await look();
  check('pressing Show 2 in All presses All, keeps calendar, lists Google Calendar and Calendar, and puts the focus on All', same(shown.pressed, ['All']) && shown.value === 'calendar' && same(shown.apps, both) && shown.empty === null && shown.focused === 'All', shown);
}
