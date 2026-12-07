// In reveal.ts and FindBar.tsx, a jump into an unlaid part of Transcript.tsx must keep its
// destination in view after the nearby content-visibility:auto rows expand.
const TARGET = 65;
const MATCH = 'a particular destination';
const ROWS = 220;

export async function farTranscriptJump({ check, precondition, ev, open, base, until, wait, stub, page }) {
  const saved = stub.rows;
  const motion = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  const read = () => ev((target) => {
    const box = document.querySelector('.transcript');
    const row = box.querySelector(`[data-key="seq-${target}"]`);
    const r = row?.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    return {
      rows: box.querySelectorAll('[data-key]').length,
      skipped: row?.previousElementSibling?.querySelector('.bubble-text')?.checkVisibility({ contentVisibilityAuto: true }) === false,
      top: r && Math.round(r.top - b.top),
      center: r && Math.round((r.top + r.bottom - b.top - b.bottom) / 2),
      gap: box.scrollHeight - box.scrollTop - box.clientHeight,
      focused: document.activeElement === row,
      count: document.querySelector('.find-count')?.textContent,
    };
  }, TARGET);
  const fresh = async () => {
    await open(`${base}/`);
    await until(async () => (await read()).rows === ROWS, 10000, 'the long transcript');
    const before = await read();
    precondition('the target is above the viewport next to a skipped row in a transcript at its end',
      before.top < 0 && before.skipped && before.gap < 2, before);
    // Disable Chrome's scroll anchor so the check measures the app's alignment.
    await ev(() => { document.querySelector('.transcript').style.overflowAnchor = 'none'; });
  };
  const reveal = () => ev((target) => window.dispatchEvent(new CustomEvent('barkbot:reveal', { detail: `seq-${target}` })), TARGET);
  stub.rows = Array.from({ length: ROWS }, (_, i) => {
    const seq = i + 1;
    const source_markdown = seq === TARGET ? MATCH : seq >= TARGET - 12 && seq < TARGET
      ? Array.from({ length: 18 }, (_, j) => `Paragraph ${j + 1} of reply ${seq}.`).join('\n\n')
      : `Message ${seq}.`;
    return { seq, role: 'assistant', source_markdown };
  });

  try {
    await motion('reduce');
    await fresh();
    await reveal();
    await wait(500);
    const shown = await read();
    check('Show in conversation stays centered after the skipped neighbors lay out, with the row focused',
      shown.focused && !shown.skipped && Math.abs(shown.center) <= 2, shown);

    await fresh();
    const modifiers = await ev(() => /Mac|iPhone|iPad/.test(navigator.platform)) ? 4 : 2;
    const f = { key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers };
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...f });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...f });
    await until(() => ev(() => document.activeElement?.classList.contains('find-field')), 3000, 'the find field');
    await page.send('Input.insertText', { text: MATCH });
    await until(async () => (await read()).count === '1 of 1', 3000, 'the match');
    await wait(500);
    const found = await read();
    check('Find stays on the centered match after the skipped neighbors lay out',
      found.count === '1 of 1' && !found.skipped && Math.abs(found.center) <= 2, found);

    await motion('no-preference');
    await fresh();
    await reveal();
    await until(async () => Math.abs((await read()).center) <= 2, 3000, 'the smooth reveal to center the row').catch(() => {});
    await wait(250);
    const smooth = await read();
    check('a smooth reveal also stays centered after the skipped neighbors lay out',
      smooth.focused && !smooth.skipped && Math.abs(smooth.center) <= 2, smooth);

    await fresh();
    const point = await ev(() => {
      const { x, y, width, height } = document.querySelector('.transcript').getBoundingClientRect();
      return { x: Math.round(x + width / 2), y: Math.round(y + height / 2) };
    });
    await reveal();
    await until(async () => (await read()).gap > 100, 1500, 'the smooth reveal to start');
    const moving = await read();
    await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', ...point, deltaX: 0, deltaY: 1200 });
    await wait(1100);
    const interrupted = await read();
    check('a wheel toward the end during a reveal lets the reader scroll there',
      moving.top < -500 && interrupted.top < -500 && interrupted.gap < moving.gap + 200, { moving, interrupted });
  } finally {
    await motion('').catch(() => {});
    stub.rows = saved;
  }
}
