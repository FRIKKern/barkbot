// An ask heard live on a visible page whose window lacks focus (BarkBot behind another app) shows one
// desktop notification, '<bot> is waiting for you' over its question, as a reply does there
// (app/src/chat/notify.ts). Control: the same kind of ask with the window focused shows none. A stub
// Notification (granted), document.hidden false and document.hasFocus (read from window.__focused)
// go in before the page loads. Run inside the stand-in's open conversation (behaviour.mjs, after replyNotify).
const FAKE = `window.__notes = []; window.__focused = true;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
  document.hasFocus = () => window.__focused;
  class Note { constructor(title, o = {}) { window.__notes.push({ title, body: o.body ?? null }); } close() {} }
  Note.permission = 'granted'; Note.requestPermission = () => Promise.resolve('granted');
  Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Note });`;

export async function askNotifyFocus({ check, precondition, ev, open, base, until, wait, stub, say, page }) {
  const card = () => ev(() => document.querySelector('.ask')?.textContent ?? null);
  const notes = () => ev(() => window.__notes ?? null);
  const ask = async (id, question, focused) => {
    await ev((f) => { window.__focused = f; window.__notes = []; }, focused);
    say('approval_requested', { approval_id: id, native: { kind: 'approval_requested', approval_id: id, tool_name: 'AskUserQuestion', input: { questions: [{ question, multiSelect: false, options: [{ label: 'yes' }, { label: 'no' }] }] } } });
    await until(async () => ((await card()) ?? '').includes(question), 5000, `the live ask '${question}'`).catch(() => {});
    await wait(300);
    return { card: await card(), notes: await notes() };
  };

  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: FAKE });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a long task' }, { seq: 2, role: 'assistant', source_markdown: 'an earlier reply' }];
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
  await until(async () => (await ev(() => document.querySelectorAll('.bubble[data-role="assistant"]').length)) === 1, 8000, 'the stored reply').catch(() => {});
  const bot = await ev(() => document.querySelector('.bot-pill [role=heading]')?.textContent ?? '');
  precondition('a visible page with the stub Notification shows the bot\'s name', !!bot && Array.isArray(await notes()), { bot });

  // Control: visible and focused, an ask lands, nothing shows.
  const seen = await ask('ask-focused', 'Go on here?', true);
  check('control: an ask heard live on a visible page whose window has focus shows no notification',
    (seen.card ?? '').includes('Go on here?') && Array.isArray(seen.notes) && seen.notes.length === 0, seen);
  say('turn_completed');
  await until(async () => (await card()) === null, 5000, 'the ask card to go').catch(() => {});

  // Visible but unfocused: one notification, '<bot> is waiting for you' over the question.
  const behind = { bot, ...(await ask('ask-behind', 'Go on behind?', false)) };
  check('an ask heard live on a visible page whose window lacks focus shows one waiting-for-you notification',
    (behind.card ?? '').includes('Go on behind?') && behind.notes?.length === 1 && behind.notes[0].title === `${bot} is waiting for you` && behind.notes[0].body === 'Go on behind?', behind);
  say('turn_completed');
  await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  stub.rows = [];
}
