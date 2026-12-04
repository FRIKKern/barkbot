// Activity's Turns card (chat/turns.ts) names a connected app's tools and the bot's helpers as the
// working line does: mcp__github__create_issue twice and TodoWrite once read "Used GitHub 2 times,
// updated the to-do list", not "used 3 other tools". Control: Read plus Bash still read "Read 1 file,
// ran 1 command". Run on the live page against the stand-in Barkpark (behaviour.mjs, the stored-rows section).
export async function turnsToolNames({ check, precondition, ev, open, base, until, wait, stub, say }) {
  const look = () => ev(() => {
    const sections = [...document.querySelectorAll('aside.details .tabpanel .section')];
    const card = sections.find((s) => s.querySelector('.section-title span')?.textContent === 'Turns');
    return {
      asked: !!document.querySelector('.bubble[data-role="user"]'),
      tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      tools: card ? [...card.querySelectorAll('button.row.turn')].map((r) => r.querySelector('.turn-tools')?.textContent ?? null) : [],
    };
  });
  const tool = (id, name, input) => say('item_started', { native: { params: { item: { type: 'tool', id, name, input } } } });
  // One stored message, then a live turn calling `calls` ([id, name, input]); the Turns row's tools line.
  const turn = async (asked, calls, what) => {
    stub.rows = [{ seq: 1, role: 'user', source_markdown: asked, inserted_at: '2026-11-15T09:00:00Z' }];
    await open(`${base}/`);
    await until(() => stub.streams.length > 0, 30000, 'the fresh page to open its stream').catch(() => {});
    await until(async () => (await look()).asked, 30000, 'the stored message').catch(() => {});
    await wait(300);
    say('turn_started');
    for (const [id, name, input] of calls) tool(id, name, input);
    say('turn_completed');
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click());
    await until(async () => !!(await look()).tools[0], 5000, what).catch(() => {});
    return look();
  };

  const apps = await turn('file the two issues', [
    ['t1', 'mcp__github__create_issue', { title: 'Tides', body: 'x' }],
    ['t2', 'mcp__github__create_issue', { title: 'Moon', body: 'y' }],
    ['t3', 'TodoWrite', { todos: [{ content: 'a', status: 'pending' }] }],
  ], 'the Turns row with its tools');
  precondition('the stored message is on the page with Activity open', apps.asked && apps.tab === 'Activity', apps);
  check('a turn that calls mcp__github__create_issue twice and TodoWrite once: its Turns row reads Used GitHub 2 times, updated the to-do list',
    apps.tools.length === 1 && apps.tools[0] === 'Used GitHub 2 times, updated the to-do list', apps);

  const plain = await turn('check the build', [['t4', 'Read', { file_path: '/x/a.ts' }], ['t5', 'Bash', { command: 'ls' }]], 'the control Turns row');
  check('control: a turn that calls Read and Bash still reads Read 1 file, ran 1 command', plain.tools.length === 1 && plain.tools[0] === 'Read 1 file, ran 1 command', plain);
  stub.rows = [];
}
