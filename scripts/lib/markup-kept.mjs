// Mark up keeps the drawing by picture (MarkUp.tsx): a stored message with two 120x80 white pictures;
// Mark up on the first, two drags across it, Escape. Pressing Mark up again on the same picture finds
// the strokes still there: Undo is enabled and the canvas has the same ink pixels. Control: Escape,
// Right to the second picture, Mark up opens blank (Undo disabled, no ink). Before, leaving mark-up
// threw the strokes away and Mark up always opened blank.
// On that second picture two fingers then draw at once: two lines, and nothing between them.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after markupUndoKeys).
import { createHash } from 'node:crypto';

const NAMES = ['kept-a.png', 'kept-b.png'];

export async function markupKept({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const ids = NAMES.map((n) => createHash('sha256').update(`markup kept ${n}`).digest('hex'));
  const button = (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  try {
    stub.rows = [];
    await open(`${base}/`);
    const data = await ev(() => { const c = document.createElement('canvas'); c.width = 120; c.height = 80; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 120, 80); return c.toDataURL('image/png').split(',')[1]; });
    const bytes = Buffer.from(data, 'base64');
    for (const id of ids) stub.pictures.set(`${session}/${id}`, { data, media_type: 'image/png' });
    stub.rows = [{ seq: 1, role: 'user', source_markdown: 'two pictures to mark up', attachments: ids.map((id, i) => ({ id, media_type: 'image/png', byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAMES[i] })) }];
    await open(`${base}/`);
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await until(tile, 30000, 'the tile').catch(() => {});
    const at = await tile();
    precondition('the stored row with two pictures shows its first tile', !!at, { at });
    await click(...at);
    const seen = () => ev(() => {
      const d = document.querySelector('[role=dialog].viewer');
      const mid = (el) => { const r = el?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; };
      const canvas = d?.querySelector('.markup-canvas');
      const r = canvas?.getBoundingClientRect();
      const img = d?.querySelector('.viewer-stage img');
      const word = (w) => { const b = [...(d?.querySelectorAll('.markup-tools button') ?? [])].find((x) => x.textContent === w); return b ? { disabled: b.disabled ? 'and drops the focus' : b.getAttribute('aria-disabled') === 'true' } : null; };
      let painted = null;
      if (canvas) { const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data; painted = 0; for (let k = 3; k < px.length; k += 4) if (px[k]) painted++; }
      return {
        open: !!d,
        loaded: !!img && img.complete && img.naturalWidth > 0,
        caption: d?.querySelector('.viewer-caption')?.textContent ?? null,
        mark: mid(d?.querySelector('[aria-label="Mark up image"]')),
        canvas: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null,
        pixels: canvas ? canvas.toDataURL('image/png') : null,
        painted,
        undo: word('Undo'),
      };
    });
    const strip = (s) => ({ ...s, pixels: s.pixels?.length ?? null });
    await until(async () => (await seen()).loaded, 5000, 'the picture').catch(() => {});
    const start = await seen();
    precondition('the viewer is open on the first loaded picture with Mark up', start.open && start.loaded && !!start.mark && start.caption === `${NAMES[0]} · 1 / 2`, { start: strip(start) });

    const markOn = async () => {
      await click(...(await seen()).mark);
      await until(async () => !!(await seen()).canvas, 3000, 'the mark-up canvas').catch(() => {});
      return seen();
    };
    const leave = async () => {
      await key('Escape');
      await until(async () => !(await seen()).canvas, 3000, 'mark-up to end').catch(() => {});
    };
    const first = await markOn();
    const c = first.canvas;
    precondition('Mark up lays its canvas over the picture, blank', !!c && c.w > 0 && first.painted === 0 && first.undo?.disabled === true, { first: strip(first) });
    const drag = async (fy) => {
      const y = c.y + c.h * fy;
      await button('mouseMoved', c.x + c.w * 0.2, y);
      await button('mousePressed', c.x + c.w * 0.2, y);
      for (let i = 1; i <= 10; i++) await button('mouseMoved', c.x + c.w * (0.2 + 0.06 * i), y);
      await button('mouseReleased', c.x + c.w * 0.8, y);
    };
    await drag(0.3);
    await drag(0.7);
    const drawn = await seen();
    precondition('two drags paint ink and enable Undo', drawn.painted > 0 && drawn.undo?.disabled === false, { drawn: strip(drawn) });

    await leave();
    const left = await seen();
    precondition('Escape leaves mark-up, the viewer stays on the first picture', left.open && !left.canvas && left.caption === `${NAMES[0]} · 1 / 2`, { left: strip(left) });
    const again = await markOn();
    check('Escape, then Mark up again on the same picture: Undo is enabled and the canvas has the same ink pixels (the strokes were thrown away before)',
      again.undo?.disabled === false && again.painted > 0 && again.pixels === drawn.pixels && again.caption === `${NAMES[0]} · 1 / 2`, { again: strip(again), drawn: strip(drawn) });

    await leave();
    await key('ArrowRight');
    await until(async () => { const s = await seen(); return s.caption === `${NAMES[1]} · 2 / 2` && s.loaded; }, 5000, 'the second picture').catch(() => {});
    const other = await markOn();
    check('control: Mark up on another picture opens blank: Undo disabled, no ink',
      other.caption === `${NAMES[1]} · 2 / 2` && !!other.canvas && other.painted === 0 && other.undo?.disabled === true, { other: strip(other) });

    // On that blank one two fingers draw at once, one across the top and one across the foot. How far the ink reaches in the top 35 %, in the
    // middle 20 % and in the lowest 35 % of the canvas, as parts of its width; null where there is none.
    const p = other.canvas, two = (x) => [{ id: 1, x: p.x + p.w * x, y: p.y + p.h * 0.2 }, { id: 2, x: p.x + p.w * x, y: p.y + p.h * 0.8 }];
    const touch = (type, touchPoints = []) => page.send('Input.dispatchTouchEvent', { type, touchPoints });
    const reach = () => ev(() => {
      const c = document.querySelector('.viewer .markup-canvas'), px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      return Object.fromEntries([['top', 0, 0.35], ['middle', 0.4, 0.6], ['foot', 0.65, 1]].map(([name, from, to]) => {
        let left = Infinity, right = -1;
        for (let y = Math.ceil(from * c.height); y < Math.floor(to * c.height); y++) for (let x = 0; x < c.width; x++) if (px[(y * c.width + x) * 4 + 3]) { left = Math.min(left, x); right = Math.max(right, x); }
        return [name, right < 0 ? null : [left / c.width, right / c.width]];
      }));
    });
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await touch('touchStart', two(0.2));
    for (let i = 1; i <= 6; i++) await touch('touchMove', two(0.2 + 0.1 * i));
    await touch('touchEnd');
    const across = (r) => !!r && r[0] < 0.25 && r[1] > 0.75;
    await until(async () => { const r = await reach(); return across(r.top) && across(r.foot); }, 3000, 'both lines').catch(() => {});
    const fingers = await reach();
    check('two fingers at once: each draws a line of its own across the picture, and nothing is drawn between them (before, both moved the last line, which shot to and fro)',
      across(fingers.top) && across(fingers.foot) && fingers.middle === null, { fingers });
    await leave();
  } finally {
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: false }).catch(() => {});
    await ev(() => document.querySelector('[role=dialog].viewer [aria-label="Back to chat"]')?.click()).catch(() => {});
    stub.rows = [];
    for (const id of ids) stub.pictures.delete(`${session}/${id}`);
  }
}
