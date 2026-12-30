// Words with a line break keep it when they come back to Prompt (Composer's paragraph()): Up recall,
// a stored draft read after a reload, and a send the stand-in refuses (failSend). Before, the words
// went back as one paragraph's textContent, so the break showed as a space, innerText read 'one two',
// Enter sent that and a second Up stopped walking (the box no longer matched what was sent). The page is the live page (/) against the
// stand-in Barkpark: only there does the Composer send (stub.sent).
// Control: a refused one-line send comes back unchanged.
// Last, pasted code keeps its own spaces (composer.css, white-space on .prompt): before, the browser wrote an indent with hard
// spaces (U+00A0), which were sent, kept for Up, put back after a failed send and copied by Copy code.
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

  // A stored draft with a line break shows two lines after a reload.
  await clearPrompt();
  await type('a'); await shiftEnter(); await type('b');
  const draft = await text();
  await reload();
  await until(async () => (await text()) === 'a\nb', 8000, 'the draft back in Prompt').catch(() => {}); await wait(200);
  const back = await text();
  check('a draft a\\nb (Shift+Enter between), not sent, reads a\\nb in Prompt after a reload', draft === 'a\nb' && back === 'a\nb', { draft, back });

  // A send the stand-in refuses (503) puts the words back in Prompt as they were typed.
  const refused = async (what) => {
    const f = stub.failedSends.length, s = stub.sent.length;
    stub.failSend = true;
    await focus(); await key('Enter');
    await until(() => stub.failedSends.length > f, 8000, `the send of ${what} to fail`).catch(() => {}); await wait(800);
    stub.failSend = false;
    return { failed: stub.failedSends.slice(f).map((m) => m.content), sent: stub.sent.length - s, back: await text() };
  };
  await clearPrompt();
  await type('one'); await shiftEnter(); await type('two');
  const lines = { typed: await text(), ...(await refused('one/two')) };
  check('a send of one\\ntwo (Shift+Enter between) that Barkpark refuses comes back to Prompt as one\\ntwo, the line break kept',
    lines.typed === 'one\ntwo' && JSON.stringify(lines.failed) === JSON.stringify(['one\ntwo']) && lines.sent === 0 && lines.back === 'one\ntwo', lines);
  await clearPrompt();
  await type('solo');
  const solo = { typed: await text(), ...(await refused('solo')) };
  check('control: a refused one-line send of solo comes back to Prompt unchanged',
    solo.typed === 'solo' && JSON.stringify(solo.failed) === JSON.stringify(['solo']) && solo.sent === 0 && solo.back === 'solo', solo);

  try {
    await clearPrompt();
    await ownSpaces({ check, precondition, ev, page, until, stub, key, clearPrompt, text, focus });
  } finally {
    await clearPrompt();
    stub.sessions = []; freshStore();
  }
}

const INSIDE = ['def f(a):', '    if a:', '        return a', 'NAME    SIZE', 'a.txt      3'].join('\n');
const CODE = `\`\`\`py\n${INSIDE}\n\`\`\``;

