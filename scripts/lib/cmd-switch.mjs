// ⌘1 to ⌘9 pick the bot whose hint they are (Rail.tsx useCommandDigit): the rail's hints promised
// the keys, and until this rule the keys did nothing. Read on the live page with three bots, the
// Main Bot first, then `second` and `third` (ids); the page starts on `third`. ⌘ and a digit are
// sent as macOS sends them: a key down with no text, ⌘ held.
function switches({ precondition, ev, open, base, until, wait, page, stub, second, third }) {
  const state = () => ev(() => ({
    bot: new URLSearchParams(location.search).get('bot'),
    header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
    current: document.querySelector('.rail [aria-current="page"]')?.getAttribute('aria-label') ?? null,
    tiles: document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile').length,
    prompt: document.querySelector('.prompt')?.innerText.trim() ?? null,
  }));
  const focusPrompt = () => ev(() => document.querySelector('.prompt')?.focus());
  const clearPrompt = () => ev(() => { const p = document.querySelector('.prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); });
  const digit = (d) => ({ key: d, code: `Digit${d}`, windowsVirtualKeyCode: 48 + Number(d) });
  const cmd = async (d) => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...digit(d), modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...digit(d), modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: 0 });
  };
  const bare = async (d) => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...digit(d), text: d, unmodifiedText: d });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...digit(d) });
  };

  const boxes = () => ev(() => {
    const [p, old] = document.querySelectorAll('.convo > .composer-wrap .prompt');
    const wrap = p?.closest('.composer-wrap');
    return {
      bot: p?.dataset.bot, words: p?.innerText.trim(), focused: !!p && document.activeElement === p,
      opening: !!wrap?.classList.contains('composer-opening'), placeholder: p?.dataset.placeholder,
      aside: old?.innerText.trim(), inert: !!old?.closest('[inert]'), readOnly: document.querySelector('.who-name')?.readOnly,
      line: wrap?.querySelector('[role=status]')?.textContent, why: wrap?.querySelector('.composer-refused')?.textContent,
      tiles: [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].map((el) => el.getAttribute('aria-label')),
    };
  });
  const here = (bot) => until(async () => {
    const b = await boxes();
    return b.bot === bot && !b.opening && (await state()).bot === bot;
  }, 10000, 'the conversation and live box of ' + bot);
  const ada = async () => {
    await open(base + '/?bot=' + second);
    await here(second);
    const b = await boxes();
    precondition('fresh Ada, Bea third without a draft', b.words === '' && /^Bea(?:,|$)/.test(b.tiles[2]) && !b.tiles[2].includes('Draft'), b);
    await focusPrompt();
  };
  const letters = async (text, gap = 0) => {
    for (const ch of text) {
      const k = { key: ch, code: ch === ' ' ? 'Space' : 'Key' + ch.toUpperCase(), windowsVirtualKeyCode: ch.toUpperCase().charCodeAt(0) };
      await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...k, text: ch, unmodifiedText: ch });
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...k });
      if (gap) await wait(gap);
    }
  };
  const switcher = async () => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'k', code: 'KeyK', windowsVirtualKeyCode: 75, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'k', code: 'KeyK', windowsVirtualKeyCode: 75 });
    await until(() => ev(() => document.activeElement?.matches('.switcher-field')), 3000, 'Go to bot');
    await letters('bea');
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, autoRepeat: true, text: '\r' });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  };
  const bea = () => cmd('3');
  // No timer releases the read. If the loader beat the last letter this is no test of a handover.
  const during = async (act, pick = bea) => {
    const pause = stub.pauseRead;
    const read = stub.pauseRead = { key: 'barkbot.bot.' + third };
    try {
      await pick();
      await until(() => !!read.pass, 5000, 'the picked page to be held by the stand-in');
      await act();
    } finally {
      stub.pauseRead = pause;
      read.pass?.();
    }
  };
  return { state, focusPrompt, clearPrompt, cmd, bare, boxes, here, ada, letters, switcher, bea, during };
}

const backLine = 'You wrote this while Bea was opening, so it was not sent and is ready to edit.';

