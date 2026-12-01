// A conversation stream Barkpark refuses (the events route answers 404 when an ownership read
// fails, and passes Barkpark's own status on). EventSource gives up for good on a non-200 answer,
// so one refused connect left the page deaf until a reload. The stream now opens again after a
// growing delay (1 s up to 16 s, five tries), then the conversation's line says it stopped listening.
// stub.refuseStreams: that many connects to a conversation's stream answer 404; stub.streamRefusals counts them.
// A message parked on the stream during its last wait is answered with the stop line once it gives up.
// A stopped stream opens once more when the browser comes back online (or the tab is shown).
export async function streamReopen({ check, stub, ev, open, base, until, wait, page, key }) {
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
  // After the fifth refusal the last wait is 16 s; 10 s into it a message is sent. It parks, and its
  // own bound (OPEN_MS, 10 s) would end about 4 s after the stream gives up.
  await until(() => stub.streamRefusals - r1 >= 5, 25000, 'the fifth refused connect').catch(() => {}); await wait(10000);
  const parkedAt = stub.streamRefusals - r1;
  await ev(() => document.querySelector('.prompt').focus()); await page.send('Input.insertText', { text: 'are you listening' }); await key('Enter');
  await until(async () => /stopped listening/.test((await line()) ?? ''), 45000, 'the stopped-listening line').catch(() => {}); await wait(1500);
  const told = { parkedAt, refused: stub.streamRefusals - r1, refusedLine: await ev(() => document.querySelector('.composer-refused')?.textContent ?? null) };
  await wait(1000);
  const gone = { refused: stub.streamRefusals - r1, line: await line() };
  // The browser comes back online (a laptop that slept through the tries): the stream opens once more.
  stub.refuseStreams = 0;
  stub.rows = [...stub.rows, { seq: 3, role: 'assistant', source_markdown: 'Back again.', metadata: {} }];
  await wait(1500);
  const asleep = { reply: await said('Back again.'), refused: stub.streamRefusals - r1 };
  await ev(() => window.dispatchEvent(new Event('online')));
  await until(() => said('Back again.'), 10000, 'the reply after the online event').catch(() => {}); await wait(300);
  const woke = { ...asleep, after: await said('Back again.'), line: await line(), refusedAfter: stub.streamRefusals - r1 };
  check('a stream refused six times stops, then an online event opens it again and a stored reply lands (control: nothing heard before the event, no new refusal, the stop line goes)', !woke.reply && woke.refused === 6 && woke.after && woke.line === null && woke.refusedAfter === 6, woke);
  check('a conversation stream refused six times in a row (the first connect and five retries): the line says it stopped listening and asks for a reload, and nothing tries again', gone.refused === 6 && /stopped listening for replies\. Reload the page/.test(gone.line ?? ''), gone);
  check('a message parked during the last retries is answered with the stop line as soon as the stream gives up, not later with the reconnecting line (control: sent after the fifth refusal, before the sixth)', told.parkedAt === 5 && told.refused === 6 && /stopped listening\. Reload the page/.test(told.refusedLine ?? '') && !/while it reconnects/.test(told.refusedLine ?? ''), told);
  // Refused with a JSON body (403): the route answers the same status in one plain line, none of Barkpark's text.
  const sid = stub.opened.at(-1), r2 = stub.streamRefusals;
  stub.refuseStreams = 1; stub.refuseStatus = 403;
  const plain = await ev(async (u) => { const r = await fetch(u); return { status: r.status, type: r.headers.get('content-type'), sniff: r.headers.get('x-content-type-options'), text: await r.text() }; }, `/api/chat/${sid}/events`);
  stub.refuseStreams = 0; delete stub.refuseStatus;
  check('a conversation stream Barkpark refuses 403 with JSON answers 403 text/plain nosniff in one line with no { and none of its text (control: the stand-in refused exactly this connect)', stub.streamRefusals - r2 === 1 && plain.status === 403 && /^text\/plain/.test(plain.type ?? '') && plain.sniff === 'nosniff' && plain.text.length > 0 && !plain.text.includes('{') && !plain.text.includes('\n') && !/req-stand-in|not_found/.test(plain.text), { sid, ...plain });
}
