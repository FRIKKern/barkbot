// A tool call the person never named reads in plain words on the working line: a connected app's
// tool (mcp__<server>__<tool>) as the app and the tool's words, TodoWrite, Task/Agent and LS as
// what they do. Control: Read still names its file.
export async function toolWords({ check, ev, say, until, wait, line }) {
  const gone = () => until(async () => !(await ev(() => !!document.querySelector('.working'))), 3000, 'the line to go').catch(() => {});
  const shows = async (name, input, want) => {
    await gone();
    say('turn_started'); say('item_started', { native: { params: { item: { type: 'tool', name, input } } } });
    await until(async () => (await line()) === want, 3000, `the ${name} label`).catch(() => {});
    await wait(100);
    const got = await line();
    say('turn_completed');
    return got;
  };
  const seen = {
    mcp: await shows('mcp__github__create_issue', { title: 'Tides', body: 'x' }, 'Using GitHub: create issue'),
    todo: await shows('TodoWrite', { todos: [{ content: 'a', status: 'pending' }] }, 'Updating its to-do list'),
    task: await shows('Task', { prompt: 'look around' }, 'Handing work to a helper'),
    read: await shows('Read', { file_path: '/x/a.ts' }, 'Reading a.ts'),
  };
  check('an item_started for mcp__github__create_issue shows Using GitHub: create issue, TodoWrite shows Updating its to-do list, Task shows Handing work to a helper; control: Read /x/a.ts still shows Reading a.ts',
    seen.mcp === 'Using GitHub: create issue' && seen.todo === 'Updating its to-do list' && seen.task === 'Handing work to a helper' && seen.read === 'Reading a.ts', seen);
  await gone();
}
