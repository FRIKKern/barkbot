// Connect apps: a hidden polite status line under the search says how many apps the search and
// category leave ('1 app', '6 apps') or that none is left, about 400 ms after the last change, so a
// screen reader hears the list shrink. Control: on open (the capture) the line is there and empty.
// The page is the oracle scene /gate/oracle-connect-apps: the real view, opened over the main screen.
export async function connectCount({ check, precondition, ev, open, base, until, type }) {
  const look = () => ev(() => {
    const view = document.querySelector('.connect-apps');
    const s = view?.querySelector('.ca-count[role=status]');
    return {
      apps: view?.querySelectorAll('.ca-sections .ca-app').length ?? 0,
      value: view?.querySelector('input[aria-label="Search across apps and skills"]')?.value ?? null,
      status: s ? s.textContent : null,
      live: s?.getAttribute('aria-live') ?? null,
    };
  });
  const focusField = () => ev(() => { const f = document.querySelector('.connect-apps input[aria-label="Search across apps and skills"]'); f?.focus(); f?.select(); });
  const settle = (ok, what) => until(async () => ok(await look()), 3000, what).catch(() => {});

  await open(`${base}/gate/oracle-connect-apps`);
  await settle((l) => l.apps > 0, 'the Connect apps scene');
  const start = await look();
  precondition('the Connect apps scene is up with an empty search', start.value === '' && start.apps > 1, start);
  check('control: on open the Connect apps status line is there, polite, and empty', start.status === '' && start.live === 'polite', start);

  await focusField();
  await type('slack');
  await settle((l) => l.value === 'slack' && l.status === '1 app', 'the count for slack');
  const one = await look();
  check('typing "slack" in Connect apps puts "1 app" in its status line', one.value === 'slack' && one.apps === 1 && one.status === '1 app', one);

  await focusField();
  await type('zzz');
  await settle((l) => l.value === 'zzz' && l.status !== '1 app', 'the count for zzz');
  const none = await look();
  check('typing "zzz" in Connect apps puts No apps match “zzz” in its status line', none.value === 'zzz' && none.apps === 0 && none.status === 'No apps match “zzz”', none);
}
