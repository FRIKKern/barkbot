// Up in an empty Prompt brings back the last message sent from it, caret at the end, to fix and send
// again. The page is the live page (/) against the stand-in Barkpark: only there does the Composer
// send (stub.sent). Control: Up in a Prompt holding a draft leaves the draft as it is.
const SID = '00000000-0000-4000-8000-0000000005e2';

export async function promptRecall({ check, precondition, ev, open, base, page, wait, until, stub, key, clearPrompt, host, session, freshStore }) {
  const state = () => ev(() => {
    const b = document.querySelector('main [role=textbox][aria-label="Prompt"]');
    if (!b) return null;
    const sel = window.getSelection();
    let atEnd = false;
    if (sel && sel.rangeCount && sel.isCollapsed && b.contains(sel.anchorNode)) {
      const r = document.createRange();
      r.selectNodeContents(b);
      r.setStart(sel.anchorNode, sel.anchorOffset);
      atEnd = r.toString().length === 0;
    }
    return { text: b.innerText.replace(/\n+$/, '').trim(), atEnd, focused: document.activeElement === b };
  });
  const focus = () => ev(() => document.querySelector('main [role=textbox][aria-label="Prompt"]').focus());

  stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear(); stub.opened = [];
  await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {}); await wait(800); await clearPrompt();
  const empty = await state();
  precondition('the live page has an empty Prompt box in main', !!empty && empty.text === '', { empty });

  // A box that sent nothing yet: Up does nothing.
  await focus(); await key('ArrowUp'); await wait(200);
  const none = await state();
  check('control: Up in a Prompt that sent nothing yet leaves it empty', none?.text === '', none);

  await focus(); await page.send('Input.insertText', { text: 'hello there' }); await wait(200);
  const s0 = stub.sent.length;
  await key('Enter');
  await until(() => stub.sent.length > s0, 8000, 'the first send').catch(() => {}); await wait(300);
  const first = { sent: stub.sent.slice(s0).map((m) => m.content), after: await state() };
  precondition('hello there was sent once and the box cleared', JSON.stringify(first.sent) === JSON.stringify(['hello there']) && first.after?.text === '', first);

  await focus(); await key('ArrowUp'); await wait(200);
  const recalled = await state();
  const s1 = stub.sent.length;
  await key('Enter');
  await until(() => stub.sent.length > s1, 8000, 'the second send').catch(() => {}); await wait(300);
  const again = { recalled, sent: stub.sent.slice(s1).map((m) => m.content), after: await state() };
  check('after sending hello there, Up in the empty Prompt shows hello there with the caret at its end and Enter sends it again',
    recalled?.text === 'hello there' && recalled.atEnd === true && JSON.stringify(again.sent) === JSON.stringify(['hello there']) && again.after?.text === '', again);

  // Control: Up in a Prompt holding a draft leaves the draft as it is.
  await clearPrompt(); await focus(); await page.send('Input.insertText', { text: 'draft' }); await wait(200);
  await key('ArrowUp'); await wait(200);
  const kept = await state();
  check('control: Up in a Prompt holding draft leaves draft as it is', kept?.text === 'draft', kept);
  await clearPrompt();
  stub.sessions = []; freshStore();
}
