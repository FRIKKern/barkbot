// Connect apps: the search splits a query into words and keeps an app when every word is in its
// name, line or category, in any order. 'cal google' leaves Google Calendar alone (This Mac's
// Calendar has no google), and 'notes mac' leaves Notes. Control: 'google zebra' leaves no app
// and the no-apps line quotes it. The page is the oracle scene /gate/oracle-connect-apps.
export async function connectWords({ check, precondition, ev, open, base, until, type }) {
  const look = () => ev(() => {
    const view = document.querySelector('.connect-apps');
    return {
      apps: [...(view?.querySelectorAll('.ca-sections .ca-app .ca-name > span:first-child') ?? [])].map((n) => n.textContent.trim()),
      pressed: [...(view?.querySelectorAll('.ca-cats [aria-pressed=true]') ?? [])].map((b) => b.textContent.trim()),
      value: view?.querySelector('input[aria-label="Search across apps and skills"]')?.value ?? null,
      empty: view?.querySelector('.ca-empty')?.textContent ?? null,
    };
  });
  const focusField = () => ev(() => { const f = document.querySelector('.connect-apps input[aria-label="Search across apps and skills"]'); f?.focus(); f?.select(); });
  const settle = (ok, what) => until(async () => ok(await look()), 3000, what).catch(() => {});
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  await open(`${base}/gate/oracle-connect-apps`);
  await settle((l) => l.apps.length > 0, 'the Connect apps scene');
  const start = await look();
  precondition('the Connect apps scene is up with All pressed and an empty search', same(start.pressed, ['All']) && start.value === '' && start.apps.includes('Google Calendar') && start.apps.includes('Notes'), start);

  await focusField();
  await type('google zebra');
  await settle((l) => l.value === 'google zebra' && l.empty !== null, 'the no-apps line');
  const none = await look();
  check('control: typing "google zebra" leaves no app and shows the no-apps line', none.value === 'google zebra' && none.apps.length === 0 && none.empty === 'No apps match “google zebra”', none);

  await focusField();
  await type('cal google');
  await settle((l) => l.value === 'cal google' && l.apps.length > 0, 'the cal google query');
  const cal = await look();
  check('typing "cal google" in Connect apps leaves exactly Google Calendar', cal.value === 'cal google' && same(cal.apps, ['Google Calendar']) && cal.empty === null, cal);

  await focusField();
  await type('notes mac');
  await settle((l) => l.value === 'notes mac' && l.apps.length > 0, 'the notes mac query');
  const notes = await look();
  check('typing "notes mac" in Connect apps leaves Notes', notes.value === 'notes mac' && same(notes.apps, ['Notes']) && notes.empty === null, notes);
}
