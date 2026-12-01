// On a phone or tablet (the main pointer is coarse) where the browser has navigator.share, Share
// hands the open conversation to the system share sheet as text, titled after the bot, and writes
// nothing to the clipboard; a closed sheet says nothing; a failed one copies and says Copied
// (chat/share.ts shareSheet, components/Shell.tsx share).
// Control: with a mouse (pointer: fine) and navigator.share still there, Share copies and says Copied.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside shareCopy).
export async function shareSheet({ check, precondition, ev, open, base, until, wait, stub, page }) {
  const media = (touch) => page.send('Emulation.setEmulatedMedia', { media: '', features: [
    { name: 'hover', value: touch ? 'none' : 'hover' },
    { name: 'pointer', value: touch ? 'coarse' : 'fine' },
  ] });
  // A stub sheet answering `answer` ('ok', 'AbortError' or 'NotAllowedError') and a stub clipboard.
  const stubs = (answer) => ev((a) => {
    window.__shared = [];
    window.__copied = [];
    navigator.share = (data) => {
      window.__shared.push({ title: data?.title ?? null, text: data?.text ?? null });
      return a === 'ok' ? Promise.resolve() : Promise.reject(new DOMException('stub', a));
    };
    const keep = (t) => { window.__copied.push(t); return Promise.resolve(); };
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: keep, write: (items) => keep(items) } });
  }, answer);
  const press = () => ev(() => document.querySelector('header.convo-head button.share')?.click());
  const look = () => ev(() => ({
    coarse: matchMedia('(pointer: coarse)').matches,
    shared: window.__shared ?? null,
    copied: (window.__copied ?? []).length,
    tip: document.querySelector('.tip[role=tooltip]')?.textContent ?? null,
    bot: document.querySelector('.bot-pill [role=heading]')?.textContent ?? '',
  }));
  const run = async (touch, answer) => {
    await media(touch);
    await open(`${base}/`);
    await until(async () => /sheet answer/.test(await ev(() => document.body.innerText)), 30000, 'the stored rows').catch(() => {});
    precondition('the stored rows are on the page', /sheet answer/.test(await ev(() => document.body.innerText)), {});
    await stubs(answer);
    await press();
    await until(async () => { const l = await look(); return l.tip !== null || l.shared?.length > 0; }, 3000, 'the sheet or the note').catch(() => {});
    await wait(400);
    return look();
  };
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'sheet question', inserted_at: '2026-11-30T10:00:00Z' },
    { seq: 2, role: 'assistant', source_markdown: 'sheet answer', inserted_at: '2026-11-30T10:01:00Z' },
  ];
  try {
    const phone = await run(true, 'ok');
    precondition('pointer: coarse is emulated', phone.coarse, phone);
    const sent = phone.shared?.[0];
    check('with touch emulated, pointer coarse and navigator.share stubbed, a press on Share calls it once with the conversation text, titled after the bot, and writes nothing to the clipboard',
      phone.shared?.length === 1 && /^You, .+:\nsheet question\n\n.+, .+:\nsheet answer$/.test(sent?.text ?? '') && !!sent?.title && sent.title === (phone.bot || 'Bot')
        && phone.copied === 0 && phone.tip === null, phone);

    const closed = await run(true, 'AbortError');
    check('a share sheet the person closes says nothing and copies nothing', closed.shared?.length === 1 && closed.copied === 0 && closed.tip === null, closed);

    const failed = await run(true, 'NotAllowedError');
    check('a share sheet that fails falls back to copying and says Copied', failed.shared?.length === 1 && failed.copied === 1 && failed.tip === 'Copied', failed);

    const mouse = await run(false, 'ok');
    precondition('pointer: fine is emulated', !mouse.coarse, mouse);
    check('control: without touch, Share copies and says Copied and never opens the sheet', mouse.shared?.length === 0 && mouse.copied === 1 && mouse.tip === 'Copied', mouse);
  } finally {
    await page.send('Emulation.setEmulatedMedia', { media: '', features: [] });
    stub.rows = [];
  }
}
