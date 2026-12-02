// A long bot name in the conversation's pill stops short of Share, with the same room on its left,
// and ends in an ellipsis (app/src/styles/convo.css .bot-pill max-width, the name span's overflow);
// the full name stays the heading's text and its title. Before, the pill had no width limit and a
// 120-character name ran under Share and past both edges of the column. Control: a bot named Ada
// draws its pill at today's width: its own, short of the limit, with nothing cut.
// `show(name)` loads the live page with the open bot named `name`.
export async function pillLongName({ check, precondition, ev, wait, page, show }) {
  const look = () => ev(() => {
    const box = (el) => { const r = el?.getBoundingClientRect(); return r ? { left: r.left, right: r.right, width: r.width } : null; };
    const span = document.querySelector('.bot-pill [role=heading]');
    return {
      pill: box(document.querySelector('.bot-pill')), share: box(document.querySelector('.convo-head .share')), column: box(document.querySelector('main.convo')),
      max: (() => {
        // max-width comes back as its calc() (a percentage of the header), not in px: lay a probe that
        // wide in the pill's place and read its box.
        const pill = document.querySelector('.bot-pill');
        const m = pill && getComputedStyle(pill).maxWidth;
        if (!m || m === 'none') return null;
        const probe = document.createElement('div');
        probe.style.cssText = 'position:absolute;visibility:hidden;height:0;padding:0;border:0';
        probe.style.width = m;
        pill.parentElement.append(probe);
        const w = probe.getBoundingClientRect().width;
        probe.remove();
        return w || null;
      })(),
      text: span?.textContent ?? null, title: span?.getAttribute('title') ?? null, scroll: span?.scrollWidth ?? 0, client: span?.clientWidth ?? 0,
    };
  });
  const LONG = 'A'.repeat(20) + ' ' + 'Very long bot name that keeps going '.repeat(3).trim() + ' ' + 'z'.repeat(120);
  const long = LONG.slice(0, 120);
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 0, mobile: false });
    await show('Ada'); await wait(150);
    const short = await look();
    precondition('the live page shows a bot named Ada with its pill, Share and the column', short.text === 'Ada' && !!short.pill && !!short.share && !!short.column, short);
    check('control: a bot named Ada shows its pill at today\'s width, short of the limit, and its name is not cut', short.max !== null && short.pill.width < short.max - 1 && short.scroll <= short.client, short);

    await show(long); await wait(150);
    const got = await look();
    precondition('the live page shows a bot named with 120 characters', long.length === 120 && got.text === long && !!got.pill && !!got.share && !!got.column, { ...got, want: long.length });
    check('a bot named with 120 characters: its pill\'s box ends left of Share\'s box and inside the column, the name span is cut (scrollWidth over clientWidth), and the full name stays its text and title',
      got.pill.right < got.share.left && got.pill.left >= got.column.left && got.pill.right <= got.column.right && got.scroll > got.client && got.title === long, got);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
