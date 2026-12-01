// Connect apps tells a screen reader how many apps its search and category leave: a polite status
// line under the search reads '1 app' for slack and 'No apps match “zzz”' for zzz, about 400 ms after
// the last change. Control: on open it is empty, so the capture's state says nothing.
// The page is the oracle scene /gate/oracle-connect-apps: the real view, opened over the main screen.
export async function connectCount({ check, precondition, ev, open, base, until, type, wait }) {
  const look = () => ev(() => {
    const view = document.querySelector('.connect-apps');
    const line = view?.querySelector('[role=status][aria-live=polite]');
    return {
      apps: view?.querySelectorAll('.ca-sections .ca-app').length ?? 0,
      value: view?.querySelector('input[aria-label="Search across apps and skills"]')?.value ?? null,
      status: line ? line.textContent : null,
    };
  });
  const focusField = () => ev(() => { const f = document.querySelector('.connect-apps input[aria-label="Search across apps and skills"]'); f?.focus(); f?.select(); });
  const settle = (ok, what) => until(async () => ok(await look()), 3000, what).catch(() => {});

  await open(`${base}/gate/oracle-connect-apps`);
  await settle((l) => l.apps > 0, 'the Connect apps scene');
  await wait(800);
  const start = await look();
  precondition('the Connect apps scene is up with an empty search', start.value === '' && start.apps > 1, start);
  check('control: on open the status line is there and empty', start.status === '', start);

  await focusField();
  await type('slack');
  await settle((l) => l.value === 'slack' && l.status === '1 app', 'the count for slack');
  const one = await look();
  check('typing slack puts "1 app" in the status line', one.value === 'slack' && one.apps === 1 && one.status === '1 app', one);

  await focusField();
  await type('zzz');
  await settle((l) => l.value === 'zzz' && l.status?.startsWith('No apps match'), 'the none line for zzz');
  const none = await look();
  check('typing zzz puts No apps match “zzz” in the status line', none.value === 'zzz' && none.apps === 0 && none.status === 'No apps match “zzz”', none);
}
