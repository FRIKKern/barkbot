// An Allow/Deny ask answered stays in the conversation as a one-row card: "You allowed: run a
// command", the first line of its detail muted under it (Cards.tsx AnsweredCard, decision). Live it
// comes once the bot's computer has the answer (control_completed); after a reload it comes from
// Barkpark's stored approval row (metadata.approval_status allowed or denied), keyed by request id
// as an answered question's is, so a replay shows it once. It was gone with the ask, and a stored
// answered row was skipped.
// askAnsweredLive runs in behaviour.mjs's 'the bot asks leave' section, after askDetail, with the
// Bash ask for ls -la still waiting; askAnsweredStored after the answered question's reload check.

const decided = (ev) => ev(() => [...document.querySelectorAll('.turn-card .dcard')].map((c) => ({
  what: c.querySelector('.dcard-what')?.textContent ?? null, detail: c.querySelector('.dcard-detail')?.textContent ?? null, decision: c.getAttribute('data-decision') })));

export async function askAnsweredLive({ check, ev, until, wait, click, stub, say, card }) {
  const before = await decided(ev);
  const k = await card();
  const sent = stub.answers.length;
  if (k.allow) { await click(...k.allow); await until(() => stub.answers.length > sent, 5000, 'the allow to reach the stand-in').catch(() => {}); }
  await wait(300);
  const waiting = await decided(ev);
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => (await decided(ev)).length > before.length, 5000, 'the allowed card').catch(() => {});
  const after = await decided(ev), last = after.at(-1);
  check('Allow on a Bash ask for ls -la leaves a card reading You allowed: run a command, ls -la muted under it, once the bot\'s computer has it (control: no such card while the answer waits)',
    /asks to run a command/.test(k.what ?? '') && stub.answers.at(-1)?.request_id === 'ask-bash' && stub.answers.at(-1)?.decision === 'allow'
      && waiting.length === before.length && after.length === before.length + 1 && last?.what === 'You allowed: run a command' && last?.detail === 'ls -la' && last?.decision === 'allow' && !(await card()).shown,
    { k, before, waiting, after, answers: stub.answers.slice(sent) });
}

export async function askAnsweredStored({ check, ev, open, base, until, wait, stub, card }) {
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'tidy up', metadata: {} },
    { seq: 2, role: 'approval', source_markdown: 'Write', inserted_at: '2026-11-13T10:01:00Z', metadata: { request_id: 'ask-d1', tool_name: 'Write', approval_status: 'denied', input: { file_path: '/bot/home/notes.md', content: '# Notes\nsecond line' } } },
    { seq: 3, role: 'assistant', source_markdown: 'Left it as it was.', metadata: {} },
    { seq: 4, role: 'user', source_markdown: 'list it then', metadata: {} },
    { seq: 5, role: 'approval', source_markdown: 'Bash', metadata: { request_id: 'ask-p1', tool_name: 'Bash', approval_status: 'pending', input: { command: 'ls' } } }];
  stub.fleet = 'blocked';
  await open(`${base}/`);
  await until(async () => (await decided(ev)).length > 0, 10000, 'the denied card after the reload').catch(() => {}); await wait(500);
  const first = await decided(ev);
  const placed = await ev(() => { const all = [...document.querySelectorAll('.bubble, .turn-card .dcard')]; const at = (f) => all.findIndex(f); return [at((e) => e.textContent.includes('tidy up')), at((e) => e.matches('.dcard')), at((e) => e.textContent.includes('Left it as it was.'))]; });
  for (let i = 0; i < 2; i++) {
    stub.streams.forEach((r) => r.destroy());
    await until(() => stub.streams.length > 0, 10000, 'the stream to open again').catch(() => {}); await wait(1500);
  }
  const again = await decided(ev), live = await card();
  check('a stored approval row with approval_status denied shows You denied: write notes.md once, Notes muted under it, between its message and the reply, after the stream replays twice (control: a pending stored row still shows the live ask)',
    first.length === 1 && first[0].what === 'You denied: write notes.md' && first[0].detail === 'Notes' && first[0].decision === 'deny'
      && placed[0] >= 0 && placed[0] < placed[1] && placed[1] < placed[2]
      && again.length === 1 && live.shown && /asks to run a command/.test(live.what ?? '') && live.detail === 'ls',
    { first, placed, again, live });
  stub.fleet = 'idle';
}
