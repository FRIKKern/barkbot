// The Computer card reads Waiting for you while the open bot stops on a question or Allow/Deny (the
// fleet stream says blocked), Asleep again when it is idle, and Unreachable whenever the computer is
// offline, blocked or not. Before this a blocked bot's card read Asleep.
// `flip(sid, state)` writes a state event on every open fleet stream, as Barkpark does.
export async function computerWaiting({ check, precondition, ev, open, base, until, wait, stub, flip, host, session, freshStore }) {
  const SID = '00000000-0000-4000-8000-0000000000c8';
  const word = () => ev(() => document.querySelector('.computer-state')?.textContent ?? null);
  stub.hosts = host(true); stub.sessions = [session(SID)]; stub.rows = []; freshStore(); stub.fleet = 'idle'; stub.stateBy.clear();
  await open(`${base}/`);
  await until(async () => stub.fleets.length > 0 && (await word()) === 'Asleep', 30000, 'the live page with its computer, idle').catch(() => {});
  await wait(300);
  const idle = await word();
  precondition('the live page has its conversation and the fleet stream open, the card reading Asleep', idle === 'Asleep' && stub.fleets.length > 0, { idle, fleets: stub.fleets.length });
  flip(SID, 'blocked');
  await until(async () => (await word()) === 'Waiting for you', 5000, 'the card to read Waiting for you').catch(() => {});
  const waiting = await word();
  flip(SID, 'idle');
  await until(async () => (await word()) === 'Asleep', 5000, 'the card to read Asleep again').catch(() => {});
  const after = await word();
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
  stub.sessions = []; stub.stateBy.clear(); stub.fleet = null; freshStore();
}
