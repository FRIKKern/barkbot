// A refused Copy image in the viewer shows on the page, not only to a screen reader: a stored
// message with one picture, held at the stand-in. With navigator.clipboard.write stubbed to reject,
// Copy image in the picture's menu makes the pill over the picture and the polite status read Could not copy;
// 2.5 s later the pill is gone.
// Control: with a resolving stub, the next Copy image reads Copied.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after viewerCopy).
import { createHash } from 'node:crypto';
import { viewerMenu } from './viewer-menu.mjs';

const NAME = 'refused.png';

export async function viewerCopyRefused({ check, precondition, ev, open, base, until, wait, stub, click, session, page }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const id = createHash('sha256').update(`viewer copy refused ${NAME}`).digest('hex');
  stub.pictures.set(`${session}/${id}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a picture the clipboard refuses', attachments: [{ id, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAME }] }];
  const menu = viewerMenu({ ev, page, until, click }), copy = async () => { await menu.ask(); return menu.pick('Copy image'); };
  try {
    await open(`${base}/`);
    // The clipboard is stubbed to refuse every write, as a browser does without permission.
    const clipboard = (refuse) => ev((no) => {
      window.__writes = 0;
      const write = async () => { window.__writes++; if (no) throw new DOMException('refused', 'NotAllowedError'); };
      Object.defineProperty(navigator, 'clipboard', { value: { write }, configurable: true });
    }, refuse);
    await clipboard(true);
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await until(tile, 30000, 'the tile').catch(() => {});
    const at = await tile();
    precondition('the stored row with one picture shows its tile', !!at, { at });
    if (at) await click(...at);
    const seen = () => ev(() => {
      const d = document.querySelector('[role=dialog].viewer');
      if (!d) return { open: false };
      const img = d.querySelector('.viewer-stage img');
      return {
        open: true,
        loaded: !!img && img.complete && img.naturalWidth > 0,
        pill: d.querySelector('.viewer-zoom')?.textContent ?? null,
        said: d.querySelector('.viewer-said')?.textContent,
        writes: window.__writes,
      };
    });
    await until(async () => (await seen()).loaded, 5000, 'the picture').catch(() => {});
    const before = await seen();
    precondition('the viewer is open on the picture, loaded, with no pill', before.open && before.loaded && before.pill === null, { before });
    const first = await copy();
    await until(async () => (await seen()).said === 'Could not copy', 5000, 'Could not copy').catch(() => {});
    const refused = await seen();
    await wait(2500);
    const later = await seen();
    check('navigator.clipboard.write stubbed to reject: Copy image in the picture\'s menu makes the pill and the status read Could not copy; 2.5 s later the pill is gone',
      first && refused.writes === 1 && refused.said === 'Could not copy' && refused.pill === 'Could not copy' && later.pill === null, { first, refused, later });
    await clipboard(false);
    await copy();
    await until(async () => (await seen()).said === 'Copied', 5000, 'Copied').catch(() => {});
    const ok = await seen();
    check('control: with a resolving stub, the next one reads Copied in the pill and in the status',
      ok.writes === 1 && ok.said === 'Copied' && ok.pill === 'Copied', { ok });
    await ev(() => document.querySelector('[role=dialog].viewer [aria-label="Back to chat"]')?.click());
  } finally {
    stub.rows = [];
    stub.pictures.delete(`${session}/${id}`);
  }
}
