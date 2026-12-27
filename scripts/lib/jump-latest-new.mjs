// Jump to latest names the reason for its dot in aria-description. Jumping clears news of a reply,
// but a question still waits when the reader goes back up. Run against the stand-in (behaviour.mjs).
export async function jumpLatestNew({ check, precondition, ev, open, base, until, wait, stub, say }) {
  stub.fleet = null;
  stub.rows = Array.from({ length: 30 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Stored row ${i + 1}: words enough to wrap the column at least once, so thirty of them overflow the transcript by far.` }));
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) >= 30 && stub.streams.length > 0, 30000, 'the stored rows').catch(() => {});
  await wait(300);
  const read = () => ev(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const el = document.querySelector('.transcript');
    const b = document.querySelector('.jump-latest');
    ok(el ? {
      top: el.scrollTop,
      gap: el.scrollHeight - el.scrollTop - el.clientHeight,
      bubbles: el.querySelectorAll('.bubble').length,
      command: el.querySelector('.ask-leave pre.ask-detail')?.textContent ?? null,
      question: el.querySelector('.turn-ask .qcard-q')?.textContent ?? null,
      button: !!b,
      name: b?.getAttribute('aria-label') ?? null,
      description: b?.getAttribute('aria-description') ?? null,
      dot: !!b?.querySelector('.jump-dot'),
    } : null);
  }))));
  const top = () => ev(() => { const el = document.querySelector('.transcript'); el.scrollTop = 0; el.dispatchEvent(new Event('scroll')); });
  const jumpAndReturn = async () => {
    await ev(() => document.querySelector('.jump-latest')?.click());
    await until(async () => { const r = await read(); return !!r && r.gap < 1 && !r.button; }, 5000, 'the transcript at its end').catch(() => {});
    await wait(300);
    const end = await read();
    check('at the end there is no Jump to latest', end?.gap < 1 && !end.button, { end });
    await top();
    await until(async () => (await read())?.button, 3000, 'Jump to latest again').catch(() => {});
    return read();
  };
  const waiting = (r) => r?.name === 'Jump to latest' && r.dot && r.description === 'Waiting for your answer';
  const ask = (id, tool, input) => say('approval_requested', { approval_id: id, native: { kind: 'approval_requested', approval_id: id, tool_name: tool, input } });
  const complete = () => say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });

  await top();
  await until(async () => (await read())?.button, 3000, 'Jump to latest').catch(() => {});
  const up = await read();
  precondition('thirty stored rows scrolled to the top show Jump to latest, with the stand-in stream open', !!up && up.button && up.gap > 400 && stub.streams.length > 0, { up, streams: stub.streams.length });
  check('control: scrolled up with no new reply, Jump to latest has no description and no dot', !!up && up.name === 'Jump to latest' && up.description === null && !up.dot, { up });

  say('turn_started');
  ask('jump-run', 'Bash', { command: 'echo apples' });
  await until(async () => (await read())?.command === 'echo apples', 5000, 'the command card').catch(() => {});
  const run = await read();
  check('a command waits without a reply: Jump to latest gains a dot and describes the ask, keeping the reader in place',
    run?.command === 'echo apples' && run.bubbles === up.bubbles && run.top === up.top && waiting(run), { up, run });
  const back = await jumpAndReturn();
  check('after jumping and going back up, the command still waits', back?.command === 'echo apples' && waiting(back), { back });

  ask('jump-fruit', 'AskUserQuestion', { questions: [{ question: 'Which fruit?', multiSelect: false, options: ['apple', 'pear'] }] });
  const queued = await read();
  check('the command stays first while the question waits behind it', queued?.command === 'echo apples' && queued.question === null && waiting(queued), { queued });
  // Two have waited, so the page asks the stored rows which one is over.
  stub.rows.push({ seq: 31, role: 'approval', metadata: { request_id: 'jump-run', approval_status: 'canceled' } });
  complete();
  await until(async () => (await read())?.question === 'Which fruit?', 5000, 'the next question').catch(() => {});
  const next = await read();
  check('the next question in the queue keeps the dot', next?.question === 'Which fruit?' && next.command === null && waiting(next), { next });
  stub.rows.push({ seq: 32, role: 'question', metadata: { request_id: 'jump-fruit', approval_status: 'canceled' } });
  complete();
  await until(async () => (await read())?.question === null, 5000, 'the question to go').catch(() => {});
  const done = await read();
  check('with the last question gone the button loses its dot and description', done?.button && done.question === null && done.command === null && !done.dot && done.description === null, { done });
  say('turn_completed');

  say('turn_started'); say('text_delta', { native: { delta: 'A new reply while scrolled up.' } }); say('turn_completed');
  await until(async () => (await read())?.dot, 5000, 'the dot').catch(() => {});
  const fresh = await read();
  check('scrolled up, a reply lands: Jump to latest is described as New reply below, its name unchanged',
    !!fresh && fresh.button && fresh.dot && fresh.name === 'Jump to latest' && fresh.description === 'New reply below', { fresh });

  const again = await jumpAndReturn();
  check('after the jump, scrolled up again: the description is gone with the dot', !!again && again.button && !again.dot && again.description === null, { again });

  stub.rows.push({ seq: 33, role: 'approval', source_markdown: 'Bash', metadata: { request_id: 'jump-stored', tool_name: 'Bash', input: { command: 'echo pears' }, approval_status: 'pending' } });
  stub.fleet = 'blocked';
  try {
    await open(`${base}/`);
    await until(async () => (await read())?.command === 'echo pears', 10000, 'the stored pending command').catch(() => {});
    await top();
    await until(async () => (await read())?.button, 3000, 'Jump to latest on return').catch(() => {});
    const stored = await read();
    check('a command still pending on return marks Jump to latest too', stored?.command === 'echo pears' && waiting(stored), { stored });
  } finally {
    stub.fleet = null;
    stub.rows = [];
  }
}