// The two consecutive scenes also run alone with Bea's draft read held across the last letter.
async function typeMiddle({ check, ev, key, third }, { during, letters, boxes, here }) {
  await ev(() => document.querySelector('.rail-list .rail-tile').focus());
  await during(async () => {
    await letters('ac'); await key('ArrowLeft');
    await ev(() => {
      const data = new DataTransfer();
      data.items.add(new File(['hi'], 'sample.txt', { type: 'text/plain' }));
      document.querySelector('.prompt').dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }));
    });
    const b = await boxes();
    check('a letter from a tile focuses the waiting box and a file gets a line', b.focused && b.words === 'ac' && b.line === 'Bea is still opening. Add the file again then.', b);
  });
  await here(third);
  await letters('b');
  const middle = await boxes();
  check('the caret between two letters survives the handover', middle.words === 'abc', middle);
}

// Start and finish on fresh Ada. Only the last pick can leave a card in Bea's box.
async function fileAtEnter(how, { check, precondition, ev, page, stub, third, until }, { ada, during, letters, boxes, here }) {
  const opening = 'Bea is still opening. Add the file again then.';
  const reminder = 'Add the file again. Your message was not sent.';
  const requests = stub.keyed.length, sent = stub.sent.length;
  const unsent = () => stub.keyed.length === requests && stub.sent.length === sent;
  const give = (waiting, empty = false) => ev(([how, bot, waiting, empty]) => {
    const p = document.querySelector('.convo > .composer-wrap .prompt'), wrap = p.closest('.composer-wrap');
    if (p.dataset.bot !== bot || document.activeElement !== p || wrap.classList.contains('composer-opening') !== waiting ||
        wrap.querySelector('.composer-attachments')) throw new Error('expected Bea’s focused box without attachments');
    const data = new DataTransfer();
    data.items.add(new File([empty ? '' : 'hi'], 'sample.txt', { type: 'text/plain' }));
    const event = how === 'paste' ? new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data })
      : new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data });
    if (p.dispatchEvent(event)) throw new Error(how + ' was not taken');
  }, [how, third, waiting, empty]);
  try {
    await during(async () => {
      await letters('check this');
      const before = await boxes();
      precondition(how + ' starts without a reminder', before.opening && before.words === 'check this' &&
        (before.line === '' || before.line === 'Opening Bea · Keep typing') && !before.why, before);
      await give(true);
      await until(async () => (await boxes()).line === opening, 5000, how + ' refusal before Enter');
      const enter = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 };
      try {
        await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...enter, text: '\r' });
      } finally {
        await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...enter });
      }
      await until(async () => (await boxes()).line !== opening, 5000, how + ' and Enter answered together');
      const held = await boxes();
      check(how + ' then Enter keeps the file first while opening', held.opening && held.bot === third && held.focused &&
        held.words === 'check this' && held.line === opening + ' Your message was not sent.' && !held.why && unsent(), held);
    });
    await here(third);
    const ready = await boxes();
    check(how + ' then Enter keeps the reminder without inviting a send on arrival',
      ready.focused && ready.words === 'check this' && ready.why === reminder && ready.line === '' && unsent(), ready);
    await letters(' please');
    const edited = await boxes();
    check(how + ' keeps the caret and reminder through another edit', edited.words === 'check this please' &&
      edited.why === reminder && edited.line === '' && unsent(), edited);
    await give(false, true);
    await until(async () => (await boxes()).why?.includes('sample.txt is empty'), 5000, how + ' of an empty file refused');
    const refused = await boxes();
    const warned = refused.why === reminder + ' sample.txt is empty' && refused.line === '';
    check(how + ' refused again keeps both reasons', warned, refused);
    await give(false);
    await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .attach-file[aria-label="sample.txt"]:not([data-read])')),
      5000, how + ' of sample.txt fully read');
    const added = await boxes();
    check(how + ' clears the reminder only once attached and sends nothing', warned && added.bot === third && !added.opening &&
      added.words === 'check this please' && !added.why && added.line === '' && unsent(), { added, posts: stub.keyed.slice(requests) });
  } finally {
    await ada();
  }
}

