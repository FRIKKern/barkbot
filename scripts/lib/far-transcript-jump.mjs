// In reveal.ts and FindBar.tsx, a jump into an unlaid part of Transcript.tsx must keep its
// destination in view after the nearby content-visibility:auto rows expand. The same row made taller than the
// conversation: the jump shows its start, right under the header.
const TARGET = 65;
const HEAD = 60; // the header over the conversation (oneMessage.ts)
const MATCH = 'a particular destination';
const ROWS = 220;
// The wheel case reveals only once the transcript is quiet: the same scroll position and height for
// QUIET.frames frames in a row, each within QUIET.gap ms of the one before. Right after the page opens
// and the setup scroll, rows near the new view are still laying out. A reveal started then can wait
// longer than reveal.ts's 80 ms pause for its first frame. reveal.ts can then read the scroll as
// stopped and land it with one instant jump, so no frame shows the motion the wheel must meet. Every
// logged miss fits this: the row already centered at the deadline (a FLAKY precondition on gate-a, a
// red on #995). QUIET.within bounds the wait. A transcript that does not quiet in time is revealed
// anyway, as before, and the attempt's `calm` says so.
export const QUIET = { frames: 3, gap: 50, within: 2000 };

/** Whether the last `frames` intervals of `marks` ({t, top, height}, oldest first) held still and came on time. */
export function settled(marks, frames, gap) {
  if (marks.length < frames + 1) return false;
  const last = marks.slice(-(frames + 1));
  return last.every((m, i) => i === 0 || (m.top === last[0].top && m.height === last[0].height && m.t - last[i - 1].t <= gap));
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

    // A frame can finish while DevTools is delivering the wheel. Only retry missed setups.
    let last;
    const tries = [];
    for (let attempt = 0; attempt < 3; attempt++) {
      await fresh();
      // Move off the pinned end and let this setup scroll finish before starting the reveal.
      const gap = await ev(() => new Promise((resolve) => {
        const box = document.querySelector('.transcript');
        box.addEventListener('scrollend', () => resolve(box.scrollHeight - box.scrollTop - box.clientHeight), { once: true });
        box.scrollBy({ top: -2400, behavior: 'instant' });
      }));
      precondition('the reader is away from the pinned end', gap > 1000, { gap });
      await ev(`() => { window.__settled = ${settled}; }`);
      watchingWheel = true;
      const moving = await ev((target, quiet) => new Promise((resolve) => {
        const box = document.querySelector('.transcript');
        const row = box.querySelector(`[data-key="seq-${target}"]`);
        const nativeScrollTo = box.scrollTo;
        let revealScroll, wheel;
        const scrolls = [], early = [];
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
        const begin = (calm) => {
          // Sample before the browser applies the wheel's default scroll.
          window.addEventListener('wheel', hearWheel, { capture: true, once: true, passive: false });
          const began = performance.now();
          box.scrollTo = function (options) {
            const call = { behavior: options.behavior, top: options.top, from: this.scrollTop };
            if (call.behavior === 'smooth') revealScroll ??= call;
            if (wheel?.eventPhase) scrolls.push(call);
            else if (!wheel && early.length < 6) early.push({ ...call, at: Math.round(performance.now() - began) });
            return nativeScrollTo.call(this, options);
          };
          window.__revealWheel = { scrolls, cleanup: () => {
            window.removeEventListener('wheel', hearWheel, true);
            delete box.scrollTo;
            delete window.__revealWheel;
            delete window.__settled;
          } };

          window.dispatchEvent(new CustomEvent('barkbot:reveal', { detail: `seq-${target}` }));
          // Take the first frame with progress and size the wheel to reach the end from any frame.
          // The frame count, the slowest frame and the scroll calls before the wheel say why none had progress.
          const deadline = began + 1500;
          let frames = 0, slowest = 0, previous = began;
          const frame = (t) => {
            frames++;
            slowest = Math.max(slowest, t - previous);
            previous = t;
            const progress = sample();
            if (!progress.inFlight && performance.now() < deadline) return requestAnimationFrame(frame);
            resolve({ ...progress, deltaY: box.scrollHeight, calm, frames, slowest: Math.round(slowest), early });
          };
          requestAnimationFrame(frame);
        };
        // Wait for a quiet transcript (QUIET), then reveal in a task of its own, as a click would.
        const marks = [];
        const asked = performance.now();
        const listen = (t) => {
          marks.push({ t, top: box.scrollTop, height: box.scrollHeight });
          if (marks.length > quiet.frames + 1) marks.shift();
          const still = window.__settled(marks, quiet.frames, quiet.gap);
          if (!still && t - asked < quiet.within) return requestAnimationFrame(listen);
          setTimeout(() => begin({ still, waited: Math.round(t - asked) }));
        };
        requestAnimationFrame(listen);
      }), TARGET, QUIET);
      last = { moving };
      tries.push(moving.inFlight ? 'moving' : 'no frame in reveal motion');
      if (!moving.inFlight) continue;
      const wheel = { type: 'mouseWheel', deltaX: 0, deltaY: moving.deltaY, ...moving.point };
      await page.send('Input.dispatchMouseEvent', wheel);
      const arrival = await ev(() => new Promise((resolve) => requestAnimationFrame(() => resolve(window.__revealWheel.arrival))));
      last = { moving, arrival };
      if (!arrival?.inFlight) { tries[tries.length - 1] = 'the wheel arrived after the reveal motion'; continue; }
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
    precondition('the first trusted wheel arrives during measurable reveal motion', false, { tries, ...last });
  } finally {
    if (watchingWheel) await ev(() => window.__revealWheel?.cleanup()).catch(() => {});
    await motion('').catch(() => {});
    stub.rows = saved;
  }
}
