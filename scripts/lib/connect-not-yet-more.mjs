// Connect apps: Your plugins, More and View all act on nothing yet, so a press on one says so in one polite
// status line on the title row, naming it; it is the view's only such line, and no app row holds one.
// Control: Connect on Slack still shows its own line in Slack's row, and the title row's line goes.
// The page is the oracle scene /gate/oracle-connect-apps: the real view, opened over the main screen.
export async function connectNotYetMore({ check, precondition, ev, open, base, until }) {
  const look = () => ev(() => {
    const view = document.querySelector('.connect-apps');
    const rows = [...document.querySelectorAll('.connect-apps .ca-sections .ca-app')];
    return {
      apps: rows.length,
      title: [...(view?.querySelectorAll('.ca-title [role="status"]') ?? [])].map((n) => n.textContent.trim()),
      rows: rows.map((r) => {
        const n = r.querySelector('[role="status"]');
        return n ? { app: r.querySelector('.ca-name > span:first-child')?.textContent.trim() ?? null, text: n.textContent.trim() } : null;
      }).filter(Boolean),
    };
  });
  const press = (sel, text) => ev(([s, t]) => {
    const b = [...document.querySelectorAll(`.connect-apps ${s}`)].find((e) => !t || e.textContent.trim() === t);
    b?.click();
    return !!b;
  }, [sel, text]);

  await open(`${base}/gate/oracle-connect-apps`);
  await until(async () => (await look()).apps > 0, 15000, 'the Connect apps scene').catch(() => {});
  const start = await look();
  precondition('the Connect apps scene is up with its apps', start.apps > 0, start);
  check('before any press, the title row holds no status line', start.title.length === 0 && start.rows.length === 0, start);

  for (const [name, sel, text] of [['View all', '.ca-viewall', 'View all'], ['More', '.ca-cats button', 'More'], ['Your plugins', 'button[aria-label="Your plugins"]', null]]) {
    const found = await press(sel, text);
    const re = new RegExp(`^${name} is not in BarkBot yet$`);
    await until(async () => re.test((await look()).title[0] ?? ''), 3000, `the line naming ${name}`).catch(() => {});
    const seen = await look();
    check(`a press on ${name} shows one status line naming ${name} as not in BarkBot yet, and no row holds a line`,
      found && seen.title.length === 1 && re.test(seen.title[0]) && seen.rows.length === 0, { found, ...seen });
  }

  await ev(() => [...document.querySelectorAll('.connect-apps .ca-sections .ca-app')].find((r) => r.querySelector('.ca-name > span:first-child')?.textContent.trim() === 'Slack')?.querySelector('.ca-connect')?.click());
  await until(async () => (await look()).rows.length > 0, 3000, 'the line under Slack').catch(() => {});
  const slack = await look();
  check("control: Connect on Slack still shows its own line in Slack's row, and the title row's line is gone",
    slack.rows.length === 1 && slack.rows[0].app === 'Slack' && /Slack can.t be connected from BarkBot yet/.test(slack.rows[0].text) && slack.title.length === 0, slack);
}