async function failAndRetry({ ev, precondition, stub, until }, { bea, letters, boxes }) {
  // A failed bot-list read only gives a notice. Fail the computer list to reach
  // Check again, releasing the actual request after typing, never on a timer.
  const hosts = stub.hostReads, reads = stub.readKeys.length;
  let release;
  stub.holdHosts = new Promise((resolve) => { release = resolve; });
  try {
    await bea();
    await until(() => stub.hostReads > hosts && stub.readKeys.slice(reads).includes('barkbot.bots'), 5000, 'the next page reading its computers');
    await letters('retry me');
    const b = await boxes();
    precondition('the draft is waiting when the page fails', b.opening && b.words === 'retry me', b);
    stub.failHosts = true;
    release();
    await until(() => ev(() => !!document.querySelector('button[aria-label="Check again"]')), 10000, 'the failed load');
  } finally {
    stub.failHosts = false;
    stub.holdHosts = null;
    release();
  }
  await ev(() => document.querySelector('button[aria-label="Check again"]').click());
}

export async function cmdSwitch(rule) {
  const { check, precondition, ev, open, reload, base, until, wait, page, key, stub, second, third, adaSession, beaSession } = rule;
  const actions = switches(rule);
  const { state, focusPrompt, clearPrompt, cmd, bare, boxes, here, ada, letters, switcher, bea, during } = actions;
  await open(`${base}/?bot=${third}`);
  await until(async () => (await state()).bot === third && (await state()).tiles === 3, 15000, "the third bot's page").catch(() => {});
  await wait(300);
  const start = await state();
  precondition('the live page is on the third of three bots, its tile current, and Prompt is empty', start.bot === third && start.tiles === 3 && start.current?.startsWith(start.header ?? '\0') && start.prompt === '', start);

  // Control: a bare 2 in Prompt is a 2 in Prompt, and the page stays.
  await focusPrompt(); await bare('2'); await wait(500);
  const typed = await state();
  check('control: a bare 2 in Prompt types 2 and changes no bot (the page, its ?bot= and the current tile stay)',
    typed.prompt === '2' && typed.bot === third && typed.current === start.current && typed.header === start.header, typed);
  await clearPrompt();

  // Control: ⌘5 with three bots names no bot.
  await focusPrompt(); await cmd('5'); await wait(500);
  const past = await state();
  check('control: ⌘5 with three bots changes nothing (same page, ?bot=, current tile, and Prompt stays empty)',
    past.bot === third && past.current === start.current && past.header === start.header && past.prompt === '', past);

  // ⌘2 from Prompt: the second bot opens, as a press on its tile would.
  await focusPrompt(); await cmd('2');
  await until(async () => (await state()).bot === second, 10000, '⌘2 to open the second bot').catch(() => {});
  await wait(500);
  const went = await state();
  check('⌘2 opens the second bot: the page is on its ?bot=, its tile is current, the header names it, and no 2 lands in Prompt',
    went.bot === second && !!went.header && went.header !== start.header && went.current?.startsWith(went.header) && went.prompt === '', { start, went });

  await here(second);
  const empty = await boxes();
  check('the focus follows an empty Prompt too', empty.focused && empty.bot === second && !empty.words, empty);

  // The stand-in calls us just before writing the answer. Its next microtask is
  // after the write. Start looking then, even while key('Enter') or ⌘2 is running.
  const measure = async (how, at) => {
    const written = performance.now();
    let held, timer, error, clear = false;
    const limit = new Promise((resolve) => { timer = setTimeout(() => resolve(null), Math.ceil(at + 5000 - written)); });
    try {
      while (performance.now() - at < 5000) {
        const asked = performance.now();
        const idle = await Promise.race([limit, ev(() => {
          // The name and description guards blur their own field. Never do that here.
          if (document.activeElement?.matches('.who-name, .bot-page-line')) throw new Error('a name or description has focus');
          if (!document.querySelector('.convo > .composer-wrap .prompt')) throw new Error('no conversation to ask');
          return window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
        })]);
        if (idle !== false) { clear = idle === true; break; }
        // The last veto happened after we asked. The first clear happened by
        // the time its reply reached us. Both bounds include scheduling delays.
        held = Math.floor(asked - written);
        await wait(Math.min(10, at + 5000 - performance.now()));
      }
    } catch (e) {
      error = e.message;
    } finally {
      clearTimeout(timer);
    }
    const ms = Math.ceil(performance.now() - at);
    const bounds = held === undefined ? '' : ` (held for at least ${held} ms)`;
    const status = clear ? '' : ` (${error ?? 'timed out'})`;
    console.log(`cmd-switch waited: ${how} ${clear && held === undefined ? 'at most ' : ''}${ms} ms after the answer${bounds}${status}`);
    check('cmd-switch ' + how + ' stops asking to leave within 5 s of the message answer', clear && ms <= 5000, { ms, held, error });
  };
  // Arm at the sending Enter only. Join in finally, after the existing checks
  // but before the next page, including on a failed check or a second try.
  const watch = (how) => {
    const pending = [];
    stub.onMessageAnswer = () => {
      const at = performance.now();
      pending.push(Promise.resolve().then(() => measure(how, at)));
    };
    return async () => {
      delete stub.onMessageAnswer;
      if (!pending.length) {
        console.log(`cmd-switch waited: ${how} unknown (no message answer)`);
        check('cmd-switch ' + how + ' got a message answer to time', false, { answers: 0 });
      }
      await Promise.all(pending);
    };
  };
  const received = async (seen, ms, what) => {
    let failure;
    try { await until(seen, ms, what); } catch (e) { failure = e; }
    check(what + ' reached the stand-in', !failure, failure?.message);
  };
  const sentence = 'Do not delete the backups';
  for (const [how, pick, cut] of [['⌘3', bea, 7], ['⌘K', switcher, 6], ['inside a word', bea, 10], ['30 ms per key, no hold', bea, 0]]) {
    await ada();
    await page.send('Input.insertText', { text: "Ada's own" });
    const k0 = stub.keyed.length, s0 = stub.sent.length;
    if (cut) {
      const prefix = sentence.slice(0, cut).trim();
      const waitingRows = () => ev(([bot, text]) => Object.keys(localStorage).filter((k) =>
        k.startsWith('barkbot.out.' + bot + '.') && JSON.parse(localStorage.getItem(k)).text === text), [third, prefix]);
      let kept;
      await during(async () => {
        const just = await boxes();
        check(how + ' immediately opens an empty Prompt for Bea, with Ada mounted and shut', just.bot === third && just.opening && just.focused && just.placeholder === 'Message Bea' && just.words === '' && just.aside === "Ada's own" && just.inert && just.readOnly, just);
        await letters(sentence.slice(0, cut));
        const mid = await boxes(), picked = await state();
        precondition('Bea is named but her conversation has not arrived before the cut', picked.header === 'Bea' && (mid.opening || mid.bot === second), { mid, picked });
        check(how + ' keeps the prefix with Bea', mid.words === sentence.slice(0, cut).trim() && mid.aside === "Ada's own", mid);
        kept = await waitingRows();
        if (cut === 7) {
          await key('Enter');
          const held = await boxes();
          check('Enter while opening makes zero requests, says why and keeps the prefix', stub.keyed.length === k0 && held.words === 'Do not' && held.line === 'Bea is still opening. Press Enter again when the conversation is here.', held);
        }
      }, pick);
      await here(third);
      const ready = await boxes();
      check(how + ' keeps focus and never sends on arrival', ready.focused && ready.words === sentence.slice(0, cut).trim() && (cut !== 7 || ready.line === 'You can send this now.'), ready);
      const left = await waitingRows();
      check(how + ' keeps one copy while opening and retires it on handover', kept.length === 1 && left.length === 0 && ready.words === prefix, { kept, left, ready });
    } else await pick();
    await letters(sentence.slice(cut), cut ? 0 : 30);
    await here(third);
    const before = await boxes();
    check(how + ' makes zero requests before the final Enter', stub.keyed.length === k0 && before.words === sentence, before);
    const sentBeforeEnter = stub.sent.length, finish = watch(how);
    try {
      await key('Enter');
      await received(() => stub.sent.length > sentBeforeEnter, 8000, 'the sentence after ' + how);
      await cmd('2');
      await here(second);
      const after = await boxes(), posts = stub.keyed.slice(k0), sent = stub.sent.slice(s0).map((m) => m.content);
      check(how + ' sends the whole sentence to Bea once, leaving only Ada’s words at Ada', posts.length === 1 && posts[0].to === beaSession && sent.length === 1 && sent[0] === sentence && after.words === "Ada's own", { posts, sent, after });
    } finally {
      await finish();
    }
  }

  const backAtBea = async (words) => {
    await here(third);
    let last;
    try {
      await until(async () => (last = await boxes()).words === words, 5000, 'the returned draft');
    } catch (error) {
      throw new Error(error.message + ' ' + JSON.stringify({ expected: words, held: last?.words ?? null }), { cause: error });
    }
    const b = await boxes();
    check('only Bea gets the abandoned draft and its line, once', b.words === words && b.why?.includes(backLine), b);
  };
  const k0 = stub.keyed.length;
  await ada();
  await ev(() => {
    document.addEventListener('focusin', function first(e) {
      const wrap = e.target.closest('.composer-opening');
      if (!wrap) return;
      window.__firstLine = wrap.querySelector('[role=status]')?.textContent;
      document.removeEventListener('focusin', first);
    });
  });
  const inset = () => ev(() => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    return p.getBoundingClientRect().left - p.closest('.composer').getBoundingClientRect().left;
  });
  let waitingInset;
  await during(async () => {
    await until(async () => !!(await boxes()).line, 3000, 'the opening notice');
    const status = await ev(() => ({ first: window.__firstLine, hint: document.querySelector('.composer-opening .prompt').getAttribute('aria-placeholder') }));
    check('the status starts empty and the waiting box names Bea', status.first === '' && status.hint === 'Message Bea' && (await boxes()).line === 'Opening Bea · Keep typing', status);
    await ev(() => {
      const data = new DataTransfer();
      data.setData('text/plain', 'a\tb');
      data.items.add(new File(['cells'], 'cells.png', { type: 'image/png' }));
      document.activeElement.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }));
    });
    const cells = await ev(() => ({ words: document.activeElement.textContent, line: document.querySelector('.composer-opening [role=status]')?.textContent }));
    check('a sheet pastes its words even with a picture', cells.words === 'a\tb' && cells.line === 'Opening Bea · Keep typing', cells);
    await ev(() => getSelection().selectAllChildren(document.activeElement));
    await key('Backspace');
    await letters('x');
    waitingInset = await inset();
    await key('Backspace');
  });
  await here(third);
  const readyInset = await inset(), cleared = await boxes();
  check('the start of the line stays put', waitingInset === readyInset, { waitingInset, readyInset });
  check('deleting the last letter leaves Message Bea visible', cleared.focused && cleared.placeholder === 'Message Bea' && await ev(() => document.activeElement.matches('.prompt:empty')), cleared);

  for (const how of ['Back', 'Ada again', 'third pick']) {
    await ada();
    await letters('ac'); await key('ArrowLeft');
    await during(async () => {
      await letters('one');
      await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers: 8, text: '\r' });
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
      await letters('two');
      const asks = await ev(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
      const b = await boxes();
      precondition('a live two-line draft, not yet taken', b.opening && b.words === 'one\ntwo' && asks, b);
      if (how === 'third pick') {
        await cmd('1');
        await letters('third');
      } else if (how === 'Back') {
        await until(async () => (await state()).bot === third, 3000, 'an entry for Bea');
        await ev(() => history.back());
        await until(async () => (await state()).bot === second, 3000, 'Back to Ada before releasing Bea');
      } else await cmd('2');
    });
    if (how === 'third pick') {
      await until(async () => (await state()).header === 'BarkBot' && !(await boxes()).opening, 8000, 'the Main Bot');
      const b = await boxes();
      check('the third bot starts empty and takes only its own letters', b.words === 'third', b);
    } else {
      await here(second);
      await letters('b');
      const b = await boxes();
      check(how + ' returns the focus and middle caret to Ada, and marks Bea Draft', b.focused && b.words === 'abc' && b.tiles.some((t) => /^Bea, .*Draft/.test(t)), b);
    }
    await bea();
    await backAtBea('one\ntwo');
    if (how === 'third pick') {
      await cmd('2'); await here(second);
      const b = await boxes();
      check('Ada still has only her own draft after the third pick', b.words === 'ac', b);
    }
  }

  await ada();
  await typeMiddle(rule, actions);
  await ada();
  await fileAtEnter('paste', rule, actions);
  await fileAtEnter('drop', rule, actions);
  await failAndRetry(rule, actions);
  await backAtBea('retry me');
  check('no pick, return, paste or retry sent anything', stub.keyed.length === k0, stub.keyed.slice(k0));

  // Leave the answer held across a real reload. Only the first read is held, so the next document
  // can load Bea. Her earlier draft is a positive signal that the new box has finished restoring.
  await open(base + '/?bot=' + third);
  await here(third);
  const savedWords = (bot, words) => until(() => ev(([id, text]) => localStorage.getItem('barkbot.draft.' + id) === text, [bot, words]), 8000, words + ' kept');
  const freshBox = async (bot, asks = false) => {
    const before = await ev(() => performance.timeOrigin);
    await reload({ asks });
    await until(() => ev((from) => performance.timeOrigin !== from && document.querySelector('.prompt')?.barkbotTaken, before), 30000, 'the new document’s live Prompt');
    await here(bot);
  };
  const beforeReload = stub.keyed.length;
  await focusPrompt();
  await page.send('Input.insertText', { text: 'earlier for Bea' });
  await savedWords(third, 'earlier for Bea');
  await cmd('2'); await here(second);
  await freshBox(second); // no cached Bea to bypass the held read
  await focusPrompt();
  await page.send('Input.insertText', { text: 'only for Ada' });
  await savedWords(second, 'only for Ada');
  await during(async () => {
    await until(async () => (await state()).bot === third, 5000, 'the pending address to name Bea');
    await page.send('Input.insertText', { text: 'also for Bea' });
    const mid = await boxes();
    precondition('Bea still opening at reload, with both boxes in use', mid.opening && mid.bot === third && mid.words === 'also for Bea' && mid.aside === 'only for Ada', mid);
    await freshBox(third, true);
  });
  await until(async () => (await boxes()).words?.includes('earlier for Bea'), 8000, 'the earlier draft drawn in the new document');
  const recovered = await boxes();
  await cmd('2'); await here(second);
  await until(async () => (await boxes()).words === 'only for Ada', 8000, 'Ada’s own draft back');
  const original = await boxes();
  check('reload during a pick keeps both of Bea’s drafts once, leaves Ada’s alone and sends nothing',
    recovered.bot === third && recovered.words === 'earlier for Bea\nalso for Bea' && original.bot === second && original.words === 'only for Ada' && stub.keyed.length === beforeReload,
    { recovered, original, posts: stub.keyed.slice(beforeReload) });

  // A fresh page reads the saved draft. A warm one already has it in start.draft:
  // park a message on Ada's opening stream so even a cached Bea has to wait for the pick.
  for (const fresh of [false, true]) {
    await open(base + '/?bot=' + third);
    await focusPrompt(); await letters('first');
    const at = stub.keyed.length;
    let finish;
    try {
      try {
        if (!fresh) stub.slow.add(adaSession);
        await cmd('2'); await here(second);
        if (fresh) {
          await reload(); await focusPrompt();
          await during(() => letters('second'));
        } else {
          await focusPrompt(); await letters('for Ada');
          finish = watch('warm draft');
          await key('Enter');
          await bea(); await letters('second');
          const b = await boxes();
          precondition('a held pick with a warm draft at Bea', b.opening && b.words === 'second' && stub.keyed.length === at, b);
        }
      } finally {
        stub.slow.delete(adaSession);
      }
      await here(third);
      await until(async () => (await boxes()).words === 'first\nsecond', 5000, 'both drafts');
      await letters('s');
      const b = await boxes(), sent = stub.keyed.slice(at);
      check((fresh ? 'reloaded' : 'warm') + ' draft first, caret after the new words, no send to Bea', b.words === 'first\nseconds' && (fresh ? sent.length === 0 : sent.length === 1 && sent[0].to === adaSession && sent[0].content === 'for Ada'), { b, sent });
    } finally {
      await finish?.();
    }
  }

  // Hold the record read inside startChat, after creation but before it can say
  // whether the conversation was saved. Only then pick Bea and start writing.
  const record = 'barkbot.bot.' + second, saved = stub.prefs.get(record), sessions = stub.sessions;
  for (const [typed, unsaved] of [[false, false], [true, false], [true, true]]) {
    const read = { key: record };
    const patch = 'PATCH ' + record, old = stub.fail.get(patch);
    const pause = stub.pauseRead, failure = stub.failSend;
    let finish;
    try {
      stub.sessions = [...sessions];
      stub.prefs.set(record, { ...saved, session_id: null });
      await ada();
      await letters('for Ada');
      const at = stub.keyed.length, made = stub.made.length, sent = stub.sent.length;
      read.when = () => stub.made.length > made;
      stub.pauseRead = read;
      stub.failSend = !unsaved;
      finish = watch(unsaved ? 'failed save' : typed ? 'failed send with words' : 'failed send with empty pick');
      await key('Enter');
      await until(() => !!read.pass && stub.made.length > made, 5000, 'the first conversation waiting to save');
      await bea();
      if (typed) await letters('for Bea');
      const mid = await boxes();
      precondition('the pick is held at Ada before the answer', mid.opening && mid.words === (typed ? 'for Bea' : '') && (await state()).bot === second && stub.keyed.length === at, mid);
      stub.pauseRead = null;
      // A failed check now returns the draft before sending. Fail the save itself here.
      if (unsaved) stub.fail.set(patch, 500);
      read.pass();
      await received(() => stub.keyed.length > at, 5000, 'Ada’s one send');
      if (typed) {
        await here(third);
        const b = await boxes();
        check('a held pick with words goes through on ' + (unsaved ? 'a failed save' : 'a failed send'), b.words === 'for Bea' && b.focused && (unsaved || b.tiles.some((t) => /^Ada, .*Draft/.test(t))), b);
        await cmd('2');
      }
      await here(second);
      if (!unsaved) await until(async () => !!(await boxes()).why, 5000, 'why Ada got her draft back');
      const b = await boxes(), posts = stub.keyed.slice(at);
      const line = await ev(() => document.querySelector('.chat-error')?.textContent);
      check('Ada alone gets her first message ' + (unsaved ? 'and the unsaved line on return' : typed ? 'back on return' : 'back at once for an empty pick'),
        posts.length === 1 && posts[0].content === 'for Ada' && posts[0].to === stub.made[made] &&
        (unsaved ? stub.sent.length === sent + 1 && !b.words && /not saved to the bot/.test(line) : stub.sent.length === sent && b.words === 'for Ada' && !!b.why), { b, line, posts });
    } finally {
      if (stub.pauseRead === read) read.pass?.();
      stub.pauseRead = pause;
      if (old === undefined) stub.fail.delete(patch); else stub.fail.set(patch, old);
      stub.failSend = failure;
      stub.prefs.set(record, saved);
      stub.sessions = sessions;
      await finish?.();
    }
  }

  // Simulate an interrupted word. Blur lets the page change even when it waits
  // for a composition. The box never received a compositionend.
  await ada();
  const beforeWord = stub.keyed.length;
  await during(() => ev(() => {
    const p = document.querySelector('.composer-opening .prompt');
    p.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    document.execCommand('insertText', false, 'hi');
    p.blur();
    p.focus();
  }));
  await here(third);
  const moved = await boxes();
  precondition('the unfinished word reached Bea without a send', moved.focused && moved.words === 'hi' && stub.keyed.length === beforeWord, moved);
  await letters(' ');
  await key('Enter');
  const kept = await boxes();
  const stayed = kept.words === 'hi' && kept.line === 'You can send this now.' && stub.keyed.length === beforeWord;
  if (stayed) {
    const finish = watch('interrupted word');
    try {
      await key('Enter');
      await received(() => stub.keyed.length > beforeWord, 5000, 'the deliberate second Enter');
    } finally {
      await finish();
    }
  }
  const requests = stub.keyed.slice(beforeWord);
  check('after an interrupted word only the second Enter sends, once to Bea',
    stayed && requests.length === 1 && requests[0].to === beaSession && requests[0].content === 'hi', { kept, requests });
}

