// Waiting pictures and files come back after a reload (chat/waiting-kept.ts, IndexedDB by bot id):
// a picture and a note.txt dropped in a bot's composer and not sent are in its box again after the
// page reloads, both, in their order, the picture still drawn. Before this a reload kept the words
// (words-reload.mjs) and dropped every waiting picture and file without a word.
// Control: once sent, a reload shows none waiting (sending forgets them).
// Read on the live page for `bot` (Ada), with its conversation.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

export async function waitingReload({ check, precondition, ev, open, reload, base, until, wait, page, key, stub, bot }) {
  const state = () => ev(() => {
    const w = document.querySelector('.convo > .composer-wrap');
    return {
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      prompt: w?.querySelector('.prompt')?.innerText.trim() ?? null,
      waiting: w ? [...w.querySelectorAll('.attach-file, .attach-pic')].map((x) => x.getAttribute('aria-label')) : null,
      drawn: w ? [...w.querySelectorAll('.attach-pic img')].map((i) => i.getAttribute('src')?.startsWith('data:image/png;base64,') ?? false) : null,
    };
  });
  const WANT = JSON.stringify(['note.txt', 'a.png']); // files are drawn before pictures

  await open(`${base}/?bot=${bot.id}`);
  await until(async () => (await state()).header === bot.name, 15000, `${bot.name}'s page`).catch(() => {});
  await wait(300);
  const start = await state();
  precondition(`the live page is on ${bot.name} with an empty box and nothing waiting`, start.header === bot.name && start.prompt === '' && start.waiting?.length === 0, start);

  const s0 = stub.sent.length;
  await ev((b64) => {
    const dt = new DataTransfer();
    dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'a.png', { type: 'image/png' }));
    dt.items.add(new File(['a note for later'], 'note.txt', { type: 'text/plain' }));
    document.querySelector('.convo > .composer-wrap .composer').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, PNG);
  await until(async () => JSON.stringify((await state()).waiting) === WANT, 5000, 'the picture and the note waiting').catch(() => {});
  await wait(300);
  const dropped = await state();
  await reload();
  await until(async () => JSON.stringify((await state()).waiting) === WANT, 8000, 'the picture and the note back').catch(() => {});
  await wait(200);
  const back = await state();
  const sent = stub.sent.slice(s0);
  check(`drop a.png and note.txt in ${bot.name}'s box, reload: both wait in the box again, the picture drawn, and nothing was sent`,
    JSON.stringify(dropped.waiting) === WANT && back.header === bot.name && JSON.stringify(back.waiting) === WANT && JSON.stringify(back.drawn) === '[true]' && sent.length === 0, { dropped, back, sent: sent.length });

  // Control: send them, reload: nothing waits.
  await ev(() => document.querySelector('.prompt')?.focus());
  await page.send('Input.insertText', { text: 'see these' });
  await wait(200);
  await key('Enter');
  await until(() => stub.sent.length > s0, 8000, 'the send').catch(() => {});
  await wait(300);
  const went = stub.sent.slice(s0).map((m) => ({ content: m.content, attachments: (m.attachments ?? []).length }));
  await reload();
  await until(async () => (await state()).header === bot.name, 15000, `${bot.name}'s page`).catch(() => {});
  await wait(800);
  const after = await state();
  check(`control: send them, reload: nothing waits in ${bot.name}'s box`,
    JSON.stringify(went) === JSON.stringify([{ content: 'see these', attachments: 2 }]) && after.header === bot.name && after.waiting?.length === 0 && after.prompt === '', { went, after });
}
