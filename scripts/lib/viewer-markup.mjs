// Mark up in the picture viewer (MarkUp.tsx): on a stored picture, Mark up turns the stage into a
// drawing surface; a drag across it and Done close the viewer and leave one waiting picture in the
// conversation's composer, '<name> marked.png', at the picture's own size, whose pixels differ from
// the original's. Escape leaves mark-up first, the viewer still open. Before, Mark up was drawn only.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, right after viewerEnds).
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
// A plain grey picture, w x h, opaque.
const png = (w, h) => {
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  const rows = Buffer.alloc((w * 3 + 1) * h, 0x80); for (let y = 0; y < h; y++) rows[y * (w * 3 + 1)] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
};

export async function viewerMarkup({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const PIC = png(240, 160);
  const id = createHash('sha256').update('viewer markup grey.png').digest('hex');
  stub.pictures.set(`${session}/${id}`, { data: PIC.toString('base64'), media_type: 'image/png' });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a grey picture', attachments: [{ id, media_type: 'image/png', byte_size: PIC.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: 'grey.png' }] }];
  try {
    await open(`${base}/`);
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await until(tile, 30000, 'the tile').catch(() => {});
    const at = await tile();
    precondition('the stored row shows its picture tile', !!at, { at });
    if (!at) return;
    await click(...at);
    const seen = () => ev(() => {
      const d = document.querySelector('[role=dialog].viewer');
      const c = d?.querySelector('.viewer-stage canvas.markup-surface');
      const r = c?.getBoundingClientRect();
      const btn = (t) => [...(d?.querySelectorAll('.markup-tools button') ?? [])].find((b) => b.textContent === t);
      return {
        open: !!d,
        canvas: c ? { w: c.width, h: c.height, box: [r.x, r.y, r.width, r.height] } : null,
        pens: d ? d.querySelectorAll('.markup-pen').length : 0,
        undo: btn('Undo') ? !btn('Undo').disabled : null,
        done: btn('Done') ? !btn('Done').disabled : null,
        waiting: [...document.querySelectorAll('.convo > .composer-wrap .attach-pic')].map((x) => x.getAttribute('aria-label')),
      };
    });
    await until(async () => (await seen()).open, 3000, 'the viewer').catch(() => {});
    const markBtn = () => ev(() => { const r = document.querySelector('[role=dialog].viewer [aria-label="Mark up image"]')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    const mb = await markBtn();
    precondition('the viewer is open with a Mark up button', !!mb, { mb });
    if (!mb) return;

    // Escape in mark-up leaves mark-up only; a second Mark up comes back to it.
    await click(...mb);
    await until(async () => (await seen()).done === true, 3000, 'the drawing surface').catch(() => {});
    const marking = await seen();
    await key('Escape');
    const left = await seen();
    check('Mark up shows a drawing surface at the picture\'s own size with three pens, Undo off and Done; Escape leaves mark-up and the viewer stays open (control)',
      marking.canvas?.w === 240 && marking.canvas?.h === 160 && marking.pens === 3 && marking.undo === false && marking.done === true && left.open && !left.canvas, { marking, left });

    await click(...mb);
    await until(async () => (await seen()).done === true, 3000, 'the drawing surface again').catch(() => {});
    const s = await seen();
    if (!s.canvas) return check('a drag and Done leave one marked copy waiting', false, { s });
    const [x, y, w, h] = s.canvas.box;
    const mouse = (type, px, py) => page.send('Input.dispatchMouseEvent', { type, x: px, y: py, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
    await mouse('mouseMoved', x + w * 0.2, y + h * 0.5);
    await mouse('mousePressed', x + w * 0.2, y + h * 0.5);
    for (let i = 1; i <= 10; i++) await mouse('mouseMoved', x + w * (0.2 + 0.06 * i), y + h * (0.5 - 0.02 * i));
    await mouse('mouseReleased', x + w * 0.8, y + h * 0.3);
    const drawn = await seen();
    await ev(() => [...document.querySelectorAll('[role=dialog].viewer .markup-tools button')].find((b) => b.textContent === 'Done')?.click());
    await until(async () => { const v = await seen(); return !v.open && v.waiting.length === 1; }, 5000, 'the marked copy').catch(() => {});
    const after = await seen();
    // The waiting copy's pixels against the original's, both drawn at 240 x 160.
    const pixels = await ev(async (orig) => {
      const src = document.querySelector('.convo > .composer-wrap .attach-pic-open img')?.getAttribute('src');
      if (!src) return null;
      const read = async (u) => { const b = await createImageBitmap(await (await fetch(u)).blob()); const c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const x = c.getContext('2d'); x.drawImage(b, 0, 0); return { w: b.width, h: b.height, d: x.getImageData(0, 0, b.width, b.height).data }; };
      const a = await read(orig), m = await read(src);
      let differ = 0;
      if (a.w === m.w && a.h === m.h) for (let i = 0; i < a.d.length; i += 4) if (a.d[i] !== m.d[i] || a.d[i + 1] !== m.d[i + 1] || a.d[i + 2] !== m.d[i + 2]) differ++;
      return { w: m.w, h: m.h, differ };
    }, `/api/chat/${session}/attachments/${id}`);
    check('in the viewer of a stored picture, Mark up, a drag across the stage and Done close the viewer and leave one waiting picture named with marked.png, at the picture\'s size, whose pixels differ from the original (Mark up did nothing before)',
      drawn.undo === true && !after.open && after.waiting.length === 1 && after.waiting[0] === 'grey marked.png'
        && pixels?.w === 240 && pixels?.h === 160 && pixels.differ > 50, { drawn, after, pixels });
  } finally {
    await ev(() => document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove').forEach((b) => b.click()));
    if (await ev(() => !!document.querySelector('[role=dialog].viewer'))) { await key('Escape'); await key('Escape'); }
    stub.rows = [];
    stub.pictures.delete(`${session}/${id}`);
  }
}
