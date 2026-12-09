// A fleet frame the page cannot read (useFleet.ts). A bare JSON.parse threw on a snapshot that was
// not JSON, states stayed null, and null reads busy for every bot until a reconnect. Now a frame that
// does not parse, or a session lacking session_id or agent_state, is skipped and the next good one applies.
// The control that fails before: a state frame lacking agent_state set the bot's state to undefined,
// which read idle; it now leaves the bot's last state (Working) alone.
export async function fleetFrames({ check, stub, ev, open, base, until, wait, page, key, live, labels, flip, bot: { name, id }, other: { name: otherName, sid: otherSid } }) {
  const raw = (event, data) => stub.fleets.forEach((res) => res.write(`event: ${event}\ndata: ${data}\n\n`));
  const snapshot = () => JSON.stringify({ sessions: stub.sessions.map((x) => ({ session_id: x.id, agent_state: stub.stateBy.get(x.id) ?? 'idle', ts: null, title: null })) });
  stub.fleet = null; stub.stateBy.clear();
  await open(`${base}/?bot=${id}`);
  await until(async () => (await live()).header === name && stub.fleets.length > 0, 15000, `${name}'s page and its fleet stream`).catch(() => {}); await wait(300);
  raw('snapshot', 'not json'); raw('state', 'not json either');
  await wait(300);
  raw('snapshot', snapshot());
  await wait(500);
  const after = await labels();
  const sent0 = stub.sent.length;
  await ev(() => document.querySelector('.prompt')?.focus()); await page.send('Input.insertText', { text: 'still with me' }); await key('Enter');
  await until(() => stub.sent.length > sent0, 8000, 'the send after a bad fleet frame').catch(() => {});
  const took = stub.sent.slice(sent0).map((m) => m?.content ?? m);
  check(`a fleet snapshot that is not JSON, then a good one: ${name} reads idle and Prompt takes a send (control: no tile says Working)`, after.length > 0 && !after.some((l) => / Working/.test(l)) && took.length === 1, { after, took });
  flip(otherSid, 'working');
  await until(async () => (await labels()).includes(`${otherName}, Working`), 5000, `${otherName}'s Working`).catch(() => {});
  const working = await labels();
  raw('state', JSON.stringify({ session_id: otherSid })); raw('state', JSON.stringify(null));
  await wait(800);
  const kept = await labels();
  check(`a state frame lacking agent_state (and one that is null) is skipped: ${otherName}'s tile stays Working (control: Working before the frame)`, working.includes(`${otherName}, Working`) && kept.includes(`${otherName}, Working`), { working, kept });
  flip(otherSid, 'idle'); stub.fleet = 'idle';
  await until(async () => !(await labels()).includes(`${otherName}, Working`), 5000, `${otherName}'s Working to go`).catch(() => {});
}

// Read the initial snapshot once the stream has decided all its pending rows.
export function fleetSnapshotRows(text) {
  let rows = null;
  for (const [, kind, data] of text.matchAll(/^event: (snapshot|state)\ndata: (.*)\n\n/gm)) {
    const frame = JSON.parse(data);
    if (kind === 'state') rows?.push(frame);
    else if (frame.phase === 'partial') rows = frame.sessions;
    else return frame.phase === 'complete' ? rows : frame.sessions;
  }
  return null;
}
