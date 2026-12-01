// An Allow or Deny the person answered stays in the conversation as one card: 'You allowed: run a
// command', the first line of its detail muted under it (Cards.tsx AnsweredCard, decision). Live, it
// comes once the bot's computer confirms the answer (control_completed); after a reload, from
// Barkpark's stored approval row whose approval_status is allowed or denied, keyed by request id so
// the stream replaying its rows adds no second card. Control: a pending stored row still shows the ask.
// askAnsweredLive runs in behaviour.mjs's 'the bot asks leave' section, after askDetail (its Bash
// ls -la card is up); askAnsweredStored after the answered-question reload check.

const decided = (ev) => ev(() => [...document.querySelectorAll('.turn-card .decided-card')].map((c) => ({ what: c.querySelector('.decided-what')?.textContent ?? null, detail: c.querySelector('.decided-detail')?.textContent ?? null })));

export async function askAnsweredLive({ check, ev, until, click, wait, stub, say, card }) {
  const k = await card(), n = stub.answers.length, d0 = (await decided(ev)).length;
  if (k.allow) { await click(...k.allow); await until(() => stub.answers.length > n, 5000, 'the answer to reach the stand-in').catch(() => {}); }
  await wait(300);
  const early = (await decided(ev)).length;
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => (await decided(ev)).length > d0, 5000, 'the allowed card').catch(() => {});
  const all = await decided(ev), last = all.at(-1);
  check('Allow on a Bash ask for ls -la leaves a card reading You allowed: run a command with ls -la muted under it, once the bot confirms (control: no card before control_completed)',
    /asks to run a command/.test(k.what ?? '') && k.detail === 'ls -la' && stub.answers.at(-1)?.request_id === 'ask-bash' && stub.answers.at(-1)?.decision === 'allow'
      && early === d0 && all.length === d0 + 1 && last?.what === 'You allowed: run a command' && last?.detail === 'ls -la' && !(await card()).shown,
    { k, d0, early, all, answers: stub.answers.slice(n) });
}

export async function askAnsweredStored({ check, ev, open, base, until, wait, stub, card }) {
  const rows = stub.rows, fleet = stub.fleet;
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'write the notes', metadata: {} },
    { seq: 2, role: 'approval', source_markdown: 'Write', metadata: { request_id: 'ask-d9', tool_name: 'Write', approval_status: 'denied', input: { file_path: '/bot/home/notes.md', content: '\nfirst line\nsecond line' } } },
    { seq: 3, role: 'assistant', source_markdown: 'Left it alone.', metadata: {} },
    { seq: 4, role: 'approval', source_markdown: 'Bash', metadata: { request_id: 'ask-p9', tool_name: 'Bash', approval_status: 'pending', input: { command: 'pwd' } } }];
  stub.fleet = 'blocked';
  await open(`${base}/`);
  await until(async () => (await decided(ev)).length > 0 && (await card()).shown, 10000, 'the denied card and the waiting ask after the reload').catch(() => {}); await wait(500);
  const first = await decided(ev), ask = await card();
  stub.streams.forEach((r) => r.destroy());
  await until(() => stub.streams.length > 0, 10000, 'the stream to open again').catch(() => {}); await wait(1500);
  const again = await decided(ev);
  check('a stored approval row with approval_status denied shows You denied: write notes.md with first line muted, once after the stream replays twice; control: a pending stored row still shows the live ask',
    first.length === 1 && first[0].what === 'You denied: write notes.md' && first[0].detail === 'first line' && again.length === 1 && ask.shown && /asks to run a command/.test(ask.what ?? '') && ask.detail === 'pwd',
    { first, again, ask });
  stub.rows = rows; stub.fleet = fleet;
}
