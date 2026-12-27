// An Allow/Deny ask for a tool askOf has no words of its own for names its target and shows the
// tool's input as its detail (useConversation.ts inputOf): a Read says which file, a connected
// app's tool shows what it would get. It was 'use <tool>' with no detail, approved blind.
// Control: a Bash ask still says run a command with its command. Runs in behaviour.mjs's
// 'the bot asks leave' section, after askPlan, with its helpers passed in.

export async function askDetail({ check, until, asks, say, card }) {
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => !(await card()).shown, 5000, 'the plan section\'s last card to go').catch(() => {});
  asks('ask-read', 'Read', { file_path: '/x/config.json' });
  await until(async () => /config\.json/.test((await card()).what ?? ''), 5000, 'the read card').catch(() => {});
  const read = await card();
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } }); // the last one is over: a second ask waits behind the first
  asks('ask-mcp', 'mcp__docs__search', { query: 'tides' });
  await until(async () => /mcp__docs__search/.test((await card()).what ?? ''), 5000, 'the connected app card').catch(() => {});
  const mcp = await card();
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } }); // the last one is over: a second ask waits behind the first
  asks('ask-bash', 'Bash', { command: 'ls -la' });
  await until(async () => /run a command/.test((await card()).what ?? ''), 5000, 'the command card').catch(() => {});
  const bash = await card();
  check('an approval_requested for Read with file_path /x/config.json says asks to read config.json; one for mcp__docs__search with {query: "tides"} shows a detail holding query and tides; control: Bash still says run a command with its command',
    /asks to read config\.json/.test(read.what ?? '') && /query/.test(mcp.detail ?? '') && /tides/.test(mcp.detail ?? '')
      && /asks to run a command/.test(bash.what ?? '') && bash.detail === 'ls -la',
    { read, mcp, bash });
}
