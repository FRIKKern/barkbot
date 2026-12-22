// The Library says it is empty only when that is known (app/src/chat/stored-known.ts): its stream is open, what it brought
// is drawn, and no row has come for a second. Until then it says nothing and keeps a full one's place, right under its
// tabs, so its list never jumps; before, it took the empty Library's, 100.6 lower, from the first frame.
// Read on every frame, on the live page against the stand-in, for the ways its rows can come:
//   late       its stream held 2.5 s; then rows of words, and 0.6 s later the one with files
//   long       6,000 rows, which are heard faster than they are drawn, the files in the last
//   refused    its stream refused for good: nothing is said of what was never read; Listen again brings the files
//   answered   known to be empty, then a quick answer in words: the words stay
// Control: with no files it says nothing while its panel is busy, then the empty Library's words, 100.6 under the tabs, in
// a status that was there before them, so a screen reader hears them once.
export async function libraryStill({ check, precondition, ev, open, base, until, wait, stub, say, page, session }) {
  const words = Array.from({ length: 3 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Row ${i + 1}, words only.` }));
  const files = ['one.txt', 'two.txt'].map((name, i) => ({ id: String(i + 1).repeat(64), media_type: 'text/plain', byte_size: 4, url: `/v1/chat/sessions/${session}/attachments/${String(i + 1).repeat(64)}`, name }));
  const withFiles = (seq) => ({ seq, role: 'user', source_markdown: 'two files', attachments: files });
  const items = () => ev(() => document.querySelectorAll('.library-item').length);
  const says = () => ev(() => document.querySelector('.library-empty p')?.textContent ?? null);
  // Opens the page and its Library, and from then on keeps every new look it has, frame by frame.
  const show = async ({ hold = 0 } = {}) => {
    const held = stub.headersHeld;
    if (hold) { stub.holdMs = hold; stub.holdHeaders = 1; }
    await open(`${base}/`);
    if (hold) await until(() => stub.headersHeld > held, 10000, 'the stream to be held').catch(() => {});
    return ev(() => {
      const w = (window.__library = { frames: [], on: true });
      const read = () => {
        const tabs = document.querySelector('.tabs-row')?.getBoundingClientRect(), panel = document.querySelector('.tabpanel.library')?.getBoundingClientRect();
        if (tabs && panel) { const status = document.querySelector('.tabpanel.library > [role=status]'); if (status) { w.status ??= status; w.same = w.status === status; } const now = JSON.stringify([Math.round((panel.top - tabs.bottom) * 10) / 10, document.querySelector('.library-empty p')?.textContent ?? null, document.querySelectorAll('.library-item').length, document.querySelector('.tabpanel.library').getAttribute('aria-busy') === 'true']); if (w.frames.at(-1) !== now) w.frames.push(now); }
        if (w.on) requestAnimationFrame(read);
      };
      requestAnimationFrame(read);
      [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim().startsWith('Library'))?.click();
      return { bubbles: document.querySelectorAll('.transcript .bubble').length };
    });
  };
  const seen = () => ev(() => window.__library.frames.map((f) => JSON.parse(f)).map(([space, says, items, busy]) => ({ space, says, items, busy })));
  const still = (frames) => frames.length > 0 && frames.every((f) => f.space === 0 && f.says === null);
  let script = null;
  try {
    // Late: the stream brings the row with files 0.6 s after the others.
    stub.rowsBy.set(session, words);
    const late = await show({ hold: 2500 });
    await until(() => ev(() => document.querySelectorAll('.transcript .bubble').length >= 3), 15000, 'the rows of words').catch(() => {});
    await wait(600);
    const paused = await seen();
    stub.streams.forEach((s) => s.write(`id: 4\nevent: message\ndata: ${JSON.stringify(withFiles(4))}\n\n`));
    await until(async () => (await items()) === 2, 5000, 'the two files').catch(() => {}); await wait(400);
    const lateSeen = await seen();
    precondition('late: the Library was opened before any row had come, was read in the pause, and then listed the two files', late.bubbles === 0 && paused.length > 0 && lateSeen.at(-1)?.items === 2, { late, paused, lateSeen });
    check('late rows, with a pause of 0.6 s before the one with files: the Library stands still under its tabs and never says it is empty', still(lateSeen), lateSeen);

    // Long: the files are in the last of 6,000 rows, drawn 200 a frame.
    stub.rowsBy.set(session, [...Array.from({ length: 5999 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Row ${i + 1}.` })), withFiles(6000)]);
    const long = await show({ hold: 1500 });
    await until(async () => (await items()) === 2, 60000, 'the files of the last row').catch(() => {}); await wait(400);
    const longSeen = await seen();
    precondition('long: opened before any row had come, and listed the files of the last row in the end', long.bubbles === 0 && longSeen.at(-1)?.items === 2, { long, last: longSeen.at(-1) });
    check('6,000 rows, heard faster than they are drawn: it never says it is empty before the last is drawn, and stands still', still(longSeen), longSeen);

    // Refused: six tries, the waits between them made short on this page only (1 to 16 s: a tenth).
    stub.rowsBy.set(session, [...words, withFiles(4)]);
    script = (await page.send('Page.addScriptToEvaluateOnNewDocument', { source: 'const later = window.setTimeout; window.setTimeout = (f, ms, ...a) => later(f, ms >= 1000 && ms <= 16000 && Number.isInteger(Math.log2(ms / 1000)) ? ms / 10 : ms, ...a);' })).identifier;
    stub.refuseStreams = 6;
    await show();
    const listen = () => ev(() => [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Listen again'));
    await until(listen, 20000, 'Listen again').catch(() => {}); await wait(800);
    const refused = await seen(), offered = await listen();
    precondition('refused: the conversation offers Listen again and no row has come', offered && refused.length > 0 && refused.every((f) => f.items === 0), { offered, refused });
    check('a stream refused for good: the Library says nothing of a conversation it never read', still(refused) && refused.at(-1).busy === false, refused);
    stub.refuseStreams = 0;
    await ev(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Listen again')?.click());
    await until(async () => (await items()) === 2, 15000, 'the files after Listen again').catch(() => {}); await wait(400);
    const heard = await seen();
    check('and Listen again brings its files in where it stands, with no word of it being empty before them', heard.at(-1)?.items === 2 && still(heard), heard);
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: script }); script = null;

    // The control, and the quick answer after it: known to be empty is known for good.
    stub.rowsBy.set(session, words);
    const none = await show({ hold: 1500 });
    await until(async () => !!(await says()), 15000, 'the empty Library\'s words').catch(() => {}); await wait(300);
    const empty = await seen();
    precondition('the same with no files: opened before any row had come', none.bubbles === 0 && empty.length > 0, { none, empty });
    const told = await ev(() => { const w = window.__library; return !!w.same && w.status === document.querySelector('.library-empty') && !!w.status.textContent.trim(); });
    check('control: with no files it says nothing while its panel is busy, then the empty Library\'s words, 100.6 under the tabs, in the status that was there before them', told && empty[0].says === null && empty.every((f) => f.busy === (f.says === null)) && empty.at(-1).items === 0 && !!empty.at(-1).says && Math.abs(empty.at(-1).space - 100.6) <= 0.1, { told, empty });
    const before = empty.length, text = 'A quick answer, in words.';
    say('turn_started'); say('text_delta', { native: { delta: text } }); say('turn_completed');
    const answered = await until(() => ev((t) => document.querySelector('.transcript')?.textContent.includes(t), text), 5000, 'the answer').then(() => true, () => false);
    await wait(1200);
    const after = (await seen()).slice(before - 1);
    precondition('the answer is there', answered, {});
    check('known to be empty, then a quick answer in words: the empty Library\'s words stay, and do not go and come back', after.length === 1 && !!after[0].says, after);
  } finally {
    if (script) await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: script }).catch(() => {});
    await ev(() => { if (window.__library) window.__library.on = false; }).catch(() => {});
    stub.rowsBy.delete(session); stub.holdHeaders = 0; stub.refuseStreams = 0; delete stub.holdMs;
  }
}
