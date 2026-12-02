// Connect apps: the search is split into words and an app stays when every word is in its name, line
// or category, in any order, case and accents aside. 'cal google' leaves Google Calendar alone (the
// Mac's Calendar has no google); 'notes mac' leaves Notes. Control: 'google zebra' leaves no app and
// the no-apps line quotes what was typed. Under the old one-substring match both queries listed none.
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
  const ask = async (q, ok) => { await focusField(); await type(q); await settle((l) => l.value === q && ok(l), `the query ${q}`); return look(); };

  await open(`${base}/gate/oracle-connect-apps`);
  await settle((l) => l.apps.length > 0, 'the Connect apps scene');
  const start = await look();
  precondition('the Connect apps scene is up with All pressed and an empty search', same(start.pressed, ['All']) && start.value === '' && start.apps.length > 2, start);

  const none = await ask('google zebra', (l) => l.empty !== null);
  check('control: typing "google zebra" in Connect apps leaves no app and shows the No apps match line', none.value === 'google zebra' && none.apps.length === 0 && none.empty === 'No apps match “google zebra”', none);

  const cal = await ask('cal google', (l) => l.apps.length > 0);
  check('typing "cal google" in Connect apps leaves exactly Google Calendar', cal.value === 'cal google' && same(cal.apps, ['Google Calendar']) && cal.empty === null, cal);

  const notes = await ask('notes mac', (l) => l.apps.length > 0);
  check('typing "notes mac" in Connect apps leaves exactly Notes', notes.value === 'notes mac' && same(notes.apps, ['Notes']) && notes.empty === null, notes);
}
