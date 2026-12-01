// Mark up in the picture viewer: a press turns the stage into a drawing surface over the picture;
// Escape leaves mark-up and keeps the viewer open; a drag across the stage and Done close the viewer
// and leave one picture waiting in the conversation's composer, "<name> marked.png", at the
// picture's own size, its pixels changed by the stroke. Nothing is sent. Before, Mark up did nothing.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, right after viewerEnds).
import { createHash } from 'node:crypto';

export async function viewerMarkup({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  stub.rows = [];
  await open(`${base}/`);
  // A plain 64 x 48 green picture, drawn by the page itself.
  const png = await ev(() => { const c = document.createElement('canvas'); c.width = 64; c.height = 48; const x = c.getContext('2d'); x.fillStyle = '#2a7'; x.fillRect(0, 0, 64, 48); return c.toDataURL('image/png').split(',')[1]; });
  const id = createHash('sha256').update('viewer markup leaf.png').digest('hex');
  stub.pictures.set(`${session}/${id}`, { data: png, media_type: 'image/png' });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'one picture', attachments: [{ id, media_type: 'image/png', byte_size: Buffer.from(png, 'base64').length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: 'leaf.png' }] }];
  await open(`${base}/`);
  const tile = () => ev(() => { const t = document.querySelector('.turn-attached .picture-tiles .tile-open'); if (!t) return null; const r = t.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await until(async () => !!(await tile()), 30000, 'the picture tile').catch(() => {});
  const t = await tile();
  precondition('the stored row with one picture shows its tile', !!t, { t });
  if (!t) return;
  const sent0 = stub.sent.length, up0 = stub.uploads.length;
  const seen = () => ev(() => {
    const d = document.querySelector('[role=dialog].viewer');
    const c = d?.querySelector('.viewer-stage canvas');
    const r = c?.getBoundingClientRect();
    return {
      open: !!d,
      canvas: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null,
      img: !!d?.querySelector('.viewer-stage img'),
      waiting: [...document.querySelectorAll('.convo > .composer-wrap .attach-pic')].map((x) => x.getAttribute('aria-label')),
    };
  });
  const press = (label) => ev((label) => document.querySelector(`[role=dialog].viewer [aria-label="${label}"]`)?.click(), label);
  await click(...t);
  await until(async () => (await seen()).open, 3000, 'the viewer').catch(() => {});
  await press('Mark up image');
  await until(async () => !!(await seen()).canvas, 3000, 'the drawing surface').catch(() => {});
  const marking = await seen();
  await key('Escape');
  const left = await seen();
  check('Mark up turns the stage into a drawing surface; Escape leaves mark-up and the viewer stays open on the picture (Mark up did nothing before)',
    marking.open && !!marking.canvas && marking.canvas.w > 0 && left.open && !left.canvas && left.img, { marking, left });

  await press('Mark up image');
  await until(async () => (await seen()).canvas?.w > 100, 3000, 'the drawing surface fitted to the stage').catch(() => {});
  const c = (await seen()).canvas;
  precondition('the drawing surface is shown fitted to the stage, larger than the 64 x 48 picture', !!c && c.w > 100 && c.h > 70, { c });
  if (!c) return;
  // A drag across the middle of the picture, left to right.
  const y = c.y + c.h / 2;
  const mouse = (type, x, buttons) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 });
  await mouse('mouseMoved', c.x + c.w * 0.2, 0);
  await mouse('mousePressed', c.x + c.w * 0.2, 1);
  for (let k = 3; k <= 8; k++) await mouse('mouseMoved', c.x + (c.w * k) / 10, 1);
  await mouse('mouseReleased', c.x + c.w * 0.8, 0);
  await press('Done');
  await until(async () => { const s = await seen(); return !s.open && s.waiting.length === 1; }, 5000, 'the marked copy to wait').catch(() => {});
  const after = await seen();
  // The waiting copy beside the original: same size, some pixels changed.
  const diff = await ev(async (orig) => {
    const src = document.querySelector('.convo > .composer-wrap .attach-pic img')?.getAttribute('src');
    if (!src) return null;
    const load = (s) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = s; });
    const [a, b] = await Promise.all([load(`data:image/png;base64,${orig}`), load(src)]);
    if (!a || !b) return { loaded: false };
    const px = (i) => { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
    const pa = px(a), pb = px(b);
    let changed = 0;
    if (pa.length === pb.length) for (let i = 0; i < pa.length; i += 4) if (pa[i] !== pb[i] || pa[i + 1] !== pb[i + 1] || pa[i + 2] !== pb[i + 2]) changed++;
    return { loaded: true, png: src.startsWith('data:image/png;base64,'), size: [b.naturalWidth, b.naturalHeight], changed };
  }, png);
  check('a drag across the stage and Done close the viewer and leave one waiting picture, "leaf marked.png", a PNG at the picture\'s own 64 x 48 whose pixels differ from the original; nothing sent',
    !after.open && after.waiting.length === 1 && after.waiting[0] === 'leaf marked.png'
      && !!diff?.png && diff.size[0] === 64 && diff.size[1] === 48 && diff.changed > 0
      && stub.sent.length === sent0 && stub.uploads.length === up0, { after, diff, sent: stub.sent.length - sent0 });
  // Leave the box empty for what runs next.
  await ev(() => document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove').forEach((b) => b.click()));
  stub.rows = [];
  stub.pictures.delete(`${session}/${id}`);
}