async function ownSpaces({ check, precondition, ev, page, until, stub, key, clearPrompt, text, focus }) {
  // The words of it alone, however their spaces are written: that the box holds it at all, on right code and on wrong.
  const plain = (t) => t?.replace(/[\u00a0 ]+/g, ' ').replace(/^ /gm, '') ?? null;
  const holds = (words, what) => until(async () => plain(await text()) === plain(words), 8000, what);
  const quiet = () => ev(() => document.querySelector('.convo > .composer-wrap .composer-quiet')?.textContent || null);
  const SEND_NOW = 'You can send this now.', first = stub.keyed.length;
  // A paste as the browser hands it over, into a box that is empty just before.
  const paste = async (words) => {
    await clearPrompt();
    precondition('the box is empty before the paste', (await text()) === '', { text: await text() });
    const taken = await ev((words) => {
      const p = document.querySelector('main [role=textbox][aria-label="Prompt"]'), dt = new DataTransfer();
      p.focus();
      dt.setData('text/plain', words);
      const e = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt });
      p.dispatchEvent(e);
      return e.defaultPrevented;
    }, words);
    precondition('the page took the paste itself', taken, { taken });
  };
  // Enter on `words`, and what came of it in `list` (sent, or asked for). While the message before is still on its way the words stay,
  // and a line says when they can go. A send empties the box at once, so words still there were held. Each press, the second too, is
  // on just those words, and the line of an earlier message is gone before the first.
  const enter = async (list, words, what) => {
    await until(async () => (await quiet()) !== SEND_NOW, 8000, `the line from before ${what} to be gone`);
    let n;
    const press = async () => {
      await focus();
      const box = await text();
      precondition(`the box holds the words right before Enter (${what})`, plain(box) === plain(words), { box });
      n = list.length;
      await key('Enter');
    };
    await press();
    if (list.length === n && (await text())) {
      await until(async () => list.length > n || (await quiet()) === SEND_NOW, 40000, `the message before ${what} to be over`);
      if (list.length === n) await press();
    }
    await until(() => list.length > n, 20000, `Enter to send ${what}`); // it may wait 3 s after the turn before (chat/bot-busy.ts)
    return list.slice(n).map((m) => m.content);
  };
  const same = (got, want) => JSON.stringify(got) === JSON.stringify(want);

  await paste(CODE);
  await holds(CODE, 'the pasted code in the box');
  const sent = await enter(stub.sent, CODE, 'the pasted code');
  check('pasted code (an indent of 4 and of 8, two columns) is sent once with the very spaces it was pasted with, none of them hard', same(sent, [CODE]), { sent });

  // Its own bubble's Copy code, on a stand-in clipboard.
  const button = () => ev(() => [...document.querySelectorAll('.bubble[data-role="user"]')].at(-1)?.querySelectorAll('button[aria-label="Copy code"]').length ?? 0);
  await until(async () => (await button()) === 1, 8000, 'the sent code in its bubble');
  try {
    await ev(() => {
      window.__pastedCopies = [];
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.__pastedCopies.push(t); } } });
      [...document.querySelectorAll('.bubble[data-role="user"]')].at(-1).querySelector('button[aria-label="Copy code"]').click();
    });
    await until(() => ev(() => window.__pastedCopies.length > 0), 5000, 'Copy code to copy');
    const copied = await ev(() => window.__pastedCopies);
    check('Copy code on that message copies the lines between the fences as they were pasted', same(copied, [INSIDE]), { copied });
  } finally {
    await ev(() => { delete navigator.clipboard; delete window.__pastedCopies; });
  }

  await focus();
  await until(async () => (await text()) === '', 8000, 'an empty box before Up');
  await key('ArrowUp');
  await holds(CODE, 'the code back by Up');
  const up = await text(), again = await enter(stub.sent, CODE, 'the recalled code');
  check('Up brings the pasted code back with the same spaces, and Enter sends the same again', up === CODE && same(again, [CODE]), { up, again });

  await paste(CODE);
  await holds(CODE, 'the pasted code in the box');
  // Its answer is held, so the empty box is seen before the words come back: words that never left it are not words put back.
  const h = stub.heldSends.length, release = () => { stub.holdSend = false; stub.heldSends.splice(h).forEach((answer) => answer(false)); };
  precondition('answers are not held yet', !stub.holdSend, { holdSend: stub.holdSend });
  try {
    const k = stub.keyed.length, s = stub.sent.length;
    stub.holdSend = true;
    const failed = await enter(stub.keyed, CODE, 'the code whose send fails');
    const out = { keys: stub.keyed.slice(k).map((m) => m.key), old: stub.keyed.slice(0, k).map((m) => m.key), held: stub.heldSends.length - h, box: await text() };
    check('control: pasted code whose answer is held has gone out in one request with a key of its own, and the box is empty',
      failed.length === 1 && plain(failed[0]) === plain(CODE) && out.keys.length === 1 && !!out.keys[0] && !out.old.includes(out.keys[0]) && out.held === 1 && out.box === '', { failed, ...out });
    release();
    await holds(CODE, 'the code back in the box');
    const back = await text(), sent = stub.sent.slice(s).map((m) => m.content);
    check('pasted code whose send fails (503) comes back to the empty box with the same spaces, and was not sent', out.box === '' && same(failed, [CODE]) && back === CODE && sent.length === 0, { failed, box: out.box, back, sent });
  } finally {
    release();
  }

  await clearPrompt(); await focus();
  precondition('the box is empty before the typing', (await text()) === '', { text: await text() });
  for (const t of ['a:', ' ', ' ', 'b']) await page.send('Input.insertText', { text: t });
  await holds('a:  b', 'the typed words in the box');
  const typed = await enter(stub.sent, 'a:  b', 'two typed spaces');
  check('two spaces typed one after the other are sent as two ordinary ones', same(typed, ['a:  b']), { typed });

  // Controls: green before and after.
  await paste('10\u00a0kg');
  await holds('10 kg', 'the hard space in the box');
  const hard = await enter(stub.sent, '10 kg', 'a hard space');
  check('control: a hard space that was in the pasted words is still sent as one', same(hard, ['10\u00a0kg']), { hard });
  await paste('one\r\ntwo');
  await holds('one\ntwo', 'two lines from Windows in the box');
  const windows = await enter(stub.sent, 'one\ntwo', 'two lines from Windows');
  check('control: a line end pasted from Windows is sent as a plain one', same(windows, ['one\ntwo']), { windows });
  // Wait for a different message: the next request alone could be a late copy of the Windows paste.
  const marker = 'after-windows';
  await paste(marker);
  await holds(marker, 'the next message in the box');
  const before = stub.sent.length;
  await enter(stub.sent, marker, 'the message after the Windows paste');
  await until(() => stub.sent.slice(before).some((m) => m.content === marker), 20000, 'the stand-in to accept the distinct message');
  const asked = stub.keyed.slice(first).map((m) => m.content), all = [CODE, CODE, CODE, 'a:  b', '10 kg', 'one\ntwo', marker];
  check('control: the six requests came once each and in order before the next message, however their spaces are written', same(asked.map(plain), all.map(plain)), { asked });
}
