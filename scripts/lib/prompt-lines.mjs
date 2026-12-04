// Words with a line break keep it when they come back to Prompt (Composer's paragraph()): Up recall
// and a stored draft read after a reload. Before, the words went back as one paragraph's textContent,
// so the break showed as a space, innerText read 'one two', Enter sent that and a second Up stopped
// walking (the box no longer matched what was sent). The page is the live page (/) against the
// stand-in Barkpark: only there does the Composer send (stub.sent).
// Control: a one-line message recalls unchanged.
const SID = '00000000-0000-4000-8000-0000000007b1';

export async function promptLines({ check, precondition, ev, open, reload, base, page, wait, until, stub, key, clearPrompt, host, session, freshStore }) {
  const text = () => ev(() => document.querySelector('main [role=textbox][aria-label="Prompt"]')?.innerText.replace(/\n+$/, '').trim() ?? null);
  const focus = () => ev(() => document.querySelector('main [role=textbox][aria-label="Prompt"]').focus());
  const press = async (k) => { await focus(); await key(k); await wait(200); return text(); };
  const type = async (words) => { await focus(); await page.send('Input.insertText', { text: words }); await wait(150); };
  // A real Shift+Enter, as lib/shift-enter.mjs presses it: the box puts in a line break.
  const shiftEnter = async () => {
    const send = (type, k, code, mods, vk, more = {}) => page.send('Input.dispatchKeyEvent', { type, key: k, code, modifiers: mods, windowsVirtualKeyCode: vk, ...more });
    await send('rawKeyDown', 'Shift', 'ShiftLeft', 8, 16);
    await send('rawKeyDown', 'Enter', 'Enter', 8, 13);
    await send('char', 'Enter', 'Enter', 8, 13, { text: '\r' });
    await send('keyUp', 'Enter', 'Enter', 8, 13);
    await send('keyUp', 'Shift', 'ShiftLeft', 0, 16);
    await wait(150);
  };
  const enter = async (what) => {
    const n = stub.sent.length;
    await focus(); await key('Enter');
    await until(() => stub.sent.length > n, 8000, `the send of ${what}`).catch(() => {}); await wait(300);
    return stub.sent.slice(n).map((m) => m.content);
  };

  stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear(); stub.opened = [];
  await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {}); await wait(800); await clearPrompt();
  precondition('the live page has an empty Prompt box in main', (await text()) === '', { text: await text() });

  await type('zero');
  const zero = await enter('zero');
  await type('one'); await shiftEnter(); await type('two');
  const typed = await text();
  const two = await enter('one/two');
  precondition('zero, then one/two typed with Shift+Enter, were sent as they read and the box cleared',
    JSON.stringify(zero) === JSON.stringify(['zero']) && typed === 'one\ntwo' && JSON.stringify(two) === JSON.stringify(['one\ntwo']) && (await text()) === '', { zero, typed, two, text: await text() });

  const walk = { up: await press('ArrowUp'), upAgain: await press('ArrowUp'), down: await press('ArrowDown') };
  const again = await enter('the recalled one/two');
  check('after sending one/two (Shift+Enter between), Up in the empty Prompt reads one\\ntwo, a second Up walks back to zero, Down shows one\\ntwo and Enter sends one\\ntwo',
    walk.up === 'one\ntwo' && walk.upAgain === 'zero' && walk.down === 'one\ntwo' && JSON.stringify(again) === JSON.stringify(['one\ntwo']), { walk, again });
  check('control: the one-line message zero recalls unchanged', walk.upAgain === 'zero', { walk });

  // A stored draft with a line break shows two lines after a reload.
  await clearPrompt();
  await type('a'); await shiftEnter(); await type('b');
  const draft = await text();
  await reload();
  await until(async () => (await text()) === 'a\nb', 8000, 'the draft back in Prompt').catch(() => {}); await wait(200);
  const back = await text();
  check('a draft a\\nb (Shift+Enter between), not sent, reads a\\nb in Prompt after a reload', draft === 'a\nb' && back === 'a\nb', { draft, back });

  await clearPrompt();
  stub.sessions = []; freshStore();
}
