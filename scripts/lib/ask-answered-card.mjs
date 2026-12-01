// An Allow/Deny ask answered stays in the conversation as a one-row card: 'You allowed: run a
// command', its detail's first line muted under it (useConversation.ts decisionCard). Live it comes
// once the bot's computer has the answer (control_completed); after a reload Barkpark's stored
// approval row with approval_status allowed or denied brings it back, keyed by its request id, so
// the stream replaying its rows shows it once. Before, the ask card went and nothing said what was
// let through. Control: a pending stored row still shows the live ask. Runs in behaviour.mjs's 'the
// bot asks leave' section, after askDetail (its Bash ls -la ask waiting), with its helpers passed in;
// it leaves the live page open again on an empty conversation.

const decided = (ev) => ev(() => [...document.querySelectorAll('.turn-card .dcard')].map((d) => ({ what: d.querySelector('.dcard-what')?.textContent ?? null, detail: d.querySelector('.dcard-detail')?.textContent ?? null })));
const confirm = (say) => say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });

export async function askAnsweredCard({ check, precondition, ev, open, base, until, wait, click, stub, say, card }) {
  let k = await card();
  precondition('the Bash ls -la ask waits with its Allow', k.shown && /run a command/.test(k.what ?? '') && k.detail === 'ls -la' && !!k.allow, { k });
  const n = stub.answers.length, d0 = (await decided(ev)).length;
  if (k.allow) { await click(...k.allow); await until(() => stub.answers.length > n, 5000, 'the Allow to reach the stand-in').catch(() => {}); }
  await wait(300);
  const waiting = (await decided(ev)).length;
  confirm(say);
  await until(async () => (await decided(ev)).length > d0, 5000, 'the allowed card').catch(() => {});
  await wait(300);
  const live = await decided(ev);
  k = await card();
  check("Allow on a Bash ask for ls -la leaves a card reading You allowed run a command, ls -la under it, once the bot's computer has it (control: no card while the answer waits)",
    stub.answers.length === n + 1 && stub.answers.at(-1)?.decision === 'allow' && waiting === d0 && live.length === d0 + 1 && live.at(-1)?.what === 'You allowed: run a command' && live.at(-1)?.detail === 'ls -la' && !k.shown,
    { waiting, d0, live, k, answer: stub.answers.at(-1) });

  // After a reload: a denied stored row and a pending one, the bot waiting on the person.
  const fleet0 = stub.fleet;
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'tidy up', metadata: {} },
    { seq: 2, role: 'approval', source_markdown: 'Write', inserted_at: '2026-11-30T10:00:00Z', metadata: { request_id: 'ask-st-1', tool_name: 'Write', input: { file_path: '/bot/home/notes.md', content: 'first line\nsecond line' }, approval_status: 'denied' } },
    { seq: 3, role: 'approval', source_markdown: 'Bash', metadata: { request_id: 'ask-st-2', tool_name: 'Bash', input: { command: 'pwd' }, approval_status: 'pending' } }];
  stub.fleet = 'blocked';
  await open(`${base}/`);
  await until(async () => (await decided(ev)).length > 0 && (await card()).shown, 15000, 'the stored denied card and the pending ask').catch(() => {});
  for (let i = 0; i < 2; i++) {
    stub.streams.forEach((r) => r.destroy());
    await until(() => stub.streams.length > 0, 10000, 'the stream to open again').catch(() => {}); await wait(1500);
  }
  const stored = await decided(ev);
  k = await card();
  check('a stored approval row with approval_status denied shows You denied write notes.md, first line under it, once after the stream replays twice (control: a pending stored row still shows the live ask)',
    stored.length === 1 && stored[0].what === 'You denied: write notes.md' && stored[0].detail === 'first line' && k.shown && /run a command/.test(k.what ?? '') && k.detail === 'pwd',
    { stored, k });

  // Back to an empty conversation, its stream open, for the section's next asks.
  stub.rows = []; stub.fleet = fleet0;
  const opened = stub.opened.length;
  await open(`${base}/`);
  await until(() => stub.opened.length > opened && stub.streams.length > 0, 30000, 'the live page to open its stream again').catch(() => {});
  await wait(800);
}
