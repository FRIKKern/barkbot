// Connect apps: Connect and Open act on nothing yet, so a press on one says so in that app's row, one
// polite status line naming the app, and nowhere else; a press elsewhere in the view takes it away.
// Control: the scene as captured (oracle-connect-apps) draws no such line, and the rows keep their height.
// The page is the oracle scene /gate/oracle-connect-apps: the real view, opened over the main screen.
export async function connectNotYet({ check, precondition, ev, open, base, until }) {
  const look = () => ev(() => {
    const rows = [...document.querySelectorAll('.connect-apps .ca-sections .ca-app')];
    return {
      apps: rows.length,
      notes: rows.map((r) => {
        const n = r.querySelector('[role="status"]');
        return n ? { app: r.querySelector('.ca-name > span:first-child')?.textContent.trim() ?? null, text: n.textContent.trim() } : null;
      }).filter(Boolean),
      heights: [...new Set(rows.map((r) => Math.round(r.getBoundingClientRect().height)))],
    };
  });
  const press = (name, sel) => ev(([n, s]) => {
    const row = [...document.querySelectorAll('.connect-apps .ca-sections .ca-app')].find((r) => r.querySelector('.ca-name > span:first-child')?.textContent.trim() === n);
    row?.querySelector(s)?.click();
    return !!row;
  }, [name, sel]);

  await open(`${base}/gate/oracle-connect-apps`);
  await until(async () => (await look()).apps > 0, 15000, 'the Connect apps scene').catch(() => {});
  const start = await look();
  precondition('the Connect apps scene is up with its apps', start.apps > 0, start);
  check('control: before any press, no row of the connect-apps scene holds a status line', start.notes.length === 0, start);

  const found = await press('Slack', '.ca-connect');
  await until(async () => (await look()).notes.length > 0, 3000, 'the line under Slack').catch(() => {});
  const slack = await look();
  check("a press on Slack's Connect shows one status line naming Slack in Slack's row, and the rows keep their height",
    found && slack.notes.length === 1 && slack.notes[0].app === 'Slack' && /Slack can.t be connected from BarkBot yet/.test(slack.notes[0].text) && JSON.stringify(slack.heights) === JSON.stringify(start.heights), slack);

  await press('Notion', '.ca-open');
  await until(async () => (await look()).notes[0]?.app === 'Notion', 3000, 'the line under Notion').catch(() => {});
  const notion = await look();
  check("a press on Notion's name then moves the line to Notion's row, Slack's gone", notion.notes.length === 1 && notion.notes[0].app === 'Notion' && /Notion can.t be connected/.test(notion.notes[0].text), notion);

  await ev(() => [...document.querySelectorAll('.connect-apps .ca-cats button')].find((b) => b.textContent.trim() === 'All')?.click());
  await until(async () => (await look()).notes.length === 0, 3000, 'the line to go').catch(() => {});
  const away = await look();
  check('a press elsewhere in the view (the All category) takes the line away', away.notes.length === 0, away);
}
