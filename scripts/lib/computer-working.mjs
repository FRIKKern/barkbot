// The Computer card reads Working while the open bot's turn runs (the fleet stream says working),
// Asleep again when it is idle, and Unreachable whenever the computer is offline, working or not.
// Before this the card only knew online (Asleep) or not (Unreachable).
// `flip(sid, state)` writes a state event on every open fleet stream, as Barkpark does.
export async function computerWorking({ check, precondition, ev, open, base, until, wait, stub, flip, host, session, freshStore }) {
  const SID = '00000000-0000-4000-8000-0000000000c7';
  const word = () => ev(() => document.querySelector('.computer-state')?.textContent ?? null);
  stub.hosts = host(true); stub.sessions = [session(SID)]; stub.rows = []; freshStore(); stub.fleet = 'idle'; stub.stateBy.clear();
  await open(`${base}/`);
  await until(async () => stub.fleets.length > 0 && (await word()) === 'Asleep', 30000, 'the live page with its computer, idle').catch(() => {});
  await wait(300);
  const idle = await word();
  precondition('the live page has its conversation and the fleet stream open, the card reading Asleep', idle === 'Asleep' && stub.fleets.length > 0, { idle, fleets: stub.fleets.length });
  flip(SID, 'working');
  await until(async () => (await word()) === 'Working', 5000, 'the card to read Working').catch(() => {});
  const working = await word();
  flip(SID, 'idle');
  await until(async () => (await word()) === 'Asleep', 5000, 'the card to read Asleep again').catch(() => {});
  const after = await word();
  check('the fleet stream says working: the card reads Working, then Asleep at idle (control: Asleep before the flip)', idle === 'Asleep' && working === 'Working' && after === 'Asleep', { idle, working, after });
  // Control: an offline computer reads Unreachable while the stream says working.
  flip(SID, 'working');
  await until(async () => (await word()) === 'Working', 5000, 'Working again').catch(() => {});
  const before = await word();
  stub.hosts = host(false);
  await until(async () => (await word()) === 'Unreachable', 10000, 'the page to notice the computer is gone').catch(() => {});
  await wait(300);
  const offline = await word();
  check('control: an offline computer reads Unreachable while working (it read Working while on)', before === 'Working' && offline === 'Unreachable', { before, offline });
  stub.hosts = host(true); flip(SID, 'idle');
  stub.sessions = []; stub.stateBy.clear(); stub.fleet = null; freshStore();
}
