// Transcript.tsx replays a kept row and offset from app/src/chat/scroll-kept.ts. If the old offset
// cannot fit in the new layout, a clamp must release the restore and let scroll events keep places.
const ROWS = 40;

export async function scrollKeptBounds({ check, precondition, ev, open, base, until, wait, stub, first, second }) {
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
    };
  }, first.session);
  const pick = async (bot, rows) => {
    await ev((name) => [...document.querySelectorAll('.rail-tile')].find((tile) => tile.getAttribute('aria-label').split(', ')[0] === name)?.click(), bot.name);
    await until(async () => { const s = await read(); return s.bot === bot.id && s.rows >= rows; }, 10000, `${bot.name}'s transcript`);
  };
  const scroll = (by) => ev((by) => { document.querySelector('.transcript').scrollTop += by; }, by);

  try {
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await read()).rows === ROWS, 10000, 'the stored replies');
    const initial = await read();
    precondition('the stored replies overflow the transcript, which opens pinned to its end',
      initial.bot === first.id && initial.top > 300 && initial.gap < 2, initial);

    for (const end of [false, true]) {
      await pick(second, 0);
      // Model a place left in an older layout whose requested offset now lies beyond a bound.
      const place = { key: end ? `seq-${ROWS}` : 'seq-1', offset: end ? -1000 : 1000, last: `seq-${ROWS}` };
      await ev(async ([session, place]) => {
        const { keep } = await import('/src/chat/scroll-kept.ts');
        keep(session, place);
      }, [first.session, place]);
      await pick(first, ROWS);
      await wait(400);
      const restored = await read();

      if (end) {
        // The column grows below the viewport, like a reply gaining height after the replay.
        await ev(() => { [...document.querySelectorAll('.transcript [data-key]')].at(-1).style.marginBottom = '400px'; });
        await wait(300);
      }
      const grown = await read();
      await scroll(end ? -180 : 180);
      await wait(300);
      const moved = await read();
      check(`restore clamped at the ${end ? 'end pins as rows grow and' : 'start'} keeps subsequent scrolls`,
        (end ? restored.gap < 2 && grown.gap < 2 && grown.top - restored.top >= 400 && moved.gap > 100
          : restored.top === 0 && moved.top > 100) &&
        moved.kept?.key && (moved.kept.key !== place.key || moved.kept.offset !== place.offset),
        { restored, grown, moved });
    }
  } finally {
    stub.rowsBy.set(first.session, saved);
  }
}
