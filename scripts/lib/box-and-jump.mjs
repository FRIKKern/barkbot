// The message box, Jump to latest and the ground of the picture of the bot's computer as Grok Bot 1.11.1 draws them,
// read from a picture at 1x as the oracle's were (h-rest, h-prompt, t-09, 22 December 2026), at 1042 and 390 wide, and in
// light by the same relations. The one table of values at rest is fixtures/oracle-1.11.1/interactions.json; here is what
// it leaves out: light, a phone's width, every side of the box, and that the shade ends.
// Control: 12 below the box, beside the button and inside both there is only the ground.
import { decode } from './pixels.mjs';
import { liveMessages } from './interactions.mjs';

const near = (v, want, by) => Math.abs(v - want) <= by;
const TONES = {
  dark: { page: 18, box: 31, edge: 53, lit: 78, under: 13, ends: 18, jump: 44, ring: 68 },
  light: { page: 255, box: 240, edge: 218, lit: 191, under: 223, ends: 255, jump: 227, ring: 201 },
};
// The ground at two places, by the bot's colour: details.css's lights and tint, reckoned by hand from those numbers, and for
// a bot with none in dark as the real one's picture has it (87 and 59).
const GROUNDS = {
  dark: { none: [[86, 86, 86], [60, 60, 60]], Blue: [[66, 94, 127], [35, 67, 103]], Orange: [[127, 86, 65], [102, 59, 32]] },
  light: { none: [[220, 220, 220], [217, 217, 217]], Blue: [[197, 216, 239], [191, 212, 235]], Orange: [[238, 211, 197], [235, 206, 189]] },
};

