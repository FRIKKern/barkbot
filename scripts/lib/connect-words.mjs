// Connect apps: the search splits the query into words and keeps an app when every word is part of
// its name, line or category, in any order. 'cal google' leaves Google Calendar alone (This Mac's
// Calendar has no google); 'notes mac' leaves Notes (its name and its Mac category). Control: 'google
// zebra' has one word no app holds, so nothing is left and the no-apps line quotes it.
// The page is the oracle scene /gate/oracle-connect-apps: the real view, opened over the main screen.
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
  const search = async (q, ok, what) => { await focusField(); await type(q); await settle((l) => l.value === q && ok(l), what); return look(); };

  await open(`${base}/gate/oracle-connect-apps`);
  await settle((l) => l.apps.length > 0, 'the Connect apps scene');
  const start = await look();
  precondition('the Connect apps scene is up with All pressed, an empty search and both calendars', same(start.pressed, ['All']) && start.value === '' && start.apps.includes('Google Calendar') && start.apps.includes('Calendar') && start.apps.includes('Notes'), start);

  const none = await search('google zebra', (l) => l.empty !== null, 'the no-apps line');
  check('control: typing "google zebra" leaves no app and shows the No apps match line', none.apps.length === 0 && none.empty === 'No apps match “google zebra”', none);

  const cal = await search('cal google', (l) => l.apps.length > 0, 'the cal google query');
  check('typing "cal google" in Connect apps leaves exactly Google Calendar', same(cal.apps, ['Google Calendar']) && cal.empty === null, cal);

  const notes = await search('notes mac', (l) => l.apps.length > 0, 'the notes mac query');
  check('typing "notes mac" in Connect apps leaves exactly Notes', same(notes.apps, ['Notes']) && notes.empty === null, notes);
}
