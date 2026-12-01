// Connect apps: the search matches each word typed, in any order, case and accents aside. 'cal google'
// is Google Calendar's two words backwards (This Mac's Calendar has no google), 'notes mac' is Notes
// (its name and its category), and 'NÓTES' is Notes again. Control: 'google zebra' has one word no app
// holds, so no app is left and the no-apps line quotes it. The page is /gate/oracle-connect-apps.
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
  const search = async (q, ok) => { await focusField(); await type(q); await settle((l) => l.value === q && ok(l), `the query ${q}`); return look(); };

  await open(`${base}/gate/oracle-connect-apps`);
  await settle((l) => l.apps.length > 0, 'the Connect apps scene');
  const start = await look();
  precondition('the Connect apps scene is up with All pressed and an empty search', same(start.pressed, ['All']) && start.value === '' && start.apps.includes('Google Calendar'), start);

  const none = await search('google zebra', (l) => l.empty !== null);
  check('control: typing "google zebra" leaves no app and shows the No apps match line', none.apps.length === 0 && none.empty === 'No apps match “google zebra”', none);

  const cal = await search('cal google', (l) => l.apps.length > 0);
  check('typing "cal google" in Connect apps leaves exactly Google Calendar', same(cal.apps, ['Google Calendar']) && cal.empty === null, cal);

  const notes = await search('notes mac', (l) => l.apps.length > 0);
  check('typing "notes mac" in Connect apps leaves exactly Notes', same(notes.apps, ['Notes']) && notes.empty === null, notes);

  const accent = await search('NÓTES', (l) => l.apps.length > 0);
  check('typing "NÓTES" in Connect apps finds Notes, case and accents aside', same(accent.apps, ['Notes']) && accent.empty === null, accent);
}
