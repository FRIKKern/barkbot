// The conversation's stream is cut while the bot answers, and the bot finishes before it is back (useConversation.ts
// unseen, stored-row.ts unheard). Before, the working line went and the status said the bot had replied while only the
// first message was there; and with the stream back that message stood there twice, alone and in the whole answer.
// Now the line stays through the drop, and the answer then stands there once, each part in its order.
// Control: the first message is there, once, before the drop and through it.
// Uses stub.rows, stub.streams (destroyed for the drop), stub.slow (the next connect waits) and flip (the bot's state).
export async function dropMidAnswer({ check, precondition, ev, open, base, say, flip, until, wait, stub }) {
  const item = (more) => ({ native: { params: { item: more } } });
  const look = () => ev(() => {
    const line = document.querySelector('.working');
    return { replies: [...document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text')].map((x) => x.textContent), line: line && !line.classList.contains('leaving') ? line.querySelector('.work-label')?.textContent ?? '' : null, status: document.querySelector('.sr-status')?.textContent ?? null };
  });
  const FIRST = 'Let me look.', REST = 'Three files, all tidy.';
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'tidy the folder' }];
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) === 1, 8000, 'the stored message').catch(() => {});
  const sid = stub.opened.at(-1), was = stub.stateBy.get(sid);
  try {
    flip(sid, 'working');
    say('turn_started'); say('item_started', item({ type: 'text' })); say('text_delta', { native: { delta: FIRST } }); say('item_completed', item({ type: 'text' }));
    say('item_started', item({ type: 'tool_use', name: 'Bash', input: { command: 'ls', description: 'Listing the folder' } }));
    await until(async () => (await look()).line === 'Listing the folder', 5000, 'the working line').catch(() => {});
    const before = await look();
    precondition('the bot is answering: its first message is there and the working line names a tool', before.line === 'Listing the folder' && before.replies.join('|') === FIRST, before);
    // The drop: every stream cut, the next connect held; the turn ends and is stored meanwhile.
    stub.slow.add(sid);
    stub.streams.forEach((r) => r.destroy());
    await until(() => stub.streams.length === 0, 3000, 'the stream to close').catch(() => {});
    await wait(300);
    stub.rows.push({ seq: 2, role: 'assistant', source_markdown: `${FIRST}\n\n${REST}` });
    flip(sid, 'idle');
    await wait(1500);
    const down = await look();
    check('the stream is cut while the bot answers, and the bot finishes: the working line stays, and nothing says it replied', down.line !== null && / is working$/.test(down.status ?? '') && down.replies.join('|') === FIRST && stub.streams.length === 0, { before, down });
    stub.slow.delete(sid);
    await until(async () => { const l = await look(); return l.line === null && l.replies.join(' ').includes(REST); }, 15000, 'the answer').catch(() => {});
    await wait(500);
    const after = await look();
    check('the stream is back: the answer is there once, each part in its order, and the line goes', after.replies.join('|') === `${FIRST}|${REST}` && after.line === null && / replied$/.test(after.status ?? ''), { down, after });
  } finally {
    stub.slow.delete(sid);
    flip(sid, 'idle');
    if (was === undefined) stub.stateBy.delete(sid); else stub.stateBy.set(sid, was);
  }
}
