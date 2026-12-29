// On a phone or tablet Share hands the conversation to the system share sheet (navigator.share), so
// it goes straight into Messages, Mail or Notes: with touch emulated (the main pointer coarse) and
// navigator.share stubbed, a press on Share calls it once with the conversation text, titled after
// the bot, and writes nothing to the clipboard; a closed sheet (AbortError) says nothing and copies
// nothing.
// Control: without touch, Share copies and says Copied, and the stub is never called.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after shareFallback).
import { waitForStored } from './share-status.mjs';

export async function shareSheet({ check, precondition, ev, open, base, until, stub, page }) {
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'sheet question', inserted_at: '2026-11-30T10:00:00Z' },
    { seq: 2, role: 'assistant', source_markdown: 'sheet answer', inserted_at: '2026-11-30T10:01:00Z' },
  ];
  const touch = (on) => page.send('Emulation.setTouchEmulationEnabled', { enabled: on, maxTouchPoints: on ? 5 : 1 });
  // A stub share sheet that records what it was given and answers as `how` says ('ok' or 'abort'),
  // and a stub clipboard that records what Share writes.
  const stubs = (how) => ev((h) => {
    window.__shared = [];
    window.__copied = [];
    navigator.share = (data) => {
      window.__shared.push({ title: data?.title ?? null, text: data?.text ?? null });
      return h === 'abort' ? Promise.reject(new DOMException('closed', 'AbortError')) : Promise.resolve();
    };
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: (t) => { window.__copied.push(t); return Promise.resolve(); },
      write: () => { window.__copied.push('(rich)'); return Promise.resolve(); },
    } });
  }, how);
  const press = () => ev(() => document.querySelector('header.convo-head button.share')?.click());
  const look = () => ev(() => ({
    coarse: matchMedia('(pointer: coarse)').matches,
    shared: window.__shared ?? null,
    copied: window.__copied ?? null,
    tip: document.querySelector('.tip[role=tooltip]')?.textContent ?? null,
  }));
  const run = async (how) => {
    await open(`${base}/`);
    await until(async () => /sheet answer/.test(await ev(() => document.body.innerText)), 30000, 'the stored rows').catch(() => {});
    precondition('the stored rows are on the page', /sheet answer/.test(await ev(() => document.body.innerText)), {});
    await waitForStored(ev, until);
    await stubs(how);
    await press();
    await until(async () => { const l = await look(); return l.shared?.length > 0 || l.copied?.length > 0 || l.tip !== null; }, 3000, 'the share').catch(() => {});
    await new Promise((r) => setTimeout(r, 400));
    return look();
  };

  try {
    await touch(true);
    const sheet = await run('ok');
    precondition('touch emulation makes the main pointer coarse', sheet.coarse, sheet);
    check('with touch emulated, pointer coarse and navigator.share stubbed, a press on Share calls it once with the conversation text and writes nothing to the clipboard',
      sheet.shared?.length === 1 && /^You, .+:\nsheet question\n\n.+, .+:\nsheet answer$/.test(sheet.shared[0].text ?? '')
        && !!sheet.shared[0].title && sheet.copied?.length === 0 && sheet.tip === null, sheet);

    const closed = await run('abort');
    check('with touch emulated, a share sheet closed without sharing says nothing and copies nothing',
      closed.shared?.length === 1 && closed.copied?.length === 0 && closed.tip === null, closed);
  } finally {
    await touch(false);
  }

  const desk = await run('ok');
  check('control: without touch, Share copies the conversation and says Copied, and never opens the share sheet',
    !desk.coarse && desk.shared?.length === 0 && desk.copied?.length === 1 && desk.tip === 'Copied', desk);

  stub.rows = [];
}
