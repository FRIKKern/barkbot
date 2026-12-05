// An ask heard live on a hidden page shows its question in the desktop notification as plain words:
// 'Run **`npm test`** now?' gives the body 'Run npm test now?', no stars or backtick marks, as a
// reply's notification does (app/src/chat/notify.ts). Control: a plain question's body is unchanged.
// A stub Notification (granted) and document.hidden true go in before the page loads. Run inside the
// stand-in's open conversation (behaviour.mjs, after askNotifyFocus).
const FAKE = `window.__notes = [];
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
  class Note { constructor(title, o = {}) { window.__notes.push({ title, body: o.body ?? null }); } close() {} }
  Note.permission = 'granted'; Note.requestPermission = () => Promise.resolve('granted');
  Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Note });`;

export async function askNotifyPlain({ check, precondition, ev, open, base, until, wait, stub, say, page }) {
  const card = () => ev(() => document.querySelector('.ask')?.textContent ?? null);
  const notes = () => ev(() => window.__notes ?? null);
  const ask = async (id, question, shown) => {
    await ev(() => { window.__notes = []; });
    say('approval_requested', { approval_id: id, native: { kind: 'approval_requested', approval_id: id, tool_name: 'AskUserQuestion', input: { questions: [{ question, multiSelect: false, options: [{ label: 'yes' }, { label: 'no' }] }] } } });
    await until(async () => ((await card()) ?? '').includes(shown), 5000, `the live ask '${shown}'`).catch(() => {});
    await wait(300);
    const seen = { card: await card(), notes: await notes() };
    say('turn_completed');
    await until(async () => (await card()) === null, 5000, 'the ask card to go').catch(() => {});
    return seen;
  };

  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: FAKE });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a long task' }, { seq: 2, role: 'assistant', source_markdown: 'an earlier reply' }];
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
  await until(async () => (await ev(() => document.querySelectorAll('.bubble[data-role="assistant"]').length)) === 1, 8000, 'the stored reply').catch(() => {});
  const bot = await ev(() => document.querySelector('.bot-pill [role=heading]')?.textContent ?? '');
  precondition('a hidden page with the stub Notification shows the bot\'s name', !!bot && Array.isArray(await notes()), { bot });

  // Control: a plain question shows as it is.
  const plain = await ask('ask-plain', 'Go on with the plan?', 'Go on with the plan?');
  check('control: an ask with a plain question heard on a hidden page shows it unchanged as the notification body',
    plain.notes?.length === 1 && plain.notes[0].title === `${bot} is waiting for you` && plain.notes[0].body === 'Go on with the plan?', plain);

  // Marked up: stars and backticks leave the body, the words stay.
  const marked = await ask('ask-marked', 'Run **`npm test`** now?', 'now?');
  check('an ask Run **`npm test`** now? heard on a hidden page shows the notification body Run npm test now?',
    marked.notes?.length === 1 && marked.notes[0].title === `${bot} is waiting for you` && marked.notes[0].body === 'Run npm test now?', marked);

  await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  stub.rows = [];
}
