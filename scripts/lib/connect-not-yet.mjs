// Connect apps: Open and Connect do nothing outside the page yet (0005), so a press says so in the
// app's row, one quiet status line: '<App> can't be connected from BarkBot yet'. A press on another
// app moves the line there; the row keeps its height. Control: the connect-apps scene, before any
// press, draws no line in any row (the capture is untouched).
export async function connectNotYet({ check, precondition, ev, open, base, click, until, wait }) {
  const line = (app) => `${app} can’t be connected from BarkBot yet`;
  const look = () => ev(() => {
    const rows = [...document.querySelectorAll('.connect-apps .ca-sections .ca-app')].map((li) => ({
      name: li.querySelector('.ca-name > span:first-child')?.textContent.trim() ?? '',
      note: li.querySelector('[role="status"].ca-note')?.textContent.trim() ?? null,
      polite: li.querySelector('[role="status"].ca-note')?.getAttribute('aria-live') ?? null,
      height: Math.round(li.getBoundingClientRect().height),
    }));
    return { open: !!document.querySelector('.connect-apps'), rows };
  });
  const centre = (app, sel) => ev(([a, s]) => {
    const li = [...document.querySelectorAll('.connect-apps .ca-sections .ca-app')].find((l) => l.querySelector('.ca-name > span:first-child')?.textContent.trim() === a);
    const r = li?.querySelector(s)?.getBoundingClientRect();
    return r ? [r.x + r.width / 2, r.y + r.height / 2] : null;
  }, [app, sel]);
  const noted = (s) => s.rows.filter((r) => r.note);

  await open(`${base}/gate/oracle-connect-apps`);
  await until(async () => (await look()).rows.length > 0, 15000, 'the connect-apps scene').catch(() => {});
  const before = await look();
  precondition('the connect-apps scene shows Connect apps with Slack and Notion rows, each with an empty polite status',
    before.open && ['Slack', 'Notion'].every((n) => before.rows.some((r) => r.name === n && r.note === '' && r.polite === 'polite')), before);
  check('control: before any press, no row in the connect-apps scene holds a line', noted(before).length === 0, noted(before));

  const connect = await centre('Slack', '.ca-connect');
  if (connect) await click(...connect);
  await until(async () => noted(await look()).length > 0, 3000, "Slack's line").catch(() => {});
  const pressed = await look();
  const slack = pressed.rows.find((r) => r.name === 'Slack');
  check("a press on Slack's Connect shows one status line naming Slack in its row, and the row keeps its height",
    !!connect && slack?.note === line('Slack') && noted(pressed).length === 1 && pressed.open && slack.height === before.rows.find((r) => r.name === 'Slack').height, { connect, rows: noted(pressed), slack });

  const name = await centre('Notion', '.ca-open');
  if (name) await click(...name);
  await until(async () => (await look()).rows.find((r) => r.name === 'Notion')?.note === line('Notion'), 3000, "Notion's line").catch(() => {});
  await wait(100);
  const moved = await look();
  check("a press on Notion's name moves the line to Notion's row; Slack's is gone",
    !!name && moved.open && noted(moved).length === 1 && noted(moved)[0].name === 'Notion' && noted(moved)[0].note === line('Notion'), noted(moved));
}
