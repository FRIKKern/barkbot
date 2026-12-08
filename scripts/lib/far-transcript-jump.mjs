// In reveal.ts and FindBar.tsx, a jump into an unlaid part of Transcript.tsx must keep its
// destination in view after the nearby content-visibility:auto rows expand.
const TARGET = 65;
const MATCH = 'a particular destination';
const ROWS = 220;

export async function farTranscriptJump({ check, precondition, ev, open, base, until, wait, stub, page }) {
  const saved = stub.rows;
  let watchingWheel = false;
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

    // A frame can finish while DevTools is delivering the wheel. Only retry missed setups.
    let last;
    for (let attempt = 0; attempt < 3; attempt++) {
      await fresh();
      // Move off the pinned end and let this setup scroll finish before starting the reveal.
      const gap = await ev(() => new Promise((resolve) => {
        const box = document.querySelector('.transcript');
        box.addEventListener('scrollend', () => resolve(box.scrollHeight - box.scrollTop - box.clientHeight), { once: true });
        box.scrollBy({ top: -2400, behavior: 'instant' });
      }));
      precondition('the reader is away from the pinned end', gap > 1000, { gap });
      watchingWheel = true;
      const moving = await ev((target) => new Promise((resolve) => {
        const box = document.querySelector('.transcript');
        const row = box.querySelector(`[data-key="seq-${target}"]`);
        const nativeScrollTo = box.scrollTo;
        let revealScroll, wheel;
        const scrolls = [];
        const sample = () => {
          const b = box.getBoundingClientRect(), r = row.getBoundingClientRect();
          const center = (r.top + r.bottom - b.top - b.bottom) / 2;
          const position = box.scrollTop;
          const inFlight = !!revealScroll && revealScroll.from - position > 100 && position > revealScroll.top + 1 && center < -2;
          return { revealScroll, position, center, inFlight, point: { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) } };
        };
        const hearWheel = (event) => {
          if (!event.isTrusted || !box.contains(event.target)) return;
          wheel = event;
          window.__revealWheel.arrival = sample();
        };
        // Sample before the browser applies the wheel's default scroll.
        window.addEventListener('wheel', hearWheel, { capture: true, once: true, passive: false });
        box.scrollTo = function (options) {
          const call = { behavior: options.behavior, top: options.top, from: this.scrollTop };
          if (call.behavior === 'smooth') revealScroll ??= call;
          if (wheel?.eventPhase) scrolls.push(call);
          return nativeScrollTo.call(this, options);
        };
        window.__revealWheel = { scrolls, cleanup: () => {
          window.removeEventListener('wheel', hearWheel, true);
          delete box.scrollTo;
          delete window.__revealWheel;
        } };

        window.dispatchEvent(new CustomEvent('barkbot:reveal', { detail: `seq-${target}` }));
        // Take the first frame with progress and size the wheel to reach the end from any frame.
        const deadline = performance.now() + 1500;
        const frame = () => {
          const progress = sample();
          if (!progress.inFlight && performance.now() < deadline) return requestAnimationFrame(frame);
          resolve({ ...progress, deltaY: box.scrollHeight });
        };
        requestAnimationFrame(frame);
      }), TARGET);
      last = { moving };
      if (!moving.inFlight) continue;
      const wheel = { type: 'mouseWheel', deltaX: 0, deltaY: moving.deltaY, ...moving.point };
      await page.send('Input.dispatchMouseEvent', wheel);
      const arrival = await ev(() => new Promise((resolve) => requestAnimationFrame(() => resolve(window.__revealWheel.arrival))));
      last = { moving, arrival };
      if (!arrival?.inFlight) continue;
      // Chrome can consume the first tick stopping an active scroll. Continue the gesture and
      // count a cancellation only during the first tick's dispatch.
      await page.send('Input.dispatchMouseEvent', wheel);
      await wait(1100);
      const interrupted = await read();
      const scrolls = await ev(() => window.__revealWheel.scrolls);
      const canceled = scrolls.some(({ behavior, from, top }) => behavior === 'instant' && Math.abs(from - top) < 1);
      check('a wheel toward the end during a reveal lets the reader scroll there',
        canceled && interrupted.focused && interrupted.center < -2 && interrupted.gap < 2, { moving, arrival, scrolls, interrupted });
      return;
    }
    precondition('the first trusted wheel arrives during measurable reveal motion', false, last);
  } finally {
    if (watchingWheel) await ev(() => window.__revealWheel?.cleanup()).catch(() => {});
    await motion('').catch(() => {});
    stub.rows = saved;
  }
}
