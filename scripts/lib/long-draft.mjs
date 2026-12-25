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
  stub.sessions = []; freshStore();
}
