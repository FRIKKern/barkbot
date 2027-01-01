// A second drop after Listen again, below.
// Listen again: a conversation stream that gave up (refused six times, lib/stream-reopen.mjs) used to leave
// one way back, a reload. Its line now has a Listen again button that tries the stream once more, in place.
// Pressed, the button keeps the focus and is marked busy while the try is under way, and the line says so;
// a press meanwhile starts no second try. Refused again, the line says it is still not listening and the
// button stays, focused. Opened, the line and button go, a stored reply lands, a polite region says
// "Listening for replies again" once, and the focus goes to Prompt. Alone on the row under its line the button begins at the line's left edge.
// stub.refuseStreams: connects refused (404); stub.holdHeaders: connects whose headers come 10 s late (the route answers 504 at 8 s).
import { actsRight, backTo, lineActs } from './line-acts.mjs';

export async function streamListenAgain({ check, stub, ev, open, base, until, wait, key }) {
  const said = (t) => ev((x) => [...document.querySelectorAll('.bubble')].some((b) => b.textContent.includes(x)), t);
  const look = () => ev(() => {
    const b = document.querySelector('.chat-error .chat-listen');
    return { line: document.querySelector('.chat-error')?.textContent ?? null, button: b?.textContent ?? null, busy: b?.getAttribute('aria-disabled') ?? null, focused: !!b && document.activeElement === b, prompt: document.activeElement?.matches('.prompt') ?? false, said: document.querySelector('.chat-listen-said')?.textContent ?? null };
  });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'are you there', metadata: {} }];
  stub.refuseStreams = 99; const r0 = stub.streamRefusals;
  await open(`${base}/`);
  await until(async () => /stopped listening/.test((await look()).line ?? ''), 45000, 'the stopped-listening line').catch(() => {}); await wait(500);
  const gone = { ...(await look()), refused: stub.streamRefusals - r0 };
  check('a conversation stream refused six times: its line offers Listen again beside a reload, and the page says nothing yet (control: six refusals)', gone.refused === 6 && /stopped listening for replies\. Listen again, or reload the page/.test(gone.line ?? '') && gone.button === 'Listen again' && gone.busy === null && !gone.said, gone);

  const alone = await lineActs(ev, '.chat-error .chat-listen');
  if (alone) await backTo(ev, alone.was);
  check('Listen again stands beside its line\'s words with the room before it, and alone on the next row from the line\'s left edge', actsRight(alone), alone);

  // Pressed from the keyboard while the stand-in holds the next connect's headers: the try is under way for 8 s.
  stub.refuseStreams = 0; stub.holdHeaders = 1; const h0 = stub.headersHeld;
  await ev(() => document.querySelector('.chat-listen').focus()); await key('Enter');
  await until(() => stub.headersHeld > h0, 5000, 'the held try').catch(() => {}); await wait(800);
  const trying = { ...(await look()), held: stub.headersHeld - h0 };
  // A second press while busy starts nothing: were it a try, the stream would open now and the line would go.
  await key('Enter'); await wait(1500);
  const twice = { ...(await look()), held: stub.headersHeld - h0, refused: stub.streamRefusals - r0 };
  check('Listen again pressed from the keyboard: the line says it is listening again, the button stays focused and marked busy, and a press meanwhile starts no second try (control: one held connect, the line still there)', trying.held === 1 && /^Listening for replies again…/.test(trying.line ?? '') && trying.button === 'Listen again' && trying.busy === 'true' && trying.focused && twice.held === 1 && twice.refused === 6 && /^Listening for replies again…/.test(twice.line ?? '') && twice.focused, { trying, twice });
  await until(async () => /still not listening/.test((await look()).line ?? ''), 12000, 'the still-not-listening line').catch(() => {}); await wait(300);
  const still = { ...(await look()), held: stub.headersHeld - h0 };
  check('Listen again whose try fails (a 504): the line says the conversation is still not listening, and the button stays, focused and no longer busy (control: no other connect)', still.held === 1 && /still not listening for replies\. Listen again, or reload the page/.test(still.line ?? '') && still.button === 'Listen again' && still.busy === null && still.focused && !still.prompt, still);

  // The stream would open now: a reply stored meanwhile lands only when Listen again is pressed.
  stub.rows = [...stub.rows, { seq: 2, role: 'assistant', source_markdown: 'Heard you again.', metadata: {} }];
  await wait(1500);
  const before = { reply: await said('Heard you again.') };
  await key('Enter');
  await until(() => said('Heard you again.'), 10000, 'the reply after Listen again').catch(() => {}); await wait(500);
  const back = { ...before, ...(await look()), after: await said('Heard you again.'), refused: stub.streamRefusals - r0 };
  check('Listen again whose try opens: a stored reply lands without a reload, the line and button go, the page says "Listening for replies again" once and the focus is in Prompt (control: the reply was not there before the press)', !back.reply && back.after && back.line === null && back.button === null && back.said === 'Listening for replies again' && back.prompt && back.refused === 6, back);

  // After the next drop the reconnect alert and an earlier success stood together in reading order.
  const stream = stub.streams.at(-1);
  const opened = stub.opened.length;
  stub.slow.add(stream.sid);
  try {
    stream.destroy();
    await until(async () => /^Reconnecting to the conversation/.test((await look()).line ?? ''), 6000, 'the next drop').catch(() => {});
    const down = await look();
    check('during a new drop the screen reader has the reconnect alert without the old Listen again confirmation',
      /^Reconnecting to the conversation/.test(down.line ?? '') && down.said === '', down);
  } finally {
    stub.slow.delete(stream.sid);
  }
  await until(async () => stub.opened.length > opened && !(await look()).line, 12000, 'the automatic reconnect').catch(() => {});
  const restored = await look();
  check('the automatic reconnect leaves the earlier confirmation quiet',
    stub.opened.length > opened && restored.line === null && restored.said === '', restored);
}
