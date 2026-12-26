// An Allow or Deny answered stays in the conversation as a one-row card, 'You allowed: run a
// command', the first line of its detail muted under it (useConversation.ts decidedBubble,
// Cards.tsx AnsweredCard). Live, it comes once the bot's computer confirms the answer
// (control_completed); from Barkpark's stored approval row (approval_status allowed or denied) it
// comes once, keyed by the ask, however often the stream replays the row. Before, the ask card went
// and nothing said what was let through or refused. Control: a pending stored row of the ask still
// up leaves the live ask as it is and makes no card. Runs in behaviour.mjs's 'the bot asks leave'
// section, with its helpers. It lets the card that is up go and asks with one of its own, a Bash ask for ls -la, so it
// needs none of the section's other rules (it once took the one askDetail left, and without askDetail met a denied card).

const decided = (ev) => ev(() => [...document.querySelectorAll('.turn-card .decided')].map((c) => ({ what: c.querySelector('.decided-what')?.textContent ?? null, detail: c.querySelector('.decided-detail')?.textContent ?? null })));

export async function askAnsweredCard({ check, precondition, ev, until, wait, click, stub, asks, say, card }) {
  // A stored row, as the stand-in sends it when a stream opens; written straight to the open stream.
  const row = (r) => stub.streams.forEach((res) => res.write(`event: message\ndata: ${JSON.stringify(r)}\n\n`));
  const allowed = (all) => all.filter((d) => d.what === 'You allowed: run a command' && d.detail === 'ls -la');
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => !(await card()).shown, 5000, 'the card before to go').catch(() => {});
  const gone = await card();
  precondition('no ask is up before this rule asks', !gone.shown, gone);
  asks('ask-own', 'Bash', { command: 'ls -la' });
  await until(async () => { const c = await card(); return c.shown && c.detail === 'ls -la' && !c.locked; }, 5000, 'the ask for ls -la').catch(() => {});
  await wait(600); // the card slides in; the press goes to where it stands
  const k = await card();
  precondition('the Bash ask for ls -la is up and not answered', k.shown && /asks to run a command/.test(k.what ?? '') && k.detail === 'ls -la' && !k.locked, k);
  const answers0 = stub.answers.length;
  if (k.allow) { await click(...k.allow); await until(() => stub.answers.length > answers0, 5000, 'the allow to reach the stand-in').catch(() => {}); }
  await wait(300);
  const before = allowed(await decided(ev)).length;
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => allowed(await decided(ev)).length > 0, 5000, 'the allowed card').catch(() => {});
  const live = { sent: stub.answers.slice(answers0), before, after: allowed(await decided(ev)).length, card: (await card()).shown };
  // The later checks count the answers from before this rule.
  stub.answers.splice(answers0);

  const denied = { seq: 901, role: 'approval', source_markdown: 'Write', metadata: { request_id: 'ask-den', tool_name: 'Write', input: { file_path: '/bot/home/notes.md', content: 'first line\nsecond line' }, approval_status: 'denied' } };
  row(denied); row(denied);
  await until(async () => (await decided(ev)).some((d) => d.what === 'You denied: write notes.md'), 5000, 'the stored denied card').catch(() => {});
  await wait(500);
  const stored = (await decided(ev)).filter((d) => d.what === 'You denied: write notes.md');

  // Control: the live ask still up, and its pending stored row comes: the ask stays, no card.
  asks('ask-ctl', 'Bash', { command: 'whoami' });
  await until(async () => (await card()).detail === 'whoami', 5000, 'the control ask').catch(() => {});
  row({ seq: 902, role: 'approval', source_markdown: 'Bash', metadata: { request_id: 'ask-ctl', tool_name: 'Bash', input: { command: 'whoami' }, approval_status: 'pending' } });
  await wait(500);
  const ctl = { card: await card(), cards: (await decided(ev)).filter((d) => d.detail === 'whoami').length };
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => !(await card()).shown, 5000, 'the control ask to go').catch(() => {});
  const unanswered = (await decided(ev)).filter((d) => d.detail === 'whoami').length;

  check('Allow on a Bash ask for ls -la leaves a card reading You allowed run a command, once the bot\'s computer confirms it; a stored approval row with approval_status denied shows You denied once after the stream replays twice; control: a pending stored row still shows the live ask, and an ask confirmed with no answer given makes no card',
    live.sent.length === 1 && live.sent[0].decision === 'allow' && live.before === 0 && live.after === 1 && !live.card
      && stored.length === 1 && stored[0].detail === 'first line'
      && ctl.card.shown && ctl.card.detail === 'whoami' && ctl.cards === 0 && unanswered === 0,
    { live, stored, ctl, unanswered });
}
