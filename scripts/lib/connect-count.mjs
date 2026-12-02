// Connect apps tells a screen reader how many apps the search and category leave: a hidden polite
// status (.ca-count) says '1 app' or 'No apps match "x"' about 400 ms after the last change, so each
// letter is not read. Control: on open (the capture) the status is empty, so nothing is said.
// The page is the oracle scene /gate/oracle-connect-apps.
export async function connectCount({ check, precondition, ev, open, base, until, type, wait }) {
  const look = () => ev(() => {
    const view = document.querySelector('.connect-apps');
    const status = view?.querySelector('.ca-count');
    return {
      apps: [...(view?.querySelectorAll('.ca-sections .ca-app .ca-name > span:first-child') ?? [])].map((n) => n.textContent.trim()),
      value: view?.querySelector('input[aria-label="Search across apps and skills"]')?.value ?? null,
      status: status ? status.textContent : null,
      role: status?.getAttribute('role') ?? null,
      live: status?.getAttribute('aria-live') ?? null,
    };
  });
  const focusField = () => ev(() => { const f = document.querySelector('.connect-apps input[aria-label="Search across apps and skills"]'); f?.focus(); f?.select(); });
  const settle = (ok, what) => until(async () => ok(await look()), 3000, what).catch(() => {});

  await open(`${base}/gate/oracle-connect-apps`);
  await settle((l) => l.apps.length > 0, 'the Connect apps scene');
  await wait(600);
  const start = await look();
  precondition('the Connect apps scene is up with an empty search and every app', start.value === '' && start.apps.length > 1, start);
  check('control: on open the Connect apps status line is there, polite, and empty', start.role === 'status' && start.live === 'polite' && start.status === '', start);

  await focusField();
  await type('slack');
  await settle((l) => l.value === 'slack' && l.status === '1 app', 'the slack count');
  const slack = await look();
  check('typing "slack" in Connect apps puts "1 app" in its status line', slack.value === 'slack' && slack.apps.length === 1 && slack.status === '1 app', slack);

  await focusField();
  await type('zzz');
  await settle((l) => l.value === 'zzz' && l.status !== '1 app', 'the zzz count');
  const none = await look();
  check('typing "zzz" in Connect apps puts "No apps match “zzz”" in its status line', none.value === 'zzz' && none.apps.length === 0 && none.status === 'No apps match “zzz”', none);
}
