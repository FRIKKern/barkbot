// The panel's left edge (details.css .details-edge): a line 1 wide, 31 on the page's 18 at rest and 68 under the pointer,
// and nothing beside it with the pointer off the conversation (Grok Bot 1.11.1, h-rest and h-paneledge, x 722, 22 December 2026). It was
// drawn under the panel's own ground, so at rest there was none, and 138 and 2 wide under the pointer. In Light by the
// same relations. Read from the screen. The keyboard's blue line there is keyboard-ring.mjs's.
// Control: the pointer off it again, the line is as at rest.
import { drawn, near } from './drawn.mjs';

const gaps = ({ line }, want) => line.flatMap((p, y) => (near(p, want, 1) ? [] : [y]));
const is = (l, page0, line) => l.line.length > 300 && gaps(l, line).length === 0 && l.at.length === 3 && l.at.every((r) => near(r[2], line, 1) && [0, 1, 3, 4].every((i) => near(r[i], page0, 1)));
export const panelEdgeMatches = ({ rest, on, off }, page0, line, lit) => is(rest, page0, line) && is(on, page0, lit) && is(off, page0, line);

export async function panelEdgeLook({ check, precondition, ev, open, base, until, wait, windowFocus, page }) {
  const pixels = drawn(page, ev), move = async (x, y) => { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await wait(350); };
  const left = () => ev(() => { const r = document.querySelector('.app[data-panel=open] aside.details')?.getBoundingClientRect(); return r?.width ? { x: r.left, bottom: r.bottom, window: innerHeight, park: [r.left + r.width / 2, r.top + r.height / 2] } : null; });
  // Two px before the line, the line, two after: beside the header, halfway down and 20 over the window's foot. Then where the
  // line itself is missing or another colour, on every px from the top to the foot: it is whole on 1.11.1, 0 to 759. The
  // headless window is lower than the 760 it is started with, so the foot is measured, not taken as given.
  const look = async ({ x, bottom }) => { const at = []; for (const y of [90, Math.round(bottom / 2), Math.floor(bottom) - 20]) at.push((await pixels(x - 2, y, 5, 1))[0]); return { at, line: (await pixels(x, 0, 1, bottom)).map((l) => l[0]) }; };
  try {
    await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
    await until(async () => !!(await left()), 15000, 'the oracle scene with its panel');
    const edge = await left(), x = edge?.x;
    precondition('the oracle scene shows the panel, its left edge on a whole pixel, down to the foot of the window', !!edge && Number.isInteger(x) && edge.bottom === edge.window && edge.window > 300, edge);
    const read = async (hover) => {
      await move(...(hover ? [x + 3, 300] : edge.park));
      await until(() => ev((over) => { const e = document.querySelector('.details-edge'); return e?.matches(':hover') === over && !e.getAnimations({ subtree: true }).length; }, hover), 5000, 'the panel edge to settle with the pointer ' + (hover ? 'on it' : 'off it'));
      precondition('the conversation scroll bar is hidden', await ev(() => { const bar = document.querySelector('.convo-bar'); return !!bar && getComputedStyle(bar).visibility === 'hidden'; }), { hover, edge });
      return look(edge);
    };
    for (const [theme, page0, line, lit] of [['dark', 18, 31, 68], ['light', 255, 241, 203]]) {
      if (theme === 'light') await ev(() => document.documentElement.setAttribute('data-theme', 'light'));
      const rest = await read(false), on = await read(true), off = await read(false);
      check(`${theme}: the panel's edge is a line of ${line}, 1 wide, at rest; ${lit}, still 1 wide, under the pointer; and ${line} again after it; whole from the top of the window to its foot`, panelEdgeMatches({ rest, on, off }, page0, line, lit), { window: edge.window, gaps: [gaps(rest, line), gaps(on, lit), gaps(off, line)].map((g) => ({ n: g.length, first: g[0], last: g.at(-1) })), rest: rest.at, on: on.at, off: off.at });
    }
  } finally {
    await ev(() => document.documentElement.removeAttribute('data-theme'));
    await move(520, 380);
  }
}
