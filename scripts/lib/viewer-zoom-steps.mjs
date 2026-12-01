// Any picture in the viewer zooms in steps, not only one larger than the stage: in the viewer of a
// 64 px picture, + twice shows it 1.5 times as wide (96) with a "150%" pill, and 0 brings it back to
// its fitted 64. Control: with words in the viewer's Prompt, + types into the Prompt and the picture
// stays at 64. (Before, a picture that fit the stage could not be enlarged at all.) Run on the live
// page against the stand-in Barkpark (behaviour.mjs, beside zoomMiddle).
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
const png = (w, h) => {
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  const rows = Buffer.alloc((w * 3 + 1) * h, 0x80); for (let y = 0; y < h; y++) rows[y * (w * 3 + 1)] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
};

export async function viewerZoomSteps({ check, precondition, ev, open, base, until, stub, click, session, page }) {
  const PIC = png(64, 64);
  const id = createHash('sha256').update('viewer zoom steps small.png').digest('hex');
  stub.pictures.set(`${session}/${id}`, { data: PIC.toString('base64'), media_type: 'image/png' });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a small picture', attachments: [{ id, media_type: 'image/png', byte_size: PIC.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: 'small.png' }] }];
  // A printable key as a real key press: its text is typed unless the page takes the key.
  const press = async (k, code, vk) => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk, text: k, unmodifiedText: k });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk });
    await new Promise((ok) => setTimeout(ok, 80));
  };
  const plus = () => press('+', 'Equal', 187);
  try {
    await open(`${base}/`);
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await until(tile, 30000, 'the tile').catch(() => {});
    const at = await tile();
    if (at) await click(...at);
    const seen = () => ev(() => {
      const d = document.querySelector('[role=dialog].viewer');
      const img = d?.querySelector('.viewer-stage img');
      if (!img || !img.complete || !img.naturalWidth) return null;
      return { alt: img.alt, width: Math.round(img.getBoundingClientRect().width), pill: d.querySelector('.viewer-zoom')?.textContent ?? null, words: d.querySelector('.prompt')?.innerText.trim() ?? null, focus: document.activeElement?.closest('.prompt') ? 'Prompt' : null };
    });
    await until(async () => (await seen())?.alt === 'small.png', 5000, 'the small picture').catch(() => {});
    const fitted = await seen();
    precondition('the viewer opens at the 64x64 picture, 64 wide, no pill, the Prompt focused and empty', fitted?.width === 64 && fitted.pill === null && fitted.focus === 'Prompt' && fitted.words === '', { fitted });
    await plus(); await plus();
    const up = await until(async () => { const v = await seen(); return v?.width === 96 ? v : null; }, 2000, '150%').catch(() => {}).then(seen);
    await press('0', 'Digit0', 48);
    const back = await until(async () => { const v = await seen(); return v?.width === 64 ? v : null; }, 2000, 'fit').catch(() => {}).then(seen);
    check('in the viewer of a 64 px picture, + twice shows it 1.5 times as wide (96) with a 150% pill, and 0 brings it back to its fitted 64 (it could not be enlarged before)',
      up?.width === 96 && up.pill === '150%' && up.words === '' && back?.width === 64 && back.words === '', { fitted, up, back });
    await ev(() => document.querySelector('[role=dialog].viewer .prompt')?.focus());
    await page.send('Input.insertText', { text: 'words' });
    await plus();
    const typed = await seen();
    check('control: with words in the viewer\'s Prompt, + types into the Prompt and the picture stays 64 wide',
      typed?.words === 'words+' && typed.width === 64, { typed });
    await ev(() => { const b = document.querySelector('[role=dialog].viewer .prompt'); if (b) { b.replaceChildren(); b.dispatchEvent(new Event('input', { bubbles: true })); } });
    await ev(() => document.querySelector('[role=dialog].viewer [aria-label="Back to chat"]')?.click());
  } finally {
    stub.rows = [];
    stub.pictures.delete(`${session}/${id}`);
  }
}
