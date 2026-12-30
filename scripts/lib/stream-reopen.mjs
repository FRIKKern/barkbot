// The events route passes Barkpark’s stream refusal status on.
// EventSource gives up for good on a non-200 answer,
// so one refused connect left the page deaf until a reload. The stream now opens again after a
// growing delay (1 s up to 16 s, five tries), then the conversation's line says it stopped listening.
// stub.refuseStreams: that many connects to a conversation's stream answer 404; stub.streamRefusals counts them.
// A message parked on the stream during its last wait is answered with the stop line once it gives up.
// A stopped stream opens once more when the browser comes back online (or the tab is shown). Till that try is answered the line
// says so and Listen again is marked busy, as when it is pressed; a press then is that try's (stub.slow holds the connect).
// stub.holdHeaders: that many connects send their headers 10 s late; the route answers 504 at 8 s and the page opens again.
export async function streamReopen({ check, stub, ev, open, base, until, wait, page, key }) {
  const said = (t) => ev((x) => [...document.querySelectorAll('.bubble')].some((b) => b.textContent.includes(x)), t);
  const line = () => ev(() => document.querySelector('.chat-error')?.textContent ?? null);
  const opening = () => ev(() => {
    const log = document.querySelector('[data-transcript]');
    const notes = [...log.querySelectorAll('.chat-note')].filter((p) => p.textContent === 'Opening the conversation…');
    const note = notes[0], rect = note?.getBoundingClientRect();
    const visible = !!rect && rect.height > 0 && rect.width > 0 && rect.top >= 0 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth &&
      note.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && note.matches('[role=status]');
    const rows = [...log.querySelectorAll('.bubble')];
    return { notes: notes.length, visible, rows: rows.length, replies: rows.filter((b) => b.textContent.includes('Late but here.')).length };
  });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'are you there', metadata: {} }];
  stub.refuseStreams = 1; const r0 = stub.streamRefusals;
  await open(`${base}/`);
  await until(() => stub.streamRefusals > r0, 10000, 'the refused connect').catch(() => {});
  // The bot's reply is stored after the refused connect; only a stream that opens again can bring it.
  const deaf = { refused: stub.streamRefusals - r0, reply: await said('Still here.') };
  stub.rows = [...stub.rows, { seq: 2, role: 'assistant', source_markdown: 'Still here.', metadata: {} }];
  await until(() => said('Still here.'), 10000, 'the reply after the refused connect').catch(() => {}); await wait(300);
  const back = { ...deaf, after: await said('Still here.'), line: await line() };
  check('a conversation stream refused once (404) opens again: a reply stored after it lands without a reload and no line shows (control: exactly one connect was refused, before the reply)', back.refused === 1 && !back.reply && back.after && back.line === null, back);
  // Refused every time: five more tries over about 31 s, then the line, and no sixth retry.
  stub.refuseStreams = 99; const r1 = stub.streamRefusals;
  await open(`${base}/`);
  // After the fifth refusal the last wait is 16 s; 10 s into it a message is sent. It parks, and its
  // own bound (OPEN_MS, 10 s) would end about 4 s after the stream gives up.
  await until(() => stub.streamRefusals - r1 >= 5, 25000, 'the fifth refused connect').catch(() => {}); await wait(10000);
  const parkedAt = stub.streamRefusals - r1;
  const reconnecting = { shown: /Reconnecting/.test(await line()), ...await opening() };
  await ev(() => document.querySelector('.prompt').focus()); await page.send('Input.insertText', { text: 'are you listening' }); await key('Enter');
  await until(async () => /stopped listening/.test((await line()) ?? ''), 45000, 'the stopped-listening line').catch(() => {}); await wait(1500);
  const told = { parkedAt, refused: stub.streamRefusals - r1, refusedLine: await ev(() => document.querySelector('.composer-refused')?.textContent ?? null) };
  await wait(1000);
  const gone = { refused: stub.streamRefusals - r1, line: await line() };
  const stopped = await opening();
  check('the reconnecting and stopped lines each stand without an opening note',
    reconnecting.shown && !reconnecting.notes && /stopped listening/.test(gone.line) && !stopped.notes, { reconnecting, stopped });
  // The browser comes back online (a laptop that slept through the tries): the stream opens once more.
  const own = stub.opened.at(-1), itself = {};
  const beforeWake = stub.opened.length, asleep = {};
  try {
    await ev(() => {
      const Source = EventSource, held = [], calls = [], controller = new AbortController(), opts = { capture: true, signal: controller.signal };
      window.__streamWait = () => { controller.abort(); window.EventSource = Source; return { samePage: true, held, calls }; };
      window.EventSource = class extends Source { constructor(...args) { super(...args); if (/\/api\/chat\/[^/]+\/events$/.test(this.url)) calls.push(new Error().stack); } };
      const hold = (e) => { if (e.isTrusted) { e.stopImmediatePropagation(); held.push({ type: e.type, time: e.timeStamp, visibility: document.visibilityState }); } };
      window.addEventListener('online', hold, opts); window.addEventListener('visibilitychange', hold, opts);
    }).finally(() => { stub.refuseStreams = 0; });
    stub.rows = [...stub.rows, { seq: 3, role: 'assistant', source_markdown: 'Back again.', metadata: {} }];
    await wait(1500);
    Object.assign(asleep, { reply: await said('Back again.'), refused: stub.streamRefusals - r1, opened: stub.opened.length - beforeWake });
    stub.slow.add(own); await ev(() => { window.__streamWait?.(); window.dispatchEvent(new Event('online')); });
    // The route gives a held connect up at 8 s: it is let go as soon as the button is busy.
    itself.inTime = await until(() => ev(() => document.querySelector('.chat-listen')?.getAttribute('aria-disabled') === 'true'), 4000, 'the button busy').then(() => true, () => false);
    // Read and pressed in one go, so no answer comes between.
    itself.atPress = await ev(() => {
      const b = document.querySelector('.chat-listen');
      b?.focus();
      const at = { line: document.querySelector('.chat-error')?.textContent ?? null, busy: b?.getAttribute('aria-disabled') ?? null, focused: !!b && document.activeElement === b, said: document.querySelector('.chat-listen-said')?.textContent ?? null };
      b?.click();
      return at;
    });
    itself.reply = await said('Back again.');
  } finally {
    stub.slow.delete(own);
    Object.assign(asleep, await ev(() => { const state = window.__streamWait?.(); delete window.__streamWait; return state ?? { samePage: false, held: null, calls: null }; }));
    console.log('  stream-reopen before online', JSON.stringify(asleep));
  }
  // Each of these waits is asked for in the check: one that runs out is a red. The words are drawn after the focus has moved, so both are waited for before they are read.
  itself.heard = await until(() => said('Back again.'), 10000, 'the reply after the online event').then(() => true, () => false); await wait(300);
  itself.landed = await until(() => ev(() => !document.querySelector('.chat-listen') && document.activeElement?.matches('.prompt') && document.querySelector('.chat-listen-said')?.textContent === 'Listening for replies again'), 10000, 'the focus in Prompt and the words drawn').then(() => true, () => false);
  itself.said = await ev(() => document.querySelector('.chat-listen-said')?.textContent ?? null);
  check('a stopped stream the browser opens again by itself: while it is not answered the line says it is listening again and Listen again is marked busy; pressed then, the open says so and puts the focus in Prompt (control: at the press the focus was on the button, nothing was said and the reply was not there, and it came after)', itself.inTime && /^Listening for replies again…/.test(itself.atPress.line ?? '') && itself.atPress.busy === 'true' && itself.atPress.focused && itself.atPress.said === '' && !itself.reply && itself.heard && itself.landed && itself.said === 'Listening for replies again', itself);
  const woke = { ...asleep, after: await said('Back again.'), line: await line(), refusedAfter: stub.streamRefusals - r1 };
  check('a stream refused six times stops, then an online event opens it again and a stored reply lands (control: nothing heard before the event, no new refusal, the stop line goes)', woke.samePage && !woke.calls.length && woke.opened === 0 && !woke.reply && woke.refused === 6 && woke.after && woke.line === null && woke.refusedAfter === 6, woke);
  check('a conversation stream refused six times in a row (the first connect and five retries): the line says it stopped listening and offers Listen again or a reload, and nothing tries again', gone.refused === 6 && /stopped listening for replies\. Listen again, or reload the page/.test(gone.line ?? ''), gone);
  check('a message parked during the last retries is answered with the stop line as soon as the stream gives up, not later with the reconnecting line (control: sent after the fifth refusal, before the sixth)', told.parkedAt === 5 && told.refused === 6 && /stopped listening\. Listen again or reload the page/.test(told.refusedLine ?? '') && !/while it reconnects/.test(told.refusedLine ?? ''), told);
  // Refused with a JSON body (403): the route answers the same status in one plain line, none of Barkpark's text.
  const sid = stub.opened.at(-1), r2 = stub.streamRefusals;
  stub.refuseStreams = 1; stub.refuseStatus = 403;
  const plain = await ev(async (u) => { const r = await fetch(u); return { status: r.status, type: r.headers.get('content-type'), sniff: r.headers.get('x-content-type-options'), text: await r.text() }; }, `/api/chat/${sid}/events`);
  stub.refuseStreams = 0; delete stub.refuseStatus;
  check('a conversation stream Barkpark refuses 403 with JSON answers 403 text/plain nosniff in one line with no { and none of its text (control: the stand-in refused exactly this connect)', stub.streamRefusals - r2 === 1 && plain.status === 403 && /^text\/plain/.test(plain.type ?? '') && plain.sniff === 'nosniff' && plain.text.length > 0 && !plain.text.includes('{') && !plain.text.includes('\n') && !/req-stand-in|not_found/.test(plain.text), { sid, ...plain });
  // Headers held 10 s: the route gives up at 8 s with a 504 in one plain line, and the page opens again.
  const h0 = stub.headersHeld; stub.holdHeaders = 1;
  const late = await ev(async (u) => { const t = Date.now(); const r = await fetch(u); return { status: r.status, type: r.headers.get('content-type'), text: await r.text(), ms: Date.now() - t }; }, `/api/chat/${sid}/events`);
  check('a conversation stream whose headers Barkpark holds 10 s answers 504 text/plain in one line after about 8 s (control: the stand-in held exactly this connect)', stub.headersHeld - h0 === 1 && late.status === 504 && /^text\/plain/.test(late.type ?? '') && late.text.length > 0 && !late.text.includes('\n') && late.ms >= 7500 && late.ms < 9900, late);
  // Leave during the delay for a bot with no conversation. Back on Main the stream opens promptly with no rows.
  const prefs = stub.prefs, other = crypto.randomUUID(), before = stub.headersHeld;
  try {
    const { ids } = prefs.get('barkbot.bots');
    stub.prefs = new Map(prefs);
    stub.prefs.set('barkbot.bots', { ids: [...ids, other] });
    stub.prefs.set(`barkbot.bot.${other}`, { name: 'June', host_id: stub.hosts[0].id, session_id: null, created_at: '2026-11-15T09:00:00Z' });
    stub.rows = []; stub.holdHeaders = 1;
    await open(`${base}/`);
    await until(() => stub.headersHeld > before, 10000, 'the held stream before switching bots');
    const leaving = await opening();
    await ev(() => document.querySelector('.rail-list .rail-tile[aria-label^="June"]').click());
    await until(() => ev((id) => document.querySelector('[data-transcript]')?.dataset.botId === id, other), 10000, 'June without a conversation');
    await wait(2200);
    const fresh = await opening(), opens = stub.opened.length;
    await ev(() => document.querySelector('.rail-main .rail-tile').click());
    await until(() => stub.opened.slice(opens).includes(sid), 10000, 'the empty conversation to open');
    await wait(2200);
    const empty = await opening();
    check('a switch during the delay leaves no note on a new bot or on a promptly opened empty conversation',
      !leaving.notes && !fresh.notes && !fresh.rows && !empty.notes && !empty.rows, { leaving, fresh, empty });
  } finally {
    stub.prefs = prefs; stub.holdHeaders = 0;
  }
  const { rows, holdHeaders, headersHeld: h1 } = stub;
  try {
    stub.rows = [{ seq: 1, role: 'user', source_markdown: 'are you there', metadata: {} }]; stub.holdHeaders = 1;
    await open(`${base}/`);
    await until(() => stub.headersHeld > h1, 10000, 'the held connect');
    stub.rows = [...stub.rows, { seq: 2, role: 'assistant', source_markdown: 'Late but here.', metadata: {} }];
    // open() waits half a second after hydration. own-side.test.mjs checks the exact two-second boundary.
    await wait(2500); const slow = await opening();
    check('while the first rows wait for headers, one opening status is visible around three seconds',
      stub.headersHeld - h1 === 1 && !slow.rows && slow.notes === 1 && slow.visible, slow);
    await wait(2500); const held = { reply: await said('Late but here.') };
    await until(async () => await said('Late but here.') && (await line()) === null, 15000, 'the reply after the 504 with the line gone');
    const landed = await opening();
    check('the opening note goes when the stored reply lands once', !landed.notes && landed.replies === 1, landed);
    const opened = { ...held, held: stub.headersHeld - h1, after: await said('Late but here.'), line: await line() };
    check('a stand-in that holds the events headers 10 s gets a 504 and the page opens on the next try: a stored reply lands without a reload and no line shows (control: one connect held, nothing heard while held)', opened.held === 1 && !opened.reply && opened.after && opened.line === null, opened);
  } finally {
    stub.rows = rows; stub.holdHeaders = holdHeaders;
  }
}
