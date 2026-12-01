// A run that fails (turn_failed) shows Send again beside its error line: a press sends the person's
// last message once more as a new message, its picture named by the stored id, nothing uploaded again.
// Control: a run that ends well shows no Send again.
export async function sendAgain({ check, ev, say, until, wait, stub, open, base }) {
  console.log('Behaviour · Send again after a failed run (the live page, against the stand-in Barkpark)');
  const PIC = 'ab'.repeat(32);
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'please', attachments: [{ id: PIC, media_type: 'image/png', byte_size: 68, name: 'tide.png' }] }];
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the fresh page to open its stream').catch(() => {});
  await until(async () => (await ev(() => document.querySelectorAll('.bubble[data-role="user"]').length)) === 1, 8000, 'the stored message').catch(() => {});
  const button = () => ev(() => document.querySelector('.chat-error .send-again')?.textContent ?? null);
  say('turn_started'); say('turn_completed');
  await wait(600);
  const fine = await button();
  check('control: a turn_completed shows no Send again', fine === null, { fine });
  say('turn_started'); say('turn_failed', { error: 'The model gave up on purpose' });
  await until(async () => (await button()) !== null, 3000, 'Send again').catch(() => {});
  const offered = { button: await button(), line: await ev(() => document.querySelector('.chat-error')?.textContent ?? null) };
  const sent0 = stub.sent.length, up0 = stub.uploads.length;
  await ev(() => document.querySelector('.chat-error .send-again')?.click());
  await until(() => stub.sent.length > sent0, 5000, 'the message to go again').catch(() => {});
  await wait(800);
  const again = { sent: stub.sent.slice(sent0), uploads: stub.uploads.length - up0, after: await button() };
  check('after a turn_failed following the message please with a picture, Send again sends please once more naming the same stored picture id and uploads nothing',
    offered.button === 'Send again' && /gave up on purpose/.test(offered.line ?? '') && again.sent.length === 1 && again.sent[0].content === 'please' && JSON.stringify(again.sent[0].attachments) === JSON.stringify([PIC]) && again.uploads === 0 && again.after === null, { offered, again });
  say('turn_started'); say('turn_completed');
}
