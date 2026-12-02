// A run that fails (turn_failed, process_failed, error, protocol_error) shows Send again beside its
// error line: a press sends the person's last message once more, as a new message, naming its
// pictures by their stored ids, so nothing is uploaded twice. Before, the line was all, and the
// person had to retype or re-attach. Control: a turn that completes shows no Send again.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside turnEnds).
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

export async function sendAgain({ check, precondition, ev, say, until, wait, stub, page, key }) {
  const seen = () => ev(() => ({ line: document.querySelector('.chat-error')?.textContent ?? null, button: !!document.querySelector('.chat-error .chat-retry') }));
  const idle = () => until(() => ev(() => !document.querySelector('.working')), 3000, 'the line to go').catch(() => {});
  await idle();
  const up0 = stub.uploads.length;
  // A picture dropped on the transcript waits in the composer, then goes with "please".
  await ev((b64) => {
    const dt = new DataTransfer();
    dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'dot.png', { type: 'image/png' }));
    document.querySelector('.convo [role=log]').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, PNG);
  await until(() => ev(() => document.querySelectorAll('.convo > .composer-wrap .attach-pic').length === 1), 5000, 'the dropped picture').catch(() => {});
  const waiting = await ev(() => document.querySelectorAll('.convo > .composer-wrap .attach-pic').length);
  precondition('a picture waits in the composer', waiting === 1, { waiting });
  if (waiting !== 1) return;
  const sent0 = stub.sent.length;
  await ev(() => document.querySelector('.prompt').focus());
  await page.send('Input.insertText', { text: 'please' }); await key('Enter');
  await until(() => stub.sent.length > sent0, 15000, 'the message to reach the stand-in').catch(() => {});
  const first = stub.sent[sent0] ?? null;
  const firstUploads = stub.uploads.length - up0;
  await until(() => ev(() => [...document.querySelectorAll('.bubble[data-role="user"]')].at(-1)?.textContent?.includes('please') ?? false), 5000, 'the sent bubble').catch(() => {});

  // Control: a turn that completes leaves no line and no Send again.
  say('turn_started'); say('turn_completed');
  await idle(); await wait(300);
  const done = await seen();

  // The run fails: its line keeps its words and gains Send again.
  say('turn_started'); say('turn_failed', { error: 'The model gave up on purpose' });
  await until(async () => (await seen()).button, 3000, 'Send again').catch(() => {});
  const failed = await seen();
  const up1 = stub.uploads.length, sent1 = stub.sent.length, keyed1 = stub.keyed.length;
  await ev(() => document.querySelector('.chat-error .chat-retry')?.click());
  await until(() => stub.sent.length > sent1, 10000, 'the message sent again').catch(() => {});
  await wait(600);
  const again = stub.sent.slice(sent1);
  const oldKey = [...stub.keyed.slice(0, keyed1)].reverse().find((k) => k.content === 'please')?.key;
  const newKey = stub.keyed.slice(keyed1).find((k) => k.content === 'please')?.key;
  const after = await seen();
  check("after a turn_failed following the message please with a picture, Send again sends please once more naming the same stored picture id under a new key and uploads nothing; control: a turn_completed shows no Send again",
    !!first && first.content === 'please' && Array.isArray(first.attachments) && first.attachments.length === 1 && typeof first.attachments[0] === 'string' && firstUploads === 1
      && done.line === null && !done.button
      && /gave up on purpose/.test(failed.line ?? '') && failed.button
      && again.length === 1 && again[0].content === 'please' && JSON.stringify(again[0].attachments) === JSON.stringify(first.attachments)
      && stub.uploads.length === up1 && !!newKey && newKey !== oldKey && !after.button,
    { first, firstUploads, done, failed, again, uploads: stub.uploads.length - up1, keys: [oldKey, newKey], after });
  say('turn_started'); say('turn_completed');
  await idle();
}
