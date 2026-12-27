// Send again (Transcript.tsx) shows only while a failed run's line is up, and the send clears that line,
// so the button goes under the focus. Pressed from the keyboard, it now moves the focus to Prompt first;
// before, the focus fell to the page. Control: before the press the focus is on Send again.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside sendAgain).
const SHIFT_TAB = { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 };

export async function sendAgainFocus({ check, precondition, ev, say, until, wait, stub, page, key }) {
  const idle = () => until(() => ev(() => !document.querySelector('.working')), 3000, 'the line to go').catch(() => {});
  const on = () => ev(() => {
    const a = document.activeElement;
    return a?.matches('.chat-error .chat-retry') ? 'Send again' : a?.matches('.convo > .composer-wrap .prompt') ? 'Prompt' : a === document.body ? 'body' : a?.getAttribute('class') || a?.tagName || null;
  });
  const words = 'once more please';

  await idle();
  const sent0 = stub.sent.length;
  await ev(() => document.querySelector('.convo > .composer-wrap .prompt').focus());
  await page.send('Input.insertText', { text: words });
  // Accept the send without the stand-in's automatic successful turn. Its turn fails below.
  const previous = stub.afterTake;
  try {
    stub.afterTake = { status: 202, body: { accepted: true } };
    await key('Enter');
    await until(() => stub.sent.length > sent0, 15000, 'the message to reach the stand-in').catch(() => {});
  } finally { stub.afterTake = previous; }
  precondition(`the message ${words} reaches the stand-in`, stub.sent.length > sent0, { sent: stub.sent.length - sent0 });

  say('turn_started'); say('turn_failed', { error: 'The model gave up on purpose' });
  await until(() => ev(() => !!document.querySelector('.chat-error .chat-retry')), 3000, 'Send again').catch(() => {});

  // From Prompt, Shift+Tab back until the focus is on Send again.
  await ev(() => document.querySelector('.convo > .composer-wrap .prompt').focus());
  let before = await on();
  for (let n = 0; n < 30 && before !== 'Send again'; n++) {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...SHIFT_TAB });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...SHIFT_TAB });
    await wait(60);
    before = await on();
  }

  const sent1 = stub.sent.length;
  // Enter only on Send again: on anything else it could send or open something else.
  if (before === 'Send again') await key('Enter');
  await until(() => stub.sent.length > sent1, 10000, 'the message sent again').catch(() => {});
  await wait(600);
  const again = stub.sent.slice(sent1).map((m) => m.content);
  const after = await on();
  const gone = await ev(() => !document.querySelector('.chat-error .chat-retry'));
  say('turn_started'); say('turn_completed');
  await idle();
  check(`a turn fails, Tab to Send again and Enter: ${words} reaches the stand-in again and the focus is in .prompt; control: before the press the focus is on Send again`,
    before === 'Send again' && again.length === 1 && again[0] === words && gone && after === 'Prompt', { before, again, gone, after });
}
