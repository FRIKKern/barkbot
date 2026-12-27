// Mark up in the picture viewer draws on the picture and puts the marked copy in the composer: a
// stored message with one 120x80 white picture; Mark up lays a canvas over it, a drag across it draws
// a stroke, and Done closes the viewer and leaves one waiting picture "mark marked.png" in the
// conversation's composer, a PNG at the picture's own size whose pixels differ from the original.
// Nothing is sent. Control: Escape while marking leaves mark-up only, the viewer stays open on the
// picture. Before, Mark up was drawn only (aria-disabled) and a press did nothing.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after viewerEnds).
import { createHash } from 'node:crypto';

const NAME = 'mark.png';

export async function viewerMarkup({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const id = createHash('sha256').update(`viewer markup ${NAME}`).digest('hex');
  const route = `/api/chat/${session}/attachments/${id}`;
  const button = (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  try {
    stub.rows = [];
    await open(`${base}/`);
    // A plain white 120x80 PNG, drawn in the page.
    const data = await ev(() => { const c = document.createElement('canvas'); c.width = 120; c.height = 80; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 120, 80); return c.toDataURL('image/png').split(',')[1]; });
    const bytes = Buffer.from(data, 'base64');
    stub.pictures.set(`${session}/${id}`, { data, media_type: 'image/png' });
    stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a picture to mark up', attachments: [{ id, media_type: 'image/png', byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAME }] }];
    await open(`${base}/`);
    const sent0 = stub.sent.length, up0 = stub.uploads.length;
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await until(tile, 30000, 'the tile').catch(() => {});
    const at = await tile();
    precondition('the stored row with one picture shows its tile', !!at, { at });
    await click(...at);
    const seen = () => ev(() => {
      const d = document.querySelector('[role=dialog].viewer');
      const mid = (el) => { const r = el?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; };
      const canvas = d?.querySelector('.markup-canvas');
      const r = canvas?.getBoundingClientRect();
      const img = d?.querySelector('.viewer-stage img');
      return {
        open: !!d,
        loaded: !!img && img.complete && img.naturalWidth > 0,
        caption: d?.querySelector('.viewer-caption')?.textContent ?? null,
        mark: mid(d?.querySelector('[aria-label="Mark up image"]')),
        canvas: r ? { x: r.x, y: r.y, w: r.width, h: r.height, natural: [canvas.width, canvas.height] } : null,
        done: d?.querySelector('.markup-tools') ? (() => { const b = [...d.querySelectorAll('.markup-tools button')].find((x) => x.textContent === 'Done'); return { at: mid(b), disabled: b?.disabled ? 'and drops the focus' : b?.getAttribute('aria-disabled') === 'true' }; })() : null,
        waiting: [...document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading])')].map((x) => ({ name: x.getAttribute('aria-label'), src: x.querySelector('img')?.getAttribute('src') ?? null })),
      };
    });
    await until(async () => (await seen()).loaded, 5000, 'the picture').catch(() => {});
    const start = await seen();
    precondition('the viewer is open on the loaded picture with Mark up', start.open && start.loaded && !!start.mark && start.caption === `${NAME} · 1 / 1`, { start });

    // Control: Escape while marking leaves mark-up only.
    await click(...start.mark);
    await until(async () => !!(await seen()).canvas, 3000, 'the mark-up canvas').catch(() => {});
    const marking = await seen();
    if (marking.done?.at) await click(...marking.done.at); // off: nothing is drawn yet
    const pressed = await seen();
    await key('Escape');
    await until(async () => !(await seen()).canvas, 3000, 'mark-up to end').catch(() => {});
    const left = await seen();
    check('control: Mark up lays a canvas of the picture\'s own size (120x80) over it, where Done is off and a press on it does nothing; Escape leaves mark-up and the viewer stays open on the picture',
      !!marking.canvas && marking.canvas.natural.join('x') === '120x80' && marking.canvas.w > 0 && marking.done?.disabled === true
        && pressed.open && !!pressed.canvas && pressed.done?.disabled === true && left.waiting.length === 0
        && left.open && !left.canvas && left.caption === `${NAME} · 1 / 1`, { marking, pressed, left });

    // A drag across the picture, then Done.
    await click(...start.mark);
    await until(async () => !!(await seen()).canvas, 3000, 'the mark-up canvas').catch(() => {});
    const c = (await seen()).canvas;
    precondition('Mark up opens again', !!c, { c });
    const y = c.y + c.h / 2;
    await button('mouseMoved', c.x + c.w * 0.2, y);
    await button('mousePressed', c.x + c.w * 0.2, y);
    for (let i = 1; i <= 10; i++) await button('mouseMoved', c.x + c.w * (0.2 + 0.06 * i), y);
    await button('mouseReleased', c.x + c.w * 0.8, y);
    const drawn = await seen();
    precondition('after the drag Done is enabled', drawn.done && drawn.done.disabled === false, { drawn });
    await click(...drawn.done.at);
    await until(async () => { const s = await seen(); return !s.open && s.waiting.length === 1; }, 5000, 'the marked copy to wait').catch(() => {});
    const after = await seen();
    const copy = after.waiting[0];
    const pixels = copy?.src ? await ev(async (a, b) => {
      const load = (s) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('load')); i.src = s; });
      const px = (i) => { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
      try {
        const [m, o] = await Promise.all([load(a), load(b)]);
        const pm = px(m), po = px(o);
        let differ = 0;
        if (pm.length === po.length) for (let k = 0; k < pm.length; k += 4) if (pm[k] !== po[k] || pm[k + 1] !== po[k + 1] || pm[k + 2] !== po[k + 2]) differ++;
        return { size: [m.naturalWidth, m.naturalHeight], original: [o.naturalWidth, o.naturalHeight], differ };
      } catch (e) { return { error: e.message }; }
    }, copy.src, route) : null;
    check('Mark up, a drag across the stage and Done close the viewer and leave one waiting picture "mark marked.png", a PNG at the picture\'s own size whose pixels differ from the original; nothing sent (Mark up did nothing before)',
      !after.open && after.waiting.length === 1 && copy.name === 'mark marked.png' && copy.src?.startsWith('data:image/png;base64,')
        && pixels?.size?.join('x') === '120x80' && pixels.original?.join('x') === '120x80' && pixels.differ > 0
        && stub.sent.length === sent0 && stub.uploads.length === up0, { after: { ...after, waiting: after.waiting.map((w) => w.name) }, pixels, sent: stub.sent.length - sent0 });
    await ev(() => document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove').forEach((b) => b.click()));
  } finally {
    stub.rows = [];
    stub.pictures.delete(`${session}/${id}`);
  }
}
