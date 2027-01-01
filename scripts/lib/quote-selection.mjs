// Words selected inside one reply show a Quote button just above them (app/src/components/QuoteSelection.tsx);
// a press puts them in Prompt as '> ' lines with an empty line after, the caret there and the focus in
// Prompt (Composer.tsx). Before this there was no button: a person copied, pasted and typed the marks.
// A selection across two bubbles shows none. Control: a selection back inside the reply shows it again.
// Nor does one that has been scrolled away: before, its button lay over the message box, or over the name and Share.
// Run inside the stand-in's open conversation (behaviour.mjs, after copyNoNames).
export async function quoteSelection(args) {
  const { stub, page, ev } = args;
  const rows = stub.rows;
  try {
    await selections(args);
  } finally {
    stub.rows = rows;
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await page.send('Emulation.clearDeviceMetricsOverride');
    await clearPrompt(ev);
    await ev(() => {
      const pre = document.querySelector('.bubble-assistant pre');
      if (pre) pre.scrollLeft = 0;
      const box = document.querySelector('.transcript');
      if (box) box.scrollTop = box.scrollHeight;
    });
  }
}

// Prompt emptied (as a person's delete would) and left, so the press must bring the focus back.
const clearPrompt = (ev) => ev(() => {
  const p = document.querySelector('.prompt');
  if (!p) return;
  p.replaceChildren();
  p.dispatchEvent(new InputEvent('input', { bubbles: true }));
  document.activeElement?.blur?.();
  window.getSelection().removeAllRanges();
});

