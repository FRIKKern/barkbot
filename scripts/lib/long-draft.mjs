// A long draft grows the message box up to a limit and then scrolls (composer.css .composer, .prompt).
// Before this the composer was a fixed 44 tall and Prompt had no height limit, so a draft of three or
// more lines ran out over the box's rounded edge and, past a dozen lines, over the conversation.
// Now: 30 pasted lines leave Prompt's bottom inside the composer, the composer under 45% of the
// window tall, and Prompt scrolled to the caret at the end. Control: one line keeps the box 44 tall.
const SID = '00000000-0000-4000-8000-0000000005d9';

export async function longDraft({ check, precondition, ev, open, base, page, wait, until, stub, clearPrompt, host, session, freshStore }) {
  const measure = () => ev(() => {
    const c = document.querySelector('main .composer');
    const p = c?.querySelector('[role=textbox][aria-label="Prompt"]');
    if (!c || !p) return null;
    const cr = c.getBoundingClientRect(), pr = p.getBoundingClientRect();
    return {
      window: innerHeight, composer: { top: cr.top, bottom: cr.bottom, height: cr.height }, prompt: { top: pr.top, bottom: pr.bottom },
      lines: p.innerText.split('\n').filter((l) => l.trim()).length,
      scrollHeight: p.scrollHeight, clientHeight: p.clientHeight, scrollTop: p.scrollTop,
    };
  });
  const paste = async (text) => { await ev(() => document.querySelector('main .prompt')?.focus()); await page.send('Input.insertText', { text }); await wait(600); }; // the box is 300 ms on its way (app/src/components/boxMoves.ts)

  stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear(); stub.opened = [];
  await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {}); await wait(800); await clearPrompt();
  const empty = await measure();
  precondition('the live page has an empty Prompt box in the composer', !!empty && empty.lines === 0, empty);

  // Control: one line keeps the one-line look.
  await paste('one short line');
  const one = await measure();
  check('control: one line in Prompt keeps the composer 44 tall', !!one && one.lines === 1 && Math.round(one.composer.height) === 44, one);

  await clearPrompt();
  await paste(Array.from({ length: 30 }, (_, i) => `line ${i + 1} of a long pasted draft`).join('\n'));
  const long = await measure();
  check('with 30 lines pasted in Prompt, Prompt\'s bottom is inside the composer, the composer is under 45% of the window tall, and Prompt scrolls with the caret (the last line) in view',
    !!long && long.lines === 30 && long.prompt.bottom <= long.composer.bottom + 0.5 && long.prompt.top >= long.composer.top - 0.5 &&
    long.composer.height > 44 && long.composer.height < long.window * 0.45 &&
    long.scrollHeight > long.clientHeight + 20 && long.scrollTop + long.clientHeight >= long.scrollHeight - 2, long);
  await clearPrompt();

  // The page's own paste event goes through Composer.tsx onPaste, which Input.insertText above goes round. Read in the first
  // frame after the paste, while the box still moves, and again at rest.
  const pasted = (text) => ev(async (text) => {
    const p = document.querySelector('main .prompt'), d = new DataTransfer(), log = document.querySelector('.transcript');
    const was = { log: log?.scrollTop, page: scrollY };
    d.setData('text/plain', text);
    p.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
    const look = () => {
      const s = getSelection(), g = document.createRange(); g.setStart(s.focusNode, s.focusOffset); g.collapse(true);
      const r = g.getBoundingClientRect(), b = p.getBoundingClientRect();
      return { seen: r.height > 0 && r.top >= b.top - 0.5 && r.bottom <= b.bottom + 0.5, toEnd: p.scrollHeight - p.clientHeight - p.scrollTop, before: s.focusNode.data?.slice(0, s.focusOffset).split('\n').pop() };
    };
    await new Promise((ok) => requestAnimationFrame(ok));
    const first = look();
    await new Promise((ok) => setTimeout(ok, 600));
    return { first, rest: look(), lines: p.innerText.split('\n').filter((l) => l.trim()).length, still: log?.scrollTop === was.log && scrollY === was.page };
  }, text);
  await ev(() => document.querySelector('main .prompt')?.focus());
  const atEnd = await pasted(Array.from({ length: 30 }, (_, i) => `line ${i + 1} of a long pasted draft`).join('\n'));
  check('30 lines pasted with the page\'s own paste: the caret, at the end of the last line, is in sight from the first frame and at rest, and nothing but the box scrolls',
    atEnd.lines === 30 && atEnd.first.seen && atEnd.rest.seen && atEnd.rest.toEnd <= 4 && atEnd.rest.before === 'line 30 of a long pasted draft' && atEnd.still, atEnd);
  await ev(() => {
    const p = document.querySelector('main .prompt'), walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) if (walk.currentNode.data.includes('line 12 of')) break;
    getSelection().collapse(walk.currentNode, walk.currentNode.data.indexOf('line 12 of')); p.scrollTop = 0;
  });
  const middle = await pasted('one more line, by Luna\n'.repeat(20) + 'and the last of them ');
  check('20 lines pasted in the middle of a long draft: the caret is in sight after the last of them, and the box does not go to the end of the draft',
    middle.lines === 50 && middle.first.seen && middle.rest.seen && middle.rest.toEnd > 60 && middle.still, middle);

  // Keep editing at the same place, with more of the draft below it, as the window gets shorter.
  const editing = () => ev(async () => {
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const p = document.querySelector('main .prompt'), s = getSelection(), b = p.getBoundingClientRect();
    const r = s.getRangeAt(0).getBoundingClientRect();
    return { width: innerWidth, height: innerHeight, room: p.clientHeight, top: p.scrollTop, left: p.scrollHeight - p.clientHeight - p.scrollTop,
      typing: document.activeElement === p && s.isCollapsed && p.contains(s.focusNode), before: s.focusNode.data?.slice(0, s.focusOffset),
      seen: r.height > 0 && r.top >= b.top - 0.5 && r.bottom <= b.bottom + 0.5, spare: b.bottom - r.bottom };
  });
  const tall = await editing();
  precondition('the caret is near the foot of Prompt with more lines below it', tall.typing && tall.seen && tall.spare < 20 && tall.left > 60 && tall.height > 520, tall);
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: tall.width, height: 460, deviceScaleFactor: 0, mobile: false });
    const low = await editing();
    check('a shorter window keeps the same caret in sight in the middle of the draft, without a keystroke',
      low.height === 460 && low.room < tall.room - 20 && low.typing && low.seen && low.before === tall.before && low.top > tall.top && low.left > 60, { tall, low });
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
  await clearPrompt();
  stub.sessions = []; freshStore();
}
