// While marking up, Command+scroll and a pinch (a wheel with ctrlKey) zoom nothing (Viewer.tsx): a
// stored message with one 120x80 white picture; Mark up, then a Ctrl wheel step up on the stage's
// margin beside the picture. The picture keeps its fitted 120x80 and the mark-up canvas box still
// equals the picture's box, so strokes land where they are drawn. Control: Escape leaves mark-up, the
// same wheel zooms the picture past 100%. Before, the wheel zoomed the picture under the canvas, which
// is placed from the picture's box, and the two drifted apart.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after markupKept).
import { createHash } from 'node:crypto';

const NAME = 'no-zoom.png';
const CTRL = 2;

export async function markupNoZoom({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const id = createHash('sha256').update(`markup no zoom ${NAME}`).digest('hex');
  try {
    stub.rows = [];
    await open(`${base}/`);
    const data = await ev(() => { const c = document.createElement('canvas'); c.width = 120; c.height = 80; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 120, 80); return c.toDataURL('image/png').split(',')[1]; });
    const bytes = Buffer.from(data, 'base64');
    stub.pictures.set(`${session}/${id}`, { data, media_type: 'image/png' });
    stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a picture to mark up', attachments: [{ id, media_type: 'image/png', byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAME }] }];
    await open(`${base}/`);
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await until(tile, 30000, 'the tile').catch(() => {});
    const at = await tile();
    precondition('the stored row shows its picture tile', !!at, { at });
    await click(...at);
    const seen = () => ev(() => {
      const d = document.querySelector('[role=dialog].viewer');
      const box = (el) => { const r = el?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null; };
      const stage = d?.querySelector('.viewer-stage');
      const img = stage?.querySelector('img');
      const s = box(stage), i = box(img);
      // A point on the stage beside the picture: halfway between the stage's left edge and the picture's.
      const margin = s && i && i.x - s.x > 16 ? [Math.round((s.x + i.x) / 2), Math.round(i.y + i.h / 2)] : null;
      const hit = margin ? document.elementFromPoint(...margin) : null;
      return {
        open: !!d,
        loaded: !!img && img.complete && img.naturalWidth > 0,
        img: i,
        canvas: box(d?.querySelector('.markup-canvas')),
        mark: (() => { const b = box(d?.querySelector('[aria-label="Mark up image"]')); return b ? [b.x + b.w / 2, b.y + b.h / 2] : null; })(),
        margin,
        onStage: !!hit && !!stage?.contains(hit) && hit !== img,
        pill: d?.querySelector('.viewer-zoom')?.textContent ?? null,
      };
    });
    await until(async () => (await seen()).loaded, 5000, 'the picture').catch(() => {});
    const start = await seen();
    precondition('the viewer is open on the loaded picture, fitted at 120x80, with stage beside it',
      start.open && start.loaded && Math.round(start.img?.w) === 120 && Math.round(start.img?.h) === 80 && !!start.mark && !!start.margin && start.onStage, { start });
    const wheel = async ([x, y]) => {
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: -100, modifiers: CTRL });
    };
    const same = (a, b) => !!a && !!b && ['x', 'y', 'w', 'h'].every((k) => Math.abs(a[k] - b[k]) <= 1);

    await click(...start.mark);
    await until(async () => !!(await seen()).canvas, 3000, 'the mark-up canvas').catch(() => {});
    const marking = await seen();
    precondition('Mark up lays its canvas over the fitted picture', same(marking.canvas, marking.img), { marking });
    await wheel(marking.margin);
    await new Promise((ok) => setTimeout(ok, 400));
    const after = await seen();
    check('Mark up on a 120x80 picture, a Ctrl wheel on the stage margin: the picture keeps its fitted 120x80, no % pill, and the canvas box equals the picture box',
      !!after.canvas && Math.round(after.img?.w) === 120 && Math.round(after.img?.h) === 80 && after.pill === null && same(after.canvas, after.img), { after });

    await key('Escape');
    await until(async () => !(await seen()).canvas, 3000, 'mark-up to end').catch(() => {});
    const left = await seen();
    precondition('Escape leaves mark-up, the viewer stays open on the fitted picture', left.open && !left.canvas && Math.round(left.img?.w) === 120, { left });
    await wheel(left.margin);
    await until(async () => (await seen()).img?.w > 120, 3000, 'the zoom').catch(() => {});
    const control = await seen();
    check('control: the same Ctrl wheel without Mark up zooms the picture past 100%',
      control.img?.w > 120 && /^\d+%$/.test(control.pill ?? '') && parseInt(control.pill, 10) > 100, { control });
  } finally {
    await ev(() => document.querySelector('[role=dialog].viewer [aria-label="Back to chat"]')?.click()).catch(() => {});
    stub.rows = [];
    stub.pictures.delete(`${session}/${id}`);
  }
}
