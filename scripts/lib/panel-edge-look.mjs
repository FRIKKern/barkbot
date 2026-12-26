// The panel's left edge (details.css .details-edge): a line 1 wide, 31 on the page's 18 at rest and 68 under the pointer,
// and nothing beside it, as Grok Bot 1.11.1 draws it (pictures h-rest and h-paneledge, x 722, 22 December 2026). It was
// drawn under the panel's own ground, so at rest there was none, and 138 and 2 wide under the pointer. In Light by the
// same relations. Read from the screen. The keyboard's blue line there is keyboard-ring.mjs's.
// Control: the pointer off it again, the line is as at rest.
// With the pointer over the conversation its scroll bar (convo-bar.mjs) stands beside the line, on 1.11.1 too: in h-rest it is
// 27 from x 715 to 720, then 18, then the line. So at rest the pointer is in the window's corner, where no bar is drawn, and
// then over the conversation: the line is the same, 1 of the page is left between the two, and only the bar is beside it.
import { drawn, near } from './drawn.mjs';

export async function panelEdgeLook({ check, precondition, ev, open, base, until, wait, windowFocus, page }) {
  const pixels = drawn(page, ev), move = async (x, y) => { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await wait(350); };
  const left = () => ev(() => { const r = document.querySelector('.app[data-panel=open] aside.details')?.getBoundingClientRect(); return r?.width ? { x: r.left, bottom: r.bottom, window: innerHeight } : null; });
  const barNow = () => ev(() => { const b = document.querySelector('.convo-bar'), r = b?.getBoundingClientRect(); return r?.height && getComputedStyle(b).visibility === 'visible' ? { top: r.top, bottom: r.bottom, right: r.right } : null; });
  // Two px before the line, the line, two after: beside the header, halfway down and 20 over the window's foot. Then where the
  // line itself is missing or another colour, on every px from the top to the foot: it is whole on 1.11.1, 0 to 759. The
  // headless window is lower than the 760 it is started with, so the foot is measured, not taken as given.
  const look = async ({ x, bottom }) => { const at = [], ys = [90, Math.round(bottom / 2), Math.floor(bottom) - 20]; for (const y of ys) at.push((await pixels(x - 2, y, 5, 1))[0]); return { at, ys, line: (await pixels(x, 0, 1, bottom)).map((l) => l[0]) }; };
  const gaps = ({ line }, want) => line.flatMap((p, y) => (near(p, want, 1) ? [] : [y]));
  // `beside`: what the outermost px, 2 before the line, is to be at a height. The page, but where the scroll bar stands.
  const is = (l, page0, line, beside = () => page0) => l.line.length > 300 && gaps(l, line).length === 0 && l.at.every((r, n) => near(r[2], line, 1) && near(r[0], beside(l.ys[n]), 1) && [1, 3, 4].every((i) => near(r[i], page0, 1)));
  try {
    await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
    await until(async () => !!(await left()), 15000, 'the oracle scene with its panel').catch(() => {});
    const edge = await left(), x = edge?.x;
    precondition('the oracle scene shows the panel, its left edge on a whole pixel, down to the foot of the window', !!edge && Number.isInteger(x) && edge.bottom === edge.window && edge.window > 300, edge);
    for (const [theme, page0, line, lit, grey] of [['dark', 18, 31, 68, 27], ['light', 255, 241, 203, 246]]) {
      if (theme === 'light') await ev(() => document.documentElement.setAttribute('data-theme', 'light'));
      await move(1, 1);
      const rest = await look(edge);
      await move(x + 3, 300);
      const on = await look(edge);
      await move(1, 1);
      const off = await look(edge);
      check(`${theme}: the panel's edge is a line of ${line}, 1 wide, at rest; ${lit}, still 1 wide, under the pointer; and ${line} again after it; whole from the top of the window to its foot`, is(rest, page0, line) && is(on, page0, lit) && is(off, page0, line), { window: edge.window, gaps: [gaps(rest, line), gaps(on, lit), gaps(off, line)].map((g) => ({ n: g.length, first: g[0], last: g.at(-1) })), rest: rest.at, on: on.at, off: off.at });
      await move(400, 380);
      const over = await look(edge), bar = await barNow(), stands = (y) => !!bar && y >= bar.top && y < bar.bottom;
      check(`${theme}: with the pointer over the conversation the line is the same, and beside it is only the scroll bar, ${grey}, with 1 of the page between them`, !!bar && bar.right === x - 1 && stands(over.ys[2]) && is(over, page0, line, (y) => (stands(y) ? grey : page0)), { edge: x, bar, heights: over.ys, gaps: gaps(over, line).length, over: over.at });
    }
  } finally {
    await ev(() => document.documentElement.removeAttribute('data-theme'));
    await move(520, 380);
  }
}
