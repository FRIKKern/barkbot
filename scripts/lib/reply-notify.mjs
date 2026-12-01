// A reply that lands while the page is hidden shows one desktop notification, titled with the bot's
// name, the reply's first line as its body (app/src/chat/notify.ts). A stub Notification (granted)
// and a stub document.hidden are put in after the page loads. Control: the same kind of reply on a
// visible page shows none. Run inside the stand-in's open conversation (behaviour.mjs, after copyCode).
const textItem = { native: { params: { item: { type: 'text' } } } };

export async function replyNotify({ check, precondition, ev, open, base, until, wait, stub, say }) {
  const replies = () => ev(() => document.querySelectorAll('.bubble[data-role="assistant"]').length);
  const stubs = (hidden) => ev((h) => {
    window.__notes = [];
    window.__hidden = h;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__hidden });
    class Note { constructor(title, o = {}) { window.__notes.push({ title, body: o.body ?? null }); } close() {} }
    Note.permission = 'granted';
    Note.requestPermission = () => Promise.resolve('granted');
    Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Note });
  }, hidden);
  const notes = () => ev(() => window.__notes ?? null);
  const reply = async (words) => {
    const n0 = await replies();
    say('turn_started'); say('item_started', textItem); say('text_delta', { native: { delta: words } }); say('item_completed', textItem); say('turn_completed');
    await until(async () => (await replies()) > n0, 5000, 'the stand-in reply').catch(() => {});
    await wait(300);
  };

  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a long task' }, { seq: 2, role: 'assistant', source_markdown: 'an earlier reply' }];
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
  await until(async () => (await replies()) === 1, 8000, 'the stored reply').catch(() => {});
  const bot = await ev(() => document.querySelector('.bot-pill [role=heading]')?.textContent ?? '');
  precondition('the live page shows the stored reply and the bot\'s name', (await replies()) === 1 && !!bot, { bot });

  // Control: the page is visible, a reply lands, nothing shows.
  await stubs(false);
  await reply('Seen here.');
  const visible = { replies: await replies(), notes: await notes() };
  check('control: a visible page, a stand-in reply lands and no notification shows', visible.replies === 2 && Array.isArray(visible.notes) && visible.notes.length === 0, visible);

  // Hidden: one notification, the bot's name over the reply's first line.
  await stubs(true);
  await reply('The report is ready.\nMore below.');
  const hidden = { bot, replies: await replies(), notes: await notes() };
  check('stub Notification granted and document.hidden true: a stand-in reply makes one notification titled with the bot\'s name, its first line as the body',
    hidden.replies === 3 && hidden.notes?.length === 1 && hidden.notes[0].title === bot && hidden.notes[0].body === 'The report is ready.', hidden);
  stub.rows = [];
}