// node scripts/behaviour.mjs --prove-open. Hold the real read, never write a draft ourselves.
// At the last point before navigation, let the outgoing page finish saving. On the old
// open this is AFTER it erased the tab's row. The next page must see neither copy.
export async function proveOpen(rule) {
  const { ev, open, base, second, third, until, check, precondition, stub } = rule;
  const actions = switches(rule);
  const { ada, boxes, here, focusPrompt } = actions;
  const name = 'barkbot.draft.' + third;
  const stored = () => ev((name, id) => ({
    shared: localStorage.getItem(name),
    own: Object.keys(localStorage).filter((k) => k.startsWith('barkbot.own.' + id + '.')).map((k) => JSON.parse(localStorage.getItem(k)).text),
  }), name, third);
  // A new tab record with Ada empty comes from the live app, never the server's markup.
  const readyAda = async (previous) => {
    let current;
    await until(async () => {
      current = await ev(() => JSON.parse(sessionStorage.getItem('barkbot.tab')));
      return current?.page && current.page !== previous && !current.went && current.empty?.includes(second);
    }, 5000, "the new page to read Ada's empty box");
    return current.page;
  };
  await ada();
  const previous = await readyAda();
  const start = await stored();
  precondition('Bea starts with no draft', start.shared === null && !start.own.length, start);
  const at = stub.keyed.length;
  const release = () => ev(async () => {
    const lock = window.__beaRead;
    if (!lock) return;
    try { lock.release(); await lock.done; } finally { delete window.__beaRead; }
  });
  let before, written;
  try {
    await ev((name) => new Promise((ready, fail) => {
      const lock = window.__beaRead = {};
      const gate = new Promise((resolve) => { lock.release = resolve; });
      lock.done = navigator.locks.request(name, { ifAvailable: true }, (held) => {
        if (!held) throw new Error('Bea was already reading before the pick');
        ready();
        return gate;
      }).catch(fail);
    }), name);
    await typeMiddle(rule, actions);
    await until(() => ev(async (name) => {
      const { held, pending } = await navigator.locks.query();
      return held.some((l) => l.name === name) && pending.some((l) => l.name === name);
    }, name), 5000, "Bea's draft load queued behind the lock");
    await until(async () => (await stored()).own.includes('abc'), 5000, "abc in the old tab's row");
    await open(base + '/?bot=' + second, async () => {
      try {
        before = await stored();
        precondition('no shared draft before release', before.shared === null, before);
      } finally {
        await release();
      }
      await until(async () => (written = await stored()).shared === 'abc', 5000, 'the outgoing page to write abc');
    });
  } finally {
    if (!written) await release();
  }
  await here(second);
  await readyAda(previous);
  const next = await stored(), fresh = await boxes();
  precondition('the old page wrote abc before returning to empty Ada', written?.shared === 'abc' && fresh.words === '' && fresh.tiles[2]?.startsWith('Bea'), { written, fresh });
  await focusPrompt();
  await failAndRetry(rule, actions);
  await here(third);
  // The return notice belongs to this pick. Read the whole box with it, including any prefix.
  let box;
  try {
    await until(async () => !!(box = await boxes()).why, 5000, 'the returned draft');
  } catch (error) {
    throw new Error(error.message + ' ' + JSON.stringify({ before, written, next, box }), { cause: error });
  }
  check('open leaves no old draft and Bea gets exactly retry me',
    next.shared === null && !next.own.length && box.bot === third && !box.opening && box.words === 'retry me' &&
    box.why?.includes(backLine) && stub.keyed.length === at,
    { before, written, next, box, requests: stub.keyed.length - at });
}
