// Mark up in the picture viewer: a drag across the stage draws on the picture, and Done closes the
// viewer and leaves the marked copy waiting in the conversation's composer ('<name> marked.png', a PNG
// at the picture's own size, its pixels changed). Escape leaves mark-up first, then the viewer.
// Before, Mark up was drawn only and did nothing. Run on the live page against the stand-in Barkpark
// (behaviour.mjs, right after viewerEnds).
import { createHash } from 'node:crypto';

export async function viewerMarkup({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  await open(`${base}/`);
  // A plain white 120 × 80 picture, made by the browser, so any stroke shows in its pixels.
  const data = await ev(() => {
    const c = document.createElement('canvas');
    c.width = 120; c.height = 80;
    const x = c.getContext('2d');
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, 120, 80);
    return c.toDataURL('image/png').split(',')[1];
  });
  const id = createHash('sha256').update('viewer markup plain.png').digest('hex');
  stub.pictures.set(`${session}/${id}`, { data, media_type: 'image/png' });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a plain picture', attachments: [{ id, media_type: 'image/png', byte_size: Buffer.from(data, 'base64').length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: 'plain.png' }] }];
  await open(`${base}/`);
  const centre = (sel) => ev((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.width, r.height]; }, sel);
  const tile = '.turn-attached .picture-tiles .tile-open';
  await until(async () => !!(await centre(tile)), 30000, 'the picture tile').catch(() => {});
  const seen = () => ev(() => {
    const d = document.querySelector('[role=dialog].viewer');
    return {
      open: !!d,
      canvas: !!d?.querySelector('.viewer-stage canvas'),
      img: !!d?.querySelector('.viewer-stage img'),
      waiting: [...document.querySelectorAll('.composer-attachments .attach-pic')].map((p) => [p.getAttribute('aria-label'), p.querySelector('img')?.getAttribute('src') ?? null]),
    };
  });
  const openViewer = async () => {
    const t = await centre(tile);
    if (t) await click(t[0], t[1]);
    await until(async () => (await seen()).open, 3000, 'the viewer').catch(() => {});
  };
  const markUp = async () => {
    const m = await centre('[role=dialog].viewer [aria-label="Mark up image"]');
    if (m) await click(m[0], m[1]);
    await until(async () => (await seen()).canvas, 3000, 'the drawing surface').catch(() => {});
  };
  await openViewer();
  const before = await seen();
  precondition('the stored picture opens the viewer with its picture on the stage and nothing waiting in the composer', before.open && before.img && before.waiting.length === 0, { before });
  await markUp();
  const marking = await seen();
  // A drag across the picture, as a person gives it.
  const c = await centre('[role=dialog].viewer .viewer-stage canvas');
  if (c) {
    const [x, y, w] = c;
    const drag = (type, px, py) => page.send('Input.dispatchMouseEvent', { type, x: px, y: py, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
    await drag('mouseMoved', x - w / 3, y);
    await drag('mousePressed', x - w / 3, y);
    for (let i = 1; i <= 8; i++) await drag('mouseMoved', x - w / 3 + (i * (2 * w / 3)) / 8, y + (i % 2 ? 4 : -4));
    await drag('mouseReleased', x + w / 3, y);
  }
  const done = await centre('[role=dialog].viewer [aria-label="Done"]');
  if (done) await click(done[0], done[1]);
  await until(async () => { const s = await seen(); return !s.open && s.waiting.length > 0; }, 5000, 'the marked copy').catch(() => {});
  const after = await seen();
  // The waiting copy against the original: same size, some pixels changed.
  const compare = after.waiting.length === 1 && after.waiting[0][1] ? await ev(async (marked, plain) => {
    const load = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
    const [a, b] = await Promise.all([load(marked), load(plain)]);
    if (!a || !b) return { loaded: false };
    const px = (img) => { const k = document.createElement('canvas'); k.width = img.naturalWidth; k.height = img.naturalHeight; const x = k.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, k.width, k.height).data; };
    const sameSize = a.naturalWidth === b.naturalWidth && a.naturalHeight === b.naturalHeight;
    let differ = 0;
    if (sameSize) { const p = px(a), q = px(b); for (let i = 0; i < p.length; i += 4) if (p[i] !== q[i] || p[i + 1] !== q[i + 1] || p[i + 2] !== q[i + 2]) differ++; }
    return { loaded: true, size: [a.naturalWidth, a.naturalHeight], sameSize, differ, png: marked.startsWith('data:image/png;') };
  }, after.waiting[0][1], `data:image/png;base64,${data}`) : null;
  check('in the viewer of a stored picture, Mark up, a drag across the stage and Done close the viewer and leave one waiting picture named with marked.png whose pixels differ from the original (Mark up did nothing before)',
    marking.canvas && !after.open && after.waiting.length === 1 && after.waiting[0][0] === 'plain marked.png' && !!compare?.png && !!compare?.sameSize && compare.differ > 0, { marking, after: { ...after, waiting: after.waiting.map(([n, s]) => [n, s?.slice(0, 30)]) }, compare });
  // Escape leaves mark-up first, the viewer stays; a second Escape closes the viewer.
  await openViewer();
  await markUp();
  const drawing = await seen();
  await key('Escape');
  const once = await seen();
  await key('Escape');
  const twice = await seen();
  check('Escape while marking up leaves mark-up and keeps the viewer open with its picture; a second Escape closes the viewer (control: nothing more waits in the composer)',
    drawing.canvas && once.open && !once.canvas && once.img && !twice.open && twice.waiting.length === 1, { drawing, once, twice });
  stub.rows = [];
  stub.pictures.delete(`${session}/${id}`);
}
