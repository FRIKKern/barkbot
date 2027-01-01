// Closing Find (app/src/components/FindBar.tsx), with Escape and with its Close button. With a match the focus goes to the
// message the match is in, and the conversation stays where Find put it; with none it goes back where it was before
// Command+F (Ctrl+F off a Mac). The same whether Find was opened from a message or from Prompt: eight ways in all. The bar
// and its marks are gone each time. Before, it always went back: from a message, that scrolled the match out of sight.
// Control: the button is named Close find and Tab from the field reaches it. Run on the live page against the stand-in.
export async function findClose({ check, precondition, ev, open, base, until, wait, stub, page, click }) {
  // Forty messages, so the match (10) and the message one is on (38) are never in view together.
  stub.rows = Array.from({ length: 40 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Message ${i + 1}, words enough to wrap the column at least once, so forty of them overflow it by far.${i === 9 ? ' An acorn.' : ''}` }));
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) === 40, 30000, 'the forty stored rows').catch(() => {});
  precondition('the live page shows the forty stored rows, Prompt, and no find bar',
    await ev(() => document.querySelectorAll('.bubble').length === 40 && !!document.querySelector('.prompt') && !document.querySelector('.find-bar')), {});

  const modifiers = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2;
  const press = async (key, code, vk, mods = 0) => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers: mods });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers: mods });
  };
  const read = () => ev(() => {
    const reg = globalThis.CSS?.highlights, a = document.activeElement, log = document.querySelector('.transcript');
    const rows = [...log.querySelectorAll('[data-key]')], r = rows[9]?.getBoundingClientRect(), v = log.getBoundingClientRect();
    const first = rows[0].getBoundingClientRect(), row = rows[19], message38 = rows[37].getBoundingClientRect();
    return {
      bar: !!document.querySelector('.find-bar'),
      word: document.querySelector('.find-field')?.value ?? null,
      firstInView: first.top >= v.top && first.bottom <= v.bottom,
      key: row.dataset.key, offset: row.getBoundingClientRect().top - v.top,
      gap: log.scrollHeight - log.clientHeight - log.scrollTop, height: log.scrollHeight, jump: !!document.querySelector('.jump-latest'),
      count: document.querySelector('.find-count')?.textContent ?? null,
      marked: reg ? (reg.get('find')?.size ?? 0) : document.querySelectorAll('.find-mark').length,
      current: reg ? (reg.get('find-current')?.size ?? 0) : document.querySelectorAll('.find-current').length,
      on: a?.classList.contains('prompt') ? 'Prompt' : a?.classList.contains('find-field') ? 'field' : rows.includes(a) ? rows.indexOf(a) + 1 : (a?.getAttribute('aria-label') ?? a?.tagName ?? null),
      way: rows.flatMap((e, i) => (e.tabIndex === 0 ? [i + 1] : [])),
      top: Math.round(log.scrollTop),
      tenInView: !!r && r.top >= v.top && r.bottom <= v.bottom,
      inView38: message38.height > 0 && message38.top >= v.top && message38.bottom <= v.bottom,
    };
  });
  const frames = (n) => ev((n) => new Promise((done) => {
    const tick = () => --n ? requestAnimationFrame(tick) : done(true);
    requestAnimationFrame(tick);
  }), n);
  const find = async () => {
    await press('f', 'KeyF', 70, modifiers);
    await until(async () => (await read()).on === 'field', 3000, 'the find field');
    await frames(2); // selection on reopening
  };
  const type = (text) => page.send('Input.insertText', { text });
  // From Prompt or from message 38, Command+F and the words.
  const search = async (from, words) => {
    await ev((from) => { const e = from === 'Prompt' ? document.querySelector('.prompt') : document.querySelectorAll('.transcript [data-key]')[from - 1]; e.scrollIntoView({ block: 'nearest', behavior: 'instant' }); e.focus(); }, from);
    await wait(100);
    const was = (await read()).on;
    await find();
    await type(words);
    await until(async () => (await read()).count === (words === 'acorn' ? '1 of 1' : 'No matches'), 3000, 'the count').catch(() => {});
    await wait(300); // the match is brought into view over a few frames
    return { was, ...(await read()) };
  };
  const close = async (by) => {
    const at = await ev(() => { const r = document.querySelector('.find-bar button[aria-label="Close find"]')?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; });
    if (by === 'Escape') await press('Escape', 'Escape', 27);
    else if (at) await click(at.x, at.y);
    await until(async () => !(await read()).bar, 3000, 'the bar closed').catch(() => {});
    await wait(200);
    return read();
  };

  const place = async (end) => {
    await ev((end) => {
      const log = document.querySelector('.transcript'), row = log.querySelectorAll('[data-key]')[19];
      document.querySelector('.prompt').focus({ preventScroll: true });
      log.scrollTop = end ? log.scrollHeight : log.scrollTop + row.getBoundingClientRect().top - log.getBoundingClientRect().top - 137;
    }, end);
    await until(async () => { const s = await read(); return end ? s.gap < 2 && !s.jump : Math.abs(s.offset - 137) < 2 && s.jump; }, 4000, 'the reading place');
    const start = await read();
    precondition('reading from Prompt, message 1 off screen', start.on === 'Prompt' && !!start.key && !start.firstInView && start.top > 400, start);
    return start;
  };
  const sameRow = (a, b) => a.key === b.key && Math.abs(a.offset - b.offset) <= 2;
  const miss = async (by, from = 'Prompt') => {
    await until(async () => (await read()).count === 'No matches', 3000, 'No matches');
    const none = await read(), closed = await close(by);
    check(`walrus has no matches, ${by} clears the marks and returns to ${from === 'Prompt' ? from : 'message ' + from}`,
      none.word === 'walrus' && none.count === 'No matches' && !closed.bar && closed.marked === 0 && closed.current === 0 && closed.on === from, { none, closed });
    return closed;
  };
  // The same synthetic stream as behaviour.mjs's say. Require the new words and actual growth.
  const reply = async (label) => {
    const was = await read();
    for (const data of [{ kind: 'turn_started' }, { kind: 'text_delta', native: { delta: label + ' Pine and birch.'.repeat(60) } }, { kind: 'turn_completed' }])
      stub.streams.forEach((res) => res.write(`event: runtime\ndata: ${JSON.stringify(data)}\n\n`));
    await until(async () => (await read()).height > was.height && (await ev((text) => document.querySelector('.transcript').textContent.includes(text), label)), 5000, label);
    await wait(300);
    return read();
  };

  // The first letter alone takes the reader away. On later openings the kept word is itself a miss.
  for (const by of ['Escape', 'Close find']) for (const action of ['middle', 'end', 'scroll', 'jump']) {
    const start = await place(action === 'end');
    await find();
    await type('w');
    await until(async () => { const s = await read(); return s.firstInView && s.jump && s.count?.startsWith('1 of '); }, 4000, 'w in message 1');
    const prefix = await read();
    precondition('w took the reader to message 1', prefix.word === 'w' && prefix.marked > 0 && prefix.current === 1 && prefix.top < start.top - 300, { start, prefix });
    if (action === 'scroll') {
      // Even without a wheel or key event (a screen reader), the new position is the reader's.
      await until(async () => { const top = (await read()).top; await frames(3); const s = await read(); return s.firstInView && s.top === top; },
        3000, 'message 1 to stay in place');
      await ev(() => { document.querySelector('.transcript').scrollTop = 321; });
      await until(async () => (await read()).top === 321, 3000, 'scrolled by hand');
      await frames(2);
    } else if (action === 'jump') {
      await ev(() => document.querySelector('.jump-latest').click());
      await until(async () => { const s = await read(); return !s.jump && s.gap < 2; }, 5000, 'Jump reached the end');
      await ev(() => document.querySelector('.find-field').setSelectionRange(1, 1));
    } else if (by === 'Close find') await reply(`During Find at the ${action}.`);
    // A second move by Find after the reader took over must not arm a second return.
    const again = by === 'Close find' && (action === 'scroll' || action === 'jump');
    if (again) {
      await press('Enter', 'Enter', 13);
      await until(async () => { const s = await read(); return s.firstInView && s.count?.startsWith('2 of '); }, 4000, 'the second w in message 1');
    }
    for (const letter of 'alrus') await type(letter);
    const after = await miss(by);
    const stayed = again ? after.firstInView : action === 'middle' ? sameRow(start, after) && after.jump
      : action === 'scroll' ? after.top === 321 : after.gap < 2 && !after.jump;
    check(`w then alrus, ${by} respects the reading place (${action})`, stayed, { start, prefix, after });
    if (action === 'end') {
      const next = await reply(`After ${by}.`);
      check(`back at the end after ${by}, the next reply is followed`, next.gap < 2 && !next.jump, { after, next });
    }
  }

  // Clicking the message cancels the reading place. Command+F puts the still-open bar back in focus.
  await ev(() => document.querySelectorAll('.transcript [data-key]')[37].scrollIntoView({ block: 'center', behavior: 'instant' }));
  await find();
  const point = await ev(() => {
    const r = document.querySelectorAll('.transcript [data-key]')[37].querySelector('.bubble-text').getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  });
  await click(...point);
  const clicked = await read();
  precondition('message 38 has focus with Find still open', clicked.bar && clicked.on === 38 && clicked.inView38, clicked);
  await find();
  await type('w');
  await until(async () => { const s = await read(); return s.word === 'w' && s.firstInView && !s.inView38 && s.count?.startsWith('1 of '); }, 4000, 'w took message 38 out of view');
  for (const letter of 'alrus') await type(letter);
  const returned = await miss('Escape', 38);
  check('after a click and Command+F in open Find, Escape on a miss brings the focused message 38 back into view',
    returned.on === 38 && returned.inView38, { clicked, returned });

  for (const from of ['Prompt', 38]) for (const by of ['Escape', 'Close find']) {
    const start = from === 'Prompt' ? 'Prompt' : `message ${from}`;
    const a = await search(from, 'acorn'), hit = await close(by);
    check(`Find opened from ${start}, a match in message 10, closed with ${by}: the focus is on message 10, which stays in view and is the one in Tab's way`,
      a.was === from && a.on === 'field' && a.marked === 1 && a.tenInView && !hit.bar && hit.marked === 0 && hit.on === 10 && hit.tenInView && Math.abs(hit.top - a.top) <= 1 && JSON.stringify(hit.way) === '[10]', { a, hit });
    const b = await search(from, 'walrus'), none = await close(by);
    check(`Find opened from ${start}, no match, closed with ${by}: the focus is back on ${start}`,
      b.was === from && b.on === 'field' && b.marked === 0 && !none.bar && none.on === from, { b, none });
  }

  const s3 = await search('Prompt', 'acorn');
  const names = [];
  for (let i = 0; i < 4 && names.at(-1) !== 'Close find'; i++) {
    await press('Tab', 'Tab', 9);
    names.push((await read()).on);
  }
  check('control: the button is named Close find and Tab from the field reaches it (past Previous and Next)',
    s3.on === 'field' && names.at(-1) === 'Close find' && names.includes('Next match'), { s3, names });
  await close('Escape');
  const start = await place(false);
  await find();
  await until(async () => (await read()).tenInView, 3000, 'reopening on acorn brought message 10 into view');
  const reopened = await read();
  await type('walrus');
  const back = await miss('Escape');
  check('reopening on acorn, then replacing it with a miss, returns to the place of this opening',
    reopened.word === 'acorn' && reopened.count === '1 of 1' && reopened.top < start.top && sameRow(start, back), { start, reopened, back });
  // Reopened on the old hit, then cleared: closing goes back to the reading place, but not past a scroll by hand.
  for (const by of ['Escape', 'Close find']) for (const scrolled of [false, true]) {
    await search('Prompt', 'acorn');
    await close('Escape');
    const from = await place(false);
    await find();
    await until(async () => (await read()).tenInView, 3000, 'reopening on acorn brought message 10 into view');
    const opened = await read();
    precondition('Find reopened on acorn, in message 10, away from the reading place', opened.word === 'acorn' && opened.count === '1 of 1' && opened.tenInView && !sameRow(from, opened), { from, opened });
    if (scrolled) {
      await until(async () => { const top = (await read()).top; await frames(3); return (await read()).top === top; }, 3000, 'message 10 to stay in place');
      await ev(() => { document.querySelector('.transcript').scrollTop = 321; });
      await until(async () => (await read()).top === 321, 3000, 'scrolled by hand');
      await frames(2);
    }
    await press('Backspace', 'Backspace', 8);
    await until(async () => { const s = await read(); return s.word === '' && s.marked === 0; }, 3000, 'the field cleared');
    const cleared = await read(), closed = await close(by);
    precondition('the field was empty and focus went back to Prompt', cleared.word === '' && cleared.current === 0 && !closed.bar && closed.on === 'Prompt', { cleared, closed });
    check(scrolled ? `control: reopening on acorn, a scroll by hand, clearing it, ${by}: the chat stays where it was scrolled` : `reopening on acorn, clearing it, ${by}: back to the reading place`,
      scrolled ? closed.top === 321 : sameRow(from, closed), { from, opened, cleared, closed });
  }
  // Escape in the same moment as the clearing, before the page has drawn the new count: no wait in between, so no luck either.
  await search('Prompt', 'acorn');
  await close('Escape');
  const before = await place(false);
  await find();
  await until(async () => (await read()).tenInView, 3000, 'reopening on acorn brought message 10 into view');
  const onHit = await read();
  precondition('Find reopened on acorn once more, in message 10, away from the reading place', onHit.word === 'acorn' && onHit.tenInView && !sameRow(before, onHit), { before, onHit });
  const atOnce = await ev(async () => {
    const field = document.querySelector('.find-field');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, '');
    field.dispatchEvent(new Event('input', { bubbles: true }));
    for (let i = 0; i < 10; i++) await null; // React draws the empty field here; its count comes in a task of its own
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
    return field.value;
  });
  await until(async () => !(await read()).bar, 3000, 'the bar closed').catch(() => {});
  await wait(200);
  const gone = await read();
  check('reopening on acorn, clearing it and Escape in the same moment: back to the reading place',
    atOnce === '' && !gone.bar && gone.on === 'Prompt' && sameRow(before, gone), { before, onHit, atOnce, gone });
  await ev(() => document.activeElement?.blur?.());
  stub.rows = [];
}
