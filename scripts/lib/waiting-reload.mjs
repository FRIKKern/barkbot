// Waiting pictures and files come back after a reload (chat/waiting-kept.ts, routes/index.tsx Home's
// stored start): a picture and note.txt waiting in a bot's composer, not sent, are back in the box in
// the same order after the page reloads. Before this a reload kept the words and dropped them silently.
// Control: once sent, a reload shows none (sending forgets them).
// Read on the live page for `bot` (Ada), with its conversation.
export async function waitingReload({ check, precondition, ev, open, reload, base, until, wait, key, stub, bot }) {
  const state = () => ev(() => ({
    bot: new URLSearchParams(location.search).get('bot'),
    header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
    chips: [...document.querySelectorAll('.composer-attachments [role=listitem]')].map((x) => x.getAttribute('aria-label')),
    hasInput: !!document.querySelector('.composer-wrap input[type=file]'),
  }));
  // Picked as a person's pick is: a 1x1 PNG and a text file, given to the chooser in one pick.
  const pick = () => ev(() => {
    const input = document.querySelector('.composer-wrap input[type=file]');
    const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([png], 'dot.png', { type: 'image/png' }));
    dt.items.add(new File(['a note to keep\n'], 'note.txt', { type: 'text/plain' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const named = (chips) => chips.map((c) => (/dot\.png/.test(c ?? '') ? 'dot.png' : /note\.txt/.test(c ?? '') ? 'note.txt' : c));

  await open(`${base}/?bot=${bot.id}`);
  await until(async () => { const s = await state(); return s.header === bot.name && s.hasInput; }, 15000, `${bot.name}'s page`).catch(() => {});
  await wait(300);
  const start = await state();
  precondition(`the live page is on ${bot.name}, with its file chooser, and nothing waits in the box`, start.bot === bot.id && start.header === bot.name && start.hasInput && start.chips.length === 0, start);
  if (!start.hasInput) return;

  const s0 = stub.sent.length;
  await pick();
  await until(async () => (await state()).chips.length === 2, 5000, 'two chips').catch(() => {});
  await wait(400); // the store writes them
  const picked = await state();
  await reload();
  await until(async () => (await state()).chips.length === 2, 8000, 'the chips back in the box').catch(() => {});
  await wait(200);
  const back = await state();
  const sent = stub.sent.slice(s0);
  check(`a picture and note.txt waiting in ${bot.name}'s composer, reload: both are back in the box, in order, and nothing was sent`,
    JSON.stringify(named(picked.chips)) === '["dot.png","note.txt"]' && back.header === bot.name && JSON.stringify(named(back.chips)) === JSON.stringify(named(picked.chips)) && sent.length === 0,
    { picked, back, sent });

  // Control: send them, reload: none waits.
  await ev(() => document.querySelector('.prompt')?.focus());
  await key('Enter');
  await until(() => stub.sent.length > s0, 8000, 'the send').catch(() => {});
  await until(async () => (await state()).chips.length === 0, 5000, 'the box emptied').catch(() => {});
  await wait(400);
  const went = stub.sent.slice(s0).map((m) => (m.attachments ?? []).length);
  await reload();
  await until(async () => (await state()).header === bot.name, 15000, `${bot.name}'s page`).catch(() => {});
  await wait(800);
  const after = await state();
  check(`control: send them, reload: nothing waits in ${bot.name}'s composer`,
    went.length === 1 && went[0] > 0 && after.header === bot.name && after.chips.length === 0, { went, after });
}
