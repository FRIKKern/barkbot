// Copy image in the viewer puts the shown picture on the clipboard as PNG: a stored message with two
// pictures, the first held at the stand-in, the second answering Barkpark's 500 (the route gives
// 502). With navigator.clipboard.write stubbed in the page, a press on Copy image writes one
// ClipboardItem of type image/png whose blob is a PNG, and the viewer's polite status and its pill say Copied.
// Copy image is in the picture's own menu, a right-click on it (it was a fourth button in the bar until 1.11.1's three).
// Control: Right shows the second picture, which failed to load: there is no picture to ask a menu of, and
// Download is disabled.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after viewerBroken).
import { createHash } from 'node:crypto';
import { viewerMenu } from './viewer-menu.mjs';

const NAMES = ['copy.png', 'gateway.png'];

export async function viewerCopy({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const ids = NAMES.map((n) => createHash('sha256').update(`viewer copy ${n}`).digest('hex'));
  stub.pictures.set(`${session}/${ids[0]}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  stub.pictures.set(`${session}/${ids[1]}`, { status: 500 });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a picture to copy and one that fails', attachments: ids.map((id, i) => ({ id, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAMES[i] })) }];
  const menu = viewerMenu({ ev, page, until, click });
  try {
    await open(`${base}/`);
    // The clipboard is stubbed: each write records its items' types and the PNG blob's size and type.
    await ev(() => {
      window.__copies = [];
      const write = async (items) => {
        const got = [];
        for (const item of items) {
          const types = [...item.types];
          const blob = types.includes('image/png') ? await item.getType('image/png') : null;
          const head = blob ? [...new Uint8Array(await blob.slice(0, 4).arrayBuffer())] : null;
          got.push({ types, type: blob?.type ?? null, size: blob?.size ?? 0, head });
        }
        window.__copies.push(got);
      };
      Object.defineProperty(navigator, 'clipboard', { value: { write }, configurable: true });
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
      return {
        open: true,
        caption: d.querySelector('.viewer-caption')?.textContent,
        loaded: !!img && img.complete && img.naturalWidth > 0,
        // A 502 is a failure that may pass (Viewer.tsx, pictureFailure.ts): its line says "just now" and
        // the stage also holds Try again, so the line is read on its own.
        broken: d.querySelector('.viewer-broken p')?.textContent === 'This picture could not be loaded just now',
        bar: [...d.querySelectorAll('.viewer-actions button')].map((b) => b.getAttribute('aria-label')).join(),
        pill: d.querySelector('.viewer-zoom')?.textContent ?? null,
        download: d.querySelector('[aria-label="Download media"]')?.matches(':disabled, [aria-disabled=true]') ?? null,
        said: d.querySelector('.viewer-said')?.textContent,
        copies: window.__copies,
      };
    });
    await until(async () => (await seen()).loaded, 5000, 'the first picture').catch(() => {});
    const before = await seen();
    precondition('the viewer is open on the first picture, loaded, its bar with three buttons and no Copy image', before.open && before.loaded && before.bar === 'Mark up image,Download media,Back to chat', { before });
    const asked = await menu.ask();
    const picked = await menu.pick('Copy image');
    await until(async () => (await seen()).said === 'Copied', 5000, 'Copied').catch(() => {});
    const after = await seen();
    const one = after.copies?.length === 1 && after.copies[0].length === 1 ? after.copies[0][0] : null;
    check('Copy image on an opened sent picture writes one ClipboardItem of type image/png, its blob a PNG, and the status and the pill say Copied',
      !!one && one.types.length === 1 && one.types[0] === 'image/png' && one.type === 'image/png' && one.size > 0 && JSON.stringify(one.head) === JSON.stringify([0x89, 0x50, 0x4e, 0x47]) && after.said === 'Copied' && after.pill === 'Copied' && picked, { asked, after });
    await key('ArrowRight');
    await until(async () => (await seen()).broken, 5000, 'the failed picture').catch(() => {});
    const second = await seen();
    const none = await menu.ask();
    check('control: on a picture whose route answers 502 there is no picture to ask a menu of, Download is disabled, and nothing more was copied',
      second.open && second.broken && second.caption === `${NAMES[1]} · 2 / 2` && none === null && second.download === true && second.copies?.length === 1, { second, none });
    await key('Escape');
  } finally {
    stub.rows = [];
    ids.forEach((id) => stub.pictures.delete(`${session}/${id}`));
  }
}
