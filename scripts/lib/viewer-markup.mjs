// Mark up in the picture viewer: on a stored picture, Mark up, a drag across the picture and Done
// close the viewer and leave one waiting picture in the conversation's composer, "<name> marked.png",
// at the picture's own size, its pixels differing from the original where the pen went. Before, Mark
// up was drawn only and did nothing. Control: before Done nothing waits.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside viewerEnds).
import { createHash } from 'node:crypto';

const W = 200, H = 150;

export async function viewerMarkup({ check, precondition, ev, open, base, until, stub, click, session, page }) {
  await open(`${base}/`);
  // A plain white picture, made by the page's own canvas, served as a stored attachment.
  const png = await ev(([w, h]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); return c.toDataURL('image/png').split(',')[1]; }, [W, H]);
  const id = createHash('sha256').update('viewer markup plain.png').digest('hex');
  stub.pictures.set(`${session}/${id}`, { data: png, media_type: 'image/png' });
  const route = `/api/chat/${session}/attachments/${id}`;
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'one picture', attachments: [{ id, media_type: 'image/png', byte_size: Buffer.from(png, 'base64').length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: 'plain.png' }] }];
  await open(`${base}/`);
  const centre = (sel) => ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && r.width ? [r.x + r.width / 2, r.y + r.height / 2, r.width, r.height] : null; }, sel);
  const waiting = () => ev(() => [...document.querySelectorAll('.convo > .composer-wrap .attach-pic')].map((x) => ({ name: x.getAttribute('aria-label'), src: x.querySelector('img')?.getAttribute('src') ?? null })));
  await until(async () => !!(await centre('.turn-attached .picture-tiles .tile-open')), 30000, 'the picture tile').catch(() => {});
  const tile = await centre('.turn-attached .picture-tiles .tile-open');
  precondition('the stored row shows its picture tile and nothing waits in the composer', !!tile && (await waiting()).length === 0, { tile });
  await click(tile[0], tile[1]);
  await until(async () => !!(await centre('[role=dialog].viewer [aria-label="Mark up image"]')), 3000, 'the viewer').catch(() => {});
  const mark = await centre('[role=dialog].viewer [aria-label="Mark up image"]');
  precondition('the tile opens the viewer with Mark up', !!mark, { mark });
  await click(mark[0], mark[1]);
  await until(async () => !!(await centre('[role=dialog].viewer .markup-surface')), 5000, 'the drawing surface').catch(() => {});
  const surface = await centre('[role=dialog].viewer .markup-surface');
  precondition('Mark up shows a drawing surface over the picture', !!surface, { surface });
  // A drag across the middle of the picture, as a person's mouse gives it.
  const [cx, cy, w] = surface;
  const drag = (type, x, buttons) => page.send('Input.dispatchMouseEvent', { type, x, y: cy, button: 'left', buttons, clickCount: 1 });
  await drag('mouseMoved', cx - w / 3, 0);
  await drag('mousePressed', cx - w / 3, 1);
  for (let i = 1; i <= 10; i++) await drag('mouseMoved', cx - w / 3 + (i * 2 * w) / 30, 1);
  await drag('mouseReleased', cx + w / 3, 0);
  const before = await waiting();
  const done = await centre('[role=dialog].viewer [aria-label="Done"]');
  if (done) await click(done[0], done[1]);
  await until(async () => (await waiting()).length === 1 && !(await ev(() => !!document.querySelector('[role=dialog].viewer'))), 5000, 'the marked copy').catch(() => {});
  const after = await waiting();
  const viewerOpen = await ev(() => !!document.querySelector('[role=dialog].viewer'));
  // The copy against the original, pixel by pixel, both drawn at the picture's own size.
  const diff = after[0]?.src ? await ev(async ([a, b]) => {
    const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
    const [x, y] = await Promise.all([load(a), load(b)]);
    const px = (i) => { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
    const p = px(x), q = px(y);
    let n = 0;
    if (p.length === q.length) for (let k = 0; k < p.length; k += 4) if (p[k] !== q[k] || p[k + 1] !== q[k + 1] || p[k + 2] !== q[k + 2]) n++;
    return { size: [y.naturalWidth, y.naturalHeight], changed: n };
  }, [route, after[0].src]).catch((e) => ({ error: String(e) })) : null;
  check('a stored picture in the viewer: Mark up, a drag across the stage and Done close the viewer and leave one waiting picture named with marked.png, at the picture\'s own size, whose pixels differ from the original; control: nothing waited before Done (Mark up did nothing before)',
    before.length === 0 && !viewerOpen && after.length === 1 && /marked\.png$/.test(after[0].name ?? '')
      && diff?.size?.[0] === W && diff?.size?.[1] === H && diff.changed > 0, { before, after, viewerOpen, diff });
  // Leave the box empty and the stub as found for what runs next.
  await ev(() => document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove').forEach((b) => b.click()));
  stub.rows = [];
  stub.pictures.delete(`${session}/${id}`);
}
