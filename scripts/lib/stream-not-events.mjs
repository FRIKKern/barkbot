// A conversation stream that Barkpark or a gateway answers 200 with a body that is not an event
// stream (a JSON error, an HTML page). The route passed it on as text/event-stream: EventSource saw
// no event and the conversation sat empty. Now the route answers 502 in one plain line, the page's
// reopen path runs, and the next connect, answered as a stream, brings the stored rows.
// The control that fails before: the route's own answer to such a connect was a 200 event stream.
// stub.refuseStreams with stub.refuseStatus 200: that many connects answer 200 with JSON, counted in streamRefusals.
export async function streamNotEvents({ check, stub, ev, open, base, until, wait }) {
  const said = (t) => ev((x) => [...document.querySelectorAll('.bubble')].some((b) => b.textContent.includes(x)), t);
  const line = () => ev(() => document.querySelector('.chat-error')?.textContent ?? null);
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'are you there', metadata: {} }];
  await open(`${base}/`);
  await until(() => said('are you there'), 10000, 'the conversation before the JSON connect').catch(() => {});
  // The route itself, as the page's EventSource reads it.
  const sid = stub.opened.at(-1), r0 = stub.streamRefusals;
  stub.refuseStreams = 1; stub.refuseStatus = 200;
  const hit = await ev(async (u) => { const r = await fetch(u); return { status: r.status, type: r.headers.get('content-type'), sniff: r.headers.get('x-content-type-options'), text: (await r.text()).slice(0, 200) }; }, `/api/chat/${sid}/events`);
  stub.refuseStreams = 0;
  check('a conversation stream answered 200 with JSON: the route answers 502 text/plain nosniff in one line with no { and none of its text (control: the stand-in answered exactly this connect with JSON; before, a 200 event stream)', stub.streamRefusals - r0 === 1 && hit.status === 502 && /^text\/plain/.test(hit.type ?? '') && hit.sniff === 'nosniff' && hit.text.length > 0 && !hit.text.includes('{') && !hit.text.includes('\n') && !/req-stand-in|not_found/.test(hit.text), { sid, ...hit });
  // The page: its first connect gets JSON, the next a stream; a reply stored after the JSON lands.
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'are you there', metadata: {} }];
  stub.refuseStreams = 1; const r1 = stub.streamRefusals;
  await open(`${base}/`);
  await until(() => stub.streamRefusals > r1, 10000, 'the JSON connect').catch(() => {});
  const json = { jsoned: stub.streamRefusals - r1, reply: await said('Here after JSON.') };
  stub.rows = [...stub.rows, { seq: 2, role: 'assistant', source_markdown: 'Here after JSON.', metadata: {} }];
  await until(() => said('Here after JSON.'), 10000, 'the reply after the JSON connect').catch(() => {}); await wait(300);
  const back = { ...json, after: await said('Here after JSON.'), mine: await said('are you there'), line: await line() };
  stub.refuseStreams = 0; delete stub.refuseStatus;
  check('a conversation stream answered 200 with JSON opens again: the stored rows and a reply stored after it land without a reload and no line shows (control: exactly one connect got JSON, before the reply)', back.jsoned === 1 && !back.reply && back.after && back.mine && back.line === null, back);
}
