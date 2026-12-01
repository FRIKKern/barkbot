// Up and Down in an empty Prompt walk the messages sent to that bot, as a shell's history does: Up
// brings back the one sent before the one shown, again and again; Down walks back to newer ones and
// then to an empty box. The list is kept in the browser by bot id (barkbot.sent.<bot id>), so a
// reload keeps it. The page is the live page (/) against the stand-in Barkpark: only there does the
// Composer send (stub.sent). Control: Up in a Prompt holding a draft leaves the draft as it is.
const SID = '00000000-0000-4000-8000-0000000005e3';

export async function promptHistory({ check, precondition, ev, open, reload, base, page, wait, until, stub, key, clearPrompt, host, session, freshStore }) {
  const text = () => ev(() => {
    const b = document.querySelector('main [role=textbox][aria-label="Prompt"]');
    return b ? b.innerText.replace(/\n+$/, '').trim() : null;
  });
  const focus = () => ev(() => document.querySelector('main [role=textbox][aria-label="Prompt"]')?.focus());
  const press = async (k) => { await focus(); await key(k); await wait(200); return text(); };

  stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear(); stub.opened = [];
  await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {}); await wait(800); await clearPrompt();
  precondition('the live page has an empty Prompt box in main', (await text()) === '', { prompt: await text() });

  const s0 = stub.sent.length;
  for (const [i, words] of ['one', 'two', 'three'].entries()) {
    await focus(); await page.send('Input.insertText', { text: words }); await wait(200);
    await key('Enter');
    await until(() => stub.sent.length > s0 + i, 8000, `the send of ${words}`).catch(() => {}); await wait(300);
  }
  const sent = stub.sent.slice(s0).map((m) => m.content);
  const cleared = await text();
  precondition('one, two and three were sent in turn and the box cleared', JSON.stringify(sent) === JSON.stringify(['one', 'two', 'three']) && cleared === '', { sent, cleared });

  const walk = [];
  for (const k of ['ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowDown']) walk.push(await press(k));
  check('after sending one, two and three, Up Up Up in the empty Prompt shows three, two, one in turn, Up again stays on one, Down shows two, then three, then an empty box',
    JSON.stringify(walk) === JSON.stringify(['three', 'two', 'one', 'one', 'two', 'three', '']), { walk });

  await reload();
  await until(() => stub.opened.includes(SID), 15000, 'the conversation to open again').catch(() => {}); await wait(800); await clearPrompt();
  const after = [await press('ArrowUp'), await press('ArrowUp')];
  check('after a reload, Up in the empty Prompt still shows three, and Up again two', JSON.stringify(after) === JSON.stringify(['three', 'two']), { after });

  // Control: Up in a Prompt holding a draft leaves the draft as it is.
  await clearPrompt(); await focus(); await page.send('Input.insertText', { text: 'draft' }); await wait(200);
  const kept = await press('ArrowUp');
  check('control: Up in a Prompt holding draft leaves draft as it is', kept === 'draft', { kept });
  await clearPrompt();
  stub.sessions = []; freshStore();
}