export async function boxAndJump({ check, precondition, ev, open, base, until, wait, windowFocus, page }) {
  // Until no transition runs and nothing has moved, three frames in a row, 3 s at most.
  const settled = () => ev(async () => {
    const look = () => [...document.querySelectorAll('.transcript, .convo .composer, .jump-latest, aside.details')].map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height, e.scrollTop]; }).join(), end = performance.now() + 3000;
    for (let was = '', n = 0; n < 3 && performance.now() < end;) {
      await new Promise((ok) => requestAnimationFrame(ok));
      const now = look();
      if (now === was && !document.getAnimations().some((a) => a instanceof CSSTransition && a.playState === 'running')) n++; else { n = 0; was = now; }
    }
  });
  const move = async (x, y) => { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await settled(); };
  const colours = async () => { const img = decode((await page.send('Page.captureScreenshot', { format: 'png' })).data); return (x, y) => [...img.at(Math.round(x), Math.round(y))].slice(0, 3); };
  const picture = async () => { const at = await colours(); return (x, y) => at(x, y)[0]; };
  const box = (sel) => ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r?.width ? { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom } : null; }, sel);
  try {
    for (const width of [1042, 390]) {
      await page.send('Emulation.setDeviceMetricsOverride', { width, height: 760, deviceScaleFactor: 1, mobile: false });
      await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
      await liveMessages({ ev, wait });
      for (const [t, tone] of Object.entries(TONES)) {
        await ev((t) => { if (t === 'light') document.documentElement.setAttribute('data-theme', 'light'); else document.documentElement.removeAttribute('data-theme'); document.activeElement?.blur(); }, t);
        await ev(() => { const e = document.querySelector('.transcript'); e.scrollTop = e.scrollHeight; });
        await until(async () => !(await box('.jump-latest')), 5000, 'the end of the conversation').catch(() => {});
        const field = await box('.convo .composer'), at = `${width}, ${t}`;
        precondition(`${at}: the message box stands whole on the page`, !!field && field.x >= 0 && field.r <= width && field.b < 745, field);
        const x = field.x + 60, y = field.y + 22;
        const look = (at) => ({ edges: [at(x, field.y), at(x, field.b - 1), at(field.x, y), at(field.r - 1, y)], inside: at(x, field.y + 3), under: at(x, field.b), lower: at(x, field.b + 3), ends: at(x, field.b + 12) });
        await move(field.x + 60, field.y - 200); const rest = look(await picture());
        await move(x, y); const lit = look(await picture());
        const all = (edges, want) => edges.every((v) => near(v, want, 2));
        // The straight edges are what the real one was read on. Its ends are the same half circles, but its picture draws a
        // curve in quarters (18, 33, 48, 64, 78) and Chrome smoothly, so our outermost pixel there is 49 where its is 53.
        const round = ([top, foot, ...ends], want) => all([top, foot], want) && ends.every((v) => near(v, want, 5));
        check(`${at}: the message box's edge is ${tone.edge} on all four sides and ${tone.lit} under the pointer, its ground the same`, round(rest.edges, tone.edge) && round(lit.edges, tone.lit) && near(rest.inside, tone.box, 1) && rest.inside === lit.inside, { rest, lit });
        check(`${at}: a shade under it, ${tone.under} at once, less 3 lower and gone 12 lower`, near(rest.under, tone.under, 3) && rest.lower > rest.under && rest.lower < tone.page && near(rest.ends, tone.ends, 1), rest);

        await ev(() => { document.querySelector('.transcript').scrollTop -= 38; });
        await until(async () => !!(await box('.jump-latest')), 5000, 'Jump to latest').catch(() => {});
        await move(field.x + 60, field.y - 200);
        const jump = await box('.jump-latest');
        // The words under it taken away: beside it only the page, so a shade would show.
        await ev(() => { document.querySelector('.transcript').style.visibility = 'hidden'; });
        const p = await picture(), cx = jump ? jump.x + 16 : 0;
        const seen = jump && { size: [jump.w, jump.h], gap: Math.round(field.y - jump.b), off: Math.round(cx - (field.x + field.w / 2)), ring: [p(cx, jump.y), p(cx, jump.b - 1), p(jump.x, jump.y + 16), p(jump.r - 1, jump.y + 16)], inside: p(cx, jump.y + 3), beside: [p(jump.x - 2, jump.y + 16), p(jump.r + 1, jump.y + 16), p(cx, jump.b + 1)] };
        await ev(() => { document.querySelector('.transcript').style.visibility = ''; });
        check(`${at}: Jump to latest is 32 round, 8 above the message box and over its middle, its edge ${tone.ring} on ${tone.jump}, with no shade beside it`, !!seen && seen.size.every((v) => v === 32) && seen.gap === 8 && Math.abs(seen.off) <= 1 && all(seen.ring, tone.ring) && near(seen.inside, tone.jump, 1) && seen.beside.every((v) => near(v, tone.page, 1)), seen);
      }
      await ev(() => document.documentElement.removeAttribute('data-theme'));

      // The ground of the picture of the bot's computer, 5 in from its top left and from its foot at the right.
      for (const [name, colour] of [['with no colour', undefined], ['in Blue', 'Blue'], ['in Orange', 'Orange']]) {
        await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
        await ev(async (colour) => { const { oracle } = await import('/src/gate/scenes/oracle.ts'); oracle.bots.find((b) => b.name === 'Oracle').colour = colour; }, colour);
        await liveMessages({ ev, wait });
        if (width === 390) {
          // The name says the panel is closed once the page has taken in how narrow the window is. (A press before that is name-press.mjs's.)
          const says = () => ev(() => document.querySelector('.bot-pill')?.getAttribute('aria-expanded') ?? null);
          await until(async () => (await says()) === 'false', 5000, 'the name to say the panel is closed').catch(() => {});
          const before = await says(), p = await box('.bot-pill');
          precondition(`${width}, a bot ${name}: the bot's name is there and says the panel is closed`, before === 'false' && !!p, { before, p });
          for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x: p.x + p.w / 2, y: p.y + p.h / 2, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
          await until(async () => (await says()) === 'true' && !!(await box('aside.details')), 5000, 'the panel').catch(() => {});
          const after = { says: await says(), panel: await box('aside.details') };
          precondition(`${width}, a bot ${name}: one press on the name opens the panel`, after.says === 'true' && !!after.panel, after);
        }
        await until(async () => !!(await box('.computer .thumb')), 5000, "the picture of the bot's computer").catch(() => {});
        await settled();
        for (const t of ['dark', 'light']) {
          await ev((t) => { if (t === 'light') document.documentElement.setAttribute('data-theme', 'light'); else document.documentElement.removeAttribute('data-theme'); }, t);
          await settled();
          const b = await box('.computer .thumb'), at = b && b.x >= 0 && b.r <= width ? await colours() : null, want = GROUNDS[t][colour ?? 'none'];
          const seen = at && [at(b.x + 5, b.y + 5), at(b.r - 6, b.b - 6)];
          check(`${width}, ${t}: the ground of the computer's picture, a bot ${name}, is ${want.map((c) => c.join(' ')).join(' at the top left and ')} at the foot`, !!seen && seen.every((c, i) => c.every((v, k) => near(v, want[i][k], 4))), { seen, box: b });
        }
        await ev(() => document.documentElement.removeAttribute('data-theme'));
      }
    }
  } finally {
    await ev(() => document.documentElement.removeAttribute('data-theme')).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    await move(520, 380).catch(() => {});
  }
}
