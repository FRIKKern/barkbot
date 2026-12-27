// Jump to latest from the keyboard leaves the focus in Prompt (app/src/components/Transcript.tsx jump):
// the button exists only while not at the end, so Enter on it removed the focused button and the focus
// fell to the page. Control: a mouse press also leaves the transcript at its end. Run inside the
// stand-in's open conversation (behaviour.mjs).
// Held, that Enter's repeats come in Prompt, and the draft there stays (Composer.tsx enterHere). Control: Shift+Enter held in
// Prompt itself puts in a line for each repeat.
export async function jumpLatestFocus({ check, precondition, ev, page, open, base, until, wait, stub, key, click }) {
  stub.fleet = null;
  stub.rows = Array.from({ length: 30 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Stored row ${i + 1}: words enough to wrap the column at least once, so thirty of them overflow the transcript by far.` }));
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) >= 30, 30000, 'the stored rows').catch(() => {});
  await wait(300);
  const read = () => ev(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const el = document.querySelector('.transcript');
    const b = document.querySelector('button[aria-label="Jump to latest"]');
    const f = document.activeElement;
    ok(el ? { gap: el.scrollHeight - el.scrollTop - el.clientHeight, top: el.scrollTop, button: !!b, focus: f?.classList.contains('prompt') ? 'prompt' : f === b && b ? 'jump' : f?.tagName ?? null } : null);
  }))));
  const toTop = async () => {
    await ev(() => { const el = document.querySelector('.transcript'); el.scrollTop = 0; el.dispatchEvent(new Event('scroll')); });
    await until(async () => (await read())?.button, 3000, 'Jump to latest').catch(() => {});
    return read();
  };
  const landed = async () => {
    await until(async () => { const r = await read(); return !!r && r.gap < 1 && !r.button; }, 5000, 'the transcript at its end').catch(() => {});
    await wait(300);
    return read();
  };

  // The keyboard: the focus on Jump to latest, then Enter.
  await toTop();
  await ev(() => document.querySelector('button[aria-label="Jump to latest"]')?.focus());
  const up = await read();
  precondition('thirty stored rows scrolled to the top show Jump to latest, the focus on it', !!up && up.top < 1 && up.button && up.focus === 'jump', up);
  await key('Enter');
  const after = await landed();
  check('thirty stored rows scrolled to the top, Enter on Jump to latest: the transcript is at its end and the focus is in Prompt',
    !!after && after.gap < 1 && !after.button && after.focus === 'prompt', { up, after });

  // Control: a mouse press also ends at the end.
  await ev(() => document.activeElement?.blur());
  const up2 = await toTop();
  const at = await ev(() => { const r = document.querySelector('button[aria-label="Jump to latest"]')?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; });
  precondition('scrolled to the top again, Jump to latest is back', !!up2 && up2.top < 1 && up2.button && !!at, { up2, at });
  if (at) await click(at.x, at.y);
  const after2 = await landed();
  check('control: a mouse press on Jump to latest also leaves the transcript at its end and the button gone', !!after2 && after2.gap < 1 && !after2.button, { up2, after2 });

  // Enter held on Jump to latest, a draft in Prompt and the bot idle: nothing else would hold the message back.
  const box = () => ev(() => { const p = document.querySelector('.convo > .composer-wrap .prompt'); return { draft: p?.innerText.trim() ?? null, breaks: (p?.querySelectorAll('br').length ?? 0) + (p?.textContent.split('\n').length ?? 1) - 1, focus: document.activeElement === p, line: document.querySelector('.convo > .composer-wrap .composer-quiet')?.textContent ?? '' }; });
  const hold = async (modifiers) => {
    const ENTER = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers }, seen = [];
    for (const autoRepeat of [false, true, true]) { await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...ENTER, text: '\r', autoRepeat }); await wait(50); seen.push(await box()); }
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...ENTER });
    return seen;
  };
  await ev(() => document.querySelector('.convo > .composer-wrap .prompt')?.focus());
  await page.send('Input.insertText', { text: 'a draft that waits' });
  const up3 = await toTop();
  const onJump = await ev(() => { const b = document.querySelector('button[aria-label="Jump to latest"]'); b?.focus(); return !!b && document.activeElement === b; });
  const before = await box(), sent = stub.sent.length;
  precondition('a draft waits in Prompt, the transcript is at its top and the focus is on Jump to latest', !!up3?.button && onJump && before.draft === 'a draft that waits' && !before.line, { up3, onJump, before });
  const jumped = await hold(0);
  await wait(400);
  const held = { ...(await box()), sent: stub.sent.length - sent };
  const typed = await hold(8);
  check('Enter held on Jump to latest goes to Prompt at the first and sends nothing with its repeats: the draft is as it was, no line over it (control: Shift+Enter held in Prompt puts in a line for each repeat)',
    jumped.every((x) => x.focus) && held.focus && held.sent === 0 && held.draft === 'a draft that waits' && held.breaks === before.breaks && !held.line
      && typed[1].breaks > typed[0].breaks && typed[2].breaks > typed[1].breaks,
    { before, jumped, held, typed });
  await ev(() => { const p = document.querySelector('.convo > .composer-wrap .prompt'); if (p) { p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); } });
  stub.rows = [];
}
