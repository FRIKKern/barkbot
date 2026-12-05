// A zoomed picture shorter than the viewer's stage sits in its middle (A2): a 3000x400 picture zoomed
// to its own size keeps its box's vertical centre on the stage's, the stage scrolling sideways.
// Control: a 400x3000 picture zoomed starts at the stage's top. (The zoomed stage was a block, so the
// wide picture jumped to the stage's top.) Run on the live page against the stand-in Barkpark
// (behaviour.mjs, right after pictureZoom).
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
export const png = (w, h) => {
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  const rows = Buffer.alloc((w * 3 + 1) * h, 0x80); for (let y = 0; y < h; y++) rows[y * (w * 3 + 1)] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
};

export async function zoomMiddle({ check, precondition, ev, open, base, until, key, stub, click, session }) {
  const pics = [['wide.png', png(3000, 400)], ['tall.png', png(400, 3000)]];
  const ids = pics.map(([n]) => createHash('sha256').update(`viewer zoom middle ${n}`).digest('hex'));
  pics.forEach(([, b], i) => stub.pictures.set(`${session}/${ids[i]}`, { data: b.toString('base64'), media_type: 'image/png' }));
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a wide and a tall picture', attachments: pics.map(([name, b], i) => ({ id: ids[i], media_type: 'image/png', byte_size: b.length, url: `/v1/chat/sessions/${session}/attachments/${ids[i]}`, name })) }];
  try {
    await open(`${base}/`);
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await until(tile, 30000, 'the tiles').catch(() => {});
    const at = await tile();
    if (at) await click(...at);
    // The shown picture's box against the stage's, whether it is zoomed, and which way the stage scrolls.
    const seen = () => ev(() => {
      const st = document.querySelector('[role=dialog].viewer .viewer-stage');
      const img = st?.querySelector('img');
      if (!st || !img || !img.complete || !img.naturalWidth) return null;
      const s = st.getBoundingClientRect();
      const r = img.getBoundingClientRect();
      return {
        alt: img.alt, label: img.getAttribute('aria-label'), zoomed: st.classList.contains('zoomed'),
        width: Math.round(r.width), height: Math.round(r.height),
        offMiddle: Math.round(Math.abs((r.y + r.height / 2) - (s.y + s.height / 2)) * 10) / 10,
        fromTop: Math.round((r.y - s.y) * 10) / 10, stageHeight: Math.round(s.height),
        sideways: st.scrollWidth > st.clientWidth, down: st.scrollHeight > st.clientHeight,
        mid: [r.x + Math.min(r.width, s.width) / 2, r.y + Math.min(r.height, s.height) / 2],
      };
    });
    const settle = (name, want) => until(async () => { const v = await seen(); return v && v.alt === name && want(v); }, 5000, name).catch(() => {}).then(seen);
    const zoomIn = async (name) => {
      const fitted = await settle(name, (v) => v.label === 'Zoom in');
      if (fitted) await click(...fitted.mid);
      return { fitted, zoomed: await settle(name, (v) => v.zoomed) };
    };
    const wide = await zoomIn('wide.png');
    precondition('the viewer opens at the 3000x400 picture, fitted, "Zoom in"', wide.fitted?.label === 'Zoom in' && wide.fitted.width < 3000, wide);
    check('a 3000x400 picture zoomed in the viewer: its box\'s vertical centre is within 2 px of the stage\'s, and the stage scrolls sideways (it jumped to the stage\'s top before)',
      wide.zoomed?.zoomed === true && wide.zoomed.width === 3000 && wide.zoomed.height === 400 && wide.zoomed.offMiddle <= 2 && wide.zoomed.sideways && !wide.zoomed.down, wide);
    const thumb = await ev(() => { const r = [...document.querySelectorAll('[role=dialog] .viewer-thumb')].find((x) => x.getAttribute('aria-label') === 'View media 2 of 2')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    if (thumb) await click(...thumb);
    const tall = await zoomIn('tall.png');
    check('control: a 400x3000 picture zoomed starts at the stage\'s top, the stage scrolling down',
      tall.zoomed?.zoomed === true && tall.zoomed.height === 3000 && Math.abs(tall.zoomed.fromTop) <= 1 && tall.zoomed.down, tall);
    await key('Escape');
  } finally {
    stub.rows = [];
    ids.forEach((id) => stub.pictures.delete(`${session}/${id}`));
  }
}
