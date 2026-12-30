// Transcript.tsx replays a kept row and offset from app/src/chat/scroll-kept.ts. If the old offset
// cannot fit in the new layout, a clamp must release the restore and let scroll events keep places.
const ROWS = 40;

export async function scrollKeptBounds({ check, precondition, ev, open, base, until, stub, first, second }) {
  const saved = stub.rowsBy.get(first.session);
  stub.rowsBy.set(first.session, Array.from({ length: ROWS }, (_, i) => ({
    seq: i + 1, role: 'assistant', source_markdown: `Stored reply ${i + 1}.`,
  })));
  const read = () => ev(async (session) => {
    const { keptAt } = await import('/src/chat/scroll-kept.ts');
    const box = document.querySelector('.transcript');
    return {
      bot: box.dataset.botId,
      rows: box.querySelectorAll('[data-key]').length,
      top: box.scrollTop,
      gap: box.scrollHeight - box.scrollTop - box.clientHeight,
      kept: keptAt(session),
      jump: !!document.querySelector('.jump-latest'),
      hasOtherRows: box.querySelectorAll('.bubble').length === 2 && !box.querySelector('.file-card') &&
        !box.textContent.includes(' line 40.') && box.textContent.includes('bananas please') && box.textContent.includes('Here are the bananas.'),
    };
  }, first.session);
  const pick = async (bot, firstRows) => {
    const from = bot === first ? second : first;
    await ev(([id, name, count]) => {
      const tile = [...document.querySelectorAll('.rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === name);
      const box = document.querySelector('.transcript');
      if (!tile || box?.dataset.botId !== id || box.querySelectorAll('[data-key]').length !== count) throw new Error(`Cannot switch from ${id} to ${name}`);
      tile.click();
    }, [from.id, bot.name, from === first ? firstRows : 2]);
    await until(async () => {
      const s = await read();
      return s.bot === bot.id && (bot === second ? s.rows === 2 && s.hasOtherRows && !s.jump : s.rows === firstRows);
    }, 15000, `${bot.name}'s own transcript`);
    // Transcript realigns on the second frame after the stored rows arrive.
    if (bot === first) await ev(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))));
  };
  const scroll = (by) => ev((by) => { document.querySelector('.transcript').scrollTop += by; }, by);

  try {
    await open(`${base}/?bot=${first.id}`);
    await until(async () => {
      const s = await read();
      return s.bot === first.id && s.rows === ROWS && s.top > 300 && s.gap < 2 && !s.kept && !s.jump;
    }, 10000, 'the stored replies pinned to the end');
    const initial = await read();
    precondition('the stored replies overflow the transcript, which opens pinned to its end',
      initial.bot === first.id && initial.top > 300 && initial.gap < 2, initial);

    for (const end of [false, true]) {
      await pick(second, ROWS);
      // Model a place left in an older layout whose requested offset now lies beyond a bound.
      const place = { key: end ? `seq-${ROWS}` : 'seq-1', offset: end ? -1000 : 1000, last: `seq-${ROWS}` };
      await ev(async ([session, place]) => {
        const { keep } = await import('/src/chat/scroll-kept.ts');
        keep(session, place);
      }, [first.session, place]);
      const away = await read();
      precondition('only the other conversation is in view and the old offset is stored',
        away.bot === second.id && away.hasOtherRows && !away.jump && away.kept?.key === place.key && away.kept.offset === place.offset, away);
      await pick(first, ROWS);
      await until(async () => {
        const s = await read();
        return end ? s.gap < 2 && !s.jump : s.top === 0 && s.jump;
      }, 10000, 'the restored scroll bound');
      const restored = await read();

      let margin;
      try {
        if (end) {
          // The column grows below the viewport, like a reply gaining height after the replay.
          margin = await ev(() => {
            const row = [...document.querySelectorAll('.transcript [data-key]')].at(-1);
            const was = row.style.marginBottom;
            row.style.marginBottom = '400px';
            return was;
          });
          await until(async () => {
            const s = await read();
            return s.gap < 2 && s.top - restored.top >= 400;
          }, 10000, 'the end following the taller reply');
        }
        const grown = await read();
        await scroll(end ? -180 : 180);
        const changed = (s) => s.kept?.key && (s.kept.key !== grown.kept?.key || s.kept.offset !== grown.kept?.offset);
        await until(async () => {
          const s = await read();
          return changed(s) && s.jump && (end ? s.gap > 100 : s.top > 100);
        }, 10000, 'a fresh place after leaving the bound');
        const moved = await read();
        check(`restore clamped at the ${end ? 'end pins as rows grow and' : 'start'} keeps subsequent scrolls`,
          (end ? restored.gap < 2 && grown.gap < 2 && grown.top - restored.top >= 400 && moved.gap > 100
            : restored.top === 0 && moved.top > 100) &&
          changed(moved) && (moved.kept.key !== place.key || moved.kept.offset !== place.offset),
          { restored, grown, moved });
      } finally {
        if (margin !== undefined) await ev((was) => { [...document.querySelectorAll('.transcript [data-key]')].at(-1).style.marginBottom = was; }, margin);
      }
    }

    // One long last message with a file. Controls: plain words, two files before another message, and the end.
    const file = (id) => ({ id: id.repeat(64), name: `${id}.txt`, media_type: 'text/plain', byte_size: 7 });
    const long = (seq) => Array.from({ length: 180 }, (_, j) => `Message ${seq} line ${j + 1}.`).join('\n');
    stub.rowsBy.set(first.session, [[], [file('a'), file('b')], [file('c')]].map((attachments, i) => ({
      seq: i + 1, role: 'user', attachments, source_markdown: long(i + 1),
    })));
    const line = (seq, number = 40) => ev(([seq, number]) => {
      const box = document.querySelector('.transcript');
      const row = box.querySelector(`[data-key="seq-${seq}"]`);
      const words = row?.matches('.turn-attached') ? row.nextElementSibling : row;
      // A bubble slides in by 12 px. Far rows don't animate. Don't lay out skipped words by measuring a Range in them.
      const far = row?.matches('.far') && words?.matches('.far');
      if (!far && box.getAnimations({ subtree: true }).some((a) => a.animationName === 'bubble-in' && a.playState !== 'finished')) return null;
      if (far && !words.querySelector('.bubble-text')?.checkVisibility({ contentVisibilityAuto: true })) return null;
      const text = words?.querySelector('.bubble-text p')?.firstChild;
      const label = `Message ${seq} line ${number}.`, start = text?.nodeValue?.indexOf(label) ?? -1;
      if (start < 0) return null;
      const range = document.createRange();
      range.setStart(text, start);
      range.setEnd(text, start + label.length);
      const top = box.getBoundingClientRect().top, at = row.getBoundingClientRect();
      const next = box.querySelector(`[data-key="seq-${seq + 1}"]`), rect = next?.getBoundingClientRect();
      return { y: range.getBoundingClientRect().top - top, files: row.querySelectorAll('.file-card').length, far,
        next: rect && rect.top - top, nextBottom: rect && rect.bottom - top, height: box.clientHeight,
        nextVisible: far && next?.querySelector('.bubble-text')?.checkVisibility({ contentVisibilityAuto: true }) &&
          next.querySelector('.bubble-text').textContent === 'Short message 11.',
        offset: at.top - top, bottom: at.bottom - top, gap: box.scrollHeight - box.clientHeight - box.scrollTop,
        jump: !!document.querySelector('button[aria-label="Jump to latest"]')?.getClientRects().length,
        rows: box.querySelectorAll('[data-key]').length, bot: box.dataset.botId };
    }, [seq, number]);
    const atEnd = (s) => s?.bot === first.id && s.rows === 3 && s.files === 1 && s.gap < 2 && !s.jump && s.y < -400;
    const switchBack = async (rows, kept) => {
      await pick(second, rows);
      const other = await read();
      precondition('the other conversation has replaced the measured lines and the saved place is unchanged',
        other.bot === second.id && other.rows === 2 && other.hasOtherRows && !other.jump &&
        other.kept?.key === kept?.key && other.kept?.offset === kept?.offset, other);
      await pick(first, rows);
    };
    await open(`${base}/?bot=${first.id}`);
    for (const [seq, count] of [[1, 0], [2, 2], [3, 1]]) {
      await until(async () => atEnd(await line(3)) && !(await read()).kept, 15000, 'the end with no saved place or Jump to latest');
      const before = await line(seq);
      precondition(`message ${seq} has ${count} files and line 40 is out of view`, before?.bot === first.id &&
        before.rows === 3 && before.files === count && before.y < -400 && before.gap < 2 && !before.jump, before);
      await scroll(before.y - 100);
      const here = (s) => s?.bot === first.id && s.rows === 3 && s.files === count && s.jump && s.gap > 400 &&
        Math.abs(s.y - 100) < 2 && (!count || s.bottom < 0);
      await until(async () => here(await line(seq)), 10000, `line 40 of message ${seq} with Jump to latest`);
      const left = await line(seq), { kept } = await read();
      precondition(`message ${seq} still shows line 40 before switching`, here(left), left);
      await switchBack(3, kept);
      // With no saved place the old page opens at the end. Report that result alongside the missing key.
      await until(async () => here(await line(seq)) || (!kept && atEnd(await line(3))), 10000, `message ${seq} after switching back`);
      const back = await line(seq);
      check(`message ${seq} (${count} files) returns to line 40 with Jump to latest`,
        here(left) && here(back) && Math.abs(back.y - left.y) < 2 &&
        (seq !== 3 || (kept?.key === 'seq-3' && Math.abs(kept.offset - left.offset) < 1)), { left, kept, back });

      if (seq < 3) await scroll(back.gap);
      if (seq === 2) {
        await until(async () => atEnd(await line(3)) && !(await read()).kept, 10000, 'the end with the previous place cleared');
        await switchBack(3, null);
        await until(async () => atEnd(await line(3)) && !(await read()).kept, 10000, 'the end after switching back');
        const end = await line(3);
        check('left at the end under a file, the conversation reopens there without Jump to latest', atEnd(end), end);
      }
    }

    // At the last lines of an early message with a file, the next row is on screen. Its top survives replay even
    // when the browser starts with only a single line reserved for the file's words (.far).
    const total = 130;
    stub.rowsBy.set(first.session, Array.from({ length: total }, (_, i) => ({
      seq: i + 1, role: 'user', source_markdown: i === 9 ? long(10) : `Short message ${i + 1}.`,
      attachments: i === 9 ? [file('d')] : [],
    })));
    await open(`${base}/?bot=${first.id}`);
    await until(async () => {
      const s = await read();
      return s.bot === first.id && s.rows === total && s.gap < 2 && s.top > 3000 && !s.kept && !s.jump;
    }, 15000, 'all 130 messages pinned to the end without a saved place');
    // Bring the file into view first so the browser draws its words at their actual height.
    await ev(() => {
      const box = document.querySelector('.transcript'), file = box.querySelector('[data-key="seq-10"].turn-attached.far');
      box.scrollTop += file.getBoundingClientRect().top - box.getBoundingClientRect().top - 120;
      // Let go of the end before layout changes the height of the column.
      box.dispatchEvent(new Event('scroll'));
    });
    const tail = () => line(10, 177);
    await until(async () => {
      const s = await tail();
      return s?.far && s.files === 1 && s.jump && s.offset > 0 && s.bottom < s.height && s.y > s.height;
    }, 10000, 'file 10 in view and its last lines still below the window');
    const start = await tail(), prior = await read();
    precondition('at the file, the last lines and message 11 are below the window and an earlier row is saved',
      /^seq-[1-9]$/.test(prior.kept?.key) && start.y > start.height && start.next > start.height, { start, prior });
    await scroll(start.y - 100);
    const together = (s) => s?.bot === first.id && s.rows === total && s.far && s.files === 1 && s.bottom < 0 &&
      Math.abs(s.y - 100) < 2 && s.nextVisible && s.next > s.y && s.nextBottom > s.next &&
      s.nextBottom < s.height && s.jump && s.gap > 400;
    await until(async () => {
      const s = await tail(), { kept } = await read();
      return together(s) && kept?.key && kept.key !== prior.kept.key;
    }, 10000, 'line 177 beside message 11 with a fresh saved place');
    const left = await tail(), { kept } = await read();
    precondition('the last lines of message 10 and message 11 are still visible before switching', together(left), left);
    await switchBack(total, kept);
    // A wrong key fails even if a particular replay lays out the whole message in time.
    await until(async () => (await read()).jump && (kept.key !== 'seq-11' || together(await tail())),
      10000, 'Jump to latest and the saved lines after replaying all 130 messages');
    const back = await tail();
    check('the early file keeps message 11 as its anchor and both return to the same lines',
      kept?.key === 'seq-11' && Math.abs(kept.offset - left.next) < 1 && together(back) &&
      Math.abs(back.y - left.y) < 2 && Math.abs(back.next - left.next) < 2, { left, kept, back });
  } finally {
    stub.rowsBy.set(first.session, saved);
    await ev(async (session) => {
      const { keep } = await import('/src/chat/scroll-kept.ts');
      keep(session, null);
    }, first.session);
  }
}
