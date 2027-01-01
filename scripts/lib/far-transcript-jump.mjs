// In reveal.ts and FindBar.tsx, a jump into an unlaid part of Transcript.tsx must keep its
// destination in view after the nearby content-visibility:auto rows expand. The same row made taller than the
// conversation: the jump shows its start, right under the header.
const TARGET = 65;
const HEAD = 60; // the header over the conversation (oneMessage.ts)
const MATCH = 'a particular destination';
const ROWS = 220;
// Let the rows around the setup scroll lay out before measuring the distance to the target.
export const QUIET = { frames: 3, gap: 50, within: 2000 };

/** Whether the last `frames` intervals of `marks` ({t, top, height}, oldest first) held still and came on time. */
export function settled(marks, frames, gap) {
  if (marks.length < frames + 1) return false;
  const last = marks.slice(-(frames + 1));
  return last.every((m, i) => i === 0 || (m.top === last[0].top && m.height === last[0].height && m.t - last[i - 1].t <= gap));
}

// Chrome can cover the whole distance between frames. Give its smooth scroll a real
// halfway stop, then send it on to the original destination in window capture, before
// the trusted wheel reaches the transcript. Hide the extra scrollend and hold the
// reveal's first settle frame, or reveal.ts can land instantly after an 80 ms pause.
export function splitReveal(win, box, show) {
  const scrollTo = box.scrollTo, request = win.requestAnimationFrame, cancel = win.cancelAnimationFrame;
  const jump = { halfway: false, scrolls: [] };
  let settle, wheel, released = false;
  const stop = (event) => {
    if (event.target !== box) return;
    event.stopImmediatePropagation();
    box.removeEventListener('scrollend', stop, { capture: true });
    jump.halfway = true;
  };
  jump.release = () => {
    if (released) return;
    released = true;
    box.removeEventListener('scrollend', stop, { capture: true });
    win.cancelAnimationFrame = cancel;
    delete box.scrollTo;
    if (settle) request.call(win, settle);
  };
  box.addEventListener('scrollend', stop, { capture: true });
  box.scrollTo = function (options) {
    if (wheel?.eventPhase) jump.scrolls.push({ behavior: options.behavior, top: options.top, from: this.scrollTop });
    if (options.behavior !== 'smooth' || jump.scroll) return scrollTo.call(this, options);
    const from = this.scrollTop;
    jump.scroll = { from, top: options.top, behavior: options.behavior };
    jump.resume = (event) => {
      scrollTo.call(this, options);
      wheel = event;
    };
    // centerInTranscript requests its first settle frame immediately after scrollTo.
    // Keep it cancellable. If the app ignores the wheel, it must still get that frame.
    win.requestAnimationFrame = (frame) => {
      win.requestAnimationFrame = request;
      settle = frame;
      return -1;
    };
    win.cancelAnimationFrame = (id) => {
      if (id === -1) settle = null;
      else cancel.call(win, id);
    };
    return scrollTo.call(this, { ...options, top: (from + options.top) / 2 });
  };
  try { show(); }
  catch (error) { jump.release(); throw error; }
  finally { win.requestAnimationFrame = request; }
  return jump;
}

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
  // Reveals the row, and answers whether that jump came to its end: centerInTranscript aborts its scrollend listener then.
  const revealed = async () => {
    await ev(() => {
      const box = document.querySelector('.transcript'), add = box.addEventListener;
      const jump = window.__longJump = { signal: null, cleanup: () => { delete box.addEventListener; delete window.__longJump; } };
      box.addEventListener = function (type, listener, options) {
        if (type === 'scrollend') jump.signal = options?.signal ?? null;
        return add.call(this, type, listener, options);
      };
    });
    try {
      await reveal();
      return await until(() => ev(() => window.__longJump.signal?.aborted === true), 10000, 'the end of the jump').then(() => true, () => false);
    } finally { await ev(() => window.__longJump?.cleanup()); }
  };
  // The row and its first words, from the top of the conversation.
  const start = () => ev((target) => {
    const box = document.querySelector('.transcript'), row = box.querySelector(`[data-key="seq-${target}"]`);
    const from = box.getBoundingClientRect().top, r = row.getBoundingClientRect(), first = row.querySelector('.bubble-text p')?.getBoundingClientRect();
    return {
      room: box.clientHeight, height: r.height, top: r.top - from, focused: document.activeElement === row,
      first: first ? { top: first.top - from, bottom: first.bottom - from } : null,
    };
  }, TARGET);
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

    // Both destinations are in view. Ask in one task so the first outline cannot time out between presses.
    const pair = await ev((target) => {
      const box = document.querySelector('.transcript');
      const show = (seq) => {
        window.dispatchEvent(new CustomEvent('barkbot:reveal', { detail: `seq-${seq}` }));
        return [...box.querySelectorAll('[data-revealed]')].map((row) => row.dataset.key);
      };
      const first = show(target), second = show(target + 1);
      return { first, second, focused: document.activeElement?.dataset.key };
    }, TARGET);
    check('showing a nearby message moves the outline with the focus, leaving only the new destination marked',
      pair.first.length === 1 && pair.first[0] === `seq-${TARGET}` && pair.second.length === 1 && pair.second[0] === `seq-${TARGET + 1}` && pair.focused === pair.second[0], pair);

    // The same row, 50 paragraphs long. fresh() holds that it is out of sight before each jump.
    const short = stub.rows;
    const long = Array.from({ length: 50 }, (_, j) => `Paragraph ${j + 1} of the long reply.`).join('\n\n');
    stub.rows = short.map((row) => (row.seq === TARGET ? { ...row, source_markdown: long } : row));
    for (const [how, value] of [['with reduced motion', 'reduce'], ['with a smooth scroll', 'no-preference']]) {
      await motion(value);
      await fresh();
      const over = await revealed(), at = await start();
      precondition('the reply is taller than the conversation', at.height > at.room, at);
      check(`Show in conversation on a reply taller than the conversation shows its start, right under the header, ${how}`,
        over && at.focused && Math.abs(at.top - HEAD) <= 2 && !!at.first && at.first.top >= HEAD && at.first.bottom <= at.room, { over, at });
    }
    stub.rows = short;

    await fresh();
    // Move off the pinned end and let this setup scroll finish before starting the reveal.
    const gap = await ev(() => new Promise((resolve) => {
      const box = document.querySelector('.transcript');
      box.addEventListener('scrollend', () => resolve(box.scrollHeight - box.scrollTop - box.clientHeight), { once: true });
      box.scrollBy({ top: -2400, behavior: 'instant' });
    }));
    precondition('the reader is away from the pinned end', gap > 1000, { gap });
    await ev(`() => { window.__settled = ${settled}; window.__splitReveal = ${splitReveal}; }`);
    watchingWheel = true;
    const calm = await ev((quiet) => new Promise((resolve) => {
      const box = document.querySelector('.transcript'), marks = [];
      const asked = performance.now();
      const listen = (t) => {
        marks.push({ t, top: box.scrollTop, height: box.scrollHeight });
        if (marks.length > quiet.frames + 1) marks.shift();
        const still = window.__settled(marks, quiet.frames, quiet.gap);
        if (!still && t - asked < quiet.within) return requestAnimationFrame(listen);
        resolve({ still, waited: Math.round(t - asked) });
      };
      requestAnimationFrame(listen);
    }), QUIET);
    const scroll = await ev((target) => {
      const box = document.querySelector('.transcript');
      const row = box.querySelector(`[data-key="seq-${target}"]`);
      const jump = window.__revealWheel = window.__splitReveal(window, box, () => {
        window.dispatchEvent(new CustomEvent('barkbot:reveal', { detail: `seq-${target}` }));
      });
      const revealScroll = jump.scroll;
      jump.sample = () => {
        const b = box.getBoundingClientRect(), r = row.getBoundingClientRect();
        const center = (r.top + r.bottom - b.top - b.bottom) / 2;
        const position = box.scrollTop;
        const inFlight = !!revealScroll && revealScroll.from - position > 100 && position > revealScroll.top + 1 && center < -2;
        return { revealScroll, position, center, inFlight, deltaY: box.scrollHeight,
          point: { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) } };
      };
      const hearWheel = (event) => {
        if (!event.isTrusted || !box.contains(event.target) || !jump.halfway) return;
        jump.resume(event);
        jump.arrival = jump.sample();
      };
      window.addEventListener('wheel', hearWheel, { capture: true, once: true, passive: false });
      jump.cleanup = () => {
        jump.release();
        window.removeEventListener('wheel', hearWheel, true);
        delete window.__revealWheel;
      };
      return revealScroll;
    }, TARGET);
    precondition('the reveal requests a long smooth scroll up', scroll && scroll.from - scroll.top > 200, { scroll, calm });
    await until(() => ev(() => window.__revealWheel.halfway), 3000, 'the smooth scroll to reach its halfway stop');
    const moving = await ev(() => window.__revealWheel.sample());
    precondition('the reveal has moved toward the row and has further to go', moving.inFlight, { moving, calm });
    const wheel = { type: 'mouseWheel', deltaX: 0, deltaY: moving.deltaY, ...moving.point };
    await page.send('Input.dispatchMouseEvent', wheel);
    await until(() => ev(() => !!window.__revealWheel.arrival), 3000, 'the trusted wheel on the transcript');
    const arrival = await ev(() => {
      window.__revealWheel.release();
      return window.__revealWheel.arrival;
    });
    precondition('the first trusted wheel arrives during measurable reveal motion', arrival?.inFlight, { moving, arrival });
    // Chrome can consume the first tick stopping an active scroll. Continue the gesture and
    // count a cancellation only during the first tick's dispatch.
    await page.send('Input.dispatchMouseEvent', wheel);
    await wait(1100);
    const interrupted = await read();
    const scrolls = await ev(() => window.__revealWheel.scrolls);
    const canceled = scrolls.some(({ behavior, from, top }) => behavior === 'instant' && Math.abs(from - top) < 1);
    check('a wheel toward the end during a reveal lets the reader scroll there',
      canceled && interrupted.focused && interrupted.center < -2 && interrupted.gap < 2, { moving, arrival, scrolls, interrupted });
  } finally {
    if (watchingWheel) await ev(() => {
      window.__revealWheel?.cleanup();
      delete window.__settled;
      delete window.__splitReveal;
    }).catch(() => {});
    await motion('').catch(() => {});
    stub.rows = saved;
  }
}
