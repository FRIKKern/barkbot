// Up and Down in an empty Prompt walk back and forth through the messages sent to that bot, as a
// shell's history does, and the list is kept in this browser (barkbot.sent.<bot id>), so a reload
// keeps it. The page is the live page (/) against the stand-in Barkpark: only there does the Composer
// send (stub.sent). Control: Up in a Prompt holding a draft leaves the draft as it is.
const SID = '00000000-0000-4000-8000-00000000075a';

export async function promptHistory(context) {
  try {
    await walkHistory(context);
  } finally {
    context.stub.sessions = []; context.freshStore();
    await context.clearPrompt();
  }
}

async function walkHistory({ check, precondition, ev, open, reload, base, page, wait, until, stub, key, clearPrompt, host, session, freshStore }) {
  const text = () => ev(() => document.querySelector('main [role=textbox][aria-label="Prompt"]')?.innerText.replace(/\n+$/, '').trim() ?? null);
  const focus = () => ev(() => document.querySelector('main [role=textbox][aria-label="Prompt"]').focus());
  const press = async (k) => { await focus(); await key(k); await wait(200); return text(); };

  stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear(); stub.opened = [];
  await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open'); await wait(800); await clearPrompt();
  precondition('the live page has an empty Prompt box in main', (await text()) === '', { text: await text() });

  const s0 = stub.sent.length;
  for (const words of ['one', 'two', 'three']) {
    await focus(); await page.send('Input.insertText', { text: words }); await wait(150);
    const n = stub.sent.length;
    await key('Enter');
    await until(() => stub.sent.length > n, 8000, `the send of ${words}`); await wait(300);
  }
  const sent = stub.sent.slice(s0).map((m) => m.content);
  precondition('one, two and three were sent and the box cleared', JSON.stringify(sent) === JSON.stringify(['one', 'two', 'three']) && (await text()) === '', { sent, text: await text() });

  const walk = { up: [await press('ArrowUp'), await press('ArrowUp'), await press('ArrowUp')], down: await press('ArrowDown') };
  check('after sending one, two and three, Up Up Up in the empty Prompt shows three, two, one in turn, and Down shows two',
    JSON.stringify(walk.up) === JSON.stringify(['three', 'two', 'one']) && walk.down === 'two', walk);
  const back = [await press('ArrowDown'), await press('ArrowDown')];
  check('Down from two shows three, then an empty box', JSON.stringify(back) === JSON.stringify(['three', '']), { back });

  await reload(); await wait(500); await clearPrompt();
  const reloaded = await press('ArrowUp');
  check('after a reload, Up in the empty Prompt still shows three', reloaded === 'three', { reloaded });

  // Control: Up in a Prompt holding a draft leaves the draft as it is.
  await clearPrompt(); await focus(); await page.send('Input.insertText', { text: 'draft' }); await wait(200);
  const kept = await press('ArrowUp');
  check('control: Up in a Prompt holding draft leaves draft as it is', kept === 'draft', { kept });

  // Read what stands in the focused box, including the line that text() trims.
  const raw = () => ev(() => document.querySelector('main [role=textbox][aria-label="Prompt"]:focus')?.innerText ?? null);
  const send = (type, key, code, modifiers, windowsVirtualKeyCode, text = '') =>
    page.send('Input.dispatchKeyEvent', { type, key, code, modifiers, windowsVirtualKeyCode, text });
  await clearPrompt(); await focus();
  await page.send('Input.insertText', { text: 'Tea' });
  const n = stub.sent.length;
  await key('Enter');
  await until(async () => stub.sent[n]?.content === 'Tea' && (await raw()) === '', 8000, 'Tea sent and the box cleared');
  await key('ArrowUp');
  await until(async () => (await raw()) === 'Tea', 8000, 'Up to bring back Tea');
  try {
    await send('rawKeyDown', 'Shift', 'ShiftLeft', 8, 16);
    try {
      await send('rawKeyDown', 'Enter', 'Enter', 8, 13);
      await send('char', 'Enter', 'Enter', 8, 13, '\r');
    } finally {
      await send('keyUp', 'Enter', 'Enter', 8, 13);
    }
  } finally {
    await send('keyUp', 'Shift', 'ShiftLeft', 0, 16);
  }
  const before = await raw();
  precondition('Shift+Enter added a line after the recalled Tea', /^Tea\n+$/.test(before), { before });
  await key('ArrowDown');
  const after = await raw();
  check('Down leaves the line added to the recalled Tea alone', after === before, { before, after });
}
