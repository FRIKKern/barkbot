// A picture with see-through parts shows on a checkerboard in the viewer: a 200 x 200 PNG clear but
// for a black square in its middle is read off a screenshot, a clear corner light (it was the stage's
// near black); control: an opaque picture's corner is its own colour, nothing showing through.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after pictureZoom).
import { createHash } from 'node:crypto';
import { deflateSync, inflateSync } from 'node:zlib';

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };

// An RGBA PNG, size x size, each pixel from at(x, y) -> [r, g, b, a].
function png(size, at) {
  const head = Buffer.alloc(13); head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8; head[9] = 6;
  const rows = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) rows.set(at(x, y), y * (size * 4 + 1) + 1 + x * 4);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

// The page's colour at one point: a 1 x 1 screenshot there. Its first pixel of its first row is the
// filtered bytes as they are (every PNG filter predicts 0 there), so no unfiltering is needed.
async function pixel(page, x, y) {
  const shot = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: Math.round(x), y: Math.round(y), width: 1, height: 1, scale: 1 } });
  const b = Buffer.from(shot.data, 'base64');
  const idat = [];
  let colour = 0;
  for (let i = 8; i < b.length;) {
    const len = b.readUInt32BE(i); const type = b.toString('latin1', i + 4, i + 8);
    if (type === 'IHDR') colour = b[i + 8 + 9];
    if (type === 'IDAT') idat.push(b.subarray(i + 8, i + 8 + len));
    i += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  return colour === 6 || colour === 2 ? [raw[1], raw[2], raw[3]] : null;
}

export async function viewerChecker({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const SEE_THROUGH = png(200, (x, y) => (x >= 60 && x < 140 && y >= 60 && y < 140 ? [0, 0, 0, 255] : [0, 0, 0, 0]));
  const OWN = [32, 96, 160];
  const OPAQUE = png(200, () => [...OWN, 255]);
  const pics = [['clear.png', SEE_THROUGH], ['opaque.png', OPAQUE]];
  const ids = pics.map(([n]) => createHash('sha256').update(`viewer checker ${n}`).digest('hex'));
  pics.forEach(([, b], i) => stub.pictures.set(`${session}/${ids[i]}`, { data: b.toString('base64'), media_type: 'image/png' }));
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a clear and an opaque picture', attachments: pics.map(([name, b], i) => ({ id: ids[i], media_type: 'image/png', byte_size: b.length, url: `/v1/chat/sessions/${session}/attachments/${ids[i]}`, name })) }];
  try {
    await open(`${base}/`);
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await until(tile, 30000, 'the tiles').catch(() => {});
    const at = await tile();
    if (at) await click(...at);
    // The shown picture's box and the shown thumb's picture box, once it has loaded.
    const seen = () => ev(() => {
      const img = document.querySelector('[role=dialog].viewer .viewer-stage img');
      const th = document.querySelector('[role=dialog].viewer .viewer-thumb.on img');
      if (!img || !img.complete || !img.naturalWidth || !th || !th.complete || !th.naturalWidth) return null;
      const r = img.getBoundingClientRect(); const t = th.getBoundingClientRect();
      return { alt: img.alt, box: [r.x, r.y, r.width, r.height], thumb: [t.x, t.y, t.width, t.height] };
    });
    const settle = (name) => until(async () => (await seen())?.alt === name, 5000, name).catch(() => {}).then(seen);
    // 12 in from the top left: past the radius, well clear of the square (60..140 of 200); the thumb 5 in.
    const corner = async (v) => v && { stage: await pixel(page, v.box[0] + 12, v.box[1] + 12), thumb: await pixel(page, v.thumb[0] + 5, v.thumb[1] + 5) };
    const clear = await settle('clear.png');
    precondition('the viewer opens at the 200 x 200 clear picture, drawn at its own size', !!clear && clear.box[2] === 200 && clear.box[3] === 200, { clear });
    const c = await corner(clear);
    const light = (p) => !!p && p.every((v) => v >= 150);
    check('a 200 x 200 PNG clear but for a black square: in the viewer a clear corner of the picture is light, a checkerboard, not the stage\'s near black; its thumb in the strip too',
      light(c?.stage) && light(c?.thumb), { clear, c });
    const thumb = await ev(() => { const r = [...document.querySelectorAll('[role=dialog] .viewer-thumb')].find((x) => x.getAttribute('aria-label') === 'View media 2 of 2')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    if (thumb) await click(...thumb);
    const opaque = await settle('opaque.png');
    const o = await corner(opaque);
    const own = (p) => !!p && p.every((v, i) => Math.abs(v - OWN[i]) <= 3);
    check('control: an opaque picture\'s corner in the viewer is its own colour (rgb 32, 96, 160), nothing showing through; its thumb too',
      opaque?.alt === 'opaque.png' && own(o?.stage) && own(o?.thumb), { opaque, o });
    await key('Escape');
  } finally {
    stub.rows = [];
    ids.forEach((id) => stub.pictures.delete(`${session}/${id}`));
  }
}
