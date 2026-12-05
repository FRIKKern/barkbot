// Closing or reloading BarkBot while a message is on its way asks first (useConversation.ts, the
// beforeunload effect beside `flying`). The box is cleared as the send starts, so before this a reload
// mid-send lost the words and the message might never reach Barkpark.
// Now: with the stand-in holding the send's answer, a cancelable beforeunload is defaultPrevented.
// Control: on an idle page, and once the stand-in has answered, it is not.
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

  await clearPrompt();
  stub.sessions = []; freshStore();
}
