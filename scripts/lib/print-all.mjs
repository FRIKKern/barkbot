// Printing the conversation (convo.css @media print): thirty stored rows print whole. Emulating print
// media, the transcript is as tall as its scroll height (no scroll box), the rail, the composer and
// the header are display none, and a bubble's words are dark on a light background.
// Control: on screen the transcript is a scroll box within the window's height.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside Share).
export async function printAll({ check, precondition, ev, open, base, until, wait, stub, page }) {
  const media = (m) => page.send('Emulation.setEmulatedMedia', { media: m, features: [] });
  const read = () => ev(() => {
    const el = document.querySelector('.convo > .transcript');
    const b = document.querySelector('.bubble');
    if (!el || !b) return null;
    const none = (sel) => { const e = document.querySelector(sel); return !e || getComputedStyle(e).display === 'none'; };
    // Each colour as [r, g, b, a]; the bubble's background laid over the page's.
    const rgba = (c) => { const n = (c.match(/[\d.]+/g) ?? []).map(Number); return [n[0] ?? 0, n[1] ?? 0, n[2] ?? 0, n.length > 3 ? n[3] : 1]; };
    const lum = ([r, g, bl]) => (0.2126 * r + 0.7152 * g + 0.0722 * bl) / 255;
    const page = rgba(getComputedStyle(document.body).backgroundColor);
    const fill = rgba(getComputedStyle(b).backgroundColor);
    const under = page.slice(0, 3).map((v, i) => fill[i] * fill[3] + v * (1 - fill[3]));
    return {
      print: matchMedia('print').matches, bubbles: document.querySelectorAll('.bubble').length,
      height: el.clientHeight, scroll: el.scrollHeight, window: innerHeight,
      rail: none('.rail'), composer: none('.convo > .composer-wrap'), header: none('.convo-head'),
      ink: lum(rgba(getComputedStyle(b).color)), paper: lum(page), behind: lum(under),
    };
  });

  stub.rows = Array.from({ length: 30 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Printed row ${i + 1}: words enough to wrap the column at least once, so thirty of them overflow the transcript by far.` }));
  try {
    await media('');
    await open(`${base}/`);
    await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) >= 30, 30000, 'the stored rows').catch(() => {});
    await wait(300);
    const screen = await read();
    precondition('thirty stored rows are on the page', !!screen && screen.bubbles >= 30 && !screen.print, screen);
    check('control: on screen the transcript is a scroll box within the window, its rows overflowing it',
      !!screen && screen.height <= screen.window && screen.scroll > screen.height + 400 && !screen.rail && !screen.composer, screen);

    await media('print');
    await wait(200);
    const printed = await read();
    precondition('print media is emulated', !!printed && printed.print, printed);
    check("printing thirty stored rows: the transcript is its full scroll height, the rail, composer and header are display none, and a bubble's words are dark on a light background",
      !!printed && printed.bubbles >= 30 && printed.height > printed.window && printed.height >= printed.scroll - 1
        && printed.rail && printed.composer && printed.header
        && printed.ink < 0.3 && printed.paper > 0.8 && printed.behind > 0.8, printed);
  } finally {
    await media('');
    stub.rows = [];
  }
}
