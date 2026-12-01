// Send again: a run that fails (turn_failed, process_failed, error, protocol_error) shows a Send again
// button beside its error line, and a press sends the person's last message once more, its pictures
// named by their stored ids (nothing uploaded twice). A turn that completes shows no button.
export async function sendAgain({ check, precondition, ev, say, until, wait, open, base, stub, session }) {
  const PIC = 'pic-send-again-1';
  const button = () => ev(() => document.querySelector('.chat-retry')?.textContent ?? null);
  const errLine = () => ev(() => document.querySelector('.chat-error')?.textContent ?? null);
  stub.fleet = null;
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'please', attachments: [{ id: PIC, media_type: 'image/png', byte_size: 68, url: `/v1/chat/sessions/${session}/attachments/${PIC}`, name: 'photo.png' }] }];
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the fresh page to open its stream').catch(() => {});
  await until(async () => (await ev(() => document.querySelectorAll('.bubble[data-role="user"]').length)) === 1, 8000, 'the stored message').catch(() => {});
  await wait(300);
  // Control: a turn that completes shows no Send again.
  say('turn_started'); say('turn_completed');
  await wait(600);
  const calm = { button: await button(), line: await errLine() };
  check('control: a turn_completed shows no Send again', calm.button === null && calm.line === null, calm);
  say('turn_started'); say('turn_failed', { error: 'The model gave up on purpose' });
  await until(async () => (await button()) !== null, 3000, 'Send again').catch(() => {});
  const shown = { button: await button(), line: await errLine() };
  precondition('a turn_failed shows its error line with Send again beside it', shown.button === 'Send again' && /gave up on purpose/.test(shown.line ?? ''), shown);
  const sent0 = stub.sent.length, up0 = stub.uploads.length;
  await ev(() => document.querySelector('.chat-retry')?.click());
  await until(() => stub.sent.length > sent0, 5000, 'the message to go again').catch(() => {});
  await wait(500);
  const again = { sent: stub.sent.slice(sent0), uploads: stub.uploads.length - up0, button: await button() };
  check('after a turn_failed following the message please with a picture, Send again sends please once more naming the same stored picture id and uploads nothing',
    again.sent.length === 1 && again.sent[0].content === 'please' && JSON.stringify(again.sent[0].attachments) === JSON.stringify([PIC]) && again.uploads === 0 && again.button === null, again);
  say('turn_started'); say('turn_completed');
  await wait(300); stub.rows = [];
}
