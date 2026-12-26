// Enter pressed while a dropped file is still being read sends it with the words (Composer.tsx's
// submit waits for the reads in flight, the Send button busy meanwhile). Before, the words went alone
// and the file landed after, by itself, in the emptied box. Control: with no delay the same steps give
// the same single message.
// Run on the live page against the stand-in Barkpark (behaviour.mjs).
export async function sendWhileReading({ check, precondition, ev, open, base, until, wait, page, key, stub, session, host, freshStore }) {
  const ID = '00000000-0000-4000-8000-0000000003b7';
  stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(ID)]; stub.opened = [];
  await open(`${base}/`);
  await until(() => stub.opened.includes(ID), 15000, 'the conversation to open').catch(() => {});
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .prompt')), 15000, 'Prompt').catch(() => {});
  await wait(500);
  const seen = () => ev(() => ({
    words: document.querySelector('.convo > .composer-wrap .prompt')?.innerText.trim() ?? null,
    waiting: document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading]), .convo > .composer-wrap .attach-file:not([data-read=reading])').length,
    busy: document.querySelector('.convo > .composer-wrap .round-send')?.getAttribute('aria-busy') ?? null,
  }));
  const start = await seen();
  precondition('the conversation is open, Prompt is empty and nothing waits in the composer', start.words === '' && start.waiting === 0, start);
  if (start.words !== '' || start.waiting !== 0) return;
  // Every FileReader.readAsDataURL lands `window.__readDelay` ms late (0: at once).
  await ev(() => {
    if (window.__delayedRead) return;
    window.__delayedRead = true;
    const real = FileReader.prototype.readAsDataURL;
    FileReader.prototype.readAsDataURL = function (f) { const ms = window.__readDelay ?? 0; if (ms) setTimeout(() => real.call(this, f), ms); else real.call(this, f); };
  });
  const run = async (delay) => {
    await ev((ms) => { window.__readDelay = ms; }, delay);
    const s0 = stub.sent.length;
    await ev(() => {
      const dt = new DataTransfer();
      dt.items.add(new File(['a note\n'], 'note.txt', { type: 'text/plain' }));
      document.querySelector('.convo > .composer-wrap .prompt').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    });
    await ev(() => document.querySelector('.convo > .composer-wrap .prompt').focus());
    await page.send('Input.insertText', { text: 'here' });
    await key('Enter');
    const pressed = await seen();
    await until(() => stub.sent.length > s0, 8000, 'the message').catch(() => {});
    await wait(delay + 800); // a late file would land in the box by now
    const sent = stub.sent.slice(s0).map((m) => ({ content: m.content, attachments: (m.attachments ?? []).length }));
    return { pressed, sent, after: await seen() };
  };
  const one = (r) => r.sent.length === 1 && r.sent[0].content === 'here' && r.sent[0].attachments === 1 && r.after.words === '' && r.after.waiting === 0;
  const slow = await run(600);
  check('a note.txt dropped and read 600 ms late, "here" typed and Enter at once: the Send button is busy, then the stand-in gets one message, here with one attachment, and the box is empty after (the file went alone after before)',
    one(slow) && slow.pressed.busy === 'true', slow);
  const fast = await run(0);
  check('control: with no delay the same steps give the same single message, here with one attachment, and an empty box', one(fast), fast);
  await ev(() => { window.__readDelay = 0; });
}
