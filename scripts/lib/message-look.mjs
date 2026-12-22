// Four looks of a live conversation, read from the screen, as Grok Bot 1.11.1 draws them (pictures h-jump, t-09, t-12 and
// t-16, 22 December 2026), and in Light by the same relations:
// - Jump to latest is 44 at rest and under the pointer alike (31 and 39 before);
// - the ring on the bot's message is the keyboard's blue, 2 wide just inside its edge (a grey for every message before);
// - the ring on your own is the ink at 60%, 172 on its 60 (182 before). Each reads 3:1 or more on both its sides.
// - round a sent picture the ring stands outside, 1 from it, so it reads 3:1 on the page whatever the picture is.
// Alt+Up and Alt+Down reach a message (message-keys.mjs). Control: a message without the focus has no ring.
import { createHash } from 'node:crypto';
import { drawn, near, ratio } from './drawn.mjs';

// A white picture: a ring on it would not be seen in Dark.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACgAAAAoCAAAAACpleexAAAAHElEQVR42mP4TyRgGFU4qnBU4ajCUYWjCklXCAAsljobYX02ZwAAAABJRU5ErkJggg==', 'base64');

const BLUE = { dark: [24, 132, 252], light: [10, 112, 232] };

export async function messageLook({ check, precondition, ev, open, base, until, wait, windowFocus, stub, page, session }) {
  const pixels = drawn(page, ev), move = async (x, y) => { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await wait(350); };
  const alt = async (key, vk) => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: vk, modifiers: 1 }); await wait(400); };
  const jump = () => ev(() => { const r = document.querySelector('.jump-latest')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  // The bubble holding the focus: its role, and the six px from 2 over its top edge down, over its straight part.
  const reached = () => ev(() => { const b = document.activeElement?.closest('.turn[data-key]')?.querySelector('.bubble'), r = b?.getBoundingClientRect(); return r ? { role: b.dataset.role, x: Math.round(r.x + 24), top: Math.round(r.top) } : null; });
  const strip = async (at) => (at ? (await pixels(at.x, at.top - 2, 1, 6)).map((r) => r[0]) : null);
  stub.rows = Array.from({ length: 30 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Stored row ${i + 1}: words enough to wrap the column at least once, so thirty of them overflow the transcript by far.` }));
  try {
    await open(`${base}/`); await windowFocus(true);
    await until(() => ev(() => document.querySelectorAll('.bubble').length >= 30), 30000, 'the thirty rows').catch(() => {});
    for (const theme of ['dark', 'light']) {
      if (theme === 'light') await ev(() => document.documentElement.setAttribute('data-theme', 'light'));
      for (let i = 0; i < 10 && !(await jump()); i++) { await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 400, y: 300, deltaX: 0, deltaY: -400 }); await wait(150); }
      const at = await jump();
      precondition(`${theme}: scrolled up by the wheel, Jump to latest is there`, !!at, { at });
      const [x, y] = at.map(Math.round);
      await move(400, 200);
      const rest = (await pixels(x - 11, y, 1, 1))[0][0];
      await move(x, y);
      const on = (await pixels(x - 11, y, 1, 1))[0][0];
      await move(400, 200);
      const want = theme === 'dark' ? 44 : 227;
      check(`${theme}: Jump to latest is ${want} at rest, and the same under the pointer`, near(rest, want, 1) && near(on, want, 1), { rest, on });

      // The last message is the bot's, the one before it yours.
      await ev(() => document.querySelector('.transcript').focus({ preventScroll: true }));
      await alt('End', 35);
      const bot = await reached(), blue = await strip(bot);
      await alt('ArrowUp', 38);
      const own = await reached(), ink = await strip(own);
      await ev(() => document.activeElement?.blur()); await wait(200);
      const bare = await strip(own);
      // [over, over, ring, ring, inside, inside], and what the ring reads on each side of it.
      const reads = (s) => s && [ratio(s[2], s[0]), ratio(s[3], s[5])];
      const ring = (s) => !!s && near(s[2], s[3], 3) && reads(s).every((r) => r >= 3);
      check(`${theme}: the ring on the bot's message is the keyboard's blue, 2 wide inside its edge, 3:1 or more on both sides`, bot?.role === 'assistant' && ring(blue) && [2, 3].every((i) => near(blue[i], BLUE[theme], 2)), { bot, blue, reads: reads(blue) });
      const grey = theme === 'dark' ? 172 : 103;
      check(`${theme}: the ring on your own message is ${grey}, 2 wide inside its edge, 3:1 or more on both sides (control: none without the focus)`, own?.role === 'user' && ring(ink) && [2, 3].every((i) => near(ink[i], grey, 3)) && !near(bare?.[3], grey, 3), { own, ink, reads: reads(ink), bare });
    }
    // A message that is only a picture, yours, between two others.
    const id = createHash('sha256').update(PNG).digest('hex');
    stub.pictures.set(`${session}/${id}`, { data: PNG.toString('base64'), media_type: 'image/png' });
    stub.rows = [{ seq: 1, role: 'assistant', source_markdown: 'Send it over.' }, { seq: 2, role: 'user', source_markdown: '', attachments: [{ id, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: 'white.png' }] }, { seq: 3, role: 'assistant', source_markdown: 'Got it.' }];
    await open(`${base}/`); await windowFocus(true);
    await until(() => ev(() => !!document.querySelector('.tile img')?.naturalWidth), 30000, 'the picture').catch(() => {});
    const tile = () => ev(() => { const t = document.querySelector('.turn-attached .tile'), r = t?.getBoundingClientRect(); return r ? { on: document.activeElement === t.closest('.turn'), x: Math.round(r.x + r.width / 2), top: r.top, wide: r.width } : null; });
    for (const theme of ['dark', 'light']) {
      await ev((t) => (t === 'light' ? document.documentElement.setAttribute('data-theme', t) : document.documentElement.removeAttribute('data-theme')), theme);
      await ev(() => document.querySelector('.transcript').focus({ preventScroll: true }));
      await alt('End', 35); await alt('ArrowUp', 38);
      // From 5 over the picture to 1 in it: page, page, ring, ring, the one between, picture. The one between may hold half a
      // pixel of the picture's own edge (cards.css .tile), so it is to be as it is without the focus, not as the page.
      const at = await tile(), column = async () => (at ? (await pixels(at.x, Math.round(at.top) - 5, 1, 7)).map((r) => r[0]) : null);
      const lit = await column();
      await ev(() => document.activeElement?.blur()); await wait(200);
      const bare = await column();
      check(`${theme}: the ring round a sent picture is 2 wide, outside it with 1 of the page between, 3:1 or more on both sides (control: none without the focus)`, !!at?.on && at.wide > 20 && !!lit && near(lit[2], lit[3], 3) && ratio(lit[2], lit[1]) >= 3 && ratio(lit[3], lit[4]) >= 3 && near(lit[4], bare[4], 2) && [1, 2, 3].every((i) => near(bare[i], lit[1], 2)) && near(lit[6], bare[6], 2), { at, lit, bare });
    }
  } finally {
    await ev(() => { document.documentElement.removeAttribute('data-theme'); document.activeElement?.blur?.(); });
    await move(520, 380);
    stub.rows = [];
  }
}
