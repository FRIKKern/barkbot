// A conversation stream Barkpark refuses (the events route answers 404 when an ownership read
// fails, and passes Barkpark's own status on). EventSource gives up for good on a non-200 answer,
// so one refused connect left the page deaf until a reload. The stream now opens again after a
// growing delay (1 s up to 16 s, five tries), then the conversation's line says it stopped listening.
// stub.refuseStreams: that many connects to a conversation's stream answer 404; stub.streamRefusals counts them.
export async function streamReopen({ check, stub, ev, open, base, until, wait }) {
  const said = (t) => ev((x) => [...document.querySelectorAll('.bubble')].some((b) => b.textContent.includes(x)), t);
  const line = () => ev(() => document.querySelector('.chat-error')?.textContent ?? null);
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'are you there', metadata: {} }];
  stub.refuseStreams = 1; const r0 = stub.streamRefusals;
  await open(`${base}/`);
  await until(() => stub.streamRefusals > r0, 10000, 'the refused connect').catch(() => {});
  // The bot's reply is stored after the refused connect; only a stream that opens again can bring it.
  const deaf = { refused: stub.streamRefusals - r0, reply: await said('Still here.') };
  stub.rows = [...stub.rows, { seq: 2, role: 'assistant', source_markdown: 'Still here.', metadata: {} }];
  await until(() => said('Still here.'), 10000, 'the reply after the refused connect').catch(() => {}); await wait(300);
  const back = { ...deaf, after: await said('Still here.'), line: await line() };
  check('a conversation stream refused once (404) opens again: a reply stored after it lands without a reload and no line shows (control: exactly one connect was refused, before the reply)', back.refused === 1 && !back.reply && back.after && back.line === null, back);
  // Refused every time: five more tries over about 31 s, then the line, and no sixth retry.
  stub.refuseStreams = 99; const r1 = stub.streamRefusals;
  await open(`${base}/`);
  await until(async () => /stopped listening/.test((await line()) ?? ''), 45000, 'the stopped-listening line').catch(() => {}); await wait(2500);
  const gone = { refused: stub.streamRefusals - r1, line: await line() };
  stub.refuseStreams = 0;
  check('a conversation stream refused six times in a row (the first connect and five retries): the line says it stopped listening and asks for a reload, and nothing tries again', gone.refused === 6 && /stopped listening for replies\. Reload the page/.test(gone.line ?? ''), gone);
}
