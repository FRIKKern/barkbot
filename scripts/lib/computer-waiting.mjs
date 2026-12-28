// The Computer card reads Waiting for you while the open bot stops on a question or Allow/Deny (the
// fleet stream says blocked), Asleep again when it is idle, and Unreachable whenever the computer is
// offline, blocked or not. Before this a blocked bot's card read Asleep. The newest row of Turns says the same as the
// card: before, "Working", or "no reply yet" on a page opened while the bot asks, as here.
// `flip(sid, state)` writes a state event on every open fleet stream, as Barkpark does.
export async function computerWaiting({ check, precondition, ev, open, base, until, wait, stub, flip, host, session, freshStore }) {
  const SID = '00000000-0000-4000-8000-0000000000c8';
  const word = () => ev(() => document.querySelector('.computer-state')?.textContent ?? null);
  const turn = () => ev(() => document.querySelector('aside.details .tabpanel button.row.turn .turn-time')?.textContent ?? null);
  stub.hosts = host(true); stub.sessions = [session(SID)]; freshStore(); stub.fleet = 'idle'; stub.stateBy.clear();
  const at = new Date().toISOString();
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'list the folder', inserted_at: at },
    { seq: 2, role: 'approval', source_markdown: 'Bash', inserted_at: at, metadata: { request_id: 'waits-c8', tool_name: 'Bash', input: { command: 'ls' }, approval_status: 'pending' } },
  ];
  await open(`${base}/`);
  await until(async () => !!(await turn()), 30000, 'the message in Turns').catch(() => {});
  await until(async () => stub.fleets.length > 0 && (await word()) === 'Asleep', 30000, 'the live page with its computer, idle').catch(() => {});
  await wait(300);
  const idle = await word(), rest = await turn();
  precondition('the live page has its conversation and the fleet stream open, the card reading Asleep', idle === 'Asleep' && stub.fleets.length > 0, { idle, fleets: stub.fleets.length });
  flip(SID, 'blocked');
  await until(async () => (await word()) === 'Waiting for you' && / · Waiting for you$/.test((await turn()) ?? ''), 5000, 'the card and Turns to read Waiting for you').catch(() => {});
  const waiting = await word(), asks = await turn();
  flip(SID, 'idle');
  await until(async () => (await word()) === 'Asleep' && / · no reply yet$/.test((await turn()) ?? ''), 5000, 'the card to read Asleep again').catch(() => {});
  const after = await word(), then = await turn();
  check('while the bot waits for you the newest row of Turns says so too (control: no reply yet before and after)', / · Waiting for you$/.test(asks ?? '') && [rest, then].every((s) => / · no reply yet$/.test(s ?? '')), { rest, asks, then });
  check('the fleet stream says blocked: the card reads Waiting for you, then Asleep at idle (control: Asleep before the flip)', idle === 'Asleep' && waiting === 'Waiting for you' && after === 'Asleep', { idle, waiting, after });
  // Control: an offline computer reads Unreachable while the stream says blocked.
  flip(SID, 'blocked');
  await until(async () => (await word()) === 'Waiting for you', 5000, 'Waiting for you again').catch(() => {});
  const before = await word();
  stub.hosts = host(false);
  await until(async () => (await word()) === 'Unreachable', 10000, 'the page to notice the computer is gone').catch(() => {});
  await wait(300);
  const offline = await word();
  check('control: an offline computer reads Unreachable while blocked (it read Waiting for you while on)', before === 'Waiting for you' && offline === 'Unreachable', { before, offline });
  stub.hosts = host(true); flip(SID, 'idle');
  stub.sessions = []; stub.rows = []; stub.stateBy.clear(); stub.fleet = null; freshStore();
}
