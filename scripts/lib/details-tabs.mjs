// The details panel's tabs answer the keys a tab list does (WAI-ARIA tabs, automatic activation):
// with the focus on Activity, Right selects and focuses Library and Left brings Activity back; Home
// and End go to the first and last tab. Only the selected tab is a Tab stop, and each tab panel is
// named by its tab. Control: Down changes no tab.
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the panel open on Activity.
export async function detailsTabs({ check, precondition, ev, open, base, until, key }) {
  const look = () => ev(() => {
    const tabs = [...document.querySelectorAll('aside.details [role=tab]')];
    const panel = document.querySelector('aside.details [role=tabpanel]');
    const named = panel && document.getElementById(panel.getAttribute('aria-labelledby') ?? '');
    const f = document.activeElement;
    return {
      tab: tabs.find((t) => t.getAttribute('aria-selected') === 'true')?.textContent.trim() ?? null,
      focus: f?.getAttribute('role') === 'tab' ? f.textContent.trim() : null,
      stops: tabs.filter((t) => t.tabIndex === 0).map((t) => t.textContent.trim()),
      panelName: named?.textContent.trim() ?? null,
    };
  });
  const focusTab = (n) => ev((n) => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === n)?.focus(), n);

  await open(`${base}/gate/oracle-turn-1040`);
  await until(async () => (await look()).tab === 'Activity', 15000, 'the oracle scene').catch(() => {});
  await focusTab('Activity');
  const start = await look();
  precondition('the oracle scene is up with the focus on the Activity tab', start.tab === 'Activity' && start.focus === 'Activity', start);
  check('on Activity only Activity is a Tab stop, and the tabpanel is named Activity', JSON.stringify(start.stops) === '["Activity"]' && start.panelName === 'Activity', start);

  await key('ArrowDown');
  await new Promise((r) => setTimeout(r, 200));
  const down = await look();
  check('control: Down changes no tab and keeps the focus on Activity', down.tab === 'Activity' && down.focus === 'Activity', down);

  await key('ArrowRight');
  await until(async () => (await look()).tab === 'Library', 3000, 'Right to Library').catch(() => {});
  const right = await look();
  check('with the focus on Activity, Right selects and focuses Library; the Library tabpanel is named Library and Library is the only Tab stop', right.tab === 'Library' && right.focus === 'Library' && right.panelName === 'Library' && JSON.stringify(right.stops) === '["Library"]', right);

  await key('ArrowLeft');
  await until(async () => (await look()).tab === 'Activity', 3000, 'Left to Activity').catch(() => {});
  const left = await look();
  check('Left brings Activity back, selected and focused', left.tab === 'Activity' && left.focus === 'Activity' && left.panelName === 'Activity', left);

  await key('End');
  await until(async () => (await look()).tab === 'Library', 3000, 'End to Library').catch(() => {});
  const end = await look();
  await key('Home');
  await until(async () => (await look()).tab === 'Activity', 3000, 'Home to Activity').catch(() => {});
  const home = await look();
  check('End goes to the last tab (Library) and Home to the first (Activity), each focused', end.tab === 'Library' && end.focus === 'Library' && home.tab === 'Activity' && home.focus === 'Activity', { end, home });
}
