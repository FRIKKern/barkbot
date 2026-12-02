// Connect apps: the search reads an app's category as well as its name and line, so a category's
// words list its apps. 'mac' names no app and no line, yet This Mac's six apps carry Mac; the
// Recommended section holds none of them and is not drawn. Control: 'zzz' leaves the no-apps line.
// The page is the oracle scene /gate/oracle-connect-apps: the real view, opened over the main screen.
export async function connectCategorySearch({ check, precondition, ev, open, base, until, type }) {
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
  const focusField = () => ev(() => { const f = document.querySelector('.connect-apps input[aria-label="Search across apps and skills"]'); f?.focus(); f?.select(); });
  const settle = (ok, what) => until(async () => ok(await look()), 3000, what).catch(() => {});
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const mac = ['Messages', 'Notes', 'Reminders', 'Calendar', 'Location', 'Contacts'];

  await open(`${base}/gate/oracle-connect-apps`);
  await settle((l) => l.apps.length > 0, 'the Connect apps scene');
  const start = await look();
  precondition('the Connect apps scene is up with All pressed and an empty search', same(start.pressed, ['All']) && start.value === '' && start.apps.length > mac.length, start);

  await focusField();
  await type('zzz');
  await settle((l) => l.value === 'zzz' && l.empty !== null, 'the no-apps line');
  const none = await look();
  check('control: typing zzz shows the no-apps line and no app', none.value === 'zzz' && none.apps.length === 0 && none.empty === 'No apps match “zzz”', none);

  await focusField();
  await type('mac');
  await settle((l) => l.value === 'mac' && l.apps.length > 0, 'the mac query');
  const got = await look();
  check('typing mac in Connect apps search lists the six This Mac apps and no Recommended section', got.value === 'mac' && same(got.apps, mac) && same(got.sections, ['This Mac']) && got.empty === null, got);
}
