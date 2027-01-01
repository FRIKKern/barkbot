// A reply that lands while the page is hidden shows one desktop notification, titled with the bot's
// name, the reply's first line as its body (app/src/chat/notify.ts). A stub Notification (granted)
// and a stub document.hidden are put in after the page loads. Control: the same kind of reply on a
// visible, focused page shows none; a visible page whose window lacks focus (document.hasFocus
// stubbed false) shows one. Two replies while hidden leave one open (one tag per bot), and the page
// coming back closes it. An ask the bot halts on (approval_requested) on a hidden page shows one,
// '<bot> is waiting for you' over its question; control: a stored pending ask on load shows none. Run inside the stand-in's open conversation (behaviour.mjs, after copyCode).
const textItem = { native: { params: { item: { type: 'text' } } } };

export async function replyNotify({ check, precondition, ev, open, base, until, wait, stub, say, page }) {
  const replies = () => ev(() => document.querySelectorAll('.bubble[data-role="assistant"]').length);
  const stubs = (hidden, focused = true) => ev(([h, f]) => {
    window.__notes = [];
    window.__hidden = h;
    window.__focused = f;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__hidden });
    document.hasFocus = () => window.__focused;
    // As a browser: a new note with a tag closes the open one with that tag; close() closes it.
    class Note {
      constructor(title, o = {}) {
        for (const r of window.__notes) if (o.tag && r.tag === o.tag) r.closed = true;
        this.rec = { title, body: o.body ?? null, tag: o.tag ?? null, closed: false };
        window.__notes.push(this.rec);
      }
      close() { this.rec.closed = true; }
    }
    Note.permission = 'granted';
    Note.requestPermission = () => Promise.resolve('granted');
    Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Note });
  }, [hidden, focused]);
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

  // Control: the page is visible and focused, a reply lands, nothing shows.
  await stubs(false, true);
  await reply('Seen here.');
  const visible = { replies: await replies(), notes: await notes() };
  check('control: a visible, focused page, a stand-in reply lands and no notification shows', visible.replies === 2 && Array.isArray(visible.notes) && visible.notes.length === 0, visible);

  // Visible but unfocused (BarkBot behind another app): one notification, as the rail's Unread rule.
  await stubs(false, false);
  await reply('Done behind.');
  const behind = { bot, replies: await replies(), notes: await notes() };
  check('stub Notification granted, page visible, document.hasFocus false: a stand-in reply makes one notification titled with the bot\'s name',
    behind.replies === 3 && behind.notes?.length === 1 && behind.notes[0].title === bot && behind.notes[0].body === 'Done behind.', behind);

  // Hidden: one notification, the bot's name over the reply's first line.
  await stubs(true);
  await reply('The report is ready.\nMore below.');
  const hidden = { bot, replies: await replies(), notes: await notes() };
  check('stub Notification granted and document.hidden true: a stand-in reply makes one notification titled with the bot\'s name, its first line as the body',
    hidden.replies === 4 && hidden.notes?.length === 1 && hidden.notes[0].title === bot && hidden.notes[0].body === 'The report is ready.', hidden);

  // A reply that opens with a code fence: its first code line, not the ``` fence; a **bold** line: its words.
  await stubs(true);
  await reply('```ts\nconst ready = true\n```\nMore below.');
  const fenced = { bot, notes: await notes() };
  await stubs(true);
  await reply('**Ready** to ship.');
  const bold = { bot, notes: await notes() };
  check('a hidden page: a reply opening with a ```ts fence notifies its first code line, and a **Ready** reply notifies its words without marks',
    fenced.notes?.length === 1 && fenced.notes[0].body === 'const ready = true' && bold.notes?.length === 1 && bold.notes[0].body === 'Ready to ship.', { fenced, bold });

  await stubs(true);
  await reply('**Updated** `__init__.py`\nMore below.');
  const inline = await notes();
  check('a hidden page keeps the inline filename in the notification just as the bot wrote it',
    inline?.length === 1 && inline[0].title === bot && inline[0].body === 'Updated __init__.py', { bot, inline });

  // Two replies while hidden: the second, tagged with the bot, replaces the first; showing the page closes it.
  await stubs(true);
  await reply('First of two.');
  await reply('Second of two.');
  const two = await notes();
  const stillOpen = (two ?? []).filter((r) => !r.closed);
  await ev(() => { window.__hidden = false; document.dispatchEvent(new Event('visibilitychange')); });
  await wait(100);
  const shown = await notes();
  check('two replies while hidden leave one notification of that bot open, and showing the page closes it',
    two?.length === 2 && !!two[0].tag && two[0].tag === two[1].tag && stillOpen.length === 1 && stillOpen[0].body === 'Second of two.' && shown?.every((r) => r.closed), { two, shown });

  // An ask on a hidden page. The stubs go in before the page loads, so a stored ask read on load is
  // heard too: it shows nothing (control). Then a live ask shows one, '<bot> is waiting for you'.
  const FAKE = `window.__notes = []; Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    class Note {
      constructor(title, o = {}) { this.rec = { title, body: o.body ?? null, closed: false }; window.__notes.push(this.rec); }
      close() { this.rec.closed = true; this.onclose?.(); }
    }
    Note.permission = 'granted'; Note.requestPermission = () => Promise.resolve('granted');
    Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Note });`;
  const fleet = stub.fleet;
  const card = () => ev(() => document.querySelector('.ask')?.textContent ?? null);
  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: FAKE });
  stub.fleet = 'blocked';
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'please', metadata: {} }, { seq: 2, role: 'approval', source_markdown: 'Write', metadata: { request_id: 'ask-stored', tool_name: 'Write', input: { file_path: '/bot/home/a.txt', content: 'x' }, approval_status: 'pending' } }];
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
  await until(async () => /a\.txt/.test((await card()) ?? ''), 10000, 'the stored ask').catch(() => {});
  await wait(800);
  const stored = { card: await card(), notes: await notes() };
  precondition('a hidden page with the stub Notification shows the stored ask\'s card', /a\.txt/.test(stored.card ?? '') && Array.isArray(stored.notes), stored);
  check('control: a stored pending ask read on load, page hidden, shows no notification', stored.notes.length === 0, stored);

  // The stored one is over first: a second ask waits behind it, and shows once it has its answer.
  say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  await until(async () => !(await card()), 5000, 'the stored ask to go').catch(() => {});
  say('approval_requested', { approval_id: 'ask-live', native: { kind: 'approval_requested', approval_id: 'ask-live', tool_name: 'AskUserQuestion', input: { questions: [{ question: 'Which fruit?', multiSelect: false, options: [{ label: 'apple' }, { label: 'pear' }] }] } } });
  await until(async () => /Which fruit\?/.test((await card()) ?? ''), 5000, 'the live ask').catch(() => {});
  await wait(300);
  const live = { bot, card: await card(), notes: await notes() };
  check('an approval_requested on a hidden page makes one notification, \'<bot> is waiting for you\' over the ask\'s question',
    /Which fruit\?/.test(live.card ?? '') && live.notes?.length === 1 && live.notes[0].title === `${bot} is waiting for you` && live.notes[0].body === 'Which fruit?', live);
  // Only the fleet hears the next question start. The conversation catches up from row 2.
  say('control_completed', { native: { operation: 'answer_approval' } });
  await until(async () => !(await card()) && (await notes())[0]?.closed, 3000, 'the question and its alert to go together').catch(() => {});
  const answered = { hidden: await ev(() => document.hidden), card: await card(), notes: await notes() };
  check('an answer elsewhere closes the open bot’s question alert without returning or waiting for a fleet change',
    live.notes?.[0]?.closed === false && answered.hidden && !answered.card && answered.notes?.length === 1 && answered.notes[0].closed, answered);
  const sid = stub.streams[0]?.sid;
  const state = (agent_state) => stub.fleets.forEach((s) => s.write(`event: state\ndata: ${JSON.stringify({ session_id: sid, agent_state })}\n\n`));
  state('working');
  const working = () => ev(() => document.querySelector('.computer-state')?.textContent === 'Working');
  await until(async () => !(await card()) && await working(), 5000, 'the bot working again').catch(() => {});
  const before = { sid, streams: stub.streams.length, working: await working(), card: await card(), notes: await notes() };
  precondition('the live question is over and the bot works on one open conversation stream',
    !!sid && before.streams === 1 && before.working && !before.card && before.notes?.length === 1, before);
  const opened = stub.opened.length, cursorAt = stub.lastIds.length;
  const q = { seq: 3, role: 'question', source_markdown: 'AskUserQuestion', metadata: { request_id: 'ask-gap', tool_name: 'AskUserQuestion', approval_status: 'pending', input: { questions: [{ question: 'Which **day**?', multiSelect: false, options: [{ label: 'Monday' }, { label: 'Tuesday' }] }] } } };
  stub.streams[0].destroy();
  stub.rows[1].metadata.approval_status = 'canceled';
  stub.rows.push(q);
  state('blocked');
  await until(async () => stub.opened.length > opened && /Which day\?/.test(await card()) && (await notes()).length >= 2, 6000, 'the recovered question and alert').catch(() => {});
  const again = stub.streams.find((s) => s.sid === sid);
  again?.write(`id: 3\nevent: message\ndata: ${JSON.stringify(q)}\n\n`);
  await wait(300);
  const gap = { reopened: stub.opened.slice(opened), cursor: stub.lastIds[cursorAt], card: await card(), notes: await notes() };
  check('a new question stored during a break in the open conversation alerts once with its words, even with a replay',
    !!again && gap.reopened[0] === sid && gap.cursor === '2' && /Which day\?/.test(gap.card) && gap.notes?.length === 2 &&
    gap.notes[1].title === `${bot} is waiting for you` && gap.notes[1].body === 'Which day?' && !gap.notes[1].closed, gap);
  // A later event on that same stream must get through, so a dead socket cannot pass the replay check.
  again?.write('event: runtime\ndata: {"kind":"control_completed","native":{"operation":"answer_approval"}}\n\n');
  await until(async () => !(await card()), 3000, 'the recovered question to go').catch(() => {});
  const afterReplay = { card: await card(), notes: await notes() };
  check('the answer following the replay removes the card with no duplicate alert',
    !!gap.card && !afterReplay.card && afterReplay.notes?.length === 2, afterReplay);
  q.metadata.approval_status = 'canceled';
  say('turn_completed');

  // This time the conversation cannot come back. Only the fleet sees the bot halt and resume.
  state('working');
  await until(working, 5000, 'the bot working after the replay').catch(() => {});
  const start = { working: await working(), hidden: await ev(() => document.hidden), streams: stub.streams.length, card: await card(), notes: await notes() };
  precondition('the hidden page has an open conversation and no pending question',
    start.working && start.hidden && start.streams > 0 && !start.card && start.notes?.length === 2 && start.notes.every((n) => n.closed), start);
  const refuse = stub.refuseStreams;
  try {
    stub.refuseStreams = 99;
    for (const stream of [...stub.streams]) stream.destroy();
    state('blocked');
    const next = async () => (await notes()).slice(start.notes.length);
    await until(async () => (await next()).length > 0, 30000, 'the fleet waiting alert').catch(() => {});
    const pending = { streams: stub.streams.length, card: await card(), notes: await next() };
    state('idle');
    await until(async () => (await next())[0]?.closed, 3000, 'idle to close the waiting alert').catch(() => {});
    const ended = await next();
    check('while the open conversation cannot reconnect, the fleet alone raises one waiting alert and idle closes it',
      !pending.streams && !pending.card && pending.notes.length === 1 && pending.notes[0].title === `${bot} is waiting for you` &&
      pending.notes[0].body === '' && !pending.notes[0].closed && ended.length === 1 && ended[0].closed, { pending, ended });
  } finally {
    stub.refuseStreams = refuse;
  }
  await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  stub.fleet = fleet;
  stub.rows = [];
}
