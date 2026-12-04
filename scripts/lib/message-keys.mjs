// Alt+Up and Alt+Down in the conversation (Transcript.tsx stepRows): with the transcript focused,
// Alt+Down twice puts the focus on the second message row and scrolls it into view; Alt+Up goes back
// to the first; Alt+End and Alt+Home go to the last and the first. The keys are listed on the
// Keyboard shortcuts sheet (overlays/Shortcuts.tsx).
// Control: a plain ArrowDown on the focused transcript scrolls it and leaves the focus where it was.
// Run on the live page against the stand-in, 40 stored rows so the transcript scrolls.
const ALT = 1;
const KEYS = { ArrowDown: 40, ArrowUp: 38, Home: 36, End: 35 };

export async function messageKeys({ check, precondition, ev, open, base, until, stub, page }) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  stub.rows = Array.from({ length: 40 }, (_, n) => ({ seq: n + 1, role: n % 2 ? 'assistant' : 'user', source_markdown: `message keys row ${n + 1}` }));
  const press = async (k, modifiers = 0) => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code: k, windowsVirtualKeyCode: KEYS[k], modifiers });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: KEYS[k], modifiers });
    await wait(150);
  };
  // Which row (by place) has the focus, whether it is inside the transcript's box, and the scroll.
  const look = () => ev(() => {
    const box = document.querySelector('[data-transcript]');
    if (!box) return null;
    const rows = [...box.querySelectorAll('[data-key]')];
    const a = document.activeElement;
    const b = box.getBoundingClientRect();
    const inView = (r) => { const q = r.getBoundingClientRect(); return q.height > 0 && q.top >= b.top - 1 && q.bottom <= b.bottom + 1; };
    return {
      rows: rows.length,
      at: rows.indexOf(a),
      onLog: a === box,
      inView: rows.includes(a) ? inView(a) : null,
      secondInView: rows[1] ? inView(rows[1]) : null,
      scrollTop: Math.round(box.scrollTop),
      room: box.scrollHeight - box.clientHeight,
    };
  });
  const toEnd = () => ev(() => { const box = document.querySelector('[data-transcript]'); box.scrollTop = box.scrollHeight; box.focus({ preventScroll: true }); });

  await open(`${base}/`);
  await until(async () => (await look())?.rows === 40, 30000, 'the 40 stored rows').catch(() => {});
  const start = await look();
  precondition('the live page shows 40 message rows in a transcript that scrolls', start?.rows === 40 && start.room > 200, start);

  // Control: the transcript focused at its top, plain ArrowDown scrolls it; the focus stays on it.
  await ev(() => { const box = document.querySelector('[data-transcript]'); box.scrollTop = 0; box.focus({ preventScroll: true }); });
  await wait(200);
  const top = await look();
  for (let i = 0; i < 3; i++) await press('ArrowDown');
  await until(async () => (await look()).scrollTop > top.scrollTop, 2000, 'the transcript to scroll').catch(() => {});
  const plain = await look();
  check('control: a plain ArrowDown on the focused transcript scrolls it and does not move the focus',
    top.onLog && top.scrollTop === 0 && plain.scrollTop > 0 && plain.onLog && plain.at === -1, { top, plain });

  // From the end (the second row far above), Alt+Down twice: the second row, focused and in view.
  await toEnd();
  await wait(200);
  const before = await look();
  await press('ArrowDown', ALT);
  const once = await look();
  await press('ArrowDown', ALT);
  const twice = await look();
  check('focus the transcript, Alt+Down twice: the focus is on the second message row and it is in view',
    before.onLog && before.secondInView === false && once.at === 0 && twice.at === 1 && twice.inView === true, { before, once, twice });

  await press('ArrowUp', ALT);
  const back = await look();
  check('… and Alt+Up goes back to the first message row, in view', back.at === 0 && back.inView === true, back);

  await press('End', ALT);
  const last = await look();
  await press('Home', ALT);
  const first = await look();
  check('Alt+End goes to the last message row and Alt+Home to the first, each in view',
    last.at === 39 && last.inView === true && first.at === 0 && first.inView === true, { last, first });

  stub.rows = [];
}
