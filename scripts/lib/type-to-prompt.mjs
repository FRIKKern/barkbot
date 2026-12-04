// A letter typed while no field has the focus starts writing in Prompt (Composer.tsx): with the focus
// on the transcript, h and i pressed as keys put hi in Prompt, the focus and caret there. Controls:
// typing in Library's Search field leaves Prompt empty, and Space on the transcript still scrolls it.
// Keys are sent as a keyboard sends them (a key down with its text), not as inserted text. The page
// is the live page (/) against the stand-in Barkpark: only there is the box the sending one.
const SID = '00000000-0000-4000-8000-0000000007a1';

export async function typeToPrompt({ check, precondition, ev, open, base, page, wait, until, stub, clearPrompt, host, session, freshStore }) {
  const state = () => ev(() => {
    const b = document.querySelector('main [role=textbox][aria-label="Prompt"]');
    const t = document.querySelector('.transcript');
    if (!b) return null;
    const sel = window.getSelection();
    let atEnd = false;
    if (sel && sel.rangeCount && sel.isCollapsed && b.contains(sel.anchorNode)) {
      const r = document.createRange();
      r.selectNodeContents(b);
      r.setStart(sel.anchorNode, sel.anchorOffset);
      atEnd = r.toString().length === 0;
    }
    const f = document.activeElement;
    return {
      text: b.innerText.replace(/\n+$/, '').trim(), atEnd, onPrompt: f === b, onTranscript: f === t,
      focus: f && f !== document.body ? `${f.tagName.toLowerCase()} ${f.getAttribute('aria-label') ?? ''}`.trim() : null,
      top: t ? Math.round(t.scrollTop) : null, over: t ? t.scrollHeight - t.clientHeight : null,
    };
  });
  const press = async (ch, code, vk) => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: ch, code, windowsVirtualKeyCode: vk, text: ch, unmodifiedText: ch });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ch, code, windowsVirtualKeyCode: vk });
    await wait(30);
  };
  const letter = (c) => press(c, `Key${c.toUpperCase()}`, c.toUpperCase().charCodeAt(0));
  const onTranscript = () => ev(() => { const t = document.querySelector('.transcript'); t?.focus(); return !!t && document.activeElement === t; });

  stub.hosts = host(true); stub.fleet = null; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear(); stub.opened = [];
  stub.rows = Array.from({ length: 30 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Stored row ${i + 1}: words enough to wrap the column at least once, so thirty of them overflow the transcript by far.` }));
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) >= 30, 30000, 'the stored rows').catch(() => {});
  await wait(500); await clearPrompt();
  const focused = await onTranscript();
  const start = await state();
  precondition('the live page holds thirty stored rows that overflow the transcript, Prompt empty, the focus on the transcript',
    focused && !!start && start.text === '' && start.onTranscript && start.over > 400, start);

  await letter('h'); await letter('i'); await wait(200);
  const typed = await state();
  check('with the focus on the transcript, typing h then i puts hi in Prompt, the focus and caret at its end there',
    typed?.text === 'hi' && typed.onPrompt && typed.atEnd, typed);

  // Control: Space on the transcript scrolls it, and Prompt takes nothing.
  await clearPrompt(); await onTranscript();
  await ev(() => { const t = document.querySelector('.transcript'); t.scrollTop = 0; t.dispatchEvent(new Event('scroll')); });
  await wait(200);
  const top = await state();
  await press(' ', 'Space', 32); await wait(500);
  const spaced = await state();
  check('control: Space on the transcript scrolls it down and leaves Prompt empty, the focus on the transcript',
    !!top && top.top === 0 && !!spaced && spaced.top > 0 && spaced.text === '' && spaced.onTranscript, { top, spaced });

  // Control: a letter typed in Library's Search field stays there.
  await ev(() => { if (document.querySelector('.app')?.getAttribute('data-panel') !== 'open') document.querySelector('button[aria-label="View conversation details"]')?.click(); });
  await until(() => ev(() => document.querySelector('.app')?.getAttribute('data-panel') === 'open'), 5000, 'the panel').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
  await until(() => ev(() => !!document.querySelector('aside.details .details-head button[aria-label="Search"]')), 5000, 'Library').catch(() => {});
  await ev(() => document.querySelector('aside.details .details-head button[aria-label="Search"]')?.click());
  await until(() => ev(() => document.activeElement?.matches?.('aside.details input[aria-label="Search"]') ?? false), 3000, 'the search field').catch(() => {});
  const inField = await state();
  precondition('Library\'s Search field is open with the focus in it', inField?.focus === 'input Search', inField);
  await letter('q'); await wait(200);
  const searched = { ...(await state()), value: await ev(() => document.querySelector('aside.details input[aria-label="Search"]')?.value ?? null) };
  check('control: typing q in Library\'s Search field puts q there and leaves Prompt empty, the focus kept in the field',
    searched.value === 'q' && searched.text === '' && searched.focus === 'input Search', searched);

  await clearPrompt();
  stub.rows = []; stub.sessions = []; freshStore();
}
