// The viewer's Copy image puts the shown picture on the clipboard as PNG: a stored message with two
// pictures, the first held at the stand-in, the second failing there (our route answers 502), opened
// on the first with navigator.clipboard.write stubbed in the page: a press on Copy image writes one
// ClipboardItem of type image/png, the button says Copied and the viewer's polite status says it.
// Control: Right shows the second picture, which could not load, and Copy image is disabled there.
// Before, the viewer had no Copy image at all.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside viewerBroken).
import { createHash } from 'node:crypto';

const NAMES = ['copy-me.png', 'copy-gone.png'];

export async function viewerCopy({ check, precondition, ev, open, base, until, key, stub, click, session }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const ids = NAMES.map((n) => createHash('sha256').update(`viewer copy ${n}`).digest('hex'));
  stub.pictures.set(`${session}/${ids[0]}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  stub.pictures.set(`${session}/${ids[1]}`, { status: 502 });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a picture to copy and one that fails', attachments: ids.map((id, i) => ({ id, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAMES[i] })) }];
  try {
    await open(`${base}/`);
    // The clipboard is stubbed in the page: each write keeps its items' types and the PNG's own type.
    await ev(() => {
      window.__copies = [];
      if (typeof window.ClipboardItem === 'undefined') {
        window.ClipboardItem = class { constructor(parts) { this.parts = parts; this.types = Object.keys(parts); } async getType(t) { return this.parts[t]; } };
      }
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { write: async (items) => {
        const got = [];
        for (const it of items) {
          const blob = await it.getType('image/png').catch(() => null);
          got.push({ isItem: it instanceof window.ClipboardItem, types: [...it.types], blob: blob ? { type: blob.type, size: blob.size } : null });
        }
        window.__copies.push(got);
      } } });
    });
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await until(tile, 30000, 'the tiles').catch(() => {});
    const at = await tile();
    precondition('the stored row with two pictures shows its tiles', !!at, { at });
    if (at) await click(...at);
    const seen = () => ev(() => {
      const d = document.querySelector('[role=dialog].viewer');
      if (!d) return { open: false };
      const img = d.querySelector('.viewer-stage img');
      const b = d.querySelector('.viewer-copy');
      const r = b?.getBoundingClientRect();
      return {
        open: true,
        caption: d.querySelector('.viewer-caption')?.textContent,
        img: img ? { alt: img.alt, loaded: img.complete && img.naturalWidth > 0 } : null,
        copy: b ? { label: b.getAttribute('aria-label'), disabled: b.disabled, at: [r.x + r.width / 2, r.y + r.height / 2] } : null,
        said: d.querySelector('.viewer-said')?.textContent,
        copies: window.__copies,
      };
    });
    await until(async () => (await seen()).img?.loaded, 5000, 'the first picture').catch(() => {});
    const before = await seen();
    precondition('the viewer is open on the first picture, loaded, with Copy image enabled and nothing copied yet',
      before.open && before.img?.alt === NAMES[0] && before.img.loaded && before.copy?.label === 'Copy image' && before.copy.disabled === false && before.copies.length === 0, { before });
    await click(...before.copy.at);
    await until(async () => (await seen()).copy?.label === 'Copied', 5000, 'Copied').catch(() => {});
    const after = await seen();
    check('Copy image on an opened sent picture writes one ClipboardItem of type image/png (a PNG blob), the button says Copied and the viewer\'s polite status says Copied (no Copy image before)',
      after.copies.length === 1 && after.copies[0].length === 1 && after.copies[0][0].isItem && JSON.stringify(after.copies[0][0].types) === '["image/png"]' && after.copies[0][0].blob?.type === 'image/png' && after.copies[0][0].blob.size > 0 && after.copy?.label === 'Copied' && after.said === 'Copied', { after });
    await key('ArrowRight');
    await until(async () => (await seen()).copy?.disabled === true, 5000, 'the failed second picture').catch(() => {});
    const second = await seen();
    check('control: on a picture whose route answers 502 Copy image is disabled and nothing more is copied',
      second.open && second.caption === `${NAMES[1]} · 2 / 2` && second.img === null && second.copy?.disabled === true && second.copies.length === 1, { second });
    await key('Escape');
  } finally {
    stub.rows = [];
    ids.forEach((id) => stub.pictures.delete(`${session}/${id}`));
  }
}