async function selections({ check, precondition, ev, open, base, until, wait, click, stub, page }) {
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'why are there tides' },
    { seq: 2, role: 'assistant', source_markdown: 'The moon pulls the sea.' },
    { seq: 3, role: 'user', source_markdown: 'and when' },
    { seq: 4, role: 'assistant', source_markdown: Array.from({ length: 80 }, (_, i) => `High water number ${i + 1}.`).join('\n\n') },
  ];
  await open(`${base}/`);
  const shown = () => ev(() => !!document.querySelector('.bubble[data-role="user"] p') && !!document.querySelector('.bubble[data-role="assistant"] .bubble-text p') && !!document.querySelector('.prompt'));
  await until(shown, 30000, 'the stored message, its reply and Prompt');
  precondition('the live page shows the stored message, its reply and Prompt', await shown(), {});
  // It opens at its end. The first reply is brought into sight: asked for till it stays, as the page may still be going to its end.
  const atTop = () => ev(() => {
    const box = document.querySelector('.transcript'), r = document.querySelector('.bubble[data-role="assistant"] .bubble-text p').getBoundingClientRect(), v = box.getBoundingClientRect();
    const there = box.scrollTop === 0 && r.top > v.top && r.bottom < v.bottom;
    box.scrollTop = 0;
    return there;
  });
  await until(async () => { if (!(await atTop())) return false; await wait(150); return atTop(); }, 5000, 'the first reply in sight');
  precondition('the conversation is at its top, the first reply in sight', await atTop(), {});
  const clear = () => clearPrompt(ev);
  // Selects `word` in the reply, or (across) from the start of the stored message to the end of the reply.
  const select = (word, across) => ev(async ([w, x]) => {
    const p = document.querySelector('.bubble[data-role="assistant"] .bubble-text p');
    const node = [...p.childNodes].find((n) => n.nodeType === 3 && n.data.includes(w)) ?? p.firstChild;
    const range = document.createRange();
    if (x) {
      const u = document.querySelector('.bubble[data-role="user"] p');
      range.setStart(u.firstChild, 0);
      range.setEnd(node, node.data.length);
    } else {
      const at = node.data.indexOf(w);
      range.setStart(node, at);
      range.setEnd(node, at + w.length);
    }
    const sel = window.getSelection();
    const changed = new Promise((done) => document.addEventListener('selectionchange', done, { once: true }));
    sel.removeAllRanges();
    sel.addRange(range);
    await changed;
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    return { text: sel.toString(), top: range.getBoundingClientRect().top };
  }, [word, across]);
  const button = () => ev(() => {
    const b = document.querySelector('button.quote-selection');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    const sel = window.getSelection();
    if (!sel.rangeCount) return { selected: '' };
    const words = sel.getRangeAt(0).getBoundingClientRect();
    const v = document.querySelector('.transcript').getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    return {
      text: b.textContent, x, y, bottom: r.bottom, hit: document.elementFromPoint(x, y) === b,
      selected: sel.toString(), centre: words.left + words.width / 2, gap: words.top - r.bottom,
      left: r.left - v.left, right: v.right - r.right, start: v.left, end: v.right,
      onScreen: r.width > 0 && r.height > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight,
    };
  });
  const prompt = () => ev(() => {
    const p = document.querySelector('.prompt');
    const at = window.getSelection().anchorNode;
    return { text: p.innerText.trim(), focused: document.activeElement === p, caretLast: !!at && !!p.lastElementChild?.contains(at) };
  });

  await clear();
  const picked = await select('moon', false);
  await until(async () => !!(await button()), 3000, 'the Quote button');
  const over = await button();
  precondition("the word 'moon' is selected in the stored reply", picked.text === 'moon', { picked });
  const before = await prompt();
  precondition('Quote is over moon and Prompt is empty and unfocused', over?.selected === 'moon' && over.hit && !before.text && !before.focused, { over, before });
  check('control: Quote stays centred six pixels above moon', Math.abs(over.x - over.centre) < 1 && Math.abs(over.gap - 6) < 1, { over });
  await click(over.x, over.y);
  await until(async () => (await prompt()).text === '> moon' && !(await button()), 3000, 'the quote in Prompt');
  const after = await prompt();
  const gone = await button();
  check("selecting 'moon' in a stored reply shows a Quote button just above it; pressing it leaves Prompt reading '> moon' with the focus and caret in Prompt",
    !!over && over.text === 'Quote' && over.bottom <= picked.top + 1 && after.text === '> moon' && after.focused && after.caretLast && !gone, { picked, over, after, gone });

  await clear();
  const across = await select('sea', true);
  const none = await button();
  await select('sea', false);
  await until(async () => !!(await button()), 3000, 'the Quote button again');
  const again = await button();
  check('a selection from the stored message into the reply (two bubbles) shows no Quote button', across.text.includes('tides') && across.text.includes('moon') && none === null, { across, none });
  check('control: a selection back inside the reply shows the Quote button again', !!again, { again });

  // Words in the middle of the long reply, and the conversation scrolled so that they stand in its middle, 40 under its foot,
  // 40 over its top, or with their foot 50 under its top, where the head's fade lies over them and they can still be read.
  await clear();
  await until(async () => !(await button()), 3000, 'the Quote button for sea gone');
  await ev(() => {
    const p = [...document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text')].at(-1).querySelectorAll('p')[39], range = document.createRange();
    range.selectNodeContents(p);
    window.getSelection().addRange(range);
  });
  const put = async (where) => {
    await ev((w) => {
      const box = document.querySelector('.transcript'), v = box.getBoundingClientRect(), r = window.getSelection().getRangeAt(0).getBoundingClientRect();
      box.scrollTop += r.top - (w === 'under' ? v.bottom + 40 : w === 'over' ? v.top - 40 - r.height : w === 'fade' ? v.top + 50 - r.height : v.top + v.height / 2);
    }, where);
    await ev(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
  };
  const stands = () => ev(() => {
    const sel = window.getSelection(), v = document.querySelector('.transcript').getBoundingClientRect(), b = document.querySelector('button.quote-selection');
    const r = sel.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : null, at = b?.getBoundingClientRect();
    return { words: sel.toString().trim(), above: !!r && Math.round(v.top - r.bottom), below: !!r && Math.round(r.top - v.bottom), button: at ? Math.round(r.top - at.bottom) : null, focused: !!b && document.activeElement === b };
  });
  const is = async (there) => { await until(async () => ((await stands()).button !== null) === there, 3000, there ? 'the Quote button' : 'no Quote button'); return stands(); };
  const WORDS = 'High water number 40.';
  const near = (s) => s.words === WORDS && s.above < 0 && s.below < 0 && s.button !== null && s.button >= 0 && s.button <= 12;
  await put('middle');
  const mid = await is(true);
  await put('under');
  const under = await is(false);
  await put('middle');
  const mid2 = await is(true);
  await put('over');
  const above = await is(false);
  check('words scrolled out under the conversation, and out over its top, take their Quote button with them (control: in the middle it stands just above them, and is back there between the two)',
    near(mid) && near(mid2) && under.words === WORDS && under.below > 20 && under.button === null && above.words === WORDS && above.above > 20 && above.button === null, { mid, under, mid2, above });
  await put('fade');
  const fade = await is(true);
  check('words near the top, behind the fade under the name, still have their Quote button (control: over the top, just before, they had none)',
    above.button === null && fade.words === WORDS && fade.above <= -45 && fade.above >= -55 && fade.button !== null, { above, fade });
  // Reached by Tab, it keeps the focus while the conversation moves under it.
  await put('middle'); await is(true);
  await ev(() => document.querySelector('button.quote-selection')?.focus());
  await put('under');
  await until(async () => { const s = await stands(); return s.button !== null && s.button >= 0 && s.button <= 12; }, 3000, 'the button moved with its words');
  const held = await stands();
  check('a Quote button with the focus is not taken from under it when its words are scrolled away', held.below > 20 && held.button !== null && held.button >= 0 && held.button <= 12 && held.focused, { held });
  await clear();
  // Left at its end, so the next rule's page does not open where this one was scrolled to.
  await ev(() => { const box = document.querySelector('.transcript'); box.scrollTop = box.scrollHeight; });
  await until(async () => !(await ev(() => !!document.querySelector('.jump-latest'))), 3000, 'the end');

  // Both ends are short and visible. The unwrapped middle line puts the midpoint past the right
  // edge. Select again at the far end of the scroller to exercise the other edge too.
  const lines = ['start', 'x'.repeat(360), 'end'];
  const code = lines.join('\n'), expected = lines.map((line) => `> ${line}`).join('\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'show the example' },
    { seq: 2, role: 'assistant', source_markdown: ['```', code, '```'].join('\n') },
  ];
  const pressed = [];
  for (const width of [390, 1042]) {
    const phone = width === 390;
    await page.send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: false });
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: phone });
    await open(`${base}/`);
    await until(() => ev(([w, text]) => {
      const block = document.querySelector('.bubble-assistant pre code');
      return innerWidth === w && block?.textContent === text && !!document.querySelector('.prompt') && document.fonts.status === 'loaded'
        && !block.closest('.bubble').getAnimations().length && document.querySelector('.app').dataset.panel === (w === 390 ? 'closed' : 'open');
    }, [width, code]), 30000, `the wide code at ${width}`);
    // Only the code moves. The selection stays on the first word even at the far end.
    await clear();
    await ev(() => {
      const text = document.querySelector('.bubble-assistant pre code').firstChild;
      window.getSelection().setBaseAndExtent(text, 0, text, 5);
    });
    await until(async () => (await button())?.selected === 'start', 3000, 'Quote over start');
    const slide = (far) => ev(async (end) => {
      const pre = document.querySelector('.bubble-assistant pre');
      pre.scrollLeft = end ? pre.scrollWidth : 0;
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      const sel = window.getSelection(), word = sel.getRangeAt(0).getBoundingClientRect();
      return { selected: sel.toString(), hidden: word.right <= pre.getBoundingClientRect().left };
    }, far);
    const away = await slide(true), stale = await button();
    const back = await slide(false), restored = await button();
    precondition(`at ${width} start stays selected as it scrolls out of the code box and back`,
      away.selected === 'start' && away.hidden && back.selected === 'start' && !back.hidden, { away, back });
    check(`at ${width} Quote disappears with start and returns above it on scrolling back`,
      stale === null && restored?.selected === 'start' && restored.hit && Math.abs(restored.gap - 6) < 1, { stale, restored });
    for (const far of [false, true]) {
      await clear();
      await until(async () => !(await button()), 3000, 'the previous Quote button gone');
      const wide = await ev((end) => {
        const pre = document.querySelector('.bubble-assistant pre');
        pre.scrollLeft = end ? pre.scrollWidth : 0;
        const range = document.createRange();
        range.selectNodeContents(pre.querySelector('code'));
        window.getSelection().addRange(range);
        return pre.clientWidth > 0 && pre.scrollWidth > pre.clientWidth && (end ? pre.scrollLeft > 0 : pre.scrollLeft === 0);
      }, far);
      await until(async () => !!(await button()), 5000, 'Quote for the code');
      const b = await button(), empty = await prompt();
      const edge = far ? 'left' : 'right';
      precondition(`at ${width} the three lines are selected with their centre off the ${edge} and Prompt is empty`,
        wide && b?.selected === code && (far ? b.centre < b.start : b.centre > b.end) && (phone || b.end < width)
        && !empty.text && !empty.focused, { b, empty, wide });
      const fits = b.text === 'Quote' && b.hit && b.onScreen && b.left >= 0 && b.right >= 0 && b[edge] < 1 && Math.abs(b.gap - 6) < 1;
      check(`at ${width} the whole Quote button is hittable just inside the transcript's ${edge} above the code`, fits, { b });
      if (!fits) continue; // Already red. Never press outside the button.
      if (phone) {
        await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x, y: b.y }] });
        await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else await click(b.x, b.y);
      await until(async () => (await prompt()).text === expected && !(await button()), 5000, 'all three quoted lines in Prompt');
      const result = await prompt();
      check(`at ${width} pressing Quote on the ${edge} puts all three lines in Prompt`, result.text === expected && result.focused && result.caretLast, { result });
      pressed.push(`${width}-${edge}`);
    }
  }
  check('Quote was pressed at both edges on both screens', pressed.join() === '390-right,390-left,1042-right,1042-left', { pressed });

  // The whole reply fits either way. Close details by keyboard so the selection stays put in the text.
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'When is high water?' },
    { seq: 2, role: 'assistant', source_markdown: 'The tide comes in twice a day. '.repeat(12) + 'Check the harbour tables.' },
  ];
  await page.send('Emulation.setDeviceMetricsOverride', { width: 960, height: 1000, deviceScaleFactor: 1, mobile: false });
  await open(`${base}/`);
  await until(() => ev(() => {
    const reply = document.querySelector('.bubble-assistant');
    return reply?.textContent.includes('harbour') && !reply.getAnimations().length && document.fonts.status === 'loaded'
      && document.querySelector('.app').dataset.panel === 'open' && !!document.querySelector('.prompt');
  }), 30000, 'the harbour reply beside details');
  await clear();
  const marked = await select('harbour', false);
  await until(async () => !!(await button()), 3000, 'Quote above harbour');
  const narrow = await button();
  precondition('the whole conversation fits beside details', await ev(() => {
    const box = document.querySelector('.transcript');
    return innerWidth === 960 && box.scrollHeight <= box.clientHeight;
  }), { narrow });
  const slash = { key: '\\', code: 'Backslash', windowsVirtualKeyCode: 220, modifiers: await ev(() => /Mac|iPhone|iPad/.test(navigator.platform) ? 4 : 2) };
  const toggle = async () => {
    for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, ...slash });
  };
  try {
    await toggle();
    await until(() => ev(() => document.querySelector('.details').getBoundingClientRect().width === 0), 3000, 'details closed');
    await ev(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))));
    const wide = await button();
    const moved = await ev(() => {
      const box = document.querySelector('.transcript'), sel = window.getSelection();
      return { word: sel.toString(), top: sel.rangeCount && sel.getRangeAt(0).getBoundingClientRect().top,
        fits: box.scrollHeight <= box.clientHeight, width: innerWidth };
    });
    precondition('harbour stays selected and moves up a line or more without scrolling or resizing the window',
      narrow?.selected === 'harbour' && Math.abs(narrow.gap - 6) < 1 && moved.word === 'harbour' && moved.fits
      && moved.width === 960 && marked.top - moved.top >= 20, { marked, narrow, moved });
    check('Quote follows harbour when details closes', wide?.hit && Math.abs(wide.gap - 6) < 1 && Math.abs(wide.x - wide.centre) < 1, { narrow, moved, wide });
  } finally {
    if (await ev(() => document.querySelector('.app').dataset.panel === 'closed')) await toggle();
  }
}
