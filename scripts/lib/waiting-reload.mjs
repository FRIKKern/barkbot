// Waiting pictures and files come back after a reload (chat/waiting-kept.ts, IndexedDB barkbot-waiting,
// by bot id), as unsent words do (words-reload.mjs): a picture and a note.txt waiting in a bot's box are
// both in it again after the page reloads, and nothing was sent. Before this a reload kept the words and
// dropped every waiting picture and file without a word.
// Control: once sent, a reload shows none (sending forgets them).
// Read on the live page for `bot` (Ada), with its conversation.
export async function waitingReload({ check, precondition, ev, open, reload, base, until, wait, key, stub, bot }) {
  const state = () => ev(() => ({
    bot: new URLSearchParams(location.search).get('bot'),
    header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
    prompt: document.querySelector('.prompt')?.innerText.trim() ?? null,
    chips: [...document.querySelectorAll('.composer-attachments [role=listitem]:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')),
    pic: document.querySelector('.composer-attachments .attach-pic:not([data-read=reading]) img')?.naturalWidth ?? 0,
  }));
  // One file at a time through the box's own chooser, as a person's picks are.
  const pick = (f) => ev((f) => {
    const input = document.querySelector('.composer-wrap input[type=file]');
    const bytes = f.b64 ? Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0)) : f.text;
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], f.name, { type: f.type }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, f);
  const PIC = { name: 'dot.png', type: 'image/png', b64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==' };
  const NOTE = { name: 'note.txt', type: 'text/plain', text: 'a note\n' };

  await open(`${base}/?bot=${bot.id}`);
  await until(async () => (await state()).header === bot.name, 15000, `${bot.name}'s page`).catch(() => {});
  await wait(300);
  const start = await state();
  precondition(`the live page is on ${bot.name}, Prompt is empty and nothing waits in the box`, start.bot === bot.id && start.header === bot.name && start.prompt === '' && start.chips.length === 0, start);

  const s0 = stub.sent.length;
  await pick(PIC);
  await until(async () => (await state()).chips.length === 1, 5000, 'the picture').catch(() => {});
  await pick(NOTE);
  await until(async () => (await state()).chips.length === 2, 5000, 'the note').catch(() => {});
  await wait(300);
  const picked = await state();
  await reload();
  await until(async () => (await state()).chips.length === 2, 8000, 'the picture and the note back in the box').catch(() => {});
  await wait(300);
  const back = await state();
  const sent = stub.sent.slice(s0);
  const same = (a, b) => [...a].sort().join('|') === [...b].sort().join('|');
  check(`a picture and a note.txt waiting in ${bot.name}'s composer are both back in the box after a reload, the picture drawn, and nothing was sent`,
    picked.chips.length === 2 && same(picked.chips, [PIC.name, NOTE.name]) && back.header === bot.name && JSON.stringify(back.chips) === JSON.stringify(picked.chips) && back.pic > 0 && sent.length === 0, { picked, back, sent });

  // Control: send them, reload: nothing waits.
  await ev(() => document.querySelector('.prompt')?.focus());
  await key('Enter');
  await until(() => stub.sent.length > s0, 8000, 'the send').catch(() => {});
  await until(async () => (await state()).chips.length === 0, 5000, 'the box emptied').catch(() => {});
  await wait(300);
  const went = stub.sent.slice(s0);
  await reload();
  await until(async () => (await state()).header === bot.name, 15000, `${bot.name}'s page`).catch(() => {});
  await wait(800);
  const after = await state();
  check(`control: send them, reload: nothing waits in ${bot.name}'s box`,
    went.length === 1 && (went[0].attachments?.length ?? 0) === 2 && after.header === bot.name && after.chips.length === 0, { went, after });
}
