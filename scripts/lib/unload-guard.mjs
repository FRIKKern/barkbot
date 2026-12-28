// Closing or reloading BarkBot while a message is on its way asks first (useConversation.ts, the
// beforeunload effect beside `flying`). The box is cleared as the send starts, so before this a reload
// mid-send lost the words and the message might never reach Barkpark.
// Now: with the stand-in holding the send's answer, a cancelable beforeunload is defaultPrevented.
// Control: on an idle page, and once the stand-in has answered, it is not.
// The same while a file is being read into the message box (Composer.tsx): it is in no draft, and a reload lost it without a word.
const SID = '00000000-0000-4000-8000-0000000009e3';

export async function unloadGuard({ check, precondition, ev, open, base, page, wait, until, stub, key, clearPrompt, host, session, freshStore }) {
  const asks = () => ev(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });

  stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.opened = [];
  await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {}); await wait(800); await clearPrompt();
  const ready = await ev(() => !!document.querySelector('main .prompt'));
  precondition('the live page has its conversation open with an empty Prompt', ready, { ready });

  const idle = await asks();
  check('control: on an idle page a beforeunload is not held', idle === false, { idle });

  const h0 = stub.heldSends.length, s0 = stub.sent.length;
  stub.holdSend = true;
  await ev(() => document.querySelector('main .prompt').focus()); await page.send('Input.insertText', { text: 'do not lose me' }); await key('Enter');
  await until(() => stub.heldSends.length > h0, 8000, 'the message on its way').catch(() => {}); await wait(200);
  const held = stub.heldSends.length > h0;
  const mid = await asks();
  check('the stand-in holds the send\'s answer: a cancelable beforeunload dispatched mid-send is defaultPrevented', held && mid === true, { held, mid });

  stub.holdSend = false; stub.heldSends.splice(h0).forEach((answer) => answer(true));
  await until(() => stub.sent.length > s0, 8000, 'the stand-in to take it').catch(() => {});
  await until(async () => (await asks()) === false, 8000, 'the send to finish').catch(() => {});
  const after = await asks();
  check('control: after the stand-in answers, a beforeunload is not held', stub.sent.length > s0 && after === false, { sent: stub.sent.slice(s0).map((m) => m.content), after });

  // A file whose read does not end till it is told to, and then fails: so nothing is left in the box or its store.
  await ev(() => {
    const real = FileReader.prototype.readAsDataURL;
    window.__readEnds = null;
    FileReader.prototype.readAsDataURL = function () { window.__readEnds = () => { FileReader.prototype.readAsDataURL = real; this.onerror(new ProgressEvent('error')); }; };
    const dt = new DataTransfer(); dt.items.add(new File(['a note'], 'held.txt', { type: 'text/plain' }));
    document.querySelector('main .prompt').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  });
  const box = () => ev(() => ({ reading: document.querySelectorAll('main .composer-attachments [data-read=reading]').length, started: !!window.__readEnds, line: document.querySelector('main .composer-refused')?.textContent ?? null }));
  await until(async () => { const b = await box(); return b.reading === 1 && b.started; }, 5000, 'the file being read').catch(() => {});
  const file = { before: await box(), asked: await asks() };
  await ev(() => window.__readEnds?.());
  await until(async () => (await box()).reading === 0, 5000, 'the read to end').catch(() => {});
  Object.assign(file, { after: await box(), then: await asks() });
  check('a file is being read into the message box: a cancelable beforeunload is defaultPrevented; control: once its read has ended it is not',
    file.before.reading === 1 && file.before.started && file.asked === true && file.after.reading === 0 && /held\.txt could not be read/.test(file.after.line ?? '') && file.then === false, file);

  await clearPrompt();
  stub.sessions = []; freshStore();
}
