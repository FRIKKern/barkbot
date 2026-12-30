// Up in an empty Prompt brings back the last message sent from it, caret at the end, to fix and send
// again. The page is the live page (/) against the stand-in Barkpark: only there does the Composer
// send (stub.sent). Control: Up in a Prompt holding a draft leaves the draft as it is.
const SID = '00000000-0000-4000-8000-0000000005e2';

export async function promptRecall(context) {
  const { stub, host, session, clearPrompt } = context;
  const scene = { hosts: host(true), fleet: null, rows: [], sessions: [session(SID)], prefs: new Map(), failShow: new Map(),
    opened: [], slowNew: false, slow: new Set(), made: [], bodies: [], sent: [], to: [], keyed: [], idem: new Map() };
  const saved = Object.fromEntries(Object.keys(scene).map((k) => [k, stub[k]]));
  try {
    Object.assign(stub, scene);
    await recall(context);
  } finally {
    stub.slow.clear();
    Object.assign(stub, saved);
    await clearPrompt();
  }
}

async function recall({ check, precondition, ev, open, base, page, until, stub, key, clearPrompt, freshStore }) {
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
    const alerts = [...b.closest('.composer-wrap').querySelectorAll('[role=alert]')];
    const offset = (node, at) => b.contains(node) && node instanceof Text ? at : null;
    return { text: b.innerText.replace(/\n+$/, '').trim(), raw: b.innerText, atEnd, focused: document.activeElement === b,
      bot: b.dataset.bot, anchor: offset(sel.anchorNode, sel.anchorOffset), focus: offset(sel.focusNode, sel.focusOffset),
      marked: sel.toString(), alerts: alerts.map((a) => a.getClientRects().length ? a.innerText : null) };
  });
  const focus = () => ev(() => document.querySelector('main [role=textbox][aria-label="Prompt"]').focus());
  const ready = async (text) => {
    const box = await state();
    precondition(`Prompt has focus and holds "${text}" with no alert`, box?.focused && box.raw === text && !box.alerts.length, box);
    return box;
  };
  const accepted = (count) => ev((n) => document.querySelectorAll('main .bubble-user:not([data-sending])').length === n, count);

  await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open'); await clearPrompt();
  const empty = await state();
  precondition('the live page has an empty Prompt box in main', !!empty && empty.text === '', { empty });

  // A box that sent nothing yet: Up does nothing.
  await focus(); await ready(''); await key('ArrowUp');
  const none = await state();
  check('control: Up in a Prompt that sent nothing yet leaves it empty', none?.text === '', none);

  await focus(); await ready(''); await page.send('Input.insertText', { text: 'hello there' });
  await ready('hello there');
  const s0 = stub.sent.length;
  await key('Enter');
  await until(() => stub.sent.length > s0 && accepted(1), 8000, 'the first send');
  const first = { sent: stub.sent.slice(s0).map((m) => m.content), after: await state() };
  precondition('hello there was sent once and the box cleared', JSON.stringify(first.sent) === JSON.stringify(['hello there']) && first.after?.text === '', first);

  await focus(); await ready(''); await key('ArrowUp');
  const recalled = await ready('hello there');
  const s1 = stub.sent.length;
  await key('Enter');
  await until(() => stub.sent.length > s1 && accepted(2), 8000, 'the second send');
  const again = { recalled, sent: stub.sent.slice(s1).map((m) => m.content), after: await state() };
  check('after sending hello there, Up in the empty Prompt shows hello there with the caret at its end and Enter sends it again',
    recalled?.text === 'hello there' && recalled.atEnd === true && JSON.stringify(again.sent) === JSON.stringify(['hello there']) && again.after?.text === '', again);

  // Control: Up in a Prompt holding a draft leaves the draft as it is.
  await clearPrompt(); await focus(); await ready(''); await page.send('Input.insertText', { text: 'draft' });
  await ready('draft'); await key('ArrowUp');
  const kept = await state();
  check('control: Up in a Prompt holding draft leaves draft as it is', kept?.text === 'draft', kept);
  await clearPrompt();

  // A first message waits for its stream. Only the timeout can return it while the stand-in holds that stream.
  const words = 'Meet Monday at noon', line = 'This message was not sent: its conversation did not open in time. Send it again.';
  const correct = async (bot, anchor, insert, expected) => {
    stub.sessions = []; freshStore(); stub.slowNew = true;
    stub.prefs.set('barkbot.bots', { ids: [bot] });
    stub.prefs.set(`barkbot.bot.${bot}`, { name: 'Mira', host_id: stub.hosts[0].id, session_id: null, created_at: '2026-11-15T09:00:00Z' });
    await open(`${base}/?bot=${bot}`); await focus();
    const start = await ready('');
    precondition('the new bot owns the empty box', start.bot === bot, start);
    await page.send('Input.insertText', { text: words });
    await ready(words);
    const made = stub.made.length, sent = stub.sent.length;
    await key('Enter');
    await until(() => stub.made.length === made + 1 && stub.slow.has(stub.made[made]), 8000, 'the new conversation held before opening');
    await ready('');
    await key('ArrowUp');
    const up = await ready(words);
    precondition('Up recalled one copy with the caret at the end', up.atEnd && up.bot === bot, up);
    await ev((from) => {
      const text = document.querySelector('main .prompt:focus').firstChild.firstChild;
      window.getSelection().setBaseAndExtent(text, from, text, 5);
    }, anchor);
    const mark = anchor === 5 ? 'caret before Monday' : 'Monday selected backwards';
    const placed = (s) => s.anchor === anchor && s.focus === 5 && s.marked === (anchor === 5 ? '' : 'Monday');
    const before = await ready(words);
    precondition(`${mark} before the timeout`, placed(before), before);
    await until(async () => (await state())?.alerts.includes(line), 18000, 'the opening timeout in Prompt');
    const back = await state();
    precondition('one copy in the same focused Prompt after the timeout', back?.bot === bot && back.focused && back.raw === words, back);
    check('control: the held message was not sent and its reason appears once', stub.sent.length === sent && stub.slow.has(stub.made[made]) &&
      !stub.opened.includes(stub.made[made]) && back.alerts.length === 1 && back.alerts[0] === line, back);
    check(`${mark} after the timeout`, placed(back), back);
    await page.send('Input.insertText', { text: insert });
    const edited = await state();
    check(`typing after the timeout leaves exactly "${expected}"`, edited?.focused && edited.bot === bot && edited.raw === expected, edited);
    await clearPrompt();
  };
  await correct('00000000-0000-4000-8000-0000000005e3', 11, 'Friday', 'Meet Friday at noon');
  await correct('00000000-0000-4000-8000-0000000005e4', 5, 'next ', 'Meet next Monday at noon');
}
