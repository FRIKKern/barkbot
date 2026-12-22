// A Library opened before its conversation has loaded stands still: its list starts under the tabs from the first frame,
// and it does not say it is empty while the stored rows are on their way (Details.tsx `loading`, useConversation.ts
// `quietAt`, and the newest row the page has read of). Before, it took the empty Library's place, 100.6 lower, and jumped up as the rows came.
// The stand-in holds the conversation's stream; three rows of words come before the one with files, as in a real one.
// And a pause in the middle of the rows, 1.2 s here, is not taken for their end.
// Controls: a conversation with no files ends with the empty Library's words, 100.6 under the tabs; and the Library was
// watched before the rows came.
export async function libraryStill({ check, precondition, ev, open, base, until, wait, stub, session }) {
  const words = Array.from({ length: 3 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Row ${i + 1}, words only.` }));
  const files = ['one.txt', 'two.txt'].map((name, i) => ({ id: String(i + 1).repeat(64), media_type: 'text/plain', byte_size: 4, url: `/v1/chat/sessions/${session}/attachments/${String(i + 1).repeat(64)}`, name }));
  // Opens the page with its stream held, opens the Library, and reads it on every frame until it has settled.
  // `late`: rows the stream brings only 1.2 s after the others; the page's own read of the conversation has them all.
  const watch = async (rows, late = []) => {
    stub.rowsBy.set(session, [...rows, ...late]); const reads = stub.rowReads.length; stub.holdMs = 2500; stub.holdHeaders = 1;
    const held = stub.headersHeld;
    await open(`${base}/`);
    await until(() => stub.headersHeld > held, 10000, 'the stream to be held').catch(() => {});
    await until(() => stub.rowReads.slice(reads).some((x) => x.id === session), 10000, 'the page to read the conversation').catch(() => {});
    const read = stub.rowReads.slice(reads).some((x) => x.id === session);
    stub.rowsBy.set(session, rows);
    const early = await ev(() => {
      const w = (window.__library = { frames: [], on: true });
      const read = () => {
        const tabs = document.querySelector('.tabs-row')?.getBoundingClientRect(), panel = document.querySelector('.tabpanel.library')?.getBoundingClientRect();
        if (tabs && panel) { const now = JSON.stringify([Math.round((panel.top - tabs.bottom) * 10) / 10, document.querySelector('.library-empty p')?.textContent ?? null, document.querySelectorAll('.library-item').length]); if (w.frames.at(-1) !== now) w.frames.push(now); }
        if (w.on) requestAnimationFrame(read);
      };
      requestAnimationFrame(read);
      [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim().startsWith('Library'))?.click();
      return { bubbles: document.querySelectorAll('.transcript .bubble').length };
    });
    await until(() => ev(() => document.querySelectorAll('.transcript .bubble').length >= 3), 15000, 'the stored rows').catch(() => {});
    if (late.length) { await wait(1200); for (const r of late) stub.streams.forEach((s) => s.write(`id: ${r.seq}\nevent: message\ndata: ${JSON.stringify(r)}\n\n`)); }
    await wait(1000);
    const frames = await ev(() => { window.__library.on = false; return window.__library.frames.map((f) => JSON.parse(f)).map(([space, says, items]) => ({ space, says, items })); });
    return { early, read, frames, last: frames.at(-1) };
  };
  try {
    const full = await watch([...words, { seq: 4, role: 'user', source_markdown: 'two files', attachments: files }]);
    precondition('the Library was opened before any row had come, and then listed the two files', full.early.bubbles === 0 && full.frames.length > 0 && full.frames[0].items === 0 && full.last?.items === 2, full);
    check('a Library opened before its conversation has loaded stands still under its tabs, and never says it is empty', full.frames.every((f) => f.space === 0 && f.says === null), full.frames);
    const paused = await watch(words, [{ seq: 4, role: 'user', source_markdown: 'two files', attachments: files }]);
    precondition('the rows of words came, and the one with files 1.2 s after them', paused.read && paused.early.bubbles === 0 && paused.last?.items === 2, paused);
    check('nor in a pause of 1.2 s among the rows, before the one with files: it stands still and does not say it is empty', paused.frames.every((f) => f.space === 0 && f.says === null), paused.frames);
    const none = await watch(words);
    precondition('the same with no files: opened before any row had come', none.early.bubbles === 0 && none.frames.length > 0, none);
    check('control: with no files it says nothing until the rows are in, then the empty Library\'s words, 100.6 under the tabs', none.frames[0].says === null && Math.abs((none.last?.space ?? 0) - 100.6) <= 0.1 && !!none.last?.says && none.last.items === 0, none.frames);
  } finally {
    stub.rowsBy.delete(session); stub.holdHeaders = 0; delete stub.holdMs;
  }
}
