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

export async function boxAndJump({ check, precondition, ev, open, base, until, wait, windowFocus, page }) {
  const move = async (x, y) => { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await wait(300); };
  const picture = async () => { const img = decode((await page.send('Page.captureScreenshot', { format: 'png' })).data); return (x, y) => img.at(Math.round(x), Math.round(y))[0]; };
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
        check(`${at}: the message box's edge is ${tone.edge} on all four sides and ${tone.lit} under the pointer, its ground the same`, all(rest.edges, tone.edge) && all(lit.edges, tone.lit) && near(rest.inside, tone.box, 1) && rest.inside === lit.inside, { rest, lit });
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
      // Pictures sent with words, the row reached by the keyboard: the ring is round the words (t-09). Control: the
      // same pictures with their words taken away wear it themselves.
      const rings = await ev(() => {
        const row = [...document.querySelectorAll('.turn-attached[data-key]')].find((r) => r.querySelector('.tile')), words = row?.nextElementSibling;
        if (!words?.querySelector('.bubble')) return null;
        const ring = (e) => { const s = getComputedStyle(e); return s.outlineStyle === 'none' ? 0 : parseFloat(s.outlineWidth); };
        const read = () => ({ pictures: [...row.querySelectorAll('.tile')].map(ring), words: ring(words.querySelector('.bubble')) });
        const rest = read(); row.setAttribute('data-reached', ''); const reached = read();
        const at = words.nextSibling; words.remove(); const alone = [...row.querySelectorAll('.tile')].map(ring); at.before(words);
        row.removeAttribute('data-reached');
        return { rest, reached, alone };
      });
      check(`${width}: a message of pictures and words, reached by the keyboard, has its ring round the words and none round the pictures; pictures alone wear it (control)`, !!rings && rings.rest.words === 0 && rings.reached.words === 2 && rings.reached.pictures.every((v) => v === 0) && rings.alone.every((v) => v === 2), rings);
    }
  } finally {
    await ev(() => document.documentElement.removeAttribute('data-theme')).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    await move(520, 380).catch(() => {});
  }
}
