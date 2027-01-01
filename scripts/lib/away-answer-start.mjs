// Come back to where a long answer begins (app/src/chat/seen.ts, app/src/components/Transcript.tsx). Ask, leave the tab, and come
// back when the bot is done: one New line right above the first reply that landed while the tab was hidden, and a reply taller
// than the window shown from its top. Before, the page stood at the last line and nothing showed where the answer began.
// Controls: the tab visible all the time; a short reply; scrolled up before leaving; two pieces; the next send.
// How the tab is hidden: document.hidden and document.visibilityState are set on the page and its visibilitychange is sent.
// This keeps the page drawing while the stand-in delivers each part of the reply.
export async function awayAnswerStart({ check, precondition, ev, open, base, until, wait, stub, say, page }) {
  const textItem = { native: { params: { item: { type: 'text' } } } };
  const long = (n) => Array.from({ length: 40 }, (_, i) => `${n} paragraph ${i + 1}`).join('\n\n');
  const look = () => ev(() => {
    const box = document.querySelector('.transcript'), line = box.querySelector('.new-line');
    const rows = [...box.querySelectorAll('.column > *')].map((e) => (e.classList.contains('new-line') ? 'new' : e.querySelector('.bubble') ? `${e.querySelector('.bubble').dataset.role} ${e.querySelector('.bubble-text')?.innerText.trim().split('\n')[0]}` : null)).filter(Boolean);
    return { rows, lines: rows.filter((r) => r === 'new').length, under: rows[rows.indexOf('new') + 1] ?? null, top: box.scrollTop, gap: box.scrollHeight - box.scrollTop - box.clientHeight,
      room: line ? line.getBoundingClientRect().top - box.getBoundingClientRect().top - parseFloat(getComputedStyle(box).paddingTop) : null,
      jump: !!document.querySelector('.jump-latest'), dot: !!document.querySelector('.jump-latest .jump-dot') };
  });
  const tab = async (hidden) => {
    await ev((hidden) => {
      if (hidden) Object.defineProperties(document, { hidden: { configurable: true, value: true }, visibilityState: { configurable: true, value: 'hidden' } });
      else { delete document.hidden; delete document.visibilityState; }
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    await wait(300);
  };
  const has = (row) => until(async () => (await look()).rows.includes(row), 8000, row).catch(() => {});
  const send = async (text) => {
    await ev(() => document.querySelector('.prompt').focus());
    await page.send('Input.insertText', { text });
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await has(`user ${text}`);
  };
  // One turn: each piece is a whole message of the bot's.
  const answer = async (...pieces) => {
    say('turn_started');
    for (const text of pieces) {
      say('item_started', textItem); say('text_delta', { native: { delta: text } }); say('item_completed', textItem);
      await has(`assistant ${text.split('\n')[0]}`);
    }
    say('turn_completed');
    await wait(600); // the working line is gone
  };
  // Thirty short stored rows, so the conversation is taller than the window before anything is asked.
  const start = async () => {
    stub.rows = Array.from({ length: 30 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Stored row ${i + 1}`, inserted_at: '2026-11-15T10:00:00Z' }));
    await open(`${base}/`);
    await until(async () => (await look()).rows.length >= 30 && stub.streams.length > 0, 30000, 'the stored rows').catch(() => {});
    await wait(300);
    return look();
  };
  try {
    let r = await start();
    precondition('thirty stored rows, no New line, the page at the end, and the stream is open', r.rows.length === 30 && r.lines === 0 && r.gap < 2 && stub.streams.length > 0, { gap: r.gap, rows: r.rows.length });

    await send('tell me all of it');
    await tab(true); await answer(long('Long')); await tab(false);
    r = await look();
    check('a reply of 40 paragraphs while the tab was hidden: one New line right above it', r.lines === 1 && r.under === 'assistant Long paragraph 1', { lines: r.lines, under: r.under });
    check('and the page shows it from its top, with Jump to latest drawn', r.room !== null && Math.abs(r.room) < 2 && r.gap > 100 && r.jump, { room: r.room, gap: r.gap, jump: r.jump });
    const beforeThanks = stub.sent.length;
    await send('thanks'); await wait(200);
    r = await look();
    check('the next send takes the line away and goes to the end', r.lines === 0 && r.gap < 2, { lines: r.lines, gap: r.gap });

    // The row can already be on screen during the pause between turns. Let the send reach
    // the stand-in and finish its reply after measuring the send, before leaving this page.
    await until(() => stub.sent.slice(beforeThanks).some((m) => m.content === 'thanks') &&
      ev(() => !document.querySelector('.transcript .bubble[data-sending]')), 8000, 'the send of thanks to finish');
    await answer('You are welcome.');
    const answered = await look();
    precondition('thanks and its reply arrived before leaving', answered.rows.includes('user thanks') && answered.rows.includes('assistant You are welcome.'));

    await start(); await send('in two pieces');
    await tab(true); await answer('First a word.', long('Then')); await tab(false);
    r = await look();
    check('two pieces, the first short: the line is above the first, at the top', r.lines === 1 && r.under === 'assistant First a word.' && Math.abs(r.room) < 2 && r.gap > 100, { lines: r.lines, under: r.under, room: r.room, gap: r.gap });

    await start(); await send('in short');
    await tab(true); await answer('Yes.'); await tab(false);
    r = await look();
    check('a short reply while hidden: the line is above it, and the page is at the end', r.lines === 1 && r.under === 'assistant Yes.' && r.gap < 2 && !r.jump, { lines: r.lines, under: r.under, gap: r.gap });

    await start(); await send('while I read above');
    await ev(() => { const box = document.querySelector('.transcript'); box.scrollTop = 40; box.dispatchEvent(new Event('scroll')); });
    await until(async () => (await look()).jump, 3000, 'Jump to latest').catch(() => {});
    const up = await look();
    precondition('scrolled up before leaving', up.jump && up.gap > 100, { top: up.top, gap: up.gap });
    await tab(true); await answer(long('Above')); await tab(false);
    r = await look();
    check('scrolled up before leaving: the place does not move, and there is the line and the dot', Math.abs(r.top - up.top) < 1 && r.lines === 1 && r.under === 'assistant Above paragraph 1' && r.dot, { was: up.top, top: r.top, lines: r.lines, dot: r.dot });

    await start(); await send('while I watch');
    await answer(long('Watched'));
    r = await look();
    check('control: the tab visible all the time has no New line, and the end is followed', r.rows.includes('assistant Watched paragraph 1') && r.lines === 0 && r.gap < 2, { lines: r.lines, gap: r.gap });

    // A background tab starts hidden. Its first visibilitychange is the return.
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', {
      source: "Object.defineProperties(document, { hidden: { configurable: true, value: true }, visibilityState: { configurable: true, value: 'hidden' } });",
    });
    try {
      r = await start();
    } finally {
      await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    }
    precondition('the conversation opened hidden with only its history', await ev(() => document.hidden) && r.rows.length === 30 && !r.lines && stub.streams.length > 0, r);
    await answer('Start here.', long('Background'));
    await tab(false);
    r = await look();
    check('first showing a background tab puts New at the start of the live reply, above both pieces',
      r.lines === 1 && r.under === 'assistant Start here.' && r.rows.includes('assistant Background paragraph 1') &&
      r.room !== null && Math.abs(r.room) < 2 && r.gap > 100 && r.jump, r);
  } finally {
    await tab(false).catch(() => {});
    stub.rows = [];
  }
}
